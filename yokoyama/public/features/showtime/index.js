// 結果発表（overlay）。歌っていた曲が done になった瞬間（前回の state と比べて検出）に、全員の画面へ結果のカードを出す。
// 自分の操作でも、ポーリングで届いた他人の操作でも同じ。同じ曲は2回出さない。入室直後に既に done の曲では出さない。
// 約5秒で自動で閉じる・タップで閉じる・Esc で閉じる。
import { esc, gsap, icon, avatar } from '/js/util.js';
import { member, scoreOf, standings } from '/js/selectors.js';
import { coverUrl } from '/js/api.js';

const SHOW_MS = 5200;
const HOT = 80;
const cheerTotal = (perf) => Object.values(perf.cheers || {}).reduce((a, b) => a + b, 0);

function cardHtml(room, perf) {
  const m = member(room, perf.memberId);
  const s = scoreOf(perf);
  const clap = cheerTotal(perf);
  const table = standings(room).filter((x) => x.avg != null);
  const rank = table.findIndex((x) => x.member.id === perf.memberId);
  const url = coverUrl(perf.song.releaseId, 250);
  const top = table.slice(0, 3);
  return `
    <div class="sh-card" role="dialog" aria-modal="true" aria-label="結果発表">
      <p class="sh-kicker footnote">結果発表</p>
      <div class="sh-song">
        <span class="sh-cover">${icon('music')}${url ? `<img src="${esc(url)}" alt="" onerror="this.remove()">` : ''}</span>
        <div class="sh-song__text">
          <div class="sh-title ellipsis">${esc(perf.song.title)}</div>
          <div class="sh-who">${avatar(m, 'sm')}<span class="ellipsis">${esc(m?.name || '?')}さん</span></div>
        </div>
      </div>
      <div class="sh-score">
        ${s.avg != null
          ? `<span class="sh-num num" data-to="${s.avg}">0.0</span><span class="sh-unit">点</span>`
          : '<span class="sh-none">採点なし</span>'}
      </div>
      <div class="sh-stats footnote">
        <span>${icon('people')}<span class="num">${s.count}</span>人が採点</span>
        <span>${icon('hands')}拍手 <span class="num">${clap}</span></span>
      </div>
      ${s.tags.length ? `<div class="sh-tags">${s.tags.slice(0, 3).map((t) => `<span class="chip sh-chip">${esc(t.tag)}<span class="num sh-chip__n">${t.n}</span></span>`).join('')}</div>` : ''}
      ${rank >= 0 ? `
        <div class="sh-rank">
          <p class="sh-rank__head footnote">今夜の順位 ・ <b class="num">${rank + 1}位</b> / ${table.length}人</p>
          <div class="sh-rank__list">${top.map((x, i) => `
            <div class="sh-rank__row${x.member.id === perf.memberId ? ' is-me' : ''}">
              <span class="sh-rank__i num">${i + 1}</span>${avatar(x.member, 'sm')}
              <span class="grow ellipsis">${esc(x.member.name)}</span><span class="num sh-rank__v">${x.avg.toFixed(1)}</span>
            </div>`).join('')}
          </div>
        </div>` : ''}
      <div class="sh-timer" aria-hidden="true"><span></span></div>
      <p class="sh-hint caption">タップで閉じる</p>
    </div>`;
}

export default {
  ambient: true, overlay: true, css: true,
  mount(el, ctx) {
    let prev = null;          // { code, states: Map(id → state) }
    const shown = new Set();
    const waiting = [];
    let open = null;          // { close() }

    function show(room, perf) {
      shown.add(perf.id);
      if (open) { waiting.push([room, perf]); return; }
      el.innerHTML = `<div class="sh-dim"></div>${cardHtml(room, perf)}`;
      el.classList.add('is-open');
      const card = el.querySelector('.sh-card');
      const dim = el.querySelector('.sh-dim');
      const num = el.querySelector('.sh-num');
      const g = gsap();
      let timer = 0, closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        document.removeEventListener('keydown', onKey);
        const done = () => {
          el.innerHTML = ''; el.classList.remove('is-open'); open = null;
          const nx = waiting.shift();
          if (nx) show(...nx);
        };
        if (g) { g.to(card, { autoAlpha: 0, scale: 0.97, duration: 0.2, ease: 'power2.in' }); g.to(dim, { autoAlpha: 0, duration: 0.22, onComplete: done }); }
        else done();
      };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      el.addEventListener('click', close, { once: true });
      open = { close };

      const to = Number(num?.dataset.to || 0);
      if (g) {
        g.fromTo(dim, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.24, ease: 'power2.out' });
        g.fromTo(card, { autoAlpha: 0, scale: 0.94 }, { autoAlpha: 1, scale: 1, duration: 0.32, ease: 'power3.out' });
        g.from(card.querySelectorAll('.sh-stats, .sh-tags, .sh-rank'), { autoAlpha: 0, y: 6, duration: 0.28, ease: 'power2.out', stagger: 0.06, delay: 0.8 });
        if (num) {
          const o = { v: 0 };
          g.to(o, { v: to, duration: 1.1, delay: 0.2, ease: 'power2.out', onUpdate: () => { num.textContent = o.v.toFixed(1); },
            onComplete: () => { num.textContent = to.toFixed(1); num.classList.toggle('is-hot', to >= HOT); g.fromTo(num, { scale: 1.06 }, { scale: 1, duration: 0.3, ease: 'power2.out' }); } });
        }
      } else if (num) { num.textContent = to.toFixed(1); num.classList.toggle('is-hot', to >= HOT); }
      const bar = card.querySelector('.sh-timer span');
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transitionDuration = `${SHOW_MS}ms`; bar.style.transform = 'scaleX(0)'; }));
      timer = setTimeout(close, SHOW_MS);
      ctx.store.emit('pulse', { kind: 'rated', strength: 1.2 });
    }

    function update(state) {
      const room = state.room;
      if (!room || !state.me) { prev = null; return; }
      const states = new Map(room.performances.map((p) => [p.id, p.state]));
      if (prev && prev.code === room.code) {
        for (const p of room.performances) {
          // ふつうは singing → done。1.5秒のポーリングの間に始まって終わった曲は queued → done に見えるので、それも拾う
          const was = prev.states.get(p.id);
          if (p.state === 'done' && (was === 'singing' || was === 'queued') && !shown.has(p.id)) show(room, p);
        }
      } else {
        for (const p of room.performances) if (p.state === 'done') shown.add(p.id);   // 入室時点の done は出さない
      }
      prev = { code: room.code, states };
    }

    return { update, unmount() { open?.close(); } };
  },
};
