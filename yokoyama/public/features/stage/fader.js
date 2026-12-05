// 聞き手の採点スライダー（署名の操作）。iOS のコントロールセンターの音量スライダーのような、角丸の太い縦の帯。
// 指でなぞって上下（押した所へ飛んでから追従）、離すと onCommit。キー操作（↑↓・PageUp/Down・Enter）にも対応。
// 表示は RAF で目標値を追いかける。外からの更新（ポーリング）は setRated() で受けるが、操作中は表示を奪わない。
import { icon } from '/js/util.js';

const clamp = (v) => Math.max(0, Math.min(100, v));
export const HOT = 80; // ここから上はオレンジ

/**
 * @param host 要素（中身を作る）
 * @param opts { value|null, onCommit(score), onMove(score) }
 * 表示の数字が変わるたびに host に 'fader:display'（detail = 整数）を出す。
 */
export function createFader(host, { value = null, onCommit, onMove } = {}) {
  host.innerHTML = `
    <div class="vs" role="slider" tabindex="0" aria-label="採点（0〜100）"
         aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value ?? 0}">
      <div class="vs__fill"></div>
      <span class="vs__icon">${icon('mic-vocal', '', 24)}</span>
    </div>`;
  const el = host.querySelector('.vs');
  const fill = el.querySelector('.vs__fill');

  let target = value ?? 0;  // 指の位置（整数）
  let disp = target;        // 表示（追いかけ）
  let dragging = false, lastMajor = Math.floor(target / 10);
  let committed = value;    // 送信済みの値
  let raf = 0, lastNum = null;

  const valueAt = (clientY) => {
    const r = el.getBoundingClientRect();
    return ((r.bottom - clientY) / r.height) * 100;
  };
  const setTarget = (v) => {
    v = Math.round(clamp(v));
    if (v === target) return;
    const major = Math.floor(v / 10);
    if (major !== lastMajor) { lastMajor = major; try { navigator.vibrate?.(4); } catch {} }
    target = v;
    el.setAttribute('aria-valuenow', v);
    onMove?.(v);
  };

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    el.focus({ preventScroll: true });
    dragging = true;
    el.classList.add('is-grab');
    setTarget(valueAt(e.clientY));
  });
  el.addEventListener('pointermove', (e) => { if (dragging) setTarget(valueAt(e.clientY)); });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('is-grab');
    onCommit?.(target);
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('keydown', (e) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (step) { e.preventDefault(); setTarget(target + step); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCommit?.(target); }
  });
  el.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow') || e.key.startsWith('Page')) onCommit?.(target); });

  function frame() {
    disp += (target - disp) * (dragging ? 0.5 : 0.2);
    if (Math.abs(target - disp) < 0.05) disp = target;
    fill.style.transform = `translateY(${(100 - disp).toFixed(2)}%)`;
    const n = Math.round(disp);
    if (n !== lastNum) {
      lastNum = n;
      el.classList.toggle('is-hot', n >= HOT);
      el.classList.toggle('is-lit', n >= 14);   // 下の印が塗りに隠れたら白に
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
      if (!dragging && v != null && v !== target) { target = v; lastMajor = Math.floor(v / 10); el.setAttribute('aria-valuenow', v); }
    },
    get committed() { return committed; },
    destroy() { cancelAnimationFrame(raf); host.innerHTML = ''; },
  };
}
