// タブ「おれのうた」（アプリを開いて最初に見る画面）：自分の推し曲（操作はシート）＋ 検索・登録・被り判定
import { mountMine } from './mine.js';
import { mountSearch } from './search.js';
import { createSheets } from './sheets.js';

export default {
  tab: true, order: 2, label: 'おれのうた', key: 'MY 18', css: true,
  mount(el, ctx) {
    el.innerHTML = `<div class="jb">
      <h1 class="large-title">おれのうた</h1>
      <div class="jb-quota" data-r="quota"></div>
      <section data-r="mine" class="jb-mine-box"></section>
      <section data-r="search"></section>
    </div>`;
    const $ = (r) => el.querySelector(`[data-r="${r}"]`);
    let quotaSig = '';
    const sheets = createSheets(ctx);
    const mine = mountMine($('mine'), (id) => sheets.openEntry(id));
    const search = mountSearch($('search'), ctx, sheets);
    return {
      update(state) {
        if (!state.room || !state.me) return;
        const max = state.meta?.maxJuhachiban || 5;
        const left = Math.max(0, max - state.room.juhachiban.filter((j) => j.memberId === state.me.id).length);
        const used = max - left;
        const q = `${used}/${max}`;
        if (q !== quotaSig) {
          quotaSig = q;
          $('quota').innerHTML = `<span class="jb-quota__bar" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i${i < used ? ' class="is-on"' : ''}></i>`).join('')}</span>
            <span class="footnote">${left > 0 ? `あと ${left} 曲登録できます（最大 ${max}）` : `上限の ${max} 曲です。入れ替えるには、どれかを外してください`}</span>`;
        }
        mine.update(state);
        search.update(state);
        sheets.update();
      },
      unmount() { search.destroy(); },
    };
  },
};
