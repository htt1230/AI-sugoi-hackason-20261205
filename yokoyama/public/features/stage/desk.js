// 採点の区画：聞き手は「縦スライダー＋大きな数字＋みんなの平均＋拍手＋タグ」、歌う本人は「みんなの採点」の横棒リスト。
import { esc, gsap, icon, avatar } from '/js/util.js';
import { members, scoreOf } from '/js/selectors.js';
import { createFader, HOT } from './fader.js';

/** 数字を数え上げる（rAF。止まっても最後は必ず正しい値になるよう、終わりに直接入れる） */
export function countUp(el, from, to, ms, fmt = (v) => String(Math.round(v))) {
  const t0 = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(from + (to - from) * ease(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(() => { el.textContent = fmt(to); }, ms + 120);
}

const cheerTotal = (perf) => Object.values(perf.cheers || {}).reduce((a, b) => a + b, 0);
const CHECK = icon('circle-check', '', 16);

/** 拍手ボタン（連打を数えて、止まったら 380ms 後にまとめて送る） */
function wireCheer(root, ctx, getPerf) {
  const btn = root.querySelector('.rt-cheer');
  const out = root.querySelector('.rt-cheer__n');
  let pending = 0, timer = 0, server = 0;
  const show = () => { if (out) out.textContent = String(server + pending); };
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
    gsap()?.fromTo(btn, { scale: 0.94 }, { scale: 1, duration: 0.28, ease: 'power2.out' });
    clearTimeout(timer);
    timer = setTimeout(flush, 380);
  });
  return { set(total) { server = total; show(); }, destroy() { clearTimeout(timer); if (pending) flush(); } };
}

export function createListenerDesk(host, ctx, perf0) {
  const tagsAll = ctx.store.state.meta.ratingTags || [];
  host.innerHTML = `
    <h2 class="section-header">採点</h2>
    <div class="card rt">
      <div class="rt-grid">
        <div class="rt-strip"></div>
        <div class="rt-side">
          <div class="rt-read"><span class="rt-val num">0</span><span class="rt-unit">点</span></div>
          <p class="rt-status footnote">なぞって上下、離すと送信</p>
          <div class="rt-avg">
            <span class="footnote">みんなの平均</span>
            <span class="rt-avg__v num is-empty">まだありません</span>
            <span class="rt-count caption"></span>
          </div>
          <button class="btn rt-cheer" type="button" aria-label="拍手">${icon('hand-heart', '', 20)}<span>拍手</span><span class="rt-cheer__n num">0</span></button>
        </div>
      </div>
      <div class="rt-tags-wrap">
        <p class="footnote rt-tags-label">ひとこと（3つまで）</p>
        <div class="rt-tags" role="group" aria-label="タグ（3つまで）">
          ${tagsAll.map((t) => `<button class="chip" type="button" aria-pressed="false" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}
        </div>
      </div>
    </div>`;
  const root = host.querySelector('.rt');
  const val = root.querySelector('.rt-val');
  const status = root.querySelector('.rt-status');
  const avgEl = root.querySelector('.rt-avg__v');
  const countEl = root.querySelector('.rt-count');
  let perf = perf0;
  let tags = [];
  let tagTimer = 0;
  const me = () => ctx.store.state.me;
  const mine0 = perf0.ratings?.[me().id];
  if (mine0) tags = [...(mine0.tags || [])];

  const setStatus = (html, done = false) => { status.innerHTML = html; status.classList.toggle('is-done', done); };
  const fader = createFader(root.querySelector('.rt-strip'), {
    value: mine0?.score ?? null,
    onMove: () => setStatus('離すと送信'),
    onCommit: (v) => send(v),
  });
  root.querySelector('.rt-strip').addEventListener('fader:display', (e) => {
    val.textContent = String(e.detail);
    val.classList.toggle('is-hot', e.detail >= HOT);
  });
  const cheer = wireCheer(root, ctx, () => perf);

  async function send(v) {
    const st = ctx.store.state;
    setStatus('送信中…');
    try {
      await ctx.api.rate(st.room.code, st.me.id, perf.id, { score: v, tags });
      fader.setRated(v);
      ctx.store.emit('pulse', { kind: 'fader', strength: v / 100 });
      setStatus(`${CHECK}送信済み`, true);
      gsap()?.fromTo(val, { scale: 1.08 }, { scale: 1, duration: 0.3, ease: 'power2.out' });
    } catch (e) {
      setStatus('送れませんでした。もう一度離してください');
      ctx.toast(e.body?.error === 'not_rateable' ? 'まだ採点できない曲です' : '採点を送れませんでした');
    }
  }

  root.querySelector('.rt-tags').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const t = b.dataset.tag;
    if (tags.includes(t)) tags = tags.filter((x) => x !== t);
    else if (tags.length < 3) tags = [...tags, t];
    else { ctx.toast('タグは3つまでです'); return; }
    paintTags();
    if (fader.committed != null) { clearTimeout(tagTimer); tagTimer = setTimeout(() => send(fader.committed), 450); }
    else setStatus('タグは点数と一緒に送ります');
  });
  function paintTags() {
    for (const b of root.querySelectorAll('.rt-tags .chip')) b.setAttribute('aria-pressed', String(tags.includes(b.dataset.tag)));
  }
  paintTags();

  function update(p, room) {
    perf = p;
    const s = scoreOf(p);
    const mine = p.ratings?.[me().id];
    fader.setRated(mine?.score ?? null);
    const others = members(room).filter((m) => m.id !== p.memberId);
    avgEl.textContent = s.avg != null ? s.avg.toFixed(1) : 'まだありません';
    avgEl.classList.toggle('is-empty', s.avg == null);
    countEl.textContent = `${others.length}人中 ${s.count}人が採点`;
    if (mine && !fader.dragging && !status.classList.contains('is-done') && !/送信中/.test(status.textContent)) setStatus(`${CHECK}送信済み`, true);
    cheer.set(cheerTotal(p));
  }
  update(perf0, ctx.store.state.room);
  return { update, get busy() { return fader.dragging; }, destroy() { clearTimeout(tagTimer); cheer.destroy(); fader.destroy(); host.innerHTML = ''; } };
}

/** 歌う本人の画面：みんなの採点が届くたびに、その人の横棒が伸びる */
export function createMonitorDesk(host, ctx, perf0) {
  const room0 = ctx.store.state.room;
  const others = members(room0).filter((m) => m.id !== perf0.memberId);
  host.innerHTML = `
    <h2 class="section-header">みんなの採点</h2>
    <div class="list mn">
      <div class="list-row mn-head">
        <div class="grow">
          <div class="mn-avg"><span class="mn-avg__v num is-empty">0</span><span class="mn-avg__u">点</span></div>
          <div class="caption mn-count"></div>
        </div>
        <div class="mn-clap" aria-label="拍手の数">${icon('hand-heart', '', 20)}<span class="num mn-clap__n">0</span></div>
      </div>
      ${others.map((m) => `
        <div class="list-row mn-row" data-id="${esc(m.id)}" style="--sep-inset: 64px">
          ${avatar(m)}
          <div class="grow">
            <div class="mn-line"><span class="mn-name ellipsis">${esc(m.name)}</span><span class="mn-val num">まだ</span></div>
            <div class="mn-bar"><span class="mn-bar__fill"></span></div>
          </div>
        </div>`).join('')}
    </div>`;
  const root = host.querySelector('.mn');
  const shown = {};   // memberId → 表示中の値
  let lastClap = null;

  function update(p) {
    const s = scoreOf(p);
    for (const el of root.querySelectorAll('.mn-row')) {
      const id = el.dataset.id;
      const r = p.ratings?.[id];
      if (!r || shown[id] === r.score) continue;
      const fresh = shown[id] == null;
      shown[id] = r.score;
      const fill = el.querySelector('.mn-bar__fill');
      fill.classList.toggle('is-hot', r.score >= HOT);
      requestAnimationFrame(() => { fill.style.transform = `scaleX(${r.score / 100})`; });
      const out = el.querySelector('.mn-val');
      countUp(out, fresh ? 0 : Number(out.textContent) || 0, r.score, 600);
      el.classList.add('is-in');
      if (fresh) { el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new'); }
    }
    root.querySelector('.mn-count').textContent = `平均 ・ ${others.length}人中 ${s.count}人が採点`;
    const v = root.querySelector('.mn-avg__v');
    v.textContent = s.avg != null ? s.avg.toFixed(1) : '0';
    v.classList.toggle('is-empty', s.avg == null);
    v.classList.toggle('is-hot', (s.avg ?? 0) >= HOT);
    const clap = cheerTotal(p);
    const out = root.querySelector('.mn-clap__n');
    out.textContent = String(clap);
    if (lastClap != null && clap > lastClap) gsap()?.fromTo(root.querySelector('.mn-clap'), { scale: 1.15 }, { scale: 1, duration: 0.3, ease: 'power2.out' });
    lastClap = clap;
  }
  update(perf0);
  return { update, busy: false, destroy() { host.innerHTML = ''; } };
}
