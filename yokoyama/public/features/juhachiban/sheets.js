// 推し曲タブのシート：追加（どれくらい歌える？）／手入力で追加／自分の推し曲の操作
import { esc, icon, iconTile, openSheet, LEVELS } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { coverHtml, songOf } from './cover.js';
import { statusOf, statusHtml, oreutaNote } from './status.js';

const levelChips = (cur) => `<div class="jb-levels" role="group" aria-label="どれくらい歌える？">${LEVELS.map((l) => `<button class="chip" type="button" data-level="${l.v}" aria-pressed="${l.v === cur}">${l.label}</button>`).join('')}</div>`;
const songHead = (s) => `<div class="list"><div class="list-row">${coverHtml(s, 250)}<div class="grow"><div class="jb-title ellipsis">${esc(s.title)}</div><div class="jb-sub ellipsis">${esc(s.artist)}</div></div></div></div>`;
const sec = (ic, text) => `<span class="section-header sec">${icon(ic, '', 16)}${text}</span>`;

/** チップの選択を扱う。返り値 { get(), set(v) } */
function levelPicker(root, initial, onChange) {
  let cur = initial;
  const paint = () => root.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.level) === cur)));
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    cur = Number(b.dataset.level); paint(); onChange?.(cur);
  });
  return { get: () => cur, set: (v) => { cur = v; paint(); } };
}

export function createSheets(ctx) {
  const { api, store, toast } = ctx;
  const refreshers = new Set();
  const S = () => store.state;

  async function doClaim(song, level) {
    const { room, me } = S();
    try {
      const { entry } = await api.claim(room.code, me.id, { ...song, level });
      const mineTop = sel.isOreuta(S().room, entry);
      toast(mineTop ? `「${song.title}」を推し曲に追加しました。あなたがオレウタです` : `「${song.title}」を推し曲に追加しました`, 3200);
      store.emit('pulse', { kind: 'claimed', strength: 0.8 });
      return true;
    } catch (e) {
      const b = e.body || {};
      if (e.status === 409 && b.error === 'already_mine') toast('もう登録済みです');
      else if (e.status === 409 && b.error === 'limit') toast(`推し曲は最大 ${b.max || S().meta?.maxJuhachiban || 5} 曲までです。どれかを外してから追加してください`, 3600);
      else toast('追加できませんでした。もう一度どうぞ');
      return false;
    }
  }

  /** 検索結果の「追加」→ どれくらい歌える？（オレウタになれるかをその場で表示）→ 推し曲に追加 */
  function openClaim(song) {
    const sh = openSheet({ title: 'どれくらい歌える？', html: `${songHead(song)}
      ${sec('audio-lines', 'この曲をどれくらい歌えますか')}${levelChips(4)}
      <div class="jb-sheet-st" data-r="st"></div>
      <div class="jb-sheet-foot"><button class="btn btn--primary btn--block" type="button" data-act="ok">推し曲に追加</button></div>`, onClose: () => refreshers.delete(refresh) });
    const picker = levelPicker(sh.el, 4, () => refresh());
    const ok = sh.el.querySelector('[data-act="ok"]'), st = sh.el.querySelector('[data-r="st"]');
    function refresh() {
      const s = statusOf(S().room, S().me, song);
      ok.disabled = s.kind === 'mine';
      st.innerHTML = s.kind === 'mine' ? '<span class="jb-st">もう登録済みです</span>' : oreutaNote(S().room, S().me, song, picker.get()).html;
    }
    refreshers.add(refresh); refresh();
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      if (await doClaim(song, picker.get())) sh.close(); else refresh();
    });
  }

  /** MusicBrainz に無い曲を手入力で追加 */
  function openManual(seed = {}) {
    const sh = openSheet({ title: '手入力で追加', html: `
      <div class="list">
        <label class="list-row jb-form"><span class="jb-form__l">曲名</span><input class="jb-input" data-m="title" placeholder="必須" autocomplete="off" maxlength="80"></label>
        <label class="list-row jb-form"><span class="jb-form__l">歌手名</span><input class="jb-input" data-m="artist" placeholder="必須" autocomplete="off" maxlength="80"></label>
      </div>
      ${sec('audio-lines', 'どれくらい歌える？')}${levelChips(4)}
      <div class="jb-sheet-st" data-r="st"></div>
      <div class="jb-sheet-foot"><button class="btn btn--primary btn--block" type="button" data-act="ok" disabled>推し曲に追加</button></div>`, onClose: () => refreshers.delete(refresh) });
    const q = (s) => sh.el.querySelector(s);
    const t = q('[data-m="title"]'), a = q('[data-m="artist"]'), ok = q('[data-act="ok"]'), st = q('[data-r="st"]');
    t.value = seed.title || ''; a.value = seed.artist || '';
    const picker = levelPicker(sh.el, 4, () => refresh());
    const song = () => ({ mbid: null, title: t.value.trim(), artist: a.value.trim(), artistMbid: null, releaseId: null, lengthMs: null, year: null, tags: [] });
    function refresh() {
      const s = song();
      if (!s.title || !s.artist) { st.innerHTML = '<span class="jb-st">曲名と歌手名の両方を入れてください</span>'; ok.disabled = true; return; }
      const r = statusOf(S().room, S().me, s);
      ok.disabled = r.kind === 'mine';
      st.innerHTML = r.kind === 'mine' ? '<span class="jb-st">もう登録済みです</span>' : oreutaNote(S().room, S().me, s, picker.get()).html + (r.kind === 'near' ? `<div class="jb-st jb-st--gap">${statusHtml(r)}</div>` : '');
    }
    refreshers.add(refresh); refresh();
    t.addEventListener('input', refresh); a.addEventListener('input', refresh);
    ok.addEventListener('click', async () => { ok.disabled = true; if (await doClaim(song(), picker.get())) sh.close(); else refresh(); });
    setTimeout(() => (t.value ? a : t).focus(), 380);
  }

  /** 自分の推し曲の操作：どれくらい歌える？／歌う順番に入れる／外す */
  function openEntry(entryId) {
    const find = () => S().room.juhachiban.find((j) => j.id === entryId);
    const entry = find();
    if (!entry) return;
    const sh = openSheet({ title: '推し曲', html: `${songHead(entry)}
      ${sec('audio-lines', 'どれくらい歌える？')}${levelChips(entry.level)}
      <div class="jb-sheet-st" data-r="st"></div>
      <div class="list jb-actions">
        <button class="list-row jb-act" type="button" data-act="queue">${iconTile('list-music', 'var(--sys-blue)', 'md')}<span>歌う順番に入れる</span></button>
        <button class="list-row jb-act jb-act--red" type="button" data-act="remove">${iconTile('trash-2', 'var(--sys-red)', 'md')}<span>推し曲から外す</span></button>
      </div>`, onClose: () => refreshers.delete(refresh) });
    const st = sh.el.querySelector('[data-r="st"]');
    const picker = levelPicker(sh.el, entry.level, async (v) => {
      const { room, me } = S();
      refresh();
      try { await api.setLevel(room.code, me.id, entryId, v); } catch { toast('変更できませんでした'); picker.set(find()?.level ?? v); refresh(); }
    });
    function refresh() {
      const e = find();
      if (!e) { sh.close(); return; }   // 外された（別の端末など）ら閉じる
      st.innerHTML = oreutaNote(S().room, S().me, e, picker.get()).html;
    }
    refreshers.add(refresh); refresh();
    sh.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const { room, me } = S();
      b.disabled = true;
      try {
        if (b.dataset.act === 'queue') { await api.enqueue(room.code, me.id, songOf(entry)); toast(`「${entry.title}」を歌う順番に入れました`); }
        else { await api.unclaim(room.code, me.id, entryId); toast('推し曲から外しました'); }
        sh.close();
      } catch { toast('操作できませんでした。もう一度どうぞ'); b.disabled = false; }
    });
  }

  return { openClaim, openManual, openEntry, update() { refreshers.forEach((f) => f()); } };
}
