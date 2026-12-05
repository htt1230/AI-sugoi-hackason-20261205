// 最初の画面の「卓」：チャンネルストリップを並べ、頭にマスキングテープ（名前）を貼る。
// 起動時はモーターフェーダーの自己診断（全部上がって戻る）。メーターは常に少し振れる。
import { esc, gsap } from '../../js/util.js';

const TRACK = 88;                  // フェーダーの溝の長さ(px)
const tilt = (i) => [-2.4, 1.6, -0.8, 2.2, -1.8, 0.9, -2.8, 1.2][i % 8];

export function deskHtml({ title, strips }) {
  return `
    <div class="rm-desk" role="img" aria-label="${esc(title)}">
      <div class="rm-desk__head"><span class="rm-desk__title">${esc(title)}</span><span class="label rm-desk__n num">${strips.length}CH</span></div>
      <div class="rm-strips" style="--n:${strips.length}">
        ${strips.map((s, i) => `
          <div class="rm-strip${s.me ? ' is-me' : ''}${s.name || s.me ? '' : ' is-empty'}" data-i="${i}">
            <div class="rm-tape${s.name ? '' : ' is-blank'}" style="--tilt:${tilt(i)}deg"><span>${esc(s.name || '')}</span></div>
            <div class="rm-knob"><i></i></div>
            <div class="rm-fader">
              <div class="rm-scale"></div>
              <div class="rm-track"></div>
              <div class="rm-meter"><i></i></div>
              <div class="rm-cap"></div>
            </div>
            <div class="ch${s.me ? ' ch--me' : ''}">CH${String(i + 1).padStart(2, '0')}</div>
          </div>`).join('')}
      </div>
    </div>`;
}

/** 卓を動かす。返り値 { setMe(name), bump(), exit() → Promise, stop() } */
export function runDesk(root, strips) {
  const G = gsap();
  const els = [...root.querySelectorAll('.rm-strip')];
  const caps = els.map((e) => e.querySelector('.rm-cap'));
  const meters = els.map((e) => e.querySelector('.rm-meter i'));
  const knobs = els.map((e) => e.querySelector('.rm-knob i'));
  const meI = strips.findIndex((s) => s.me);
  const rest = strips.map((s, i) => (s.name ? 0.58 + ((i * 37) % 17) / 100 : s.me ? 0.06 : 0)); // 0..1（1 = いちばん上）
  const capY = (v) => (1 - v) * TRACK;
  const level = strips.map(() => 0);
  let meBump = 0, raf = 0, alive = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  knobs.forEach((k, i) => k.style.setProperty('--r', `${-120 + ((i * 53) % 150)}deg`));

  let boot = null;
  if (G && !reduce) {
    const tl = (boot = G.timeline({ defaults: { ease: 'power3.out' } }));
    tl.from(root.querySelectorAll('.rm-track, .rm-scale'), { scaleY: 0, transformOrigin: '50% 100%', duration: 0.5, stagger: 0.04 }, 0)
      .from(root.querySelectorAll('.rm-strip .ch'), { autoAlpha: 0, y: 6, duration: 0.3, stagger: 0.04 }, 0.15)
      .fromTo(caps, { y: capY(0) }, { y: capY(1), duration: 0.42, ease: 'power2.inOut', stagger: 0.05 }, 0.25)   // 自己診断：全部上へ
      .to(caps, { y: (i) => capY(rest[i]), duration: 0.6, ease: 'power3.inOut', stagger: 0.05 }, '>-0.1')        // それぞれの位置へ
      .from(root.querySelectorAll('.rm-tape:not(.is-blank)'), { y: -16, rotation: -12, autoAlpha: 0, duration: 0.45, ease: 'back.out(2)', stagger: 0.08 }, 0.7);
  } else caps.forEach((c, i) => (c.style.transform = `translateY(${capY(rest[i])}px)`));

  // メーター：名前のあるチャンネルは話し声くらいでゆれる。自分のは入力に反応
  let lastT = 0;
  function tick(ts) {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    if (ts - lastT < 50) return;              // 20fps で十分
    lastT = ts;
    const t = ts / 1000;
    meBump *= 0.86;
    strips.forEach((s, i) => {
      let target = 0;
      if (s.name) target = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * (1.3 + i * 0.37) + i)) * (0.6 + 0.4 * Math.sin(t * 5.1 + i * 2.3));
      if (i === meI) target = Math.max(target, meBump);
      level[i] += (target - level[i]) * (target > level[i] ? 0.6 : 0.2);
      meters[i].style.transform = `scaleY(${level[i].toFixed(3)})`;
    });
  }
  if (!reduce) raf = requestAnimationFrame(tick);

  const meStrip = els[meI];
  const meTape = meStrip?.querySelector('.rm-tape');
  let had = false;
  return {
    setMe(name) {
      if (!meTape) return;
      meTape.querySelector('span').textContent = name;
      const has = !!name;
      if (has !== had) {
        if (has && boot?.isActive()) boot.progress(1);   // 入力が始まったら起動の演出は飛ばす
        meTape.classList.toggle('is-blank', !has);
        if (G && !reduce) {
          if (has) G.fromTo(meTape, { y: -14, rotation: -10, scale: 1.08 }, { y: 0, rotation: 0, scale: 1, duration: 0.5, ease: 'back.out(2.2)' });
          G.to(caps[meI], { y: capY(has ? 0.74 : 0.06), duration: 0.7, ease: has ? 'back.out(1.6)' : 'power3.inOut' });
        } else caps[meI].style.transform = `translateY(${capY(has ? 0.74 : 0.06)}px)`;
        had = has;
      }
    },
    bump() { meBump = Math.min(1, meBump + 0.55); },
    shake() { if (G && meTape) G.fromTo(meTape, { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' }); },
    /** 入る直前：全チャンネルのフェーダーを上げる */
    exit() {
      if (!G || reduce) return Promise.resolve();
      return new Promise((res) => G.to(caps, { y: capY(0.92), duration: 0.38, ease: 'power2.out', stagger: 0.035, onComplete: res }));
    },
    stop() { alive = false; cancelAnimationFrame(raf); if (G) G.killTweensOf([...caps, meTape].filter(Boolean)); },
  };
}
