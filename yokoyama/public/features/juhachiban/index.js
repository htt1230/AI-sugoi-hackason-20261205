// タブ「おれのうた」（アプリを開いて最初に見る画面）：自分の推し曲（操作はシート）＋ 検索・登録・被り判定
import { mountMine } from './mine.js';
import { mountSearch } from './search.js';
import { createSheets } from './sheets.js';

export default {
  tab: true, order: 2, label: 'おれのうた', key: 'MY 18', css: true,
  mount(el, ctx) {
    el.innerHTML = `<div class="jb">
      <h1 class="large-title">おれのうた</h1>
      <p class="footnote jb-quota" data-r="quota"></p>
      <section data-r="mine" class="jb-mine-box"></section>
      <section data-r="search"></section>
    </div>`;
    const $ = (r) => el.querySelector(`[data-r="${r}"]`);
    const sheets = createSheets(ctx);
    const mine = mountMine($('mine'), (id) => sheets.openEntry(id));
    const search = mountSearch($('search'), ctx, sheets);
    return {
      update(state) {
        if (!state.room || !state.me) return;
        const n = state.room.juhachiban.filter((j) => j.memberId === state.me.id).length;
        $('quota').textContent = `${n} 曲`;
        mine.update(state);
        search.update(state);
        sheets.update();
      },
      unmount() { search.destroy(); },
    };
  },
};
