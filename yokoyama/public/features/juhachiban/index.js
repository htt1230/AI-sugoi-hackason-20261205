// タブ② MY 18：自分のチャンネル帯（十八番のラベル）＋ 検索・登録・被り判定
import { mountBand } from './band.js';
import { mountSearch } from './search.js';

export default {
  tab: true, order: 2, label: '十八番', key: 'MY 18', css: true,
  mount(el, ctx) {
    el.innerHTML = '<div class="jb"><section class="jb-band" data-r="band"></section><section class="jb-search" data-r="search"></section></div>';
    const band = mountBand(el.querySelector('[data-r="band"]'), ctx);
    const search = mountSearch(el.querySelector('[data-r="search"]'), ctx, band);
    return {
      update(state) {
        if (!state.room || !state.me) return;
        band.update(state);
        search.update(state);
      },
      unmount() { band.destroy(); search.destroy(); },
    };
  },
};
