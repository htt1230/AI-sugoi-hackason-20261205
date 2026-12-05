// 外枠：機能の読み込み、タブ、画面の切り替え、トースト。機能は features/registry.js に名前を足すだけで増える。
import { api } from './api.js';
import * as store from './store.js';
import { FEATURES } from '../features/registry.js';
import { esc, icon, avatar } from './util.js';

const TAB_ICONS = { stage: 'mic-vocal', juhachiban: 'list-music', board: 'users', records: 'trophy', settings: 'settings' };
// タブの並びと名前（オーナーの決定：自分の曲のリスト「おれのうた」が最初に見る画面。採点・歌う曲の変更は主役ではないので後ろへ）
const TAB_META = {
  juhachiban: { order: 1, label: '推し曲' },
  board: { order: 2, label: 'みんな' },
  settings: { order: 3, label: '設定' },
  stage: { order: 9, label: 'ステージ' }, // 外した（registry から除外）
  records: { order: 9, label: '記録' }, // 外した（registry から除外）
};

const $ = (s) => document.querySelector(s);
const view = $('#view'), tabsEl = $('#tabs'), topbar = $('#topbar'), toastEl = $('#toast'), bgEl = $('#bg');

let toastTimer;
export function toast(msg, ms = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), ms);
}

const mods = [];
let current = null; // { id, inst }
let currentId = null;
let lastRoomCode = null;
const badges = {};

const ctx = {
  api, store, toast,
  navigate: (id) => show(id),
  /** タブに赤い点を出す／消す（例：採点待ち） */
  badge: (id, on) => { badges[id] = on; renderTabs(); },
};

function loadCss(id) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `/features/${id}/style.css`;
  document.head.append(l);
}

function tabMods() { return mods.filter((m) => m.tab).sort((a, b) => a.order - b.order); }

function renderTabs() {
  if (!store.state.room) { tabsEl.innerHTML = ''; return; }
  tabsEl.innerHTML = tabMods().map((m) => `
    <button class="tab" data-id="${m.id}" ${m.id === currentId ? 'aria-current="page"' : ''}>
      ${icon(TAB_ICONS[m.id] || 'music')}<span class="tab__l">${m.label}</span>
      ${badges[m.id] ? '<span class="tab__dot" aria-label="採点待ち"></span>' : ''}
    </button>`).join('');
}
tabsEl.addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) show(b.dataset.id); });

function renderTop() {
  const { room } = store.state;
  if (!room) { topbar.innerHTML = ''; return; }
  const count = Object.keys(room.members).length;
  // 招待と自分のアイコンは設定タブへ移した（オーナー決定）。上の帯は部屋の名前だけ
  topbar.innerHTML = `
    <div class="nav__left"></div>
    <div class="nav__center">
      <div class="nav__title ellipsis">${escapeHtml(room.name)}</div>
      <div class="nav__sub ellipsis">${count}人 · コード ${room.code}</div>
    </div>
    <div class="nav__right"></div>`;
}

function show(id) {
  const mod = mods.find((m) => m.id === id);
  if (!mod) return;
  current?.inst?.unmount?.();
  view.innerHTML = '';
  const el = document.createElement('section');
  el.className = `view view--${id}`;
  view.append(el);
  currentId = id;
  current = { id, inst: mod.mount(el, ctx) || {} };
  current.inst.update?.(store.state);
  renderTabs();
  window.scrollTo({ top: 0 });
}

function route(state) {
  if (!state.room) { lastRoomCode = null; if (currentId !== 'room') show('room'); return; }
  if (state.room.code !== lastRoomCode) { lastRoomCode = state.room.code; show(tabMods()[0].id); return; }
  current?.inst?.update?.(state);
}

const escapeHtml = esc;

async function main() {
  // 機能はまとめて並行に読み込む（順番に読むと公開版で数秒かかる）。並びは FEATURES の順を保つ
  const loaded = await Promise.all(FEATURES.map((id) =>
    import(`../features/${id}/index.js`).then((m) => ({ id, mod: m.default })).catch((e) => { console.error(`feature ${id} failed`, e); return null; })));
  for (const x of loaded) {
    if (!x) continue;
    mods.push({ id: x.id, order: 99, ...x.mod, ...(TAB_META[x.id] || {}) });
    if (x.mod.css) loadCss(x.id);
  }
  // 背景など「画面ではない常駐の機能」
  // overlay: true の機能（シート・全画面の演出）は body 直下の専用の箱に置く（位置と重なり順は機能の style.css で決める）
  for (const m of mods.filter((m) => m.ambient)) {
    let host = bgEl;
    if (m.overlay) { host = document.createElement('div'); host.className = `overlay overlay--${m.id}`; document.body.append(host); }
    const inst = m.mount(host, ctx) || {};
    store.subscribe((s) => inst.update?.(s));
  }
  store.subscribe((s) => {
    // 採点待ち（だれかが歌っていて、自分は聞き手で未採点）はどのタブにいてもステージに赤い点
    const cur = s.room?.performances.find((p) => p.state === 'singing');
    badges.stage = !!(cur && s.me && cur.memberId !== s.me.id && !cur.ratings?.[s.me.id]);
    renderTop(); renderTabs(); route(s);
  });
  await store.boot();
}
main();
