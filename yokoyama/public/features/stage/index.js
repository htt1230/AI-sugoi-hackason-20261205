// 仮置き（担当が作り替える）。契約は AGENT_MAP.md と docs/CONTRACT.md。
export default {
  tab: true, order: 1, label: 'ステージ', key: 'STAGE', css: true,
  mount(el, ctx) {
    el.innerHTML = '<p class="empty">ステージ（準備中）</p>';
    return { update(state) {}, unmount() {} };
  },
};
