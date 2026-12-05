// 自分の推し曲のリスト。内容が変わったときだけ作り直す
import { esc, icon, iconTile, levelBadge } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { coverHtml } from './cover.js';
import { mineNote } from './status.js';

export function mountMine(host, onOpen) {
  let sig = null;
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (b) onOpen(b.dataset.id);
  });
  return {
    update(state) {
      const { room } = state;
      const mine = sel.juhachibanOf(room, state.me.id).sort((a, b) => a.createdAt - b.createdAt);
      const notes = mine.map((e) => ({ e, n: mineNote(room, e) }));
      const next = notes.map(({ e, n }) => `${e.id}:${e.level}:${e.title}:${e.releaseId}:${n.sig}`).join('|');
      if (next === sig) return;
      sig = next;
      host.innerHTML = `<span class="section-header sec">${icon('star', '', 16)}あなたの推し曲</span>` + (mine.length
        ? `<div class="list">${notes.map(({ e, n }) => `
            <button class="list-row jb-mine" type="button" data-id="${esc(e.id)}">
              ${coverHtml(e, 250)}
              <div class="grow">
                <div class="jb-head"><div class="jb-head__txt"><div class="jb-title ellipsis">${esc(e.title)}</div><div class="jb-sub ellipsis">${esc(e.artist)}</div></div>${n.sig === 'o' ? n.html : ''}</div>
                ${n.sig !== 'o' && n.html ? `<div class="jb-note-box">${n.html}</div>` : ''}
              </div>
              ${levelBadge(e.level)}
            </button>`).join('')}</div>`
        : `<div class="card empty jb-empty">${iconTile('list-music', 'var(--sys-blue)', 'lg')}<p class="headline">まだ曲がありません</p><p>下の「曲をさがす」から、いつも歌う曲を追加します。</p></div>`);
    },
  };
}
