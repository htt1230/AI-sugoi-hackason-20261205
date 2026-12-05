// 招待のシート：部屋コード・本物の QR・リンクのコピー／共有・「ホーム画面に追加」の案内。
// store.on('invite:open', { code, link }) で開く（上の帯の「招待」、プロフィールの「招待用の QR」から）。
import { esc, icon, iconTile, openSheet } from '../../js/util.js';
import { qrSvg } from './qr.js';

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export default {
  ambient: true, overlay: true, css: true,
  mount(el, { store, toast }) {
    let cur = null;          // 開いているシート
    let installEvt = null;   // beforeinstallprompt（Android の Chrome など）
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; cur?.syncInstall?.(); });
    window.addEventListener('appinstalled', () => { installEvt = null; });

    function open({ code, link }) {
      cur?.close();
      const canShare = typeof navigator.share === 'function';
      const guide = standalone() ? '' : `
        <h3 class="section-header">ホーム画面に追加</h3>
        <div class="list iv-guide">
          <div class="list-row">${iconTile('smartphone', 'var(--sys-blue)')}<span class="grow"><span class="iv-g1">iPhone</span><span class="footnote">Safari の共有ボタン → 「ホーム画面に追加」</span></span></div>
          <div class="list-row">${iconTile('smartphone', 'var(--sys-green)')}<span class="grow"><span class="iv-g1">Android</span><span class="footnote">Chrome のメニュー → 「アプリをインストール」</span></span></div>
          <div class="list-row" id="iv-install-row" hidden><button class="btn btn--sm" id="iv-install" type="button">アプリとして入れる</button></div>
        </div>`;
      const { el: body, close } = openSheet({
        title: '友だちを招待',
        onClose: () => { if (cur?.close === close) cur = null; },
        html: `<div class="iv">
          <p class="subhead iv-lede">この QR を読み取るか、コードを伝えてください。</p>
          <div class="iv-code num" aria-label="部屋コード">${esc(code)}</div>
          <div class="iv-qr" id="iv-qr" aria-busy="true"></div>
          <div class="list iv-link"><div class="list-row">${iconTile('link', 'var(--sys-gray)')}<input class="iv-url num" id="iv-url" readonly value="${esc(link)}" aria-label="招待リンク"></div></div>
          <div class="iv-actions">
            <button class="btn btn--primary" id="iv-copy" type="button">${icon('copy', '', 20)}リンクをコピー</button>
            ${canShare ? `<button class="btn" id="iv-share" type="button">${icon('share', '', 20)}共有</button>` : ''}
          </div>
          ${guide}
        </div>`,
      });
      const $ = (s) => body.querySelector(s);
      cur = { close, syncInstall() { const r = $('#iv-install-row'); if (r) r.hidden = !installEvt; } };
      cur.syncInstall();

      qrSvg(link).then((svg) => {
        const box = $('#iv-qr');
        if (!box) return;
        box.removeAttribute('aria-busy');
        if (svg) box.innerHTML = svg; else box.remove();   // 読めなければリンクだけ
      });

      $('#iv-copy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(link); toast('招待リンクをコピーしました'); }
        catch { const u = $('#iv-url'); u.focus(); u.select(); toast('リンクを選択しました。コピーしてください'); }
      });
      $('#iv-url').addEventListener('focus', (e) => e.target.select());
      $('#iv-share')?.addEventListener('click', async () => {
        try { await navigator.share({ title: 'オレウタ', text: `オレウタ 部屋コード ${code}`, url: link }); }
        catch (e) { if (e?.name !== 'AbortError') toast('共有できませんでした'); }
      });
      $('#iv-install')?.addEventListener('click', async () => {
        if (!installEvt) return;
        installEvt.prompt();
        try { await installEvt.userChoice; } catch {}
        installEvt = null; cur?.syncInstall();
      });
    }

    store.on('invite:open', open);
    return {
      update(state) { if (!state.room) cur?.close(); },   // 部屋を出たらシートも閉じる
    };
  },
};
