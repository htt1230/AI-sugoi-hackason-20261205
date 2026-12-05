// タブ③ CONSOLE：部屋＝ミキシング卓。メンバー＝縦のチャンネルストリップ、十八番＝貼られたラベル
import { esc, gsap } from '/js/util.js';
import * as sel from '/js/selectors.js';
import { mountGauges } from './gauges.js';
import { drawLines } from './lines.js';
import { mountSheet } from './sheet.js';

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
const tilt = (id) => ((Math.abs(hash(id)) % 9) - 4) / 10;

export default {
  tab: true, order: 3, label: 'みんな', key: 'CONSOLE', css: true,
  mount(el, ctx) {
    el.innerHTML = `
      <div class="bd">
        <div class="bd-gauges" data-r="gauges"></div>
        <div class="bd-console" data-r="console"><div class="bd-board" data-r="board">
          <svg class="bd-lines" data-r="lines" aria-hidden="true"></svg>
          <div class="bd-strips" data-r="strips"></div>
        </div></div>
        <p class="bd-legend" data-r="legend" hidden><i class="bd-legend__line"></i><span></span></p>
        <div data-r="sheet"></div>
      </div>`;
    const $ = (r) => el.querySelector(`[data-r="${r}"]`);
    const stripsEl = $('strips'), boardEl = $('board'), linesEl = $('lines'), legend = $('legend');
    const gauges = mountGauges($('gauges'));
    const sheet = mountSheet($('sheet'), ctx);

    const strips = new Map();     // memberId -> { el, sig }
    let first = true, selectedId = null, links = new Map(), lastState = null, vuTweens = [];

    const sigOf = (state, m) => {
      const { room } = state;
      const perf = sel.singing(room);
      const mine = sel.juhachibanOf(room, m.id);
      const st = sel.standings(room).find((x) => x.member.id === m.id);
      return [m.name, m.channel, m.id === state.me.id, perf?.memberId === m.id ? perf.song.title : '', mine.map((e) => e.id).join(), st?.avg ?? ''].join('|');
    };

    function stripHtml(state, m) {
      const { room, me, meta } = state;
      const max = meta?.maxJuhachiban || 5;
      const perf = sel.singing(room);
      const onair = perf?.memberId === m.id;
      const mine = sel.juhachibanOf(room, m.id).sort((a, b) => a.createdAt - b.createdAt);
      const st = sel.standings(room).find((x) => x.member.id === m.id);
      const avg = st?.avg;
      const tapes = mine.map((e) => {
        const now = onair && sel.sameSong(e, perf.song);
        return `<button class="bd-tape${now ? ' is-now' : ''}${e.id === selectedId ? ' is-sel' : ''}" data-id="${e.id}" style="--tilt:${tilt(e.id)}deg" aria-label="${esc(e.title)}、${esc(e.artist)}">
          <div class="bd-tape__t">${esc(e.title)}</div><div class="bd-tape__a">${esc(e.artist)}</div></button>`;
      }).join('');
      const empties = Array.from({ length: Math.max(0, max - mine.length) }, (_, i) => `<div class="bd-slot${i === 0 ? ' bd-slot--first' : ''}"></div>`).join('');
      return `
        <header class="bd-strip__head">
          <span class="ch${m.id === me.id ? ' ch--me' : ''}">${sel.chLabel(m)}</span>
          <div class="bd-strip__name ellipsis">${esc(m.name)}</div>
          <div class="bd-strip__lamp">${onair ? '<span class="onair">ON AIR</span><span class="bd-vu" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}</div>
        </header>
        <div class="bd-strip__body">
          <div class="bd-rail" aria-hidden="true">${avg != null ? `<i class="bd-cap" style="bottom:${avg}%"></i>` : '<i class="bd-cap" style="bottom:0"></i>'}</div>
          <div class="bd-labels">${tapes}${empties}</div>
        </div>
        <footer class="bd-strip__foot">平均 <b class="num">${avg != null ? avg.toFixed(1) : '—'}</b></footer>`;
    }

    function startVu() {
      vuTweens.forEach((t) => t.kill()); vuTweens = [];
      const g = gsap();
      if (!g || calm()) return;
      el.querySelectorAll('.bd-vu i').forEach((b, i) => {
        vuTweens.push(g.to(b, { scaleY: () => 0.3 + Math.random() * 0.7, duration: 0.18 + i * 0.05, ease: 'none', repeat: -1, repeatRefresh: true, yoyo: true }));
      });
    }

    function bindSelection() {
      el.querySelectorAll('.bd-tape').forEach((t) => t.classList.toggle('is-sel', t.dataset.id === selectedId));
      linesEl.querySelectorAll('.bd-line').forEach((p) => p.classList.toggle('is-hot', !!selectedId && (p.dataset.a === selectedId || p.dataset.b === selectedId)));
    }

    function relayout(animate) {
      const labels = [];
      let i = 0;
      for (const m of sel.members(lastState.room)) {
        const s = strips.get(m.id);
        if (s) s.el.querySelectorAll('.bd-tape').forEach((t) => labels.push({ el: t, entry: lastState.room.juhachiban.find((e) => e.id === t.dataset.id), strip: i }));
        i++;
      }
      const r = drawLines(boardEl, linesEl, labels.filter((l) => l.entry), animate);
      links = r.links;
      for (const l of labels) l.el.classList.toggle('is-linked', links.has(l.entry?.id));
      legend.hidden = r.pairs === 0;
      if (r.pairs) legend.querySelector('span').textContent = `細い線は同じ歌手の十八番どうし（${r.pairs} 本）`;
      bindSelection();
    }

    function update(state) {
      if (!state.room || !state.me) return;
      lastState = state;
      const { room } = state;
      const ms = sel.members(room);
      let changed = false;
      for (const m of ms) {
        const sig = sigOf(state, m);
        let s = strips.get(m.id);
        if (!s) { s = { el: document.createElement('div'), sig: '' }; s.el.className = 'bd-strip'; s.el.dataset.m = m.id; strips.set(m.id, s); stripsEl.append(s.el); if (!first) s.fresh = true; }
        if (s.sig === sig) continue;
        const prevIds = new Set([...s.el.querySelectorAll('.bd-tape')].map((t) => t.dataset.id));
        s.sig = sig; changed = true;
        s.el.classList.toggle('is-onair', sel.singing(room)?.memberId === m.id);
        s.el.innerHTML = stripHtml(state, m);
        if (!first) {
          const g = gsap();
          const fresh = [...s.el.querySelectorAll('.bd-tape')].filter((t) => !prevIds.has(t.dataset.id));
          if (g && !calm() && fresh.length) g.from(fresh, { opacity: 0, y: -16, scaleY: 0.6, duration: 0.55, ease: 'back.out(2)', transformOrigin: '50% 0%', clearProps: 'opacity,y,scaleY', onComplete: () => relayout(false) });
        }
      }
      for (const [id, s] of strips) if (!room.members[id]) { s.el.remove(); strips.delete(id); changed = true; }
      // 並び順（CH 番号順）
      ms.forEach((m) => stripsEl.append(strips.get(m.id).el));
      const total = room.juhachiban.length;
      gauges.update({ members: ms.length, songs: total, cap: ms.length * (state.meta?.maxJuhachiban || 5) });
      if (selectedId && !room.juhachiban.some((e) => e.id === selectedId)) { selectedId = null; sheet.close(); }
      startVu();
      if (first) {
        const g = gsap();
        if (g && !calm()) {
          g.from('.bd-strip', { opacity: 0, y: 18, duration: 0.6, stagger: 0.09, ease: 'power3.out', clearProps: 'opacity,y' });
          g.from('.bd-tape', { opacity: 0, y: -12, scaleY: 0.7, duration: 0.5, stagger: 0.035, delay: 0.35, ease: 'back.out(2)', transformOrigin: '50% 0%', clearProps: 'opacity,y,scaleY' });
        }
        requestAnimationFrame(() => relayout(true));
        first = false;
      } else if (changed) requestAnimationFrame(() => relayout(false));
    }

    stripsEl.addEventListener('click', (e) => {
      const t = e.target.closest('.bd-tape');
      if (!t || !lastState) return;
      const entry = lastState.room.juhachiban.find((j) => j.id === t.dataset.id);
      if (!entry) return;
      if (selectedId === entry.id) { selectedId = null; sheet.close(); return bindSelection(); }
      selectedId = entry.id;
      const near = [...(links.get(entry.id) || [])].map((id) => sel.member(lastState.room, lastState.room.juhachiban.find((j) => j.id === id)?.memberId)).filter((m) => m && m.id !== entry.memberId);
      sheet.open(entry, [...new Map(near.map((m) => [m.id, m])).values()]);
      bindSelection();
    });
    $('sheet').addEventListener('sheetclose', () => { selectedId = null; bindSelection(); });
    const ro = new ResizeObserver(() => { if (lastState && !first) relayout(false); });
    ro.observe(boardEl);

    return {
      update,
      unmount() { ro.disconnect(); sheet.destroy(); vuTweens.forEach((t) => t.kill()); },
    };
  },
};
