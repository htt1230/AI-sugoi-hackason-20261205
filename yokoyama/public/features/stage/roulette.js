// 次の人ルーレット（シート）。メンバーのアイコンが並び、選ばれている印が順に移って減速し、1人に止まる。
// 止まった人の十八番から1曲を提案 →「この曲で始める」（enqueue → singing）／「別の曲」。盤の絵は描かない。
import { esc, avatar, openSheet, levelBadge } from '/js/util.js';
import { members, juhachibanOf } from '/js/selectors.js';
import { thumb } from './add.js';

const songOf = (x) => ({ mbid: x.mbid ?? null, title: x.title, artist: x.artist, artistMbid: x.artistMbid ?? null,
  releaseId: x.releaseId ?? null, lengthMs: x.lengthMs ?? null, year: x.year ?? null, tags: x.tags || [] });

export function openRoulette(ctx) {
  const room0 = ctx.store.state.room;
  const people = members(room0);
  if (!people.length) return null;
  const sheet = openSheet({
    title: '次の人を決める',
    html: `
      <div class="rl">
        <p class="footnote rl-lead">止まった人の十八番から1曲えらびます</p>
        <div class="rl-people">${people.map((m) => `
          <div class="rl-p" data-id="${esc(m.id)}"><span class="rl-ring">${avatar(m, 'lg')}</span><span class="rl-name ellipsis">${esc(m.name)}</span></div>`).join('')}
        </div>
        <div class="rl-result" aria-live="polite"></div>
      </div>`,
    onClose: () => { closed = true; clearTimeout(timer); },
  });
  const root = sheet.el.querySelector('.rl');
  const tiles = [...root.querySelectorAll('.rl-p')];
  const resEl = root.querySelector('.rl-result');
  let closed = false, timer = 0, winner = null, pick = null, spinning = false;

  function light(i) { tiles.forEach((t, k) => t.classList.toggle('is-on', k === i)); }

  function spin() {
    if (spinning) return;
    spinning = true;
    root.classList.add('is-spinning');
    root.classList.remove('is-done');
    resEl.innerHTML = '<p class="footnote rl-wait">えらんでいます…</p>';
    const n = tiles.length;
    const w = Math.floor(Math.random() * n);
    const start = tiles.findIndex((t) => t.classList.contains('is-on'));
    const from = start < 0 ? 0 : start;
    const total = n * (n < 3 ? 4 : 2) + ((w - from + n) % n);
    let i = 0;
    const step = () => {
      if (closed) return;
      light((from + i) % n);
      if (i >= total) { spinning = false; done(people[w]); return; }
      const t = i / total;
      i++;
      timer = setTimeout(step, 55 + 330 * t * t * t);   // だんだん遅く
    };
    step();
  }

  function done(m) {
    winner = m;
    root.classList.remove('is-spinning');
    root.classList.add('is-done');
    try { navigator.vibrate?.(8); } catch {}
    pick = null;
    suggest();
  }

  function suggest() {
    const list = juhachibanOf(ctx.store.state.room, winner.id);
    if (!list.length) {
      resEl.innerHTML = `
        <div class="card rl-none"><p class="headline">${esc(winner.name)}さん</p>
          <p class="subhead">まだ十八番がありません。「曲を入れる」から好きな曲を選んでもらいましょう。</p></div>
        <button class="btn btn--block rl-again" type="button">もう一度まわす</button>`;
      return;
    }
    const pool = list.length > 1 && pick ? list.filter((j) => j.id !== pick.id) : list;
    pick = pool[Math.floor(Math.random() * pool.length)];
    resEl.innerHTML = `
      <h3 class="section-header rl-h">${esc(winner.name)}さんの十八番から</h3>
      <div class="list"><div class="list-row rl-song">
        ${thumb(pick, 'ad-thumb ad-thumb--lg')}
        <div class="grow"><div class="rl-t ellipsis">${esc(pick.title)}</div><div class="rl-a ellipsis">${esc(pick.artist)} ${levelBadge(pick.level)}</div></div>
      </div></div>
      <button class="btn btn--primary btn--block rl-go" type="button">この曲で始める</button>
      <div class="rl-sub">
        <button class="btn btn--ghost rl-other" type="button"${list.length < 2 ? ' disabled' : ''}>別の曲</button>
        <button class="btn btn--ghost rl-again" type="button">もう一度まわす</button>
      </div>`;
    gsapIn(resEl);
  }

  function gsapIn(el) {
    const g = window.gsap;
    if (g) g.from(el.children, { autoAlpha: 0, y: 8, duration: 0.28, ease: 'power2.out', stagger: 0.04 });
  }

  resEl.addEventListener('click', async (e) => {
    if (e.target.closest('.rl-again')) { spin(); return; }
    if (e.target.closest('.rl-other')) { suggest(); return; }
    const go = e.target.closest('.rl-go');
    if (!go || !winner || !pick) return;
    const st = ctx.store.state;
    go.disabled = true;
    try {
      const { performance } = await ctx.api.enqueue(st.room.code, winner.id, songOf(pick));
      await ctx.api.setState(st.room.code, st.me.id, performance.id, 'singing');
      ctx.store.emit('pulse', { kind: 'start', strength: 1.2 });
      sheet.close();
    } catch {
      go.disabled = false;
      ctx.toast('始められませんでした。もう一度どうぞ');
    }
  });

  setTimeout(spin, 380);   // シートが上がりきってから回す
  return sheet;
}
