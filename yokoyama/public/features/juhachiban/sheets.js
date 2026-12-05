// 十八番タブのシート：追加（どれくらい歌える？）／手入力で追加／自分の十八番の操作
import { esc, openSheet, LEVELS } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { coverHtml, songOf } from './cover.js';
import { statusOf, statusHtml } from './status.js';

const levelChips = (cur) => `<div class="jb-levels" role="group" aria-label="どれくらい歌える？">${LEVELS.map((l) => `<button class="chip" type="button" data-level="${l.v}" aria-pressed="${l.v === cur}">${l.label}</button>`).join('')}</div>`;
const songHead = (s) => `<div class="list"><div class="list-row">${coverHtml(s, 250)}<div class="grow"><div class="jb-title ellipsis">${esc(s.title)}</div><div class="jb-sub ellipsis">${esc(s.artist)}</div></div></div></div>`;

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
      await api.claim(room.code, me.id, { ...song, level });
      toast(`「${song.title}」を十八番に追加しました`);
      store.emit('pulse', { kind: 'claimed', strength: 0.8 });
      return true;
    } catch (e) {
      const b = e.body || {};
      if (e.status === 409 && b.error === 'taken') {
        const by = b.by || sel.member(S().room, b.entry?.memberId);
        toast(`${by ? `${by.name}さん` : 'ほかの人'}が先に登録しました`, 3200);
        store.emit('pulse', { kind: 'taken', strength: 1 });
      } else if (e.status === 409 && b.error === 'already_mine') toast('もう登録済みです');
      else if (e.status === 409 && b.error === 'limit') toast(`十八番は最大 ${b.max || S().meta?.maxJuhachiban || 5} 曲までです。どれかを外してから追加してください`, 3600);
      else toast('追加できませんでした。もう一度どうぞ');
      return false;
    }
  }

  /** 検索結果の「追加」→ どれくらい歌える？ → 十八番に追加 */
  function openClaim(song) {
    const sh = openSheet({ title: 'どれくらい歌える？', html: `${songHead(song)}
      <span class="section-header">この曲をどれくらい歌えますか</span>${levelChips(4)}
      <p class="footnote jb-sheet-st" data-r="st"></p>
      <div class="jb-sheet-foot"><button class="btn btn--primary btn--block" type="button" data-act="ok">十八番に追加</button></div>`, onClose: () => refreshers.delete(refresh) });
    const picker = levelPicker(sh.el, 4);
    const ok = sh.el.querySelector('[data-act="ok"]'), st = sh.el.querySelector('[data-r="st"]');
    function refresh() {
      const s = statusOf(S().room, S().me, song);
      st.innerHTML = statusHtml(s);
      ok.disabled = s.kind === 'taken' || s.kind === 'mine';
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
      <p class="footnote jb-sheet-st" data-r="st"></p>
      <span class="section-header">どれくらい歌える？</span>${levelChips(4)}
      <div class="jb-sheet-foot"><button class="btn btn--primary btn--block" type="button" data-act="ok" disabled>十八番に追加</button></div>`, onClose: () => refreshers.delete(refresh) });
    const q = (s) => sh.el.querySelector(s);
    const t = q('[data-m="title"]'), a = q('[data-m="artist"]'), ok = q('[data-act="ok"]'), st = q('[data-r="st"]');
    t.value = seed.title || ''; a.value = seed.artist || '';
    const picker = levelPicker(sh.el, 4);
    const song = () => ({ mbid: null, title: t.value.trim(), artist: a.value.trim(), artistMbid: null, releaseId: null, lengthMs: null, year: null, tags: [] });
    function refresh() {
      const s = song();
      if (!s.title || !s.artist) { st.textContent = '曲名と歌手名の両方を入れてください'; ok.disabled = true; return; }
      const r = statusOf(S().room, S().me, s);
      st.innerHTML = statusHtml(r) || '被りはありません';
      ok.disabled = r.kind === 'taken' || r.kind === 'mine';
    }
    refreshers.add(refresh); refresh();
    t.addEventListener('input', refresh); a.addEventListener('input', refresh);
    ok.addEventListener('click', async () => { ok.disabled = true; if (await doClaim(song(), picker.get())) sh.close(); else refresh(); });
    setTimeout(() => (t.value ? a : t).focus(), 380);
  }

  /** 自分の十八番の操作：どれくらい歌える？／歌う順番に入れる／外す */
  function openEntry(entryId) {
    const find = () => S().room.juhachiban.find((j) => j.id === entryId);
    const entry = find();
    if (!entry) return;
    const sh = openSheet({ title: '十八番', html: `${songHead(entry)}
      <span class="section-header">どれくらい歌える？</span>${levelChips(entry.level)}
      <div class="list jb-actions">
        <button class="list-row jb-act" type="button" data-act="queue">歌う順番に入れる</button>
        <button class="list-row jb-act jb-act--red" type="button" data-act="remove">十八番から外す</button>
      </div>`, onClose: () => refreshers.delete(refresh) });
    const picker = levelPicker(sh.el, entry.level, async (v) => {
      const { room, me } = S();
      try { await api.setLevel(room.code, me.id, entryId, v); } catch { toast('変更できませんでした'); picker.set(find()?.level ?? v); }
    });
    function refresh() { if (!find()) sh.close(); }   // 外された（別の端末など）ら閉じる
    refreshers.add(refresh);
    sh.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const { room, me } = S();
      b.disabled = true;
      try {
        if (b.dataset.act === 'queue') { await api.enqueue(room.code, me.id, songOf(entry)); toast(`「${entry.title}」を歌う順番に入れました`); }
        else { await api.unclaim(room.code, me.id, entryId); toast('十八番から外しました'); }
        sh.close();
      } catch { toast('操作できませんでした。もう一度どうぞ'); b.disabled = false; }
    });
  }

  return { openClaim, openManual, openEntry, update() { refreshers.forEach((f) => f()); } };
}
