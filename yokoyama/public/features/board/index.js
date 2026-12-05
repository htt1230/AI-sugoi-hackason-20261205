// タブ「推し曲」の隣「みんな」：部屋の要約・メンバー（押すと詳細）・おはこ争い・同じ歌手・ジャンル
import { esc, icon, iconTile, avatar } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { createDetail } from './detail.js';
import { createArtist, songsOf } from './artist.js';
import { coverHtml } from './cover.js';

const sec = (ic, text) => `<span class="section-header sec">${icon(ic, '', 16)}${text}</span>`;

/** 同じ歌手を 2 人以上が推し曲にしているグループ */
function artistGroups(room) {
  const groups = [];
  for (const e of room.juhachiban) {
    const g = groups.find((x) => sel.sameArtist(x.entries[0], e));
    if (g) g.entries.push(e); else groups.push({ entries: [e] });
  }
  return groups.map((g) => ({ artist: g.entries[0].artist, key: g.entries[0], ids: [...new Set(g.entries.map((e) => e.memberId))] })).filter((g) => g.ids.length >= 2);
}
/** おはこ争い中の曲（2人以上が推し曲にしている曲）：{ song, claims, oreuta } */
function contests(room) {
  const seen = new Set(), out = [];
  for (const j of room.juhachiban) {
    if (seen.has(j.id)) continue;
    const claims = sel.claimsOf(room, j);
    claims.forEach((x) => seen.add(x.id));
    if (new Set(claims.map((x) => x.memberId)).size > 1) out.push({ song: claims[0], claims, oreuta: sel.oreutaOf(room, j) });
  }
  return out.sort((a, b) => b.claims.length - a.claims.length);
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
      <span class="section-header sec" data-r="mh"></span>
      <div class="list" data-r="members"></div>
      <div data-r="contests"></div>
      <div data-r="artists"></div>
      <div data-r="genres"></div>
    </div>`;
    const $ = (r) => el.querySelector(`[data-r="${r}"]`);
    const detail = createDetail(ctx);
    const artist = createArtist(ctx);
    const last = {};                       // 領域ごとの前回の html（同じなら触らない）
    let genre = null;                      // 絞り込み中のジャンル
    const put = (name, node, html) => { if (last[name] === html) return; last[name] = html; node.innerHTML = html; };
    const stat = (tile, n, unit, label) => `<div class="bd-stat">${tile}<div class="bd-stat__n num">${n}<small>${unit}</small></div><div class="bd-stat__l">${label}</div></div>`;

    function update(state) {
      if (!state.room || !state.me) return;
      const { room, me } = state;
      const ms = sel.members(room);
      const fights = contests(room);
      const tally = genreTally(room);
      if (genre && !tally.some(([g]) => g === genre)) genre = null;
      const perf = sel.singing(room);

      put('summary', $('summary'),
        stat(iconTile('users', 'var(--sys-blue)', 'md'), ms.length, '人', 'メンバー') +
        stat(iconTile('list-music', 'var(--sys-green)', 'md'), room.juhachiban.length, '曲', '推し曲の合計') +
        stat(iconTile('flame', fights.length ? 'var(--sys-orange)' : 'var(--sys-gray)', 'md'), sel.contestedCount(room), '曲', 'おはこ争い'));

      const shownMs = genre ? ms.filter((m) => room.juhachiban.some((e) => e.memberId === m.id && (e.tags || []).includes(genre))) : ms;
      put('mh', $('mh'), `${icon('users', '', 16)}${genre ? `メンバー（${esc(genre)}）` : 'メンバー'}`);
      put('members', $('members'), shownMs.map((m) => {
        const mine = room.juhachiban.filter((e) => e.memberId === m.id);
        const n = mine.length, crowns = mine.filter((e) => sel.isOreuta(room, e)).length;
        const on = perf?.memberId === m.id;
        return `<button class="list-row bd-member" type="button" data-m="${esc(m.id)}">
          ${avatar(m)}
          <div class="grow"><div class="bd-name ellipsis">${esc(m.name)}${m.id === me.id ? ' <span class="badge badge--gray">あなた</span>' : ''}</div>
            <div class="bd-sub">推し曲 ${n}曲 · おはこ ${crowns}曲</div></div>
          <span class="list-row__chev" aria-hidden="true">${icon('chevron-right', '', 20)}</span>
        </button>`;
      }).join('') || `<div class="empty bd-none">${icon('search', '', 24)}<p>そのジャンルの推し曲を持つ人はいません</p></div>`);

      put('contests', $('contests'), fights.length ? `${sec('flame', 'おはこ争い中の曲')}<div class="list">${fights.map((f) => {
        const who = [...new Set(f.oreuta.map((j) => sel.member(room, j.memberId)?.name).filter(Boolean))].map((n) => esc(n)).join('・');
        const ms2 = [...new Map(f.claims.map((j) => [j.memberId, sel.member(room, j.memberId)])).values()].filter(Boolean);
        return `<div class="list-row bd-fight">${coverHtml(f.song, 250)}
          <div class="grow"><div class="bd-title ellipsis">${esc(f.song.title)}</div><div class="bd-sub ellipsis">${esc(f.song.artist)}</div>
            <div class="bd-crown">${who ? `${icon('crown', '', 14)}${who}のおはこ` : '同じ段階で並んでいます（おはこなし）'}</div></div>
          <span class="avatar-stack">${ms2.map((m) => avatar(m, 'sm')).join('')}</span></div>`;
      }).join('')}</div>` : '');

      const groups = artistGroups(room);
      put('artists', $('artists'), groups.length ? `${sec('mic-vocal', '同じ歌手')}<div class="list">${groups.map((g, i) => {
        const gm = g.ids.map((id) => sel.member(room, id)).filter(Boolean);
        const n = songsOf(room, g.key).length;
        return `<button class="list-row bd-same" type="button" data-a="${i}"><div class="grow"><div class="bd-name ellipsis">${esc(g.artist)}</div><div class="bd-sub ellipsis">${n}曲 · ${gm.map((m) => esc(m.name)).join('・')}</div></div>
          <span class="avatar-stack">${gm.map((m) => avatar(m, 'sm')).join('')}</span>
          <span class="list-row__chev" aria-hidden="true">${icon('chevron-right', '', 20)}</span></button>`;
      }).join('')}</div>` : '');

      put('genres', $('genres'), tally.length ? `${sec('disc-3', 'この部屋のジャンル')}<div class="bd-chips">${tally.map(([g, n]) =>
        `<button class="chip" type="button" data-g="${esc(g)}" aria-pressed="${g === genre}">${esc(g)} <span class="bd-chip__n num">${n}</span></button>`).join('')}</div>` : '');

      detail.update(state);
      artist.update(state);
    }

    el.addEventListener('click', (e) => {
      const m = e.target.closest('[data-m]');
      if (m) return detail.open(m.dataset.m);
      const a = e.target.closest('[data-a]');
      if (a) { const g = artistGroups(ctx.store.state.room)[Number(a.dataset.a)]; if (g) artist.open(g.key); return; }
      const g = e.target.closest('[data-g]');
      if (g) { genre = genre === g.dataset.g ? null : g.dataset.g; update(ctx.store.state); }
    });

    return { update, unmount() {} };
  },
};
