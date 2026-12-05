// 曲の検索。入力欄は作り直さず、結果の行の被り表示だけ 1.5 秒ごとに差分で直す
import { esc, icon } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { coverHtml, songOf } from './cover.js';
import { statusOf, statusHtml, actionHtml } from './status.js';

const EXAMPLES = ['夜に駆ける', 'マリーゴールド', 'Lemon', '群青'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rowSt = (st) => (st.kind === 'mine' ? '' : statusHtml(st));   // 自分のものは右の「登録済み」で足りる
const sub = (r) => [r.artist, r.year].filter(Boolean).join(' · ');

export function mountSearch(host, ctx, sheets) {
  const { api, store } = ctx;
  const skeleton = Array.from({ length: 5 }, () => '<div class="list-row jb-sk"><span class="jb-cover"></span><div class="grow"><i></i><i></i></div></div>').join('');
  host.innerHTML = `
    <span class="section-header sec">${icon('search', '', 16)}曲をさがす</span>
    <input class="field field--search" data-f="title" type="text" placeholder="曲名または歌手名（例：traveling）" autocomplete="off" enterkeyhint="search" maxlength="80" aria-label="曲名または歌手名">
    <input class="field jb-artist" data-f="artist" type="text" placeholder="歌手名" autocomplete="off" enterkeyhint="search" maxlength="80" aria-label="歌手名で絞り込む" hidden>
    <div class="jb-tools">
      <button class="link jb-tool" type="button" data-act="narrow">${icon('mic-vocal', '', 16)}<span>歌手名で絞り込む</span></button>
      <button class="link jb-tool" type="button" data-act="manual">${icon('pencil', '', 16)}<span>手入力で追加</span></button>
    </div>
    <div class="jb-results" data-r="results" aria-live="polite"></div>
    <p class="footnote jb-credit">楽曲データ <a class="link" href="https://musicbrainz.org/" target="_blank" rel="noopener">MusicBrainz</a></p>`;
  const $ = (s) => host.querySelector(s);
  const title = $('[data-f="title"]'), artist = $('[data-f="artist"]'), results = $('[data-r="results"]');

  let rows = [], shown = 10, phase = 'idle';   // idle | loading | items | empty | error
  let shownKey = '', inflight = false, lastStart = 0, timer = null, dead = false;
  const key = () => `${title.value.trim()}\u0000${artist.value.trim()}`;
  const S = () => store.state;

  // ---- 表示 ----
  function renderIdle() {
    phase = 'idle'; rows = [];
    results.innerHTML = `<div class="jb-hint"><p class="footnote">${icon('sparkles', '', 16)}<span>曲名か歌手名を入れると探します。ほかの人の推し曲やオレウタも分かります。</span></p>
      <div class="jb-chips">${EXAMPLES.map((t) => `<button class="chip" type="button" data-example="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`;
  }
  function renderSkeleton() { phase = 'loading'; results.classList.remove('is-stale'); results.innerHTML = `<div class="list" aria-busy="true">${skeleton}</div>`; }
  function renderMessage(html) { results.classList.remove('is-stale'); results.innerHTML = `<div class="card jb-msg"><span class="jb-msg__ic">${icon('search', '', 24)}</span>${html}</div>`; }

  const rowHtml = (r, i) => {
    const st = statusOf(S().room, S().me, r);
    return `<div class="list-row jb-row is-${st.kind}" data-i="${i}" data-sig="${st.sig}" style="--i:${i % 10}">
      ${coverHtml(r, 250)}
      <div class="grow">
        <div class="jb-title ellipsis">${esc(r.title)}</div>
        <div class="jb-sub ellipsis">${esc(sub(r))}</div>
        <div class="jb-st-box">${rowSt(st)}</div>
      </div>
      <div class="jb-row__act">${actionHtml(st)}</div>
    </div>`;
  };
  const moreHtml = () => (rows.length > shown ? `<button class="btn btn--ghost btn--block" type="button" data-act="more">候補をもっと表示（残り ${rows.length - shown} 件）</button>` : '');

  function renderItems(items) {
    phase = 'items'; rows = items; shown = 10; results.classList.remove('is-stale');
    results.innerHTML = `<div class="list jb-list">${items.slice(0, shown).map(rowHtml).join('')}</div><div class="jb-more">${moreHtml()}</div>`;
  }
  function showMore() {
    const from = shown;
    shown = Math.min(rows.length, shown + 10);
    results.querySelector('.jb-list').insertAdjacentHTML('beforeend', rows.slice(from, shown).map((r, k) => rowHtml(r, from + k)).join(''));
    results.querySelector('.jb-more').innerHTML = moreHtml();
  }

  /** 被り表示だけ差分で直す */
  function refreshRows() {
    if (phase !== 'items') return;
    const { room, me } = S();
    results.querySelectorAll('.jb-row').forEach((row) => {
      const st = statusOf(room, me, rows[row.dataset.i]);
      if (row.dataset.sig === st.sig) return;
      row.dataset.sig = st.sig;
      row.className = `list-row jb-row is-${st.kind}`;
      row.querySelector('.jb-row__act').innerHTML = actionHtml(st);
      row.querySelector('.jb-st-box').innerHTML = rowSt(st);
    });
  }

  // ---- 検索（前の検索が終わる前に次を投げない／古い結果で上書きしない） ----
  function onInput() {
    clearTimeout(timer);
    if (!title.value.trim()) { shownKey = ''; if (phase !== 'idle') renderIdle(); return; }
    if (phase === 'items') results.classList.add('is-stale');
    timer = setTimeout(go, 500);
  }

  async function go() {
    if (dead || !title.value.trim()) return;
    if (inflight) return;                       // 終わったら最新の入力で撃ち直す
    if (key() === shownKey && phase !== 'error') return;
    inflight = true;
    renderSkeleton();
    const gap = 1100 - (Date.now() - lastStart);  // MusicBrainz は 1 秒 1 回まで
    if (gap > 0) await sleep(gap);
    const k = key(), q = title.value.trim(), a = artist.value.trim();
    let res = null, err = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      lastStart = Date.now();
      try { res = await api.search(q, a); err = null; break; } catch (e) { err = e; if (e.status !== 502) break; await sleep(1500); }
    }
    inflight = false;
    if (dead) return;
    if (key() !== k) { if (title.value.trim()) go(); else renderIdle(); return; }   // 入力が変わっていた
    shownKey = k;
    if (err) {
      shownKey = ''; phase = 'error';
      renderMessage('<p>曲を検索できませんでした。少し待ってもう一度検索するか、手入力で追加できます。</p><div class="jb-msg__btns"><button class="btn btn--sm" type="button" data-act="retry">もう一度検索</button><button class="btn btn--sm btn--ghost" type="button" data-act="manual">手入力で追加</button></div>');
      return;
    }
    // 同じ曲・同じ歌手の重複はまとめる（ジャケットがあるものを優先）
    const uniq = [];
    for (const r of [...(res.items || [])].sort((x, y) => (y.releaseId ? 1 : 0) - (x.releaseId ? 1 : 0))) if (!uniq.some((u) => sel.sameSong(u, r))) uniq.push(r);
    const items = (res.items || []).filter((r) => uniq.includes(r));
    if (!items.length) {
      phase = 'empty';
      renderMessage('<p>候補が見つかりませんでした。別の表記で検索するか、手入力で追加できます。</p><div class="jb-msg__btns"><button class="btn btn--sm" type="button" data-act="manual">手入力で追加</button></div>');
      return;
    }
    renderItems(items);
  }

  // ---- イベント ----
  title.addEventListener('input', onInput);
  artist.addEventListener('input', onInput);
  for (const f of [title, artist]) f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); go(); } });
  host.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act],[data-example]');
    if (!t) return;
    if (t.dataset.example) { title.value = t.dataset.example; artist.value = ''; clearTimeout(timer); go(); return; }
    const act = t.dataset.act;
    if (act === 'narrow') { artist.hidden = !artist.hidden; t.lastElementChild.textContent = artist.hidden ? '歌手名で絞り込む' : '絞り込みを閉じる'; if (!artist.hidden) artist.focus(); }
    else if (act === 'manual') sheets.openManual({ title: title.value.trim(), artist: artist.value.trim() });
    else if (act === 'more') showMore();
    else if (act === 'retry') { shownKey = ''; go(); }
    else if (act === 'claim') sheets.openClaim(songOf(rows[t.closest('.jb-row').dataset.i]));
  });

  renderIdle();
  return { update: refreshRows, destroy() { dead = true; clearTimeout(timer); } };
}
