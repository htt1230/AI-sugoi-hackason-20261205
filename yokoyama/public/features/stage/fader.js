// 聞き手のフェーダー（署名インタラクション）。縦フェーダー 0–100 を指でつまんで上げ下げし、離すと確定する。
// 描画は自前の RAF ループ（表示値は目標値を追いかけ、横の LED メーターは VU の弾道で揺れる）。
// 外からの更新（SSE）は setRated() で受けるが、操作中は表示を奪わない。

const NS = 'http://www.w3.org/2000/svg';
const TOP = 20, BOT = 300, TRAVEL = BOT - TOP;          // viewBox 0 0 132 320
const yOf = (v) => BOT - (v / 100) * TRAVEL;
const clamp = (v) => Math.max(0, Math.min(100, v));
const HOT = 80;                                          // ここから上は ON AIR の赤

function scaleSvg() {
  let s = '';
  for (let v = 0; v <= 100; v += 5) {
    const y = yOf(v), major = v % 10 === 0;
    s += `<line class="fd-tick${major ? ' is-major' : ''}" x1="${major ? 24 : 28}" x2="36" y1="${y}" y2="${y}"/>`;
    s += `<line class="fd-tick${major ? ' is-major' : ''}" x1="76" x2="${major ? 86 : 82}" y1="${y}" y2="${y}"/>`;
    if (major) s += `<text class="fd-num" x="20" y="${y + 3}" text-anchor="end">${v}</text>`;
  }
  // dB 風の刻み（75 = 0dB ＝「ふつうに上手い」の基準線）
  for (const [v, t] of [[100, '+10'], [75, '0'], [50, '-10'], [25, '-30'], [0, '-∞']]) {
    s += `<text class="fd-db" x="90" y="${yOf(v) + 3}">${t}</text>`;
  }
  s += `<line class="fd-unity" x1="22" x2="88" y1="${yOf(75)}" y2="${yOf(75)}"/>`;
  return s;
}

function ledSvg() {
  let s = '';
  for (let i = 0; i < 20; i++) {
    const y = BOT - (i + 1) * (TRAVEL / 20) + 2;
    s += `<rect class="fd-led${i >= HOT / 5 ? ' is-hot' : ''}" data-i="${i}" x="112" y="${y}" width="14" height="${TRAVEL / 20 - 4}" rx="1"/>`;
  }
  s += `<line class="fd-peak" x1="110" x2="128" y1="${BOT}" y2="${BOT}"/>`;
  return s;
}

const KNOB = `
  <g class="fd-knob">
    <rect class="fd-knob__shadow" x="31" y="-12" width="50" height="30" rx="4"/>
    <rect class="fd-knob__body" x="34" y="-15" width="44" height="30" rx="3"/>
    <rect class="fd-knob__sheen" x="35" y="-14" width="42" height="9" rx="2"/>
    <line class="fd-knob__grip" x1="38" x2="74" y1="-10" y2="-10"/>
    <line class="fd-knob__grip" x1="38" x2="74" y1="-6" y2="-6"/>
    <line class="fd-knob__grip" x1="38" x2="74" y1="6" y2="6"/>
    <line class="fd-knob__grip" x1="38" x2="74" y1="10" y2="10"/>
    <line class="fd-knob__line" x1="35" x2="77" y1="0" y2="0"/>
  </g>`;

/**
 * @param host 要素（中身を作る）
 * @param opts { value|null, onCommit(score), onMove(score) }
 */
export function createFader(host, { value = null, onCommit, onMove } = {}) {
  host.innerHTML = `
    <svg class="fd" viewBox="0 0 132 320" role="slider" tabindex="0" aria-label="採点フェーダー"
         aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value ?? 0}">
      <defs><linearGradient id="fdSheen" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" class="fd-stop-a"/><stop offset="1" class="fd-stop-b"/></linearGradient></defs>
      ${scaleSvg()}
      <rect class="fd-groove" x="52" y="${TOP - 6}" width="8" height="${TRAVEL + 12}" rx="4"/>
      <line class="fd-level" x1="56" x2="56" y1="${BOT}" y2="${BOT}"/>
      <g class="fd-ghosts"></g>
      ${ledSvg()}
      ${KNOB}
      <rect class="fd-hit" x="0" y="0" width="132" height="320" fill="transparent"/>
    </svg>`;
  const svg = host.querySelector('.fd');
  const knob = svg.querySelector('.fd-knob');
  const level = svg.querySelector('.fd-level');
  const peakEl = svg.querySelector('.fd-peak');
  const leds = [...svg.querySelectorAll('.fd-led')];
  const ghosts = svg.querySelector('.fd-ghosts');

  let target = value ?? 0;   // 指の位置（整数）
  let disp = target;         // 表示（追いかけ）
  let meter = 0, mvel = 0, peak = 0;
  let dragging = false, offset = 0, lastMajor = Math.floor(target / 10);
  let committed = value;     // 送信済みの値
  let raf = 0, t0 = performance.now(), lastLit = -1, lastNum = null;

  const valueAt = (clientY) => {
    const r = svg.getBoundingClientRect();
    return ((BOT - ((clientY - r.top) * 320) / r.height) / TRAVEL) * 100;
  };
  const setTarget = (v) => {
    v = Math.round(clamp(v));
    if (v === target) return;
    const major = Math.floor(v / 10);
    if (major !== lastMajor) { lastMajor = major; try { navigator.vibrate?.(4); } catch {} }
    target = v;
    svg.setAttribute('aria-valuenow', v);
    onMove?.(v);
  };

  svg.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    dragging = true;
    host.classList.add('is-grab');
    const v = valueAt(e.clientY);
    const onKnob = Math.abs(v - target) < 6;   // つまみを掴んだら相対、溝を押したらそこへ飛ぶ
    offset = onKnob ? v - target : 0;
    if (!onKnob) setTarget(v);
  });
  svg.addEventListener('pointermove', (e) => { if (dragging) setTarget(valueAt(e.clientY) - offset); });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    host.classList.remove('is-grab');
    onCommit?.(target);
  };
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);
  svg.addEventListener('keydown', (e) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (step) { e.preventDefault(); setTarget(target + step); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCommit?.(target); }
  });
  svg.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow') || e.key.startsWith('Page')) onCommit?.(target); });

  function frame(now) {
    const t = (now - t0) / 1000;
    disp += (target - disp) * (dragging ? 0.45 : 0.16);
    // VU の弾道：上がるのは速く、落ちるのはゆっくり＋小さな揺れ（常時の生命感）
    const wobble = disp > 1 ? Math.sin(t * 7.3) * 1.2 + Math.sin(t * 13.1) * 0.8 + (Math.random() - 0.5) * 2.2 : 0;
    const want = clamp(disp + wobble);
    mvel += (want - meter) * (want > meter ? 0.5 : 0.08);
    mvel *= 0.55;
    meter = clamp(meter + mvel);
    peak = Math.max(peak - 0.12, meter);

    const y = yOf(disp);
    knob.setAttribute('transform', `translate(0 ${y.toFixed(2)})`);
    level.setAttribute('y2', y.toFixed(2));
    peakEl.setAttribute('transform', `translate(0 ${(yOf(peak) - BOT).toFixed(2)})`);
    const lit = Math.round(meter / 5);
    if (lit !== lastLit) {
      lastLit = lit;
      for (let i = 0; i < leds.length; i++) leds[i].classList.toggle('is-on', i < lit);
    }
    const n = Math.round(disp);
    if (n !== lastNum) {
      lastNum = n;
      svg.classList.toggle('is-hot', n >= HOT);
      host.dispatchEvent(new CustomEvent('fader:display', { detail: n }));
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    get value() { return target; },
    get dragging() { return dragging; },
    /** サーバーから自分の採点が届いた（操作中は無視） */
    setRated(v) {
      committed = v;
      if (!dragging && v != null && v !== target) { target = v; lastMajor = Math.floor(v / 10); svg.setAttribute('aria-valuenow', v); }
    },
    get committed() { return committed; },
    /** 他の人の位置（自分が採点した後だけ見せる） */
    setGhosts(list) {
      ghosts.innerHTML = list.map(({ v, ch }) => {
        const y = yOf(v);
        return `<g class="fd-ghost" transform="translate(0 ${y})"><path d="M42 -3.5 L48 0 L42 3.5 Z"/><title>CH${ch}</title></g>`;
      }).join('');
    },
    destroy() { cancelAnimationFrame(raf); host.innerHTML = ''; },
  };
}

/** アナログの VU 針（みんなの平均）。0→-50°、100→+50° */
export function createNeedle(host, { label = 'MIX' } = {}) {
  const PX = 90, PY = 100, R = 78;
  const ang = (v) => -50 + v;
  const pt = (v, r) => { const a = (ang(v) - 90) * Math.PI / 180; return [PX + r * Math.cos(a), PY + r * Math.sin(a)]; };
  let ticks = '';
  for (let v = 0; v <= 100; v += 5) {
    const major = v % 20 === 0;
    const [x1, y1] = pt(v, major ? 66 : 70), [x2, y2] = pt(v, 76);
    ticks += `<line class="nd-tick${major ? ' is-major' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    if (major) { const [tx, ty] = pt(v, 56); ticks += `<text class="nd-num" x="${tx}" y="${ty + 3}" text-anchor="middle">${v}</text>`; }
  }
  const [hx1, hy1] = pt(HOT, R), [hx2, hy2] = pt(100, R);
  const [ax1, ay1] = pt(0, R), [ax2, ay2] = pt(HOT, R);
  host.innerHTML = `
    <svg class="nd" viewBox="0 0 180 112" aria-hidden="true">
      <path class="nd-arc" d="M${ax1} ${ay1} A${R} ${R} 0 0 1 ${ax2} ${ay2}"/>
      <path class="nd-hot" d="M${hx1} ${hy1} A${R} ${R} 0 0 1 ${hx2} ${hy2}"/>
      ${ticks}
      <text class="nd-label" x="${PX}" y="${PY - 26}" text-anchor="middle">${label}</text>
      <line class="nd-needle" x1="${PX}" y1="${PY}" x2="${PX}" y2="${PY - R + 2}"/>
      <circle class="nd-cap" cx="${PX}" cy="${PY}" r="5"/>
      <line class="nd-base" x1="8" x2="172" y1="${PY + 8}" y2="${PY + 8}"/>
    </svg>`;
  const svg = host.querySelector('.nd');
  const needle = svg.querySelector('.nd-needle');
  let targetV = 0, pos = 0, vel = 0, has = false, raf = 0, t0 = performance.now();
  function frame(now) {
    const t = (now - t0) / 1000;
    const jitter = has ? Math.sin(t * 5.1) * 0.7 + (Math.random() - 0.5) * 1.1 : Math.max(0, Math.sin(t * 1.3)) * 1.5; // 無音でも針は床で息をする
    vel += (targetV + jitter - pos) * 0.06;
    vel *= 0.8;
    pos = Math.max(-2, Math.min(102, pos + vel));
    needle.setAttribute('transform', `rotate(${ang(pos).toFixed(2)} ${PX} ${PY})`);
    svg.classList.toggle('is-hot', has && pos >= HOT);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    set(avg) { has = avg != null; targetV = avg ?? 0; },
    kick(n = 6) { vel += n; },
    destroy() { cancelAnimationFrame(raf); host.innerHTML = ''; },
  };
}
