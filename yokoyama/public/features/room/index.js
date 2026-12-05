// 最初の画面：オレウタの説明・部屋をつくる／コードで入る・見本の部屋・最近の部屋。?room=XXXX で開くと「招待されています」になる。
// タブもナビバーも出ない画面。入力欄は一度だけ作り、モードの切り替えでは表示と文字だけを変える（入力を壊さない）。
import { esc, icon, iconTile } from '../../js/util.js';
import { loadHistory, forget } from './history.js';
import { recentRow } from './recent.js';

const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 4);

const POINTS = [
  { ic: 'list-music', color: 'var(--sys-blue)', t: '推し曲を集める', s: '好きな曲を、みんなで持ち寄ります。' },
  { ic: 'crown', color: 'var(--sys-orange)', t: 'オレウタが決まる', s: '同じ曲なら、いちばん歌える人がオレウタです。' },
  { ic: 'audio-lines', color: 'var(--sys-green)', t: '歌ったらみんなで採点', s: '歌い終わったら、点数とひとことを送ります。' },
];

export default {
  css: true,
  mount(el, { api, store, toast }) {
    let inviteCode = cleanCode(new URLSearchParams(location.search).get('room'));
    let mode = inviteCode ? 'invite' : 'create';   // create | join | invite
    let busy = false, dead = false;

    el.innerHTML = `
      <div class="rm">
        <div class="rm-glow" aria-hidden="true"><i></i><i></i><i></i></div>
        <header class="rm-hero">
          <div class="rm-icon">${icon('mic-vocal', '', 40)}</div>
          <h1 class="large-title">オレウタ</h1>
          <p class="subhead rm-sub"><span>みんなの推し曲を集めて、</span><span>いちばん歌える人がその曲のオレウタ。</span><span>歌ったらみんなで採点。</span></p>
        </header>

        <section class="list rm-glass rm-points">
          ${POINTS.map((p) => `<div class="list-row">${iconTile(p.ic, p.color, 'md')}
            <span class="grow"><span class="rm-t">${p.t}</span><span class="footnote rm-s">${p.s}</span></span></div>`).join('')}
        </section>

        <section class="rm-invite card" hidden>
          <div class="rm-invite__cap">${iconTile('user-plus', 'var(--sys-blue)', 'sm')}<span class="footnote">招待されています</span></div>
          <div class="rm-invite__code num" id="rm-icode"></div>
          <div class="subhead" id="rm-iinfo">　</div>
        </section>

        <form class="rm-card card rm-glass" id="rm-form" autocomplete="off">
          <div class="segmented" role="group" aria-label="入り方">
            <button type="button" class="segmented__btn" data-mode="create">部屋をつくる</button>
            <button type="button" class="segmented__btn" data-mode="join">コードで入る</button>
          </div>
          <label class="rm-f"><span class="footnote">あなたの名前</span>
            <input class="field" id="rm-name" maxlength="16" autocomplete="nickname" placeholder="例：はると" enterkeyhint="go">
          </label>
          <label class="rm-f" data-only="join"><span class="footnote">部屋のコード（4文字）</span>
            <input class="field rm-code" id="rm-code" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD" enterkeyhint="go">
          </label>
          <label class="rm-f" data-only="create"><span class="footnote">部屋の名前（なくてもOK）</span>
            <input class="field" id="rm-room" maxlength="20" placeholder="例：金曜の二次会" enterkeyhint="go">
          </label>
          <button class="btn btn--primary btn--block" id="rm-go" type="submit"></button>
          <button class="link rm-alt" id="rm-alt" type="button" hidden>自分で部屋をつくる</button>
        </form>

        <section class="list"><button class="list-row" id="rm-demo" type="button">
          ${iconTile('users', 'var(--av-6)', 'md')}
          <span class="grow"><span class="rm-t">見本の部屋で試す</span><span class="footnote rm-s">金曜の二次会・4人</span></span>
          <span class="list-row__chev">${icon('chevron-right', '', 16)}</span>
        </button></section>

        <section id="rm-recent" hidden>
          <h2 class="section-header">最近の部屋</h2>
          <div class="list" id="rm-recent-list"></div>
        </section>
      </div>`;

    const $ = (s) => el.querySelector(s);
    const nameEl = $('#rm-name'), codeEl = $('#rm-code'), roomEl = $('#rm-room'), goEl = $('#rm-go');
    nameEl.value = loadHistory()[0]?.memberName || '';
    codeEl.value = inviteCode;

    function applyMode() {
      const inv = mode === 'invite';
      $('.rm-invite').hidden = !inv;
      $('.rm-points').hidden = inv;     // 招待のときは説明を省いて、すぐ入れるようにする
      $('#rm-alt').hidden = !inv;
      el.querySelectorAll('.segmented__btn').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === (inv ? 'join' : mode)));
      el.querySelector('[data-only="join"]').hidden = mode !== 'join';
      el.querySelector('[data-only="create"]').hidden = mode !== 'create';
      goEl.textContent = mode === 'create' ? '部屋をつくる' : inv ? 'この部屋に入る' : '入る';
      if (inv) $('#rm-icode').textContent = inviteCode;
    }

    function leaveInvite() {
      inviteCode = ''; codeEl.value = '';
      history.replaceState(null, '', location.pathname);
      mode = 'create'; applyMode();
    }

    function renderRecent() {
      const list = loadHistory().slice(0, 5);
      $('#rm-recent').hidden = !list.length;
      $('#rm-recent-list').innerHTML = list.map(recentRow).join('');
    }

    async function enter(fn, onNotFound) {
      if (busy) return;
      busy = true; goEl.disabled = true;
      try {
        const r = await fn();
        store.enterRoom(r.room, r.me);   // 返事の room で画面が先に切り替わって unmount 済みでも、me を入れるために必ず呼ぶ
      } catch (e) {
        busy = false; goEl.disabled = false;
        if (e?.status === 404) { toast('その部屋は見つかりません'); onNotFound?.(); }
        else toast('入れませんでした。もう一度どうぞ');
      }
    }

    el.querySelectorAll('.segmented__btn').forEach((b) => b.addEventListener('click', () => {
      if (mode === 'invite') { if (b.dataset.mode === 'create') leaveInvite(); return; }   // 招待中は「コードで入る」に固定
      mode = b.dataset.mode; applyMode();
      (mode === 'join' ? codeEl : nameEl).focus();
    }));
    $('#rm-alt').addEventListener('click', leaveInvite);
    codeEl.addEventListener('input', () => { codeEl.value = cleanCode(codeEl.value); });

    $('#rm-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameEl.value.trim();
      if (!name) { toast('名前を入力してください'); nameEl.focus(); return; }
      if (mode === 'create') return enter(() => api.createRoom(roomEl.value.trim() || 'カラオケ', name));
      const code = mode === 'invite' ? inviteCode : cleanCode(codeEl.value);
      if (code.length !== 4) { toast('部屋のコードは4文字です'); codeEl.focus(); return; }
      enter(() => api.joinRoom(code, name), mode === 'invite' ? leaveInvite : undefined);
    });

    $('#rm-demo').addEventListener('click', () => enter(async () => {
      await api.resetDemo();
      return api.joinRoom('DEMO', nameEl.value.trim() || 'はると');
    }));

    $('#rm-recent-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-code]');
      if (b) enter(() => api.joinRoom(b.dataset.code, b.dataset.name), () => { forget(b.dataset.code); renderRecent(); });
    });

    applyMode(); renderRecent();
    if (inviteCode) {
      api.getRoom(inviteCode).then(({ room }) => {
        if (dead || mode !== 'invite') return;
        $('#rm-iinfo').textContent = `${room.name}・${Object.keys(room.members).length}人`;
      }).catch(() => {
        if (dead || mode !== 'invite') return;
        toast(`部屋 ${inviteCode} は見つかりませんでした`);
        leaveInvite();
      });
    }

    return { update() {}, unmount() { dead = true; } };
  },
};
