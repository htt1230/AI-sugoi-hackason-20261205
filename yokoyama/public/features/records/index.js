// 仮置き（担当が作り替える）。契約は AGENT_MAP.md と docs/CONTRACT.md。
export default {
  tab: true, order: 4, label: '記録', key: 'RANK', css: true,
  mount(el, ctx) {
    el.innerHTML = '<p class="empty">記録（準備中）</p>';
    return { update(state) {}, unmount() {} };
  },
};
