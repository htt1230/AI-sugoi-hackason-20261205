// 曲の被り判定：free / near（同じ歌手を他の人が持っている） / taken（他の人の十八番） / mine（自分の）
import { esc } from '/js/util.js';
import * as sel from '/js/selectors.js';

export function statusOf(room, me, song) {
  const c = sel.claimOf(room, song);
  if (c) {
    if (c.memberId === me.id) return { kind: 'mine', sig: `mine${c.id}` };
    const by = sel.member(room, c.memberId);
    return { kind: 'taken', by, sig: `taken${c.memberId}` };
  }
  const near = [...new Map(sel.sameArtistClaims(room, song, me.id).map((j) => [j.memberId, sel.member(room, j.memberId)])).values()].filter(Boolean);
  if (near.length) return { kind: 'near', near, sig: `near${near.map((m) => m.id).join()}` };
  return { kind: 'free', sig: 'free' };
}

/** 行の下の footnote（赤＝被り、灰＝同じ歌手） */
export function statusHtml(st) {
  if (st.kind === 'taken') return `<span class="jb-st jb-st--red">${esc(st.by?.name || 'ほかの人')}さんの十八番です</span>`;
  if (st.kind === 'mine') return '<span class="jb-st">あなたの十八番です</span>';
  if (st.kind === 'near') return `<span class="jb-st">同じ歌手：${st.near.map((m) => `${esc(m.name)}さん`).join('、')}</span>`;
  return '';
}

/** 行の右のボタン */
export function actionHtml(st) {
  if (st.kind === 'mine') return '<span class="jb-done">登録済み</span>';
  if (st.kind === 'taken') return '<button class="btn btn--sm" type="button" disabled>追加</button>';
  return '<button class="btn btn--sm" type="button" data-act="claim">追加</button>';
}
