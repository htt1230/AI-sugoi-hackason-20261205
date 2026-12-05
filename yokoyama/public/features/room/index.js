// 仮置き：部屋を作る／入る（担当が作り替える）
export default {
  css: true,
  mount(el, { api, store, toast }) {
    const code = new URLSearchParams(location.search).get('room') || '';
    el.innerHTML = `
      <div class="stack" style="padding-top:20vh">
        <h1 class="mono">JUHACHI</h1>
        <input class="field" id="name" placeholder="あなたの名前" maxlength="16">
        <input class="field" id="code" placeholder="部屋コード（新しく作るなら空）" value="${code}">
        <button class="btn btn--live" id="go">入る</button>
        <button class="btn btn--ghost" id="demo">見本の部屋 DEMO で試す</button>
      </div>`;
    el.querySelector('#go').onclick = async () => {
      const name = el.querySelector('#name').value.trim();
      const c = el.querySelector('#code').value.trim();
      if (!name) return toast('名前を入れてください');
      try {
        const r = c ? await api.joinRoom(c, name) : await api.createRoom('カラオケ', name);
        store.enterRoom(r.room, r.me);
      } catch (e) { toast(e.status === 404 ? 'その部屋は見つかりません' : '入れませんでした'); }
    };
    el.querySelector('#demo').onclick = async () => {
      await api.resetDemo();
      const r = await api.joinRoom('DEMO', el.querySelector('#name').value.trim() || 'はると');
      store.enterRoom(r.room, r.me);
    };
    return {};
  },
};
