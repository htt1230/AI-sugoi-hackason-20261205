// 最初の画面：部屋を作る／コードで入る／見本の部屋 DEMO。?room=XXXX があれば「招待されています」で名前だけ聞く。
// 名前は自分のチャンネルの頭に貼るマスキングテープに書く（入力すると卓のテープとフェーダーが動く）。
import { esc, gsap } from '../../js/util.js';
import { deskHtml, runDesk } from './desk.js';

const MIN_STRIPS = 6;

export default {
  css: true,
  mount(el, { api, store, toast }) {
    const urlCode = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 4);
    let mode = urlCode ? 'invite' : 'home';   // home | join | invite
    let invite = null;                          // { room } 招待先
    let desk = null, busy = false, dead = false;
    let name = '';

    function strips() {
      const ms = invite ? Object.values(invite.room.members).sort((a, b) => a.channel - b.channel) : [];
      const list = ms.map((m) => ({ name: m.name }));
      list.push({ me: true, name: '' });
      while (list.length < MIN_STRIPS) list.push({});
      return list.slice(0, 8);
    }
    const myCh = () => `CH${String((invite ? Object.keys(invite.room.members).length : 0) + 1).padStart(2, '0')}`;

    function render() {
      desk?.stop();
      const s = strips();
      const deskTitle = invite ? invite.room.name : '新しい卓';
      el.innerHTML = `
        <div class="rm">
          <header class="rm-head">
            <div class="rm-brand"><span class="rm-brand__mark">JUHACHI</span><span class="rm-brand__sub">十八番ミキサー</span></div>
            ${mode === 'invite' ? `
              <p class="rm-invite"><span class="onair">招待されています</span></p>
              <div class="rm-codeview num" aria-label="部屋コード">${[...(invite?.room.code || urlCode)].map((c) => `<span>${esc(c)}</span>`).join('')}</div>
              <p class="rm-lede"><b>${esc(invite?.room.name || '…')}</b> の卓に、あなたのチャンネル <b class="mono">${myCh()}</b> が空いています。名前を書いて入るだけ。</p>`
            : `
              <h1 class="rm-title"><ruby>十八番<rt>おはこ</rt></ruby>、<br>かぶってない？</h1>
              <p class="rm-lede">みんなの十八番を一枚の卓に貼っておく、カラオケのミキサー。歌ったら、フェーダーで採点。</p>`}
          </header>
          ${deskHtml({ title: deskTitle, strips: s })}
          <div class="rm-form">
            <label class="rm-namefield">
              <span class="label-ja">テープに名前を書く <span class="mono rm-namefield__ch">→ ${myCh()}</span></span>
              <input class="field rm-name" id="rm-name" maxlength="16" autocomplete="nickname" placeholder="なまえ" value="${esc(name)}">
            </label>
            ${mode === 'invite' ? `
              <button class="btn btn--live rm-go" id="rm-join">${myCh()} で入る</button>
              <button class="rm-link" id="rm-leave">この部屋ではなく、自分で部屋をつくる</button>`
            : `
              <div class="rm-actions">
                <button class="btn btn--live rm-go" id="rm-create">部屋をつくる</button>
                <button class="btn rm-go" id="rm-joinmode" aria-expanded="${mode === 'join'}">コードで入る</button>
              </div>
              <div class="rm-coderow" ${mode === 'join' ? '' : 'hidden'}>
                <input class="rm-code num" id="rm-code" maxlength="4" inputmode="latin" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="····" aria-label="部屋コード4文字">
                <button class="btn btn--live" id="rm-join">入る</button>
              </div>
              <button class="rm-demo" id="rm-demo">
                <span class="rm-demo__k mono">DEMO</span>
                <span class="rm-demo__t">見本の部屋で試す<small>金曜の二次会 ・ 4人が歌っている途中</small></span>
                <span class="rm-demo__arrow mono" aria-hidden="true">→</span>
              </button>`}
          </div>
        </div>`;
      desk = runDesk(el.querySelector('.rm-desk'), s);
      desk.setMe(name);
      wire();
      intro();
    }

    function intro() {
      const G = gsap();
      if (!G || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      G.timeline({ defaults: { ease: 'power3.out' } })
        .from(el.querySelectorAll('.rm-head > *'), { y: 14, autoAlpha: 0, duration: 0.6, stagger: 0.07 }, 0)
        .from(el.querySelectorAll('.rm-form > *'), { y: 10, autoAlpha: 0, duration: 0.5, stagger: 0.06 }, 0.55);
    }

    async function enter(fn) {
      if (busy) return;
      busy = true;
      el.querySelector('.rm').classList.add('is-busy');
      try {
        const r = await fn();
        await desk?.exit();
        if (!dead) store.enterRoom(r.room, r.me);
      } catch (e) {
        busy = false;
        el.querySelector('.rm')?.classList.remove('is-busy');
        toast(e?.status === 404 ? 'その部屋は見つかりません' : '入れませんでした。もう一度どうぞ');
      }
    }
    const needName = () => {
      if (name) return false;
      desk?.shake(); el.querySelector('#rm-name')?.focus(); toast('テープに名前を書いてください');
      return true;
    };

    function wire() {
      const $ = (s) => el.querySelector(s);
      const nameEl = $('#rm-name');
      nameEl.addEventListener('input', () => { name = nameEl.value.trim(); desk.setMe(name); desk.bump(); });
      nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') $(mode === 'home' ? '#rm-create' : '#rm-join')?.click(); });
      $('#rm-create')?.addEventListener('click', () => { if (!needName()) enter(() => api.createRoom('カラオケ', name)); });
      $('#rm-joinmode')?.addEventListener('click', () => {
        mode = mode === 'join' ? 'home' : 'join';
        const row = $('.rm-coderow');
        row.hidden = mode !== 'join';
        $('#rm-joinmode').setAttribute('aria-expanded', mode === 'join');
        if (mode === 'join') { gsap()?.from(row, { y: -8, autoAlpha: 0, duration: 0.35, ease: 'power3.out' }); $('#rm-code').focus(); }
      });
      const codeEl = $('#rm-code');
      codeEl?.addEventListener('input', () => { codeEl.value = codeEl.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 4); });
      codeEl?.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#rm-join').click(); });
      $('#rm-join')?.addEventListener('click', () => {
        const code = mode === 'invite' ? (invite?.room.code || urlCode) : codeEl.value;
        if (code.length !== 4) { toast('部屋コードは4文字です'); codeEl?.focus(); return; }
        if (!needName()) enter(() => api.joinRoom(code, name));
      });
      $('#rm-leave')?.addEventListener('click', () => {
        history.replaceState(null, '', location.pathname);
        mode = 'home'; invite = null; render();
      });
      $('#rm-demo')?.addEventListener('click', () => enter(async () => { await api.resetDemo(); return api.joinRoom('DEMO', name || 'はると'); }));
    }

    if (mode !== 'invite') render();
    else {
      api.getRoom(urlCode).then(({ room }) => { if (!dead) { invite = { room }; render(); } })
        .catch(() => {
          if (dead) return;
          toast(`部屋 ${urlCode} は見つかりませんでした`);
          history.replaceState(null, '', location.pathname);
          mode = 'home'; render();
        });
    }

    return { unmount() { dead = true; desk?.stop(); } };
  },
};
