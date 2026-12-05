// プロフィールのシート：自分のアイコン・名前の変更・別の名前で入り直す・招待用の QR・最近の部屋の切り替え・部屋を出る。
// 上の帯の自分のアイコン（store.emit('profile:open')）で開く。常駐機能なので、入室を見て「最近の部屋」を記録する役もここ。
import { esc, icon, avatar, openSheet } from '../../js/util.js';
import { loadHistory, remember, forget } from '../room/history.js';

export default {
  ambient: true, overlay: true, css: true,
  mount(el, { api, store, toast }) {
    let sheet = null;       // { close, refresh }
    let rememberedSig = '';

    // 入室を記録（コード・部屋名・自分の名前が変わったときだけ）
    function record({ room, me }) {
      if (!room || !me) return;
      const sig = `${room.code}|${room.name}|${me.name}`;
      if (sig === rememberedSig) return;
      rememberedSig = sig;
      remember({ code: room.code, name: room.name, memberName: me.name });
    }

    const chev = `<span class="list-row__chev">${icon('chevron')}</span>`;
    const row = (act, label, extra = '') => `<button class="list-row" type="button" data-act="${act}" id="pf-r-${act}"><span class="grow">${label}</span>${extra}${chev}</button>`;

    function open() {
      const { room, me } = store.state;
      if (!room || !me) return;
      sheet?.close();
      let recentSig = '';

      const { el: body, close } = openSheet({
        title: 'プロフィール',
        onClose: () => { if (sheet?.close === close) sheet = null; },
        html: `<div class="pf">
          <div class="pf-head"><span id="pf-av"></span><div class="pf-name" id="pf-name"></div><div class="footnote ellipsis" id="pf-room"></div></div>
          <div class="list" id="pf-list">
            ${row('rename', '名前を変更', '<span class="pf-val ellipsis" id="pf-val"></span>')}
            ${row('switch', '別の名前で入り直す')}
            ${row('qr', '招待用の QR を表示')}
          </div>
          <div id="pf-recent"></div>
          <button class="btn btn--danger btn--block pf-leave" id="pf-leave" type="button">部屋を出る</button>
        </div>`,
      });
      const $ = (s) => body.querySelector(s);

      // 画面の更新（ポーリングのたび）。入力中の行には触らない
      function refresh() {
        const { room: r, me: m } = store.state;
        if (!r || !m) return;
        $('#pf-av').innerHTML = avatar(m, 'lg');
        $('#pf-name').textContent = m.name;
        $('#pf-room').textContent = `${r.name}・${r.code}`;
        const val = $('#pf-val'); if (val) val.textContent = m.name;
        const others = loadHistory().filter((h) => h.code !== r.code);
        const sig = JSON.stringify(others);
        if (sig !== recentSig) {
          recentSig = sig;
          $('#pf-recent').innerHTML = others.length ? `<h3 class="section-header">最近の部屋</h3><div class="list">${others.map((h) => `
            <button class="list-row" type="button" data-code="${esc(h.code)}" data-name="${esc(h.memberName)}">
              <span class="grow"><span class="pf-t ellipsis">${esc(h.name)}</span><span class="footnote ellipsis"><span class="num">${esc(h.code)}</span>・${esc(h.memberName)}</span></span>${chev}
            </button>`).join('')}</div>` : '';
        }
      }

      // 行をその場の入力欄にする（名前を変更／別の名前で入り直す）
      function editRow(host, { placeholder, value, okLabel, run }) {
        const form = document.createElement('form');
        form.className = 'list-row pf-edit';
        form.innerHTML = `<input class="pf-input" maxlength="16" autocomplete="nickname" placeholder="${esc(placeholder)}" value="${esc(value)}">
          <button class="btn btn--sm btn--ghost" type="button" data-x>やめる</button><button class="btn btn--sm" type="submit">${esc(okLabel)}</button>`;
        host.replaceWith(form);
        const input = form.querySelector('input');
        input.focus(); input.select();
        const back = () => { form.replaceWith(host); refresh(); };
        form.querySelector('[data-x]').addEventListener('click', back);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const v = input.value.trim();
          if (!v) { toast('名前を入力してください'); return; }
          form.querySelector('[type=submit]').disabled = true;
          try { if (await run(v) !== false) back(); else form.querySelector('[type=submit]').disabled = false; }
          catch { form.querySelector('[type=submit]').disabled = false; }
        });
      }

      async function switchTo(code, memberName) {
        try {
          const r = await api.joinRoom(code, memberName);
          close();
          store.leaveRoom();
          store.enterRoom(r.room, r.me);
          return true;
        } catch (e) {
          if (e?.status === 404) { toast('その部屋はもうありません'); forget(code); recentSig = ''; refresh(); }
          else toast('切り替えられませんでした');
          return false;
        }
      }

      body.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const { room: r, me: m } = store.state;
        if (!r || !m) return;
        if (b.dataset.code) return switchTo(b.dataset.code, b.dataset.name);
        if (b.dataset.act === 'rename') editRow($('#pf-r-rename'), {
          placeholder: '新しい名前', value: m.name, okLabel: '保存',
          run: async (v) => {
            if (v === m.name) return true;
            try { await api.rename(r.code, m.id, v); toast('名前を変えました'); return true; }
            catch (err) { toast(err?.status === 409 ? 'その名前はもう使われています' : '変更できませんでした'); return false; }
          },
        });
        else if (b.dataset.act === 'switch') editRow($('#pf-r-switch'), {
          placeholder: '入り直す名前', value: '', okLabel: '入る',
          run: async (v) => {
            if (v === m.name) { toast('いまと同じ名前です'); return false; }
            return switchTo(r.code, v);
          },
        });
        else if (b.dataset.act === 'qr') { close(); store.emit('invite:open', { code: r.code, link: `${location.origin}/?room=${r.code}` }); }
        else if (b.id === 'pf-leave') { close(); store.leaveRoom(); }
      });

      sheet = { close, refresh };
      refresh();
    }

    store.on('profile:open', open);
    return {
      update(state) {
        record(state);
        if (!state.room) sheet?.close();
        else sheet?.refresh();
      },
    };
  },
};
