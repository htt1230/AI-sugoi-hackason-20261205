// メンバーの詳細（シート）：大きなアイコン・名前・その人の推し曲（オレウタのバッジ付き）。自分以外の曲には「リクエスト」
import { esc, icon, avatar, openSheet, levelBadge } from '/js/util.js';
import { enqueueSong } from '/js/queue.js';
import * as sel from '/js/selectors.js';
import { coverHtml, songOf } from './cover.js';

const entriesOf = (room, id) => sel.juhachibanOf(room, id).sort((a, b) => a.createdAt - b.createdAt);
const sigOf = (room, id) => entriesOf(room, id).map((e) => `${e.id}:${e.level}:${sel.isOreuta(room, e)}`).join('|') + (sel.singing(room)?.memberId === id ? '|on' : '');

export function createDetail(ctx) {
  const { api, store, toast } = ctx;
  let cur = null;   // { id, sheet, sig }

  function html(state, m) {
    const { room, me } = state;
    const isMe = m.id === me.id;
    const entries = entriesOf(room, m.id);
    const st = sel.standings(room).find((x) => x.member.id === m.id);
    const onair = sel.singing(room)?.memberId === m.id;
    const rows = entries.map((e) => `
      <div class="list-row bd-song">
        ${coverHtml(e, 250)}
        <div class="grow"><div class="bd-title ellipsis">${esc(e.title)}</div><div class="bd-sub ellipsis">${esc(e.artist)}</div><div class="bd-lv">${levelBadge(e.level)}${sel.isOreuta(room, e) ? `<span class="badge badge--oreuta">${icon('crown', '', 14)}オレウタ</span>` : ''}</div></div>
        ${isMe ? '' : `<button class="btn btn--sm" type="button" data-req="${esc(e.id)}">${icon('hand-heart', '', 16)}リクエスト</button>`}
      </div>`).join('');
    return `<div class="bd-hero">
        ${avatar(m, 'lg')}
        <div class="bd-hero__name">${esc(m.name)}${isMe ? ' <span class="badge badge--gray">あなた</span>' : ''}</div>
        <div class="bd-sub">${onair ? '<span class="onair">歌唱中</span>' : `推し曲 ${entries.length}曲 · ${st?.avg != null ? `平均 ${st.avg.toFixed(1)}点` : 'まだ採点なし'}`}</div>
      </div>
      <span class="section-header sec">${icon('star', '', 16)}${esc(m.name)}さんの推し曲</span>
      ${entries.length ? `<div class="list">${rows}</div>` : '<div class="card empty">まだ推し曲がありません</div>'}`;
  }

  function open(memberId) {
    const state = store.state, m = sel.member(state.room, memberId);
    if (!m) return;
    const sheet = openSheet({ title: '', html: html(state, m), onClose: () => { if (cur?.sheet === sheet) cur = null; } });
    cur = { id: memberId, sheet, sig: sigOf(state.room, memberId) };
    sheet.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-req]');
      if (!b) return;
      const { room } = store.state;
      const entry = room.juhachiban.find((j) => j.id === b.dataset.req);
      if (!entry) return;
      b.disabled = true;
      try {
        const perf = await enqueueSong(songOf(entry), m.id);   // その曲を m より高い段階で持つ人がいれば確認アラート
        if (!perf) { b.disabled = false; return; }
        toast(`${m.name}さんの推し曲をリクエストしました`);
        b.innerHTML = `${icon('check', '', 16)}リクエスト済み`;
      } catch { toast('リクエストできませんでした'); b.disabled = false; }
    });
  }

  return {
    open,
    /** 状態が変わったときだけ中身を差し替える（開いている間の 1.5 秒ごとの更新で作り直さない） */
    update(state) {
      if (!cur) return;
      const m = sel.member(state.room, cur.id);
      if (!m) { cur.sheet.close(); return; }
      const sig = sigOf(state.room, cur.id);
      if (sig === cur.sig) return;
      cur.sig = sig;
      cur.sheet.el.innerHTML = html(state, m);
    },
  };
}
