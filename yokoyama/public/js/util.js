// 小さな道具（共有・読むだけ）
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const debounce = (fn, ms = 500) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
/** GSAP（index.html で CDN から読み込み済み）。無ければ null */
export const gsap = () => window.gsap || null;

/** メンバーの丸いアイコン（頭文字）。size: '' | 'sm' | 'lg'。色はチャンネル番号から --av-1..8 */
export function avatar(member, size = '') {
  const n = ((Number(member?.channel) || 1) - 1) % 8 + 1;
  const ch = Array.from(String(member?.name || '?'))[0];
  return `<span class="avatar${size ? ` avatar--${size}` : ''}" style="--av: var(--av-${n})" aria-hidden="true">${esc(ch)}</span>`;
}

/** 「どれくらい歌える？」の段階（ebina のおはこの「どれくらい聴く？」から取り込み）。十八番の level に入る */
export const LEVELS = [
  { v: 5, label: 'いつも歌う', cls: 'badge--gold' },
  { v: 4, label: 'よく歌う', cls: 'badge--blue' },
  { v: 3, label: 'ときどき', cls: 'badge--blue' },
  { v: 2, label: 'たまに', cls: 'badge--gray' },
  { v: 1, label: '練習中', cls: 'badge--gray' },
];
export const levelBadge = (v) => { const l = LEVELS.find((x) => x.v === Number(v)); return l ? `<span class="badge ${l.cls}">${l.label}</span>` : ''; };

/**
 * 下からのシートを開く（iOS のシート）。返り値 { el: 中身の箱, sheet, close() }。
 * 背景タップ・閉じるボタン・Esc・下へのスワイプで閉じる。onClose は閉じた後に呼ばれる。
 */
export function openSheet({ title = '', html = '', onClose } = {}) {
  const dim = document.createElement('div');
  dim.className = 'sheet-dim';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.innerHTML = `<div class="sheet__grabber"></div>
    <div class="sheet__head"><div class="sheet__title">${esc(title)}</div><button class="sheet__close" aria-label="閉じる">✕</button></div>
    <div class="sheet__body">${html}</div>`;
  document.body.append(dim, sheet);
  requestAnimationFrame(() => requestAnimationFrame(() => { dim.classList.add('is-open'); sheet.classList.add('is-open'); }));
  let closed = false;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    if (closed) return;
    closed = true;
    dim.classList.remove('is-open');
    sheet.classList.remove('is-open');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { dim.remove(); sheet.remove(); onClose?.(); }, 420);
  }
  document.addEventListener('keydown', onKey);
  dim.addEventListener('click', close);
  sheet.querySelector('.sheet__close').addEventListener('click', close);
  // 下へスワイプで閉じる（上端にいるときだけ）
  let y0 = null;
  sheet.addEventListener('touchstart', (e) => { y0 = sheet.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sheet.addEventListener('touchend', (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 90) close(); y0 = null; });
  return { el: sheet.querySelector('.sheet__body'), sheet, close };
}

/** iOS 風の線のアイコン（SF Symbols の代わり。24px グリッド、線 1.8。.fillable は選択中に薄く塗られる） */
const P = {
  mic: '<rect class="fillable" x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  music: '<path d="M9 18V5.5l11-2.5v12.5"/><circle class="fillable" cx="6" cy="18" r="3"/><circle class="fillable" cx="17" cy="15.5" r="3"/>',
  people: '<circle class="fillable" cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.8"/><path d="M16 14.1a5.5 5.5 0 0 1 5.5 5.4"/>',
  trophy: '<path class="fillable" d="M7 3.5h10V9a5 5 0 0 1-10 0V3.5z"/><path d="M7 5.5H4.5A2.5 2.5 0 0 0 7 10M17 5.5h2.5A2.5 2.5 0 0 1 17 10M12 14v3.5M8.5 21h7M9.5 17.5h5"/>',
  personPlus: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2"/><path d="M14 14h3v3h-3zM20.5 14v.01M17 20.5h3.5V17"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  crown: '<path class="fillable" d="M4 8l4 4 4-7 4 7 4-4-1.5 10h-13z"/>',
  star: '<path class="fillable" d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  flame: '<path class="fillable" d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.6 2.8-5.6 4-8.8 2.5 1.8 3 3.8 3 5.5 1-.6 1.8-1.7 2-3 2 1.8 4 4 4 6.5 0 3.5-2.5 6-6.5 6z"/>',
  sparkle: '<path class="fillable" d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  shuffle: '<path d="M3 7h3.5c4 0 6 10 10.5 10H21M3 17h3.5c1.6 0 2.8-1.6 3.9-3.6M14 8.4C15 7.3 16 7 17 7h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  hands: '<path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11M10 10V5a1.5 1.5 0 0 1 3 0v5M13 10V6a1.5 1.5 0 0 1 3 0v6.5c0 4-2.5 7.5-6.5 7.5-2.4 0-4-1.3-5.4-3.5L2.5 13a1.5 1.5 0 0 1 2.6-1.5L7 14"/>',
};
export const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
