// 曲を入れる：自分の推し曲からワンタップ（.list の行の「＋」）／MusicBrainz の簡易検索（500ms 待ってから、連打しない）。
import { esc, icon, levelBadge } from '/js/util.js';
import { juhachibanOf } from '/js/selectors.js';
import { coverUrl } from '/js/api.js';
import { enqueueSong } from '/js/queue.js';

const songOf = (x) => ({ mbid: x.mbid ?? null, title: x.title, artist: x.artist, artistMbid: x.artistMbid ?? null,
  releaseId: x.releaseId ?? null, lengthMs: x.lengthMs ?? null, year: x.year ?? null, tags: x.tags || [] });

/** 曲名から --av-1..8 のどれかを選ぶ（ジャケットの無い曲の面に薄く色を付ける） */
export function tintOf(key) {
  let h = 0;
  for (const c of String(key || '')) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `var(--av-${(h % 8) + 1})`;
}

/** 小さなジャケット（無ければ曲ごとの淡い色の面にレコードのアイコン） */
export function thumb(song, cls = 'ad-thumb') {
  const url = coverUrl(song.releaseId, 250);
  return `<span class="${cls}" style="--tint: ${tintOf(song.title)}">${icon('disc-3', '', 20)}${url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
}

const row = (attr, song, sub) => `
  <button class="list-row ad-row" type="button" ${attr} style="--sep-inset: 68px">
    ${thumb(song)}
    <span class="grow"><span class="ad-t ellipsis">${esc(song.title)}</span><span class="ad-a ellipsis">${sub}</span></span>
    <span class="ad-plus" aria-hidden="true">${icon('plus', '', 20)}</span>
  </button>`;

export function createAdd(host, ctx) {
  host.innerHTML = `
    <h2 class="section-header">曲を入れる</h2>
    <div class="ad-mine"></div>
    <label class="ad-search">
      <span class="sr-only">ほかの曲を探す</span>
      <input class="field field--search" type="search" placeholder="ほかの曲を探す（曲名・歌手）" autocomplete="off" enterkeyhint="search" />
    </label>
    <div class="ad-results" aria-live="polite"></div>`;
  const mineEl = host.querySelector('.ad-mine');
  const input = host.querySelector('input');
  const resEl = host.querySelector('.ad-results');
  let items = [], sig = '', timer = 0, inflight = false, wanted = '', lastQ = '';

  async function enqueue(song, btn) {
    const st = ctx.store.state;
    btn && (btn.disabled = true);
    try {
      // 他の人の方がよく歌う曲なら「○○さんのおはこです。それでも入れますか？」と確かめる（js/queue.js）
      const perf = await enqueueSong(songOf(song), st.me.id);
      if (perf) {
        ctx.toast(`「${song.title}」を順番に入れました`);
        ctx.store.emit('pulse', { kind: 'claimed', strength: 0.6 });
      }
    } catch { ctx.toast('順番に入れられませんでした'); }
    btn && (btn.disabled = false);
  }

  mineEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-go]')) { ctx.navigate('juhachiban'); return; }
    const b = e.target.closest('[data-j]');
    if (!b) return;
    const j = ctx.store.state.room.juhachiban.find((x) => x.id === b.dataset.j);
    if (j) enqueue(j, b);
  });
  resEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]');
    if (b) enqueue(items[Number(b.dataset.r)], b);
  });

  async function run() {
    if (inflight) return;                 // 送っている間は待つ（終わったら最新の入力でもう一度）
    const q = wanted;
    if (!q || q === lastQ) return;
    inflight = true; lastQ = q;
    resEl.innerHTML = '<p class="ad-msg footnote">検索中…</p>';
    try {
      const r = await ctx.api.search(q);
      items = (r.items || []).slice(0, 6);
      resEl.innerHTML = items.length
        ? `<div class="list">${items.map((s, i) => row(`data-r="${i}"`, s, `${esc(s.artist)}${s.year ? ` · <span class="num">${s.year}</span>` : ''}`)).join('')}</div>`
        : '<p class="ad-msg footnote">見つかりませんでした</p>';
    } catch { resEl.innerHTML = '<p class="ad-msg footnote">検索できませんでした。少し待ってからもう一度</p>'; }
    inflight = false;
    if (wanted !== lastQ) run();
  }
  input.addEventListener('input', () => {
    wanted = input.value.trim();
    clearTimeout(timer);
    if (!wanted) { resEl.innerHTML = ''; lastQ = ''; return; }
    timer = setTimeout(run, 500);
  });

  return {
    update(state) {
      const mine = juhachibanOf(state.room, state.me.id);
      const s = mine.map((j) => `${j.id}:${j.level}`).join(',');
      if (s === sig) return;
      sig = s;
      mineEl.innerHTML = mine.length
        ? `<div class="list">${mine.map((j) => row(`data-j="${esc(j.id)}"`, j, `${esc(j.artist)} ${levelBadge(j.level)}`)).join('')}</div>`
        : `<div class="list"><button class="list-row" type="button" data-go="juhachiban">
             <span class="grow footnote">推し曲がまだありません。登録すると、ここからワンタップで入れられます</span>
             <span class="list-row__chev" aria-hidden="true">›</span></button></div>`;
    },
    destroy() { clearTimeout(timer); host.innerHTML = ''; },
  };
}
