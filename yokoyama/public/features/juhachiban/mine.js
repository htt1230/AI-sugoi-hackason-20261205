// 自分の十八番のリスト。内容が変わったときだけ作り直す
import { esc, levelBadge } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { coverHtml } from './cover.js';

export function mountMine(host, onOpen) {
  let sig = null;
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (b) onOpen(b.dataset.id);
  });
  return {
    update(state) {
      const mine = sel.juhachibanOf(state.room, state.me.id).sort((a, b) => a.createdAt - b.createdAt);
      const next = mine.map((e) => `${e.id}:${e.level}:${e.title}:${e.releaseId}`).join('|');
      if (next === sig) return;
      sig = next;
      host.innerHTML = mine.length
        ? `<div class="list">${mine.map((e) => `
            <button class="list-row jb-mine" type="button" data-id="${esc(e.id)}">
              ${coverHtml(e, 250)}
              <div class="grow"><div class="jb-title ellipsis">${esc(e.title)}</div><div class="jb-sub ellipsis">${esc(e.artist)}</div></div>
              ${levelBadge(e.level)}
            </button>`).join('')}</div>`
        : '<div class="card empty jb-empty"><p class="headline">まだ十八番がありません</p><p>下の「曲をさがす」から、いつも歌う曲を追加しましょう。</p></div>';
      host.classList.remove('is-in'); void host.offsetWidth; host.classList.add('is-in');
    },
  };
}
