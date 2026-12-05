// 部屋の計器：メンバー数・十八番の数・混線（被り）。針は半円の目盛り上で振れ、常にわずかに揺れている
import { gsap } from '/js/util.js';

const DEFS = [
  { k: 'members', label: 'メンバー' },
  { k: 'songs', label: '十八番' },
  { k: 'clash', label: '混線なし' },
];
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function ticks() {
  let d = '';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - (i * Math.PI) / 10, c = Math.cos(a), s = Math.sin(a), long = i % 5 === 0;
    const r1 = 41, r2 = long ? 33 : 36.5;
    d += `M${(50 + r1 * c).toFixed(2)} ${(50 - r1 * s).toFixed(2)}L${(50 + r2 * c).toFixed(2)} ${(50 - r2 * s).toFixed(2)}`;
  }
  return d;
}

export function mountGauges(host) {
  host.innerHTML = DEFS.map((d) => `
    <div class="bd-g bd-g--${d.k}">
      <svg viewBox="0 0 100 56" aria-hidden="true">
        <path class="bd-g__arc" d="M9 50A41 41 0 0 1 91 50"/>
        <path class="bd-g__ticks" d="${ticks()}"/>
        <g class="bd-g__sway"><line class="bd-g__needle" x1="50" y1="50" x2="50" y2="20"/></g>
        <circle class="bd-g__hub" cx="50" cy="50" r="3"/>
      </svg>
      <div class="bd-g__num num" data-v="0">0</div>
      <div class="bd-g__label">${d.label}</div>
    </div>`).join('');
  const cells = Object.fromEntries(DEFS.map((d) => [d.k, host.querySelector(`.bd-g--${d.k}`)]));
  const g = gsap();
  const state = {};

  if (g && !calm()) {
    for (const c of Object.values(cells)) {
      g.set(c.querySelector('.bd-g__needle'), { rotation: -90, svgOrigin: '50 50' });
      g.fromTo(c.querySelector('.bd-g__sway'), { rotation: -0.7, svgOrigin: '50 50' }, { rotation: 0.7, svgOrigin: '50 50', duration: 1.6 + Math.random() * 1.2, ease: 'sine.inOut', repeat: -1, yoyo: true });
    }
  }

  function set(k, value, frac) {
    const c = cells[k], numEl = c.querySelector('.bd-g__num');
    const needle = c.querySelector('.bd-g__needle');
    const angle = -90 + Math.max(0, Math.min(1, frac)) * 180;
    if (state[k] === value) return;
    const from = state[k] ?? 0;
    state[k] = value;
    if (!g || calm()) { numEl.textContent = value; needle.setAttribute('transform', `rotate(${angle} 50 50)`); return; }
    const o = { v: from };
    g.to(o, { v: value, duration: 0.9, ease: 'power2.out', onUpdate: () => { numEl.textContent = Math.round(o.v); } });
    g.to(needle, { rotation: angle, svgOrigin: '50 50', duration: 1.2, delay: 0.1, ease: k === 'clash' ? 'bounce.out' : 'elastic.out(1, 0.55)' });
    if (from !== 0) g.fromTo(numEl, { y: -4 }, { y: 0, duration: 0.4, ease: 'power3.out' });
  }

  return {
    update({ members, songs, cap }) {
      set('members', members, members / Math.max(6, members));
      set('songs', songs, songs / Math.max(1, cap));
      set('clash', 0, 0);
    },
  };
}
