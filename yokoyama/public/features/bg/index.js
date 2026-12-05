// 仮置き：背景の常駐演出（担当が作り替える）
export default {
  ambient: true, css: true,
  mount(el, ctx) { return { update(state) {}, unmount() {} }; },
};
