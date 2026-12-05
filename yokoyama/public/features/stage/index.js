// ステージ（タブ①）：いま歌っている曲・フェーダー採点・次の順番・曲を入れる。
// update(state) は SSE のたびに呼ばれるので、区画ごとに「署名」を比べて変わった所だけ作り直す。
import { esc, gsap } from '/js/util.js';
import { coverUrl } from '/js/api.js';
import { singing, queue, member, chLabel, fmtLen } from '/js/selectors.js';
import { createListenerDesk, createMonitorDesk } from './desk.js';
import { createAdd } from './add.js';

const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

/** ジャケットが無い曲のためのレコード盤（細い溝のヘアライン＋中央ラベルに頭文字） */
function disc(title) {
  let g = '';
  for (let r = 30; r <= 58; r += 2.5) g += `<circle cx="60" cy="60" r="${r}"/>`;
  return `<svg class="nw-disc" viewBox="0 0 120 120" aria-hidden="true">
    <circle class="nw-disc__edge" cx="60" cy="60" r="59"/><g class="nw-disc__grooves">${g}</g>
    <path class="nw-disc__glint" d="M60 4 A56 56 0 0 1 108 32"/>
    <g class="nw-disc__center"><circle class="nw-disc__label" cx="60" cy="60" r="22"/><circle class="nw-disc__hole" cx="60" cy="60" r="2.5"/>
    <text x="60" y="54" text-anchor="middle">${esc([...(title || '?')][0])}</text></g></svg>`;
}

function cover(song) {
  const url = coverUrl(song.releaseId);
  return `<div class="nw-cover">${disc(song.title)}${url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;
}

function nowHtml(room, me, cur, next) {
  if (!cur) {
    const nm = next && member(room, next.memberId);
    return `
      <div class="panel nw nw--off">
        <div class="nw-top"><span class="nw-lamp label">ON AIR</span><span class="label">STANDBY</span></div>
        <div class="nw-body">
          ${cover({ title: next?.song.title || '—' })}
          <div class="grow">
            <p class="nw-idle">マイクが空いています</p>
            ${next ? `<p class="nw-nexttxt">つぎは <span class="ch${nm?.id === me.id ? ' ch--me' : ''}">${chLabel(nm)}</span> ${esc(nm?.name || '?')}<br><b>${esc(next.song.title)}</b></p>`
              : '<p class="nw-nexttxt">順番が空です。下の十八番から1曲入れてください</p>'}
          </div>
        </div>
        ${next ? `<button class="btn btn--live nw-cue" type="button" data-act="singing" data-id="${next.id}">${nm?.id === me.id ? '自分の番をはじめる' : `${esc(nm?.name || '次の人')}を指名して、はじめる`}</button>` : ''}
      </div>`;
  }
  const m = member(room, cur.memberId);
  const mine = cur.memberId === me.id;
  return `
    <div class="panel nw nw--on${mine ? ' nw--mine' : ''}">
      <div class="nw-top">
        <span class="onair">ON AIR</span>
        <span class="nw-time label"><span class="num nw-el">00:00</span> / <span class="num">${fmtLen(cur.song.lengthMs)}</span></span>
      </div>
      <div class="nw-body">
        ${cover(cur.song)}
        <div class="grow">
          <div class="nw-who"><span class="ch${mine ? ' ch--me' : ''}">${chLabel(m)}</span><span class="nw-name ellipsis">${esc(m?.name || '?')}</span>${mine ? '<span class="nw-you">あなたの番</span>' : ''}</div>
          <h2 class="nw-title">${esc(cur.song.title)}</h2>
          <p class="nw-artist ellipsis">${esc(cur.song.artist)}</p>
        </div>
      </div>
      <div class="nw-prog" aria-hidden="true"><span class="nw-prog__bar"></span></div>
      <div class="nw-actions">
        <button class="btn btn--sm" type="button" data-act="done" data-id="${cur.id}">歌い終わった</button>
        <button class="btn btn--sm btn--ghost" type="button" data-act="skipped" data-id="${cur.id}">とばす</button>
      </div>
    </div>`;
}

function queueHtml(room, me, list) {
  if (!list.length) return `<div class="qu"><div class="qu-head"><span class="label-ja">つぎの順番</span><span class="label num">0</span></div><p class="qu-empty">まだ入っていません</p></div>`;
  return `
    <div class="qu">
      <div class="qu-head"><span class="label-ja">つぎの順番</span><span><span class="label num">${String(list.length).padStart(2, '0')}</span> <span class="label-ja">曲</span></span></div>
      <ol class="qu-list">${list.map((p, i) => {
        const m = member(room, p.memberId);
        return `<li class="qu-row" data-id="${p.id}">
          <span class="num qu-i">${String(i + 1).padStart(2, '0')}</span>
          <span class="ch${m?.id === me.id ? ' ch--me' : ''}">${chLabel(m)}</span>
          <div class="grow"><div class="qu-t ellipsis">${esc(p.song.title)}</div><div class="qu-a ellipsis">${esc(m?.name || '?')} ・ ${esc(p.song.artist)}</div></div>
          <button class="btn btn--sm" type="button" data-act="singing" data-id="${p.id}">歌う</button>
          <button class="qu-skip" type="button" data-act="skipped" data-id="${p.id}">とばす</button>
        </li>`;
      }).join('')}</ol>
    </div>`;
}

export default {
  tab: true, order: 1, label: 'ステージ', key: 'STAGE', css: true,
  mount(el, ctx) {
    el.innerHTML = `<div class="st"><div class="st-now"></div><div class="st-desk-host"></div><div class="st-queue"></div><div class="st-add"></div></div>`;
    const $ = (s) => el.querySelector(s);
    const nowEl = $('.st-now'), deskEl = $('.st-desk-host'), queueEl = $('.st-queue');
    const add = createAdd($('.st-add'), ctx);
    const sig = {};
    let desk = null, cur = null;

    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const st = ctx.store.state;
      b.disabled = true;
      try { await ctx.api.setState(st.room.code, st.me.id, b.dataset.id, b.dataset.act); }
      catch { ctx.toast('操作できませんでした（だれかが先に動かしたかも）'); }
      b.disabled = false;
    });

    const tick = () => {
      const elp = nowEl.querySelector('.nw-el');
      if (!cur || !elp) return;
      const ms = Date.now() - (cur.startedAt || Date.now());
      elp.textContent = mmss(ms);
      const bar = nowEl.querySelector('.nw-prog__bar');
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

      const nSig = cur ? `on:${cur.id}:${cur.memberId === me.id}` : `off:${next?.id || ''}`;
      if (nSig !== sig.now) {
        sig.now = nSig;
        nowEl.innerHTML = nowHtml(room, me, cur, next);
        nowEl.classList.toggle('has-len', !!cur?.song.lengthMs);
        tick();
        if (g) g.from(nowEl.querySelectorAll('.nw-top, .nw-cover, .nw-body .grow > *, .nw-cue, .nw-actions'),
          { autoAlpha: 0, y: 10, duration: 0.6, stagger: 0.05, ease: 'expo.out' });
      }

      const role = !cur ? 'none' : cur.memberId === me.id ? 'singer' : 'listener';
      const dSig = `${cur?.id || ''}:${role}`;
      if (dSig !== sig.desk) {
        sig.desk = dSig;
        desk?.destroy(); desk = null;
        if (role === 'listener') desk = createListenerDesk(deskEl, ctx, cur);
        if (role === 'singer') desk = createMonitorDesk(deskEl, ctx, cur);
        if (desk && g) g.from(deskEl.firstElementChild, { autoAlpha: 0, y: 16, duration: 0.7, ease: 'expo.out' });
      } else desk?.update(cur, room);

      const qSig = list.map((p) => `${p.id}:${p.memberId}`).join(',') + `|${me.id}`;
      if (qSig !== sig.queue) {
        const before = new Set([...queueEl.querySelectorAll('.qu-row')].map((r) => r.dataset.id));
        sig.queue = qSig;
        queueEl.innerHTML = queueHtml(room, me, list);
        const fresh = [...queueEl.querySelectorAll('.qu-row')].filter((r) => before.size && !before.has(r.dataset.id));
        if (g && fresh.length) g.from(fresh, { autoAlpha: 0, x: -14, duration: 0.6, ease: 'expo.out', stagger: 0.06 });
      }

      add.update(state);
      ctx.badge('stage', role === 'listener' && !cur.ratings?.[me.id]);
    }

    return {
      update,
      unmount() { clearInterval(timer); desk?.destroy(); add.destroy(); },
    };
  },
};
