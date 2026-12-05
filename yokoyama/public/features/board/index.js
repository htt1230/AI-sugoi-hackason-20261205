// タブ「みんな」：部屋の要約・メンバーの一覧（押すと詳細）・同じ歌手・ジャンル
import { esc, avatar } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { createDetail } from './detail.js';

const CHECK = '<svg class="bd-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

/** 同じ歌手を 2 人以上が十八番にしているグループ */
function artistGroups(room) {
  const groups = [];
  for (const e of room.juhachiban) {
    const g = groups.find((x) => sel.sameArtist(x.entries[0], e));
    if (g) g.entries.push(e); else groups.push({ entries: [e] });
  }
  return groups.map((g) => ({ artist: g.entries[0].artist, ids: [...new Set(g.entries.map((e) => e.memberId))] })).filter((g) => g.ids.length >= 2);
}
/** 同じ曲が 2 人以上にある（被り）数 */
function dupCount(room) {
  let n = 0;
  room.juhachiban.forEach((e, i) => { if (room.juhachiban.some((o, j) => j < i && sel.sameSong(o, e))) n++; });
  return n;
}
function genreTally(room) {
  const t = new Map();
  for (const e of room.juhachiban) for (const g of new Set(e.tags || [])) t.set(g, (t.get(g) || 0) + 1);
  return [...t.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
}

export default {
  tab: true, order: 3, label: 'みんな', key: 'CONSOLE', css: true,
  mount(el, ctx) {
    el.innerHTML = `<div class="bd">
      <h1 class="large-title">みんな</h1>
      <div class="bd-summary card" data-r="summary"></div>
      <span class="section-header" data-r="mh">メンバー</span>
      <div class="list" data-r="members"></div>
      <div data-r="artists"></div>
      <div data-r="genres"></div>
    </div>`;
    const $ = (r) => el.querySelector(`[data-r="${r}"]`);
    const detail = createDetail(ctx);
    const last = {};                       // 領域ごとの前回の html（同じなら触らない）
    let genre = null;                      // 絞り込み中のジャンル
    const put = (name, node, html) => { if (last[name] === html) return false; last[name] = html; node.innerHTML = html; return true; };

    function update(state) {
      if (!state.room || !state.me) return;
      const { room, me } = state;
      const ms = sel.members(room);
      const total = room.juhachiban.length, dups = dupCount(room);
      const tally = genreTally(room);
      if (genre && !tally.some(([g]) => g === genre)) genre = null;
      const perf = sel.singing(room);
      const stand = sel.standings(room);

      put('summary', $('summary'), `
        <div class="bd-stat"><div class="bd-stat__n num">${ms.length}</div><div class="bd-stat__l">メンバー</div></div>
        <div class="bd-stat"><div class="bd-stat__n num">${total}</div><div class="bd-stat__l">十八番の合計</div></div>
        <div class="bd-stat">${dups ? `<div class="bd-stat__n num bd-stat__n--warn">${dups}</div><div class="bd-stat__l">被りあり</div>` : `<div class="bd-stat__n bd-stat__n--ok">${CHECK}</div><div class="bd-stat__l">被りなし</div>`}</div>`);

      const shownMs = genre ? ms.filter((m) => room.juhachiban.some((e) => e.memberId === m.id && (e.tags || []).includes(genre))) : ms;
      put('members', $('members'), shownMs.map((m) => {
        const n = room.juhachiban.filter((e) => e.memberId === m.id).length;
        const avg = stand.find((x) => x.member.id === m.id)?.avg;
        const on = perf?.memberId === m.id;
        return `<button class="list-row bd-member" type="button" data-m="${esc(m.id)}">
          ${avatar(m)}
          <div class="grow"><div class="bd-name ellipsis">${esc(m.name)}${m.id === me.id ? ' <span class="badge badge--gray">あなた</span>' : ''}</div>
            <div class="bd-sub">十八番 ${n}曲 · ${avg != null ? `平均 ${avg.toFixed(1)}点` : 'まだ採点なし'}</div></div>
          ${on ? '<span class="onair">歌唱中</span>' : ''}<span class="list-row__chev" aria-hidden="true">›</span>
        </button>`;
      }).join('') || '<div class="empty">そのジャンルの十八番を持つ人はいません</div>');
      put('mh', $('mh'), genre ? `メンバー（${esc(genre)}）` : 'メンバー');

      const groups = artistGroups(room);
      put('artists', $('artists'), groups.length ? `<span class="section-header">同じ歌手</span><div class="list">${groups.map((g) => {
        const gm = g.ids.map((id) => sel.member(room, id)).filter(Boolean);
        return `<div class="list-row bd-same"><div class="grow"><div class="bd-name ellipsis">${esc(g.artist)}</div><div class="bd-sub ellipsis">${gm.map((m) => esc(m.name)).join('・')}</div></div>
          <span class="avatar-stack">${gm.map((m) => avatar(m, 'sm')).join('')}</span></div>`;
      }).join('')}</div>` : '');

      put('genres', $('genres'), tally.length ? `<span class="section-header">この部屋のジャンル</span><div class="bd-chips">${tally.map(([g, n]) =>
        `<button class="chip" type="button" data-g="${esc(g)}" aria-pressed="${g === genre}">${esc(g)} <span class="bd-chip__n num">${n}</span></button>`).join('')}</div>` : '');

      detail.update(state);
    }

    el.addEventListener('click', (e) => {
      const m = e.target.closest('[data-m]');
      if (m) return detail.open(m.dataset.m);
      const g = e.target.closest('[data-g]');
      if (g) { genre = genre === g.dataset.g ? null : g.dataset.g; update(ctx.store.state); }
    });

    return { update, unmount() {} };
  },
};
