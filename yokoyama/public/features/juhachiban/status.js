// 曲の状態：free / near（同じ歌手を他の人が持っている） / others（他の人が推し曲にしている） / mine（自分が登録済み）
// 同じ曲を何人が登録してもよい。いちばん「どれくらい歌える？」が高い人がオレウタ（selectors.js の oreutaOf）
import { esc, icon, LEVELS } from '/js/util.js';
import * as sel from '/js/selectors.js';

export const levelLabel = (v) => LEVELS.find((l) => l.v === Number(v))?.label || '';
const names = (entries, room) => [...new Set(entries.map((j) => sel.member(room, j.memberId)?.name).filter(Boolean))].map((n) => `${esc(n)}さん`).join('・');

export function statusOf(room, me, song) {
  const claims = sel.claimsOf(room, song);
  const mine = claims.find((j) => j.memberId === me.id);
  if (mine) return { kind: 'mine', sig: `mine${mine.id}:${mine.level}` };
  if (claims.length) {
    const top = sel.oreutaOf(room, song);
    return { kind: 'others', top, who: names(top, room), level: top[0].level ?? 4, sig: `others${top.map((j) => `${j.id}:${j.level}`).join()}` };
  }
  const near = [...new Map(sel.sameArtistClaims(room, song, me.id).map((j) => [j.memberId, sel.member(room, j.memberId)])).values()].filter(Boolean);
  if (near.length) return { kind: 'near', near, sig: `near${near.map((m) => m.id).join()}` };
  return { kind: 'free', sig: 'free' };
}

/** 行の下の footnote（王冠＝いまのオレウタ、灰＝同じ歌手） */
export function statusHtml(st) {
  if (st.kind === 'others') return `<span class="jb-st">${icon('crown', 'jb-st__ic', 14)}${st.who}のオレウタ（${levelLabel(st.level)}）</span>`;
  if (st.kind === 'mine') return '<span class="jb-st">あなたの推し曲です</span>';
  if (st.kind === 'near') return `<span class="jb-st">${icon('mic-vocal', 'jb-st__ic', 14)}同じ歌手：${st.near.map((m) => `${esc(m.name)}さん`).join('、')}</span>`;
  return '';
}

/** 行の右のボタン */
export function actionHtml(st) {
  if (st.kind === 'mine') return `<span class="jb-done">${icon('check', '', 16)}登録済み</span>`;
  return `<button class="btn btn--sm" type="button" data-act="claim">${icon('plus', '', 16)}追加</button>`;
}

/** この段階で登録するとオレウタになれるか（自分以外の登録と比べる）。{ kind: win|tie|lose, html } */
export function oreutaNote(room, me, song, level) {
  const others = sel.claimsOf(room, song).filter((j) => j.memberId !== me.id);
  const mk = (kind, text) => ({ kind, html: `<span class="jb-note jb-note--${kind}">${icon('crown', '', 16)}<span>${text}</span></span>` });
  if (!others.length) return { kind: 'none', html: '' };   // ほかにだれも登録していない曲は表示なし
  const topLv = others[0].level ?? 4;
  const who = names(others.filter((j) => (j.level ?? 4) === topLv), room);
  if (level > topLv) return mk('win', 'この段階ならあなたがオレウタです');
  if (level === topLv) return mk('tie', `${who}と同じ段階です。どちらもオレウタです`);
  return mk('lose', `${who}に届きません（${levelLabel(topLv)}）。段階を上げるとオレウタになれます`);
}

/** 自分の推し曲の行：オレウタなら王冠のバッジ、そうでなければ「○○さんがオレウタ」 */
export function mineNote(room, entry) {
  if (sel.isOreuta(room, entry)) return { sig: 'o', html: `<span class="badge badge--oreuta">${icon('crown', '', 14)}オレウタ</span>` };
  const top = sel.oreutaOf(room, entry);
  return { sig: `x${top.map((j) => `${j.id}:${j.level}`).join()}`, html: `<span class="jb-st">${names(top, room)}がオレウタです。段階を上げると奪えます</span>` };
}
