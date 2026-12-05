// 検索・登録・被り判定。入力は作り直さず、結果の行の「被り表示」だけ SSE のたびに差分更新する
import { esc, gsap } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { coverHtml, watchCovers, calm, songOf } from './cover.js';

const EXAMPLES = ['夜に駆ける', 'マリーゴールド', 'Lemon', '群青'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const meta = (r) => [r.year, sel.fmtLen(r.lengthMs) !== '--:--' ? sel.fmtLen(r.lengthMs) : null, r.releaseTitle].filter(Boolean).join(' · ');

/** 曲の状態：free / near（同じ歌手が他にいる） / taken（混線） / mine */
export function statusOf(room, me, song) {
  const c = sel.claimOf(room, song);
  if (c) {
    if (c.memberId === me.id) return { kind: 'mine', sig: `mine${c.id}` };
    const by = sel.member(room, c.memberId);
    return { kind: 'taken', by, sig: `taken${c.memberId}` };
  }
  const near = [...new Map(sel.sameArtistClaims(room, song, me.id).map((j) => [j.memberId, sel.member(room, j.memberId)])).values()].filter(Boolean);
  if (near.length) return { kind: 'near', near, sig: `near${near.map((m) => m.id).join()}` };
  return { kind: 'free', sig: 'free' };
}
const who = (m) => `<span class="ch">${sel.chLabel(m)}</span> ${esc(m.name)}`;

export function statusHtml(st) {
  if (st.kind === 'taken') return `<span class="jb-st jb-st--taken">混線：${who(st.by)} が使用中</span>`;
  if (st.kind === 'mine') return '<span class="jb-st jb-st--mine">登録済み・あなたの十八番</span>';
  if (st.kind === 'near') return `<span class="jb-st jb-st--near">同じ歌手：${st.near.map(who).join('、')}</span>`;
  return '';
}
function actionHtml(st) {
  if (st.kind === 'taken') return '<button class="btn btn--sm jb-claim" disabled>混線</button>';
  if (st.kind === 'mine') return '<button class="btn btn--sm jb-claim" disabled>登録済</button>';
  return '<button class="btn btn--sm jb-claim" data-act="claim">登録</button>';
}

export function mountSearch(host, ctx, band) {
  const { api, store, toast } = ctx;
  const sk = Array.from({ length: 5 }, () => '<div class="jb-row jb-row--sk"><span class="jb-cover"></span><div class="jb-row__body"><i></i><i></i><i></i></div></div>').join('');
  host.innerHTML = `
    <div class="jb-search__head"><span class="label-ja">曲をさがす</span></div>
    <div class="jb-fields">
      <input class="field" data-f="title" placeholder="曲名または歌手名　例：traveling" autocomplete="off" enterkeyhint="search" maxlength="80" aria-label="曲名または歌手名">
      <details class="jb-narrow">
        <summary>歌手名で絞り込む（任意）</summary>
        <input class="field" data-f="artist" placeholder="歌手名" autocomplete="off" enterkeyhint="search" maxlength="80" aria-label="歌手名で絞り込む">
      </details>
    </div>
    <button class="jb-link" data-act="manual-toggle" type="button">見つからない曲は手入力で追加</button>
    <form class="jb-manual" hidden>
      <div class="jb-manual__fields">
        <input class="field" data-m="title" placeholder="曲名" autocomplete="off" maxlength="80">
        <input class="field" data-m="artist" placeholder="歌手名" autocomplete="off" maxlength="80">
      </div>
      <div class="jb-manual__foot"><span class="jb-manual__st" data-r="mst"></span><button class="btn btn--sm jb-claim" type="submit" disabled>登録</button></div>
    </form>
    <div class="jb-results" data-r="results" aria-live="polite"></div>
    <p class="jb-credit">楽曲データ <a href="https://musicbrainz.org/" target="_blank" rel="noopener">MusicBrainz</a></p>`;
  const $ = (s) => host.querySelector(s);
  const title = $('[data-f="title"]'), artist = $('[data-f="artist"]');
  const results = $('[data-r="results"]');
  const manual = $('.jb-manual');
  const mTitle = $('[data-m="title"]'), mArtist = $('[data-m="artist"]');
  const mBtn = manual.querySelector('button[type="submit"]');
  watchCovers(host);

  let rows = [];            // 候補の全件（表示は shown 件まで）
  let shown = 10;
  let phase = 'idle';       // idle | loading | items | empty | error
  let shownKey = '', inflight = false, lastStart = 0, timer = null, dead = false;
  const key = () => `${title.value.trim()}\u0000${artist.value.trim()}`;
  const S = () => store.state;

  // ---- 表示 ----
  function renderIdle() {
    phase = 'idle'; rows = [];
    results.innerHTML = `
      <div class="jb-hint">
        <p>曲名か歌手名を入れると探します。登録の前に、<b>ほかの人と被っていないか</b>も分かります。</p>
        <div class="jb-hint__chips">${EXAMPLES.map((t) => `<button class="chip" type="button" data-example="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </div>`;
  }
  function renderSkeleton() { phase = 'loading'; results.classList.remove('is-stale'); results.innerHTML = `<p class="jb-searching">曲を検索しています…</p><div class="jb-list" aria-busy="true">${sk}</div>`; }
  function renderMessage(html) { results.classList.remove('is-stale'); results.innerHTML = `<div class="jb-msg">${html}</div>`; }

  const rowHtml = (r, i) => {
      const st = statusOf(S().room, S().me, r);
      return `
      <article class="jb-row is-${st.kind}" data-i="${i}" data-sig="${st.sig}">
        ${coverHtml(r, 250)}
        <div class="jb-row__body">
          <div class="jb-row__title ellipsis">${esc(r.title)}</div>
          <div class="jb-row__artist ellipsis">${esc(r.artist)}</div>
          <div class="jb-row__meta ellipsis">${esc(meta(r))}</div>
        </div>
        <div class="jb-row__act">${actionHtml(st)}</div>
        <div class="jb-row__st">${statusHtml(st)}</div>
      </article>`;
  };
  const moreHtml = () => (rows.length > shown ? `<button class="btn btn--sm jb-more" type="button" data-act="more">候補をもっと表示（残り ${rows.length - shown} 件）</button>` : '');

  function renderItems(items) {
    phase = 'items'; rows = items; shown = 10; results.classList.remove('is-stale');
    results.innerHTML = `<div class="jb-list">${items.slice(0, shown).map(rowHtml).join('')}</div><div class="jb-morebox">${moreHtml()}</div>`;
    const g = gsap();
    if (g && !calm()) g.from(results.querySelectorAll('.jb-row'), { opacity: 0, y: 10, duration: 0.4, stagger: 0.035, ease: 'power3.out', clearProps: 'opacity,transform' });
  }
  function showMore() {
    const from = shown;
    shown = Math.min(rows.length, shown + 10);
    results.querySelector('.jb-list').insertAdjacentHTML('beforeend', rows.slice(from, shown).map((r, k) => rowHtml(r, from + k)).join(''));
    results.querySelector('.jb-morebox').innerHTML = moreHtml();
    const g = gsap();
    if (g && !calm()) g.from([...results.querySelectorAll('.jb-row')].slice(from), { opacity: 0, y: 10, duration: 0.35, stagger: 0.03, ease: 'power3.out', clearProps: 'opacity,transform' });
  }

  /** SSE のたびに：結果の行の被り表示だけ差分で直す */
  function refreshRows() {
    const { room, me } = S();
    if (phase === 'items') {
      results.querySelectorAll('.jb-row').forEach((row) => {
        const st = statusOf(room, me, rows[row.dataset.i]);
        if (row.dataset.sig === st.sig) return;
        row.dataset.sig = st.sig;
        row.className = `jb-row is-${st.kind}`;
        row.querySelector('.jb-row__act').innerHTML = actionHtml(st);
        row.querySelector('.jb-row__st').innerHTML = statusHtml(st);
      });
    }
    refreshManual();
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
      shownKey = '';
      phase = 'error';
      renderMessage(`<p class="jb-msg__t">曲を検索できませんでした。少し待ってもう一度検索するか、手入力で追加できます。</p><div class="jb-msg__btns"><button class="btn btn--sm" type="button" data-act="retry">もう一度検索</button><button class="btn btn--sm btn--ghost" type="button" data-act="manual-open">手入力で追加</button></div>`);
      return;
    }
    // 同じ曲・同じ歌手の重複はまとめる（ジャケットがあるものを優先）
    const uniq = [];
    for (const r of [...(res.items || [])].sort((x, y) => (y.releaseId ? 1 : 0) - (x.releaseId ? 1 : 0))) if (!uniq.some((u) => sel.sameSong(u, r))) uniq.push(r);
    const items = (res.items || []).filter((r) => uniq.includes(r));
    if (!items.length) {
      phase = 'empty';
      renderMessage(`<p class="jb-msg__t">候補が見つかりませんでした。別の表記で検索するか、手入力で追加できます。</p><div class="jb-msg__btns"><button class="btn btn--sm" type="button" data-act="manual-open">手入力で追加</button></div>`);
      return;
    }
    renderItems(items);
  }

  // ---- 登録 ----
  async function claim(song, rowEl) {
    const { room, me } = S();
    const rect = (rowEl || manual).getBoundingClientRect();
    band.expect(song, rect);
    try {
      const { entry } = await api.claim(room.code, me.id, song);
      toast(`「${entry.title}」を ${sel.chLabel(me)} に貼りました`);
      ctx.store.emit('pulse', { kind: 'claimed', strength: 0.8 });
      return true;
    } catch (e) {
      band.cancelExpect();
      const b = e.body || {};
      if (e.status === 409 && b.error === 'taken') {
        const by = b.by || sel.member(S().room, b.entry?.memberId);
        toast(`混線！ ${by ? `${sel.chLabel(by)} ${by.name}` : 'ほかの人'} が先に登録しました`, 3200);
        ctx.store.emit('pulse', { kind: 'taken', strength: 1 });
        if (rowEl) markTaken(rowEl, by);
        shake(rowEl || manual);
      } else if (e.status === 409 && b.error === 'already_mine') {
        toast('もう登録済みです');
      } else if (e.status === 409 && b.error === 'limit') {
        toast(`十八番は最大 ${b.max || S().meta.maxJuhachiban} 曲までです。どれかを外してから貼ってください`, 3600);
        band.full();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else toast('登録できませんでした。もう一度どうぞ');
      return false;
    }
  }

  function markTaken(row, by) {
    if (!by) return;
    const st = { kind: 'taken', by, sig: `taken${by.id}` };
    row.dataset.sig = st.sig; row.className = 'jb-row is-taken';
    row.querySelector('.jb-row__act').innerHTML = actionHtml(st);
    row.querySelector('.jb-row__st').innerHTML = statusHtml(st);
  }
  function shake(el) {
    const g = gsap();
    if (!g || calm()) return;
    g.fromTo(el, { x: 0 }, { keyframes: [{ x: -10, duration: 0.06 }, { x: 10, duration: 0.07 }, { x: -7, duration: 0.07 }, { x: 5, duration: 0.07 }, { x: 0, duration: 0.1 }], ease: 'power2.out' });
  }

  // ---- 手入力 ----
  const manualSong = () => ({ mbid: null, title: mTitle.value.trim(), artist: mArtist.value.trim(), artistMbid: null, releaseId: null, lengthMs: null, year: null, tags: [] });
  function refreshManual() {
    if (manual.hidden) return;
    const s = manualSong();
    const ready = s.title && s.artist;
    const st = ready ? statusOf(S().room, S().me, s) : { kind: 'free' };
    $('[data-r="mst"]').innerHTML = ready ? statusHtml(st) : '<span class="jb-st">曲名と歌手名の両方を入れてください</span>';
    mBtn.disabled = !ready || st.kind === 'taken' || st.kind === 'mine';
  }
  function openManual(open = !manual.hidden ? false : true) {
    manual.hidden = !open;
    if (open) {
      if (!mTitle.value) mTitle.value = title.value; if (!mArtist.value) mArtist.value = artist.value;
      refreshManual();
      const g = gsap();
      if (g && !calm()) g.from(manual, { opacity: 0, y: -8, duration: 0.35, ease: 'power3.out', clearProps: 'all' });
      (mTitle.value ? mArtist : mTitle).focus();
    }
  }

  // ---- イベント ----
  title.addEventListener('input', onInput);
  artist.addEventListener('input', onInput);
  for (const f of [title, artist]) f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); go(); } });
  mTitle.addEventListener('input', refreshManual);
  mArtist.addEventListener('input', refreshManual);
  manual.addEventListener('submit', async (e) => {
    e.preventDefault();
    mBtn.disabled = true;
    const ok = await claim(manualSong(), null);
    if (ok) { mTitle.value = ''; mArtist.value = ''; }
    refreshManual();
  });
  host.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act],[data-example]');
    if (!t) return;
    if (t.dataset.example) { title.value = t.dataset.example; artist.value = ''; title.focus(); clearTimeout(timer); go(); return; }
    const act = t.dataset.act;
    if (act === 'manual-toggle') openManual();
    else if (act === 'manual-open') openManual(true);
    else if (act === 'more') showMore();
    else if (act === 'retry') { shownKey = ''; go(); }
    else if (act === 'claim') {
      const row = t.closest('.jb-row');
      t.disabled = true;
      const ok = await claim(songOf(rows[row.dataset.i]), row);
      if (ok) { row.dataset.sig = 'mine'; row.className = 'jb-row is-mine'; row.querySelector('.jb-row__act').innerHTML = actionHtml({ kind: 'mine' }); row.querySelector('.jb-row__st').innerHTML = statusHtml({ kind: 'mine' }); }
      else if (row.className.includes('is-free') || row.className.includes('is-near')) t.disabled = false;
    }
  });

  renderIdle();
  return { update: refreshRows, destroy() { dead = true; clearTimeout(timer); } };
}
