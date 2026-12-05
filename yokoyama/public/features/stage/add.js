// 曲を順番に入れる：自分の十八番からワンタップ／MusicBrainz の簡易検索（500ms 待ってから、連打しない）。
import { esc } from '/js/util.js';
import { juhachibanOf } from '/js/selectors.js';

const songOf = (x) => ({ mbid: x.mbid ?? null, title: x.title, artist: x.artist, artistMbid: x.artistMbid ?? null,
  releaseId: x.releaseId ?? null, lengthMs: x.lengthMs ?? null, year: x.year ?? null, tags: x.tags || [] });

export function createAdd(host, ctx) {
  host.innerHTML = `
    <div class="ad">
      <div class="ad-head"><span class="label-ja">曲を入れる</span><span class="label-ja ad-hint">十八番はワンタップ</span></div>
      <div class="ad-mine"></div>
      <label class="ad-search">
        <span class="sr-only">ほかの曲を探す</span>
        <input class="field" type="search" placeholder="ほかの曲を探す（曲名・歌手）" autocomplete="off" />
      </label>
      <div class="ad-results" aria-live="polite"></div>
    </div>`;
  const mineEl = host.querySelector('.ad-mine');
  const input = host.querySelector('input');
  const resEl = host.querySelector('.ad-results');
  let items = [], sig = '', timer = 0, inflight = false, wanted = '', lastQ = '';

  async function enqueue(song, btn) {
    const st = ctx.store.state;
    btn && (btn.disabled = true);
    try {
      await ctx.api.enqueue(st.room.code, st.me.id, songOf(song));
      ctx.toast(`「${song.title}」を順番に入れました`);
      ctx.store.emit('pulse', { kind: 'claimed', strength: 0.6 });
    } catch { ctx.toast('順番に入れられませんでした'); }
    btn && (btn.disabled = false);
  }

  mineEl.addEventListener('click', (e) => {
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
    resEl.innerHTML = '<p class="ad-msg label-ja">検索中…</p>';
    try {
      const r = await ctx.api.search(q);
      items = (r.items || []).slice(0, 6);
      resEl.innerHTML = items.length ? items.map((s, i) => `
        <div class="ad-row">
          <div class="grow"><div class="ad-t ellipsis">${esc(s.title)}</div><div class="ad-a ellipsis">${esc(s.artist)}${s.year ? ` · <span class="num">${s.year}</span>` : ''}</div></div>
          <button class="btn btn--sm" type="button" data-r="${i}">入れる</button>
        </div>`).join('') : '<p class="ad-msg">見つかりませんでした</p>';
    } catch { resEl.innerHTML = '<p class="ad-msg">検索できませんでした。少し待ってからもう一度</p>'; }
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
      const s = mine.map((j) => j.id).join(',');
      if (s === sig) return;
      sig = s;
      mineEl.innerHTML = mine.length ? mine.map((j) => `
        <button class="ad-tape" type="button" data-j="${esc(j.id)}">
          <span class="ad-tape__plus" aria-hidden="true">+</span>
          <span class="grow"><span class="ad-t ellipsis">${esc(j.title)}</span><span class="ad-a ellipsis">${esc(j.artist)}</span></span>
        </button>`).join('')
        : `<button class="ad-empty" type="button" data-go="juhachiban">十八番がまだありません。登録すると、ここからワンタップで入れられます</button>`;
      mineEl.querySelector('[data-go]')?.addEventListener('click', () => ctx.navigate('juhachiban'));
    },
    destroy() { clearTimeout(timer); host.innerHTML = ''; },
  };
}
