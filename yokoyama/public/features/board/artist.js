// 歌手の詳細（シート）：「同じ歌手」の行から開く。その歌手の曲ごとに、だれが推し曲にしているか（段階・オレウタ）を並べる。
import { esc, icon, iconTile, avatar, openSheet, levelBadge } from '/js/util.js';
import { enqueueSong } from '/js/queue.js';
import * as sel from '/js/selectors.js';
import { coverHtml, songOf } from './cover.js';

/** その歌手の曲を、同じ曲ごとにまとめる → [{ song, claims }]（推している人が多い順） */
export function songsOf(room, artistKey) {
  const out = [];
  for (const e of room.juhachiban) {
    if (!sel.sameArtist(e, artistKey)) continue;
    const g = out.find((x) => sel.claimsOf(room, x.song).some((c) => c.id === e.id));
    if (g) g.claims.push(e); else out.push({ song: e, claims: [e] });
  }
  for (const g of out) g.claims.sort((a, b) => (b.level ?? 4) - (a.level ?? 4));
  return out.sort((a, b) => b.claims.length - a.claims.length || a.song.title.localeCompare(b.song.title, 'ja'));
}

const sigOf = (room, key) => songsOf(room, key).map((g) => g.claims.map((c) => `${c.id}:${c.level}`).join(',')).join('|');

export function createArtist(ctx) {
  const { store, toast } = ctx;
  let cur = null;   // { key, sheet, sig }

  function html(state, key) {
    const { room, me } = state;
    const groups = songsOf(room, key);
    const people = new Set(groups.flatMap((g) => g.claims.map((c) => c.memberId)));
    const rows = groups.map((g, i) => {
      const crown = new Set(sel.oreutaOf(room, g.song).map((j) => j.id));
      const who = g.claims.map((c) => {
        const m = sel.member(room, c.memberId);
        if (!m) return '';
        return `<li class="bd-who">${avatar(m, 'sm')}<span class="bd-who__n ellipsis">${m.id === me.id ? 'あなた' : esc(m.name)}</span>
          ${levelBadge(c.level)}${crown.has(c.id) ? `<span class="bd-who__crown" title="オレウタ" aria-label="オレウタ">${icon('crown', '', 16)}</span>` : ''}</li>`;
      }).join('');
      return `<div class="list-row bd-asong">
          ${coverHtml(g.claims.find((c) => c.releaseId) || g.song, 250)}
          <div class="grow">
            <div class="bd-title ellipsis">${esc(g.song.title)}</div>
            <ul class="bd-whos">${who}</ul>
          </div>
          <button class="btn btn--sm bd-add" type="button" data-add="${i}" aria-label="「${esc(g.song.title)}」を順番に入れる">${icon('plus', '', 16)}入れる</button>
        </div>`;
    }).join('');
    return `<div class="bd-hero">
        ${iconTile('mic-vocal', 'var(--sys-red)', 'lg')}
        <div class="bd-hero__name">${esc(key.artist)}</div>
        <div class="bd-sub">推し曲 ${groups.length}曲 · ${people.size}人</div>
      </div>
      <span class="section-header sec">${icon('list-music', '', 16)}曲ごとの推し</span>
      ${groups.length ? `<div class="list">${rows}</div>` : '<div class="card empty">この歌手の推し曲はなくなりました</div>'}`;
  }

  function open(key) {
    const state = store.state;
    const sheet = openSheet({ title: '', html: html(state, key), onClose: () => { if (cur?.sheet === sheet) cur = null; } });
    cur = { key, sheet, sig: sigOf(state.room, key) };
    sheet.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      const g = songsOf(store.state.room, key)[Number(b.dataset.add)];
      if (!g) return;
      b.disabled = true;
      try {
        const perf = await enqueueSong(songOf(g.song));   // 自分より高い段階で持つ人がいれば「おはこです」の確認
        if (!perf) { b.disabled = false; return; }
        toast(`「${g.song.title}」を順番に入れました`);
        b.innerHTML = `${icon('check', '', 16)}入れた`;
      } catch { toast('順番に入れられませんでした'); b.disabled = false; }
    });
  }

  return {
    open,
    update(state) {
      if (!cur) return;
      const sig = sigOf(state.room, cur.key);
      if (sig === cur.sig) return;
      cur.sig = sig;
      cur.sheet.el.innerHTML = html(state, cur.key);
    },
  };
}
