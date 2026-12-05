// タブ「設定」：プロフィール（押すとプロフィールのシート）・友だちを招待・外観（自動／ライト／ダーク）・部屋を出る。
// 上の帯にあった「招待」と自分のアイコンはここへ移した（オーナー決定 2026-12-05）。シートは profile / invite の機能が開く。
import { esc, icon, iconTile, avatar } from '/js/util.js';
import { juhachibanOf, isOreuta } from '/js/selectors.js';
import { getTheme, setTheme } from '/js/theme.js';

const THEMES = [
  { v: 'auto', label: '自動' },
  { v: 'light', label: 'ライト' },
  { v: 'dark', label: 'ダーク' },
];
const chev = `<span class="list-row__chev" aria-hidden="true">${icon('chevron-right', '', 20)}</span>`;

export default {
  tab: true, order: 3, label: '設定', key: 'SETTINGS', css: true,
  mount(el, { store }) {
    el.innerHTML = `<div class="st">
      <h1 class="large-title">設定</h1>
      <div class="list"><button class="list-row st-me" type="button" data-act="profile" data-r="me"></button></div>

      <h2 class="section-header">部屋</h2>
      <div class="list">
        <button class="list-row" type="button" data-act="invite">${iconTile('user-plus', 'var(--sys-green)')}
          <span class="grow st-t">友だちを招待</span><span class="st-val num" data-r="code"></span>${chev}</button>
      </div>

      <h2 class="section-header">外観</h2>
      <div class="list st-theme" role="radiogroup" aria-label="外観">
        ${THEMES.map((t) => `<button class="st-opt" type="button" role="radio" data-theme="${t.v}">
          <span class="st-prev st-prev--${t.v}" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="st-opt__l">${t.label}</span>
          <span class="st-radio" aria-hidden="true">${icon('check', '', 16)}</span>
        </button>`).join('')}
      </div>
      <p class="footnote st-note">「自動」はスマホやパソコンの設定に合わせます。選んだ外観はこの端末にだけ保存します。</p>

      <div class="list st-leave"><button class="list-row" type="button" data-act="leave">${iconTile('log-out', 'var(--sys-red)')}
        <span class="grow st-t st-red">部屋を出る</span></button></div>
    </div>`;
    const $ = (r) => el.querySelector(`[data-r="${r}"]`);
    let sig = '';

    function paintTheme() {
      const cur = getTheme();
      for (const b of el.querySelectorAll('.st-opt')) b.setAttribute('aria-checked', String(b.dataset.theme === cur));
    }

    function update({ room, me }) {
      if (!room || !me) return;
      const mine = juhachibanOf(room, me.id);
      const crowns = mine.filter((j) => isOreuta(room, j)).length;
      const s = `${me.id}|${me.name}|${mine.length}|${crowns}|${room.code}`;
      if (s === sig) return;
      sig = s;
      $('me').innerHTML = `${avatar(me, 'lg')}
        <span class="grow"><span class="st-name ellipsis">${esc(me.name)}</span>
          <span class="st-sub">推し曲 ${mine.length}曲 · おはこ ${crowns}曲</span>
          <span class="st-sub">名前の変更・部屋の切り替え</span></span>${chev}`;
      $('code').textContent = room.code;
    }

    el.addEventListener('click', (e) => {
      const opt = e.target.closest('.st-opt');
      if (opt) { setTheme(opt.dataset.theme); paintTheme(); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const { room } = store.state;
      if (!room) return;
      if (b.dataset.act === 'profile') store.emit('profile:open', {});
      else if (b.dataset.act === 'invite') store.emit('invite:open', { code: room.code, link: `${location.origin}/?room=${room.code}` });
      else if (b.dataset.act === 'leave') store.leaveRoom();
    });

    paintTheme();
    return { update, unmount() {} };
  },
};
