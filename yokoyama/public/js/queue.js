// 歌う順番に入れる（共有・読むだけ）。オーナーの決めたフロー：
// 曲を順番に入れるとき、その曲を自分より「よく歌う」人（スライダーの値が高い人）がいれば、
// 「○○さんのおはこです。それでも入れますか？」と確かめてから入れる。
import { api } from './api.js';
import { state } from './store.js';
import { claimsOf } from './selectors.js';
import { esc, avatar, LEVELS } from './util.js';

const levelName = (v) => LEVELS.find((l) => l.v === Number(v))?.label || '';

/** iOS のアラート風の確認。→ Promise<boolean> */
export function confirmAlert({ title, message = '', html = '', ok = 'OK', cancel = 'キャンセル', danger = false }) {
  return new Promise((resolve) => {
    const dim = document.createElement('div');
    dim.className = 'alert-dim';
    dim.innerHTML = `<div class="alert" role="alertdialog" aria-modal="true" aria-labelledby="alert-title">
        <div class="alert__body">
          ${html}
          <div class="alert__title" id="alert-title">${esc(title)}</div>
          ${message ? `<div class="alert__msg">${esc(message)}</div>` : ''}
        </div>
        <div class="alert__btns">
          <button class="alert__btn" data-v="0">${esc(cancel)}</button>
          <button class="alert__btn alert__btn--ok${danger ? ' alert__btn--danger' : ''}" data-v="1">${esc(ok)}</button>
        </div>
      </div>`;
    document.body.append(dim);
    requestAnimationFrame(() => dim.classList.add('is-open'));
    const done = (v) => { dim.classList.remove('is-open'); setTimeout(() => dim.remove(), 200); resolve(v); };
    dim.addEventListener('click', (e) => { const b = e.target.closest('.alert__btn'); if (b) done(b.dataset.v === '1'); });
    dim.querySelector('.alert__btn--ok').focus();
  });
}

/**
 * 曲を歌う順番に入れる。歌う人（singerId、ふつうは自分）より高い「どれくらい歌える？」で
 * その曲を推し曲にしている人がいれば、確認してから入れる。→ 入れたら performance、やめたら null
 */
export async function enqueueSong(song, singerId = state.me?.id) {
  const { room } = state;
  if (!room || !singerId) return null;
  const mine = claimsOf(room, song).find((j) => j.memberId === singerId);
  const myLevel = mine ? (mine.level ?? 4) : 0;
  const stronger = claimsOf(room, song).filter((j) => j.memberId !== singerId && (j.level ?? 4) > myLevel);
  if (stronger.length) {
    const top = stronger[0];
    const owner = room.members[top.memberId];
    const names = [...new Set(stronger.map((j) => room.members[j.memberId]?.name).filter(Boolean))];
    const ok = await confirmAlert({
      html: `<div class="alert__avatar">${avatar(owner, 'lg')}</div>`,
      title: `${names.join('さん・')}さんのおはこです`,
      message: `「${song.title}」は${owner?.name ?? ''}さんが「${levelName(top.level ?? 4)}」と登録しています。それでも入れますか？`,
      ok: '入れる',
      cancel: 'やめる',
    });
    if (!ok) return null;
  }
  const r = await api.enqueue(room.code, singerId, song);
  return r.performance;
}
