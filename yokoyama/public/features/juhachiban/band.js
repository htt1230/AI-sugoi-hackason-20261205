// 自分のチャンネル帯：十八番をマスキングテープのラベルとして最大5枚。差分で更新し、貼られる動きを付ける
import { esc, gsap } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { calm, songOf } from './cover.js';

const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
const tilt = (id) => ((Math.abs(hash(id)) % 9) - 4) / 10; // -0.4〜0.4度

export function mountBand(host, ctx) {
  const { api, store, toast } = ctx;
  host.innerHTML = `
    <header class="jb-band__head">
      <span class="ch ch--me" data-r="ch">CH--</span>
      <span class="jb-band__name ellipsis" data-r="name"></span>
      <span class="jb-meter" data-r="meter" aria-hidden="true"></span>
    </header>
    <div class="jb-cards" data-r="cards"></div>
    <div class="jb-empties" data-r="empties"></div>`;
  const $ = (r) => host.querySelector(`[data-r="${r}"]`);
  const cardsEl = $('cards'), emptiesEl = $('empties'), meterEl = $('meter');

  const cards = new Map();      // entryId -> element
  const leaving = new Map();    // entryId -> 外した時刻（古い SSE で戻らないように）
  let expecting = null;         // { song, rect } 検索結果から貼られるラベル
  let first = true;
  let lastCount = -1;

  function cardHtml(e) {
    return `
      <i class="jb-tape__stamp"></i>
      <div class="jb-tape__txt">
        <div class="jb-tape__title">${esc(e.title)}</div>
        <div class="jb-tape__sub ellipsis">${esc(e.artist)}</div>
      </div>
      <div class="jb-tape__acts">
        <button class="jb-act" data-act="queue" title="歌う順番に入れる" aria-label="${esc(e.title)} を歌う順番に入れる">歌う順へ</button>
        <button class="jb-act jb-act--quiet" data-act="unclaim" aria-label="${esc(e.title)} を外す">外す</button>
      </div>`;
  }

  function makeCard(e) {
    const a = document.createElement('article');
    a.className = 'jb-tape';
    a.dataset.id = e.id;
    a.style.setProperty('--tilt', `${tilt(e.id)}deg`);
    a.innerHTML = cardHtml(e);
    a._entry = e;
    return a;
  }

  function fly(card, from, entry) {
    const g = gsap();
    if (!g || calm()) return;
    const to = card.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'jb-tape jb-ghost';
    ghost.innerHTML = `<div class="jb-tape__txt"><div class="jb-tape__title">${esc(entry.title)}</div><div class="jb-tape__sub ellipsis">${esc(entry.artist)}</div></div>`;
    Object.assign(ghost.style, { position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${Math.min(from.height, 64)}px`, zIndex: 30, margin: 0, pointerEvents: 'none' });
    document.body.append(ghost);
    card.style.visibility = 'hidden';
    const ty = Math.max(to.top, 64); // 帯が画面の上にはみ出ていても上端まで飛ばす
    g.timeline({ onComplete: () => { ghost.remove(); card.style.visibility = ''; press(card); } })
      .to(ghost, { duration: 0.18, y: -10, scale: 1.03, ease: 'power2.out' })
      .to(ghost, { duration: 0.5, x: to.left - from.left, y: ty - from.top, width: to.width, height: to.height, scale: 1, rotation: tilt(entry.id), ease: 'power3.inOut' });
  }

  /** 貼れた瞬間：テープをぎゅっと押さえる＋確定の印（赤い細線）が一瞬ともる */
  function press(card, strong = true) {
    const g = gsap();
    if (!g || calm()) return;
    g.fromTo(card, { scaleY: 0.86, scaleX: 1.015 }, { scaleY: 1, scaleX: 1, duration: 0.55, ease: 'elastic.out(1, 0.45)' });
    if (strong) g.fromTo(card.querySelector('.jb-tape__stamp'), { opacity: 1 }, { opacity: 0, duration: 1.8, ease: 'power2.out' });
  }

  function tapeIn(card) {
    const g = gsap();
    if (!g || calm()) return;
    g.fromTo(card, { opacity: 0, y: -14, scaleY: 0.7, transformOrigin: '50% 0%' }, { opacity: 1, y: 0, scaleY: 1, duration: 0.5, ease: 'power3.out', clearProps: 'opacity,y,scaleY' });
  }

  function renderMeter(n, max) {
    meterEl.innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'is-on' : ''}"></i>`).join('');
  }

  function renderEmpties(n, max) {
    const left = max - n;
    if (left <= 0) { emptiesEl.innerHTML = '<p class="jb-full">満席です。入れ替えるなら、どれかを外してください。</p>'; return; }
    emptiesEl.innerHTML = Array.from({ length: left }, (_, i) =>
      `<div class="jb-slot${i === 0 ? ' jb-slot--next' : ''}">${i === 0 ? `<span>あと <b class="num">${left}</b> 曲。下で探して貼る</span>` : ''}</div>`).join('');
  }

  cardsEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const card = btn.closest('.jb-tape');
    const entry = card._entry;
    const { room, me } = store.state;
    btn.disabled = true;
    try {
      if (btn.dataset.act === 'queue') {
        await api.enqueue(room.code, me.id, songOf(entry));
        toast(`「${entry.title}」を歌う順番に入れました`);
        const g = gsap();
        if (g && !calm()) g.fromTo(card, { x: 0 }, { keyframes: [{ x: 8, duration: 0.12 }, { x: 0, duration: 0.4, ease: 'elastic.out(1,0.4)' }] });
      } else {
        await api.unclaim(room.code, me.id, entry.id);
        leaving.set(entry.id, Date.now());
        removeCard(entry.id);
        toast(`「${entry.title}」を外しました`);
      }
    } catch (err) {
      toast(btn.dataset.act === 'queue' ? '順番に入れられませんでした' : '外せませんでした');
    } finally { btn.disabled = false; }
  });

  function removeCard(id) {
    const el = cards.get(id);
    if (!el) return;
    cards.delete(id);
    const g = gsap();
    if (g && !calm()) g.to(el, { opacity: 0, x: 28, rotation: 3, duration: 0.28, ease: 'power2.in', onComplete: () => el.remove() });
    else el.remove();
  }

  function update(state) {
    const { room, me } = state;
    $('ch').textContent = sel.chLabel(me);
    $('name').textContent = me.name;
    const max = state.meta?.maxJuhachiban || 5;
    const mine = sel.juhachibanOf(room, me.id).sort((a, b) => a.createdAt - b.createdAt);
    const ids = new Set(mine.map((m) => m.id));
    for (const [id] of cards) if (!ids.has(id)) removeCard(id);
    for (const [id, t] of leaving) if (Date.now() - t > 4000) leaving.delete(id);
    for (const e of mine) {
      if (cards.has(e.id) || leaving.has(e.id)) continue;
      const card = makeCard(e);
      cards.set(e.id, card);
      cardsEl.append(card);
      if (first) continue;
      if (expecting && sel.sameSong(e, expecting.song)) { const ex = expecting; expecting = null; fly(card, ex.rect, e); } else { tapeIn(card); press(card, false); }
    }
    first = false;
    const n = mine.length;
    if (n !== lastCount) { renderMeter(n, max); renderEmpties(n, max); lastCount = n; }
  }

  return {
    update,
    /** 検索結果の登録ボタンを押す直前に呼ぶ。貼られたラベルが結果の行から飛んでくる */
    expect(song, rect) { expecting = { song, rect }; setTimeout(() => { if (expecting?.song === song) expecting = null; }, 6000); },
    cancelExpect() { expecting = null; },
    /** 上限に当たった：帯の目盛りを揺らす */
    full() {
      const g = gsap();
      if (g && !calm()) g.fromTo(host, { x: 0 }, { keyframes: [{ x: -7, duration: 0.07 }, { x: 7, duration: 0.07 }, { x: -4, duration: 0.07 }, { x: 0, duration: 0.1 }] });
    },
    destroy() {},
  };
}
