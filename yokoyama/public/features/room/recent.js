// 「最近の部屋」の行（room の一覧と profile のシートで共通）。押すと data-code / data-name で入り直す。
import { esc, icon, iconTile, avatar } from '../../js/util.js';

export function recentRow(h) {
  const lead = h.people?.length
    ? `<span class="avatar-stack">${h.people.slice(0, 3).map((p) => avatar(p, 'sm')).join('')}</span>`
    : iconTile('clock-3', 'var(--sys-gray)', 'md');
  return `<button class="list-row" type="button" data-code="${esc(h.code)}" data-name="${esc(h.memberName)}">
    ${lead}
    <span class="grow"><span class="rm-t ellipsis">${esc(h.name)}</span>
      <span class="footnote ellipsis"><span class="num">${esc(h.code)}</span>・${esc(h.memberName)}</span></span>
    <span class="list-row__chev">${icon('chevron-right', '', 16)}</span>
  </button>`;
}
