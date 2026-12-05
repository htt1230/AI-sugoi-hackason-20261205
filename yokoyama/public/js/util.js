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

import { ICONS, ALIAS } from './icons.js';
/**
 * lucide のアイコン（ORINETO の決まり：lucide に統一、線 1.75、大きさ 16/20/24）。
 * icon('mic-vocal') / icon('users', 'cls') / icon('trophy', '', 20)。名前の一覧は js/icons.js。
 */
export function icon(name, cls = '', size = 24) {
  const inner = ICONS[ALIAS[name] || name] || '';
  return `<svg class="lucide ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
/** iOS の設定画面のような、色つきの角丸の四角に白いアイコン。color は --sys-* か --av-* の変数名（例 'var(--sys-green)'） */
export const iconTile = (name, color = 'var(--sys-blue)', size = 'md') =>
  `<span class="icon-tile icon-tile--${size}" style="--tile:${color}" aria-hidden="true">${icon(name, '', size === 'lg' ? 28 : size === 'sm' ? 16 : 20)}</span>`;
