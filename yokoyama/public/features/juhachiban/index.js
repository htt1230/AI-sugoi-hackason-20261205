// 仮置き（担当が作り替える）。契約は AGENT_MAP.md と docs/CONTRACT.md。
export default {
  tab: true, order: 2, label: '十八番', key: 'MY 18', css: true,
  mount(el, ctx) {
    el.innerHTML = '<p class="empty">十八番（準備中）</p>';
    return { update(state) {}, unmount() {} };
  },
};
