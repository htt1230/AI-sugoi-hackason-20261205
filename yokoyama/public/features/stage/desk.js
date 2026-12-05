// 卓の下半分：聞き手は「自分のフェーダー＋みんなの平均の針＋タグ＋拍手」、歌う本人は「みんなのフェーダーが上がっていく様子」。
import { esc, gsap } from '/js/util.js';
import { members, chLabel, scoreOf } from '/js/selectors.js';
import { createFader, createNeedle } from './fader.js';

const cheerTotal = (perf) => Object.values(perf.cheers || {}).reduce((a, b) => a + b, 0);
const chNum = (m) => String(m?.channel ?? 0).padStart(2, '0');

/** 拍手ボタン（連打を数えて、止まったらまとめて送る） */
function wireCheer(root, ctx, getPerf) {
  const btn = root.querySelector('.dk-cheer__btn');
  const out = root.querySelector('.dk-cheer__n');
  let pending = 0, timer = 0, server = 0;
  const show = () => { out.textContent = String(server + pending).padStart(3, '0'); };
  const flush = async () => {
    const st = ctx.store.state, perf = getPerf();
    while (pending > 0) {
      const n = Math.min(20, pending);
      pending -= n;
      try { const r = await ctx.api.cheer(st.room.code, st.me.id, perf.id, n); if (r?.cheers) server = Object.values(r.cheers).reduce((a, b) => a + b, 0); }
      catch (e) { pending = 0; if (e.body?.error !== 'not_singing') ctx.toast('拍手を送れませんでした'); }
    }
    show();
  };
  btn?.addEventListener('click', () => {
    pending++;
    show();
    const g = gsap();
    if (g) {
      g.fromTo(btn, { scale: 0.92 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1,0.4)' });
      g.fromTo(out, { y: -4 }, { y: 0, duration: 0.3, ease: 'power2.out' });
    }
    clearTimeout(timer);
    timer = setTimeout(flush, 380);
  });
  return { set(total) { server = total; show(); }, destroy() { clearTimeout(timer); if (pending) flush(); } };
}

const CHEER_HTML = `
  <div class="dk-cheer">
    <button class="btn dk-cheer__btn" type="button"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 11 L9 4 M8 12 L13 3 M11 13 L16 6 M4 15 Q10 19 16 12"/></svg>拍手</button>
    <span class="dk-cheer__tot"><span class="label">CLAP</span><span class="num dk-cheer__n">000</span></span>
  </div>`;

export function createListenerDesk(host, ctx, perf0) {
  const tagsAll = ctx.store.state.meta.ratingTags || [];
  host.innerHTML = `
    <div class="panel st-desk st-desk--listen">
      <div class="dk-head">
        <span class="label-ja">あなたのフェーダー</span>
        <span class="dk-state label-ja"></span>
      </div>
      <div class="dk-grid">
        <div class="dk-strip"></div>
        <div class="dk-side">
          <div class="dk-read"><span class="num dk-val">00</span><span class="dk-unit num">/100</span></div>
          <p class="dk-status">つまみを上げて、離すと確定</p>
          <div class="dk-needle"></div>
          <p class="dk-count"></p>
          ${CHEER_HTML}
        </div>
      </div>
      <div class="dk-tags" role="group" aria-label="タグ（3つまで）">
        ${tagsAll.map((t) => `<button class="chip" type="button" aria-pressed="false" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}
      </div>
    </div>`;
  const root = host.firstElementChild;
  const val = root.querySelector('.dk-val');
  const status = root.querySelector('.dk-status');
  const stateEl = root.querySelector('.dk-state');
  const countEl = root.querySelector('.dk-count');
  let perf = perf0;
  let tags = [];
  let tagTimer = 0;
  const me = () => ctx.store.state.me;
  const mine0 = perf0.ratings?.[me().id];
  if (mine0) tags = [...(mine0.tags || [])];

  const needle = createNeedle(root.querySelector('.dk-needle'), { label: 'MIX AVG' });
  const fader = createFader(root.querySelector('.dk-strip'), {
    value: mine0?.score ?? null,
    onMove: () => { status.textContent = '離すと確定'; },
    onCommit: (v) => send(v),
  });
  root.querySelector('.dk-strip').addEventListener('fader:display', (e) => {
    val.textContent = String(e.detail).padStart(2, '0');
    val.classList.toggle('is-hot', e.detail >= 80);
  });
  const cheer = wireCheer(root, ctx, () => perf);

  async function send(v) {
    const st = ctx.store.state;
    status.textContent = '送信中…';
    try {
      await ctx.api.rate(st.room.code, st.me.id, perf.id, { score: v, tags });
      fader.setRated(v);
      ctx.store.emit('pulse', { kind: 'fader', strength: v / 100 });
      status.textContent = `確定 ${v}。動かせば上書き`;
      root.classList.remove('is-commit'); void root.offsetWidth; root.classList.add('is-commit');
      needle.kick(5 + v / 12);
    } catch (e) {
      status.textContent = '送れませんでした。もう一度離してください';
      ctx.toast(e.body?.error === 'not_rateable' ? 'まだ採点できない曲です' : '採点を送れませんでした');
    }
  }

  root.querySelector('.dk-tags').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const t = b.dataset.tag;
    if (tags.includes(t)) tags = tags.filter((x) => x !== t);
    else if (tags.length < 3) tags = [...tags, t];
    else { ctx.toast('タグは3つまで'); return; }
    paintTags();
    if (fader.committed != null) { clearTimeout(tagTimer); tagTimer = setTimeout(() => send(fader.committed), 450); }
    else status.textContent = 'タグはフェーダーを離したときに一緒に送ります';
  });
  function paintTags() {
    for (const b of root.querySelectorAll('.dk-tags .chip')) b.setAttribute('aria-pressed', String(tags.includes(b.dataset.tag)));
  }
  paintTags();

  function update(p, room) {
    perf = p;
    const s = scoreOf(p);
    const mine = p.ratings?.[me().id];
    fader.setRated(mine?.score ?? null);
    const others = members(room).filter((m) => m.id !== p.memberId);
    countEl.innerHTML = `<span class="num">${s.count}/${others.length}</span> 人が採点${s.avg != null ? ` ・ 平均 <span class="num">${s.avg.toFixed(1)}</span>` : ''}`;
    needle.set(s.avg);
    stateEl.textContent = mine ? `確定済み ${mine.score}` : '未採点';
    stateEl.classList.toggle('is-done', !!mine);
    if (mine && !fader.dragging && status.textContent.startsWith('つまみ')) status.textContent = `確定 ${mine.score}。動かせば上書き`;
    fader.setGhosts(mine ? Object.entries(p.ratings).filter(([id]) => id !== me().id)
      .map(([id, r]) => ({ v: r.score, ch: chNum(room.members[id]) })) : []);
    cheer.set(cheerTotal(p));
  }
  update(perf0, ctx.store.state.room);
  return { update, get busy() { return fader.dragging; }, destroy() { clearTimeout(tagTimer); cheer.destroy(); needle.destroy(); fader.destroy(); host.innerHTML = ''; } };
}

/** 歌う本人の画面：ほかのメンバーのフェーダーが SSE で届くたびに上がる */
export function createMonitorDesk(host, ctx, perf0) {
  const MT = 12, MB = 150, yOf = (v) => MB - (v / 100) * (MB - MT);
  const strip = (m) => {
    let t = '';
    for (let v = 0; v <= 100; v += 10) t += `<line class="mn-tick${v % 50 === 0 ? ' is-major' : ''}" x1="${v % 50 ? 14 : 10}" x2="19" y1="${yOf(v)}" y2="${yOf(v)}"/><line class="mn-tick${v % 50 === 0 ? ' is-major' : ''}" x1="29" x2="${v % 50 ? 34 : 38}" y1="${yOf(v)}" y2="${yOf(v)}"/>`;
    return `
      <div class="mn-strip" data-id="${m.id}">
        <span class="num mn-val">--</span>
        <svg viewBox="0 0 48 162" aria-hidden="true">${t}
          <rect class="mn-groove" x="21" y="${MT - 4}" width="6" height="${MB - MT + 8}" rx="3"/>
          <line class="mn-level" x1="24" x2="24" y1="${MB}" y2="${MB}"/>
          <g class="mn-knob" transform="translate(0 ${MB})"><rect x="9" y="-8" width="30" height="16" rx="2"/><line x1="11" x2="37" y1="0" y2="0"/></g>
        </svg>
        <span class="ch">${chLabel(m)}</span>
        <span class="mn-name ellipsis">${esc(m.name)}</span>
      </div>`;
  };
  const room0 = ctx.store.state.room;
  const others = members(room0).filter((m) => m.id !== perf0.memberId);
  host.innerHTML = `
    <div class="panel st-desk st-desk--mon">
      <div class="dk-head"><span class="label-ja">みんなのフェーダー</span><span class="dk-state label-ja mn-count"></span></div>
      <p class="mn-lead">みんなのフェーダーが、ここに上がってきます</p>
      <div class="mn-grid">
        <div class="mn-strips">${others.map(strip).join('')}</div>
        <div class="mn-side">
          <div class="dk-needle"></div>
          <div class="dk-read"><span class="num dk-val">--</span><span class="dk-unit num">AVG</span></div>
          <div class="mn-clap"><span class="label">CLAP</span><span class="num mn-clap__n">000</span></div>
        </div>
      </div>
    </div>`;
  const root = host.firstElementChild;
  const needle = createNeedle(root.querySelector('.dk-needle'), { label: 'MIX AVG' });
  const shown = {};   // memberId → 表示中の値
  let lastClap = null;

  function moveStrip(el, v, isNew) {
    const knob = el.querySelector('.mn-knob'), level = el.querySelector('.mn-level'), out = el.querySelector('.mn-val');
    const o = { v: shown[el.dataset.id] ?? 0 };
    const draw = () => {
      const y = yOf(o.v);
      knob.setAttribute('transform', `translate(0 ${y.toFixed(2)})`);
      level.setAttribute('y2', y.toFixed(2));
      out.textContent = String(Math.round(o.v)).padStart(2, '0');
    };
    const g = gsap();
    if (g) g.to(o, { v, duration: isNew ? 1.6 : 0.6, ease: isNew ? 'elastic.out(1,0.45)' : 'power3.out', onUpdate: draw });
    else { o.v = v; draw(); }
    shown[el.dataset.id] = v;
    el.classList.add('is-in');
    el.classList.toggle('is-hot', v >= 80);
    if (isNew) { el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new'); }
  }

  function update(p) {
    const s = scoreOf(p);
    for (const el of root.querySelectorAll('.mn-strip')) {
      const r = p.ratings?.[el.dataset.id];
      if (r && shown[el.dataset.id] !== r.score) moveStrip(el, r.score, shown[el.dataset.id] == null);
    }
    root.querySelector('.mn-count').textContent = `${s.count}/${others.length} 人`;
    const v = root.querySelector('.dk-val');
    v.textContent = s.avg != null ? s.avg.toFixed(1) : '--';
    v.classList.toggle('is-hot', (s.avg ?? 0) >= 80);
    needle.set(s.avg);
    const clap = cheerTotal(p);
    const out = root.querySelector('.mn-clap__n');
    out.textContent = String(clap).padStart(3, '0');
    if (lastClap != null && clap > lastClap) { needle.kick(3); gsap()?.fromTo(out, { scale: 1.35 }, { scale: 1, duration: 0.5, ease: 'power3.out' }); }
    lastClap = clap;
  }
  update(perf0);
  return { update, busy: false, destroy() { needle.destroy(); host.innerHTML = ''; } };
}
