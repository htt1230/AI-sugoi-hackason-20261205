// ステージ（タブ①）：いま歌っている曲・採点・次の順番・曲を入れる。iOS の部品（カード・inset grouped リスト）で組む。
// update(state) はポーリングのたびに呼ばれるので、区画ごとに「署名」を比べて変わった所だけ作り直す。
import { esc, gsap, icon, avatar } from '/js/util.js';
import { coverUrl } from '/js/api.js';
import { singing, queue, member } from '/js/selectors.js';
import { createListenerDesk, createMonitorDesk } from './desk.js';
import { createAdd } from './add.js';
import { openRoulette } from './roulette.js';

const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function cover(song) {
  const url = coverUrl(song.releaseId, 500);
  return `<div class="np-cover">${icon('music')}${url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;
}

function nowHtml(room, me, cur, next) {
  if (!cur) {
    const nm = next && member(room, next.memberId);
    return `
      <div class="card np np--off">
        <div class="np-mic">${icon('mic')}</div>
        <p class="np-idle">マイクが空いています</p>
        ${next
          ? `<p class="subhead np-nexttxt">次は ${nm?.id === me.id ? 'あなた' : `${esc(nm?.name || '?')}さん`}「${esc(next.song.title)}」</p>`
          : '<p class="subhead np-nexttxt">順番が空です。下から曲を入れるか、ルーレットで決めましょう</p>'}
        <div class="np-cta">
          ${next ? `<button class="btn btn--primary btn--block" type="button" data-act="singing" data-id="${esc(next.id)}">歌いはじめる</button>` : ''}
          <button class="btn ${next ? 'btn--ghost' : 'btn--primary'} btn--block" type="button" data-roulette>${icon('shuffle')}ルーレットで決める</button>
        </div>
      </div>`;
  }
  const m = member(room, cur.memberId);
  const mine = cur.memberId === me.id;
  const len = cur.song.lengthMs;
  return `
    <div class="card np np--on">
      <div class="np-body">
        ${cover(cur.song)}
        <div class="grow np-text">
          <span class="onair">歌唱中</span>
          <h2 class="np-title">${esc(cur.song.title)}</h2>
          <p class="subhead ellipsis">${esc(cur.song.artist)}</p>
        </div>
      </div>
      ${len ? `<div class="np-prog" aria-hidden="true"><span class="np-prog__bar"></span></div>
        <div class="np-times caption num"><span class="np-el">0:00</span><span>${mmss(len)}</span></div>` : ''}
      <div class="np-foot">
        ${avatar(m, 'sm')}
        <span class="grow np-who ellipsis">${mine ? 'あなたの番' : `${esc(m?.name || '?')}さん`}${len ? '' : ` ・ <span class="num np-el">0:00</span>`}</span>
        <button class="btn btn--sm" type="button" data-act="done" data-id="${esc(cur.id)}">終わった</button>
      </div>
    </div>`;
}

function queueHtml(room, me, list) {
  const rows = list.map((p) => {
    const m = member(room, p.memberId);
    return `<div class="list-row qu-row" data-id="${esc(p.id)}" style="--sep-inset: 64px">
      ${avatar(m)}
      <div class="grow"><div class="qu-t ellipsis">${esc(p.song.title)}</div><div class="qu-a ellipsis">${esc(p.song.artist)} ・ ${m?.id === me.id ? 'あなた' : esc(m?.name || '?')}</div></div>
      <button class="btn btn--sm" type="button" data-act="singing" data-id="${esc(p.id)}">歌う</button>
      <button class="link qu-skip" type="button" data-act="skipped" data-id="${esc(p.id)}">とばす</button>
    </div>`;
  }).join('');
  return `
    <h2 class="section-header">次の順番${list.length ? `<span class="num"> ・ ${list.length}曲</span>` : ''}</h2>
    <div class="list">${rows || '<div class="list-row"><span class="footnote">まだ入っていません</span></div>'}</div>`;
}

export default {
  tab: true, order: 1, label: 'ステージ', key: 'STAGE', css: true,
  mount(el, ctx) {
    el.innerHTML = `<div class="st"><h1 class="large-title">ステージ</h1><div class="st-now"></div><div class="st-desk"></div><div class="st-queue"></div><div class="st-add"></div></div>`;
    const $ = (s) => el.querySelector(s);
    const nowEl = $('.st-now'), deskEl = $('.st-desk'), queueEl = $('.st-queue');
    const add = createAdd($('.st-add'), ctx);
    const sig = {};
    let desk = null, cur = null, roulette = null;

    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-roulette]')) { roulette = openRoulette(ctx); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const st = ctx.store.state;
      b.disabled = true;
      try {
        await ctx.api.setState(st.room.code, st.me.id, b.dataset.id, b.dataset.act);
        if (b.dataset.act === 'singing') ctx.store.emit('pulse', { kind: 'start', strength: 1.2 });
      } catch { ctx.toast('操作できませんでした（だれかが先に動かしたかも）'); }
      b.disabled = false;
    });

    const tick = () => {
      if (!cur) return;
      const ms = Date.now() - (cur.startedAt || Date.now());
      for (const e of nowEl.querySelectorAll('.np-el')) e.textContent = mmss(ms);
      const bar = nowEl.querySelector('.np-prog__bar');
      if (bar && cur.song.lengthMs) bar.style.transform = `scaleX(${Math.min(1, ms / cur.song.lengthMs)})`;
    };
    const timer = setInterval(tick, 1000);

    function update(state) {
      const { room, me } = state;
      if (!room || !me) return;
      cur = singing(room);
      const list = queue(room);
      const next = list[0] || null;
      const g = gsap();

      const nSig = cur ? `on:${cur.id}:${cur.memberId === me.id}` : `off:${next?.id || ''}:${next?.memberId === me.id}`;
      if (nSig !== sig.now) {
        sig.now = nSig;
        nowEl.innerHTML = nowHtml(room, me, cur, next);
        tick();
        if (g) g.from(nowEl.firstElementChild, { autoAlpha: 0, y: 8, duration: 0.3, ease: 'power2.out' });
      }

      const role = !cur ? 'none' : cur.memberId === me.id ? 'singer' : 'listener';
      const dSig = `${cur?.id || ''}:${role}`;
      if (dSig !== sig.desk) {
        sig.desk = dSig;
        desk?.destroy(); desk = null;
        if (role === 'listener') desk = createListenerDesk(deskEl, ctx, cur);
        if (role === 'singer') desk = createMonitorDesk(deskEl, ctx, cur);
        if (desk && g) g.from(deskEl.children, { autoAlpha: 0, y: 10, duration: 0.3, ease: 'power2.out', delay: 0.05 });
      } else desk?.update(cur, room);

      const qSig = list.map((p) => `${p.id}:${p.memberId}`).join(',') + `|${me.id}`;
      if (qSig !== sig.queue) {
        const before = new Set([...queueEl.querySelectorAll('.qu-row')].map((r) => r.dataset.id));
        sig.queue = qSig;
        queueEl.innerHTML = queueHtml(room, me, list);
        const fresh = [...queueEl.querySelectorAll('.qu-row')].filter((r) => before.size && !before.has(r.dataset.id));
        if (g && fresh.length) g.from(fresh, { autoAlpha: 0, y: -6, duration: 0.28, ease: 'power2.out', stagger: 0.04 });
      }

      add.update(state);
    }

    return {
      update,
      unmount() { clearInterval(timer); desk?.destroy(); add.destroy(); roulette?.close(); },
    };
  },
};
