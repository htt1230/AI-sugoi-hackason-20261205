// 結果発表（overlay）。歌っていた曲が done になった瞬間（前回の state と比べて検出）に、全員の画面へ結果のカードを出す。
// 自分の操作でも、ポーリングで届いた他人の操作でも同じ。同じ曲は2回出さない。入室直後に既に done の曲では出さない。
// 約5秒で自動で閉じる・タップで閉じる・Esc で閉じる。
import { esc, icon, iconTile, avatar } from '/js/util.js';
import { member, scoreOf, standings, claimsOf, isOreuta } from '/js/selectors.js';
import { coverUrl } from '/js/api.js';

const SHOW_MS = 5200;
const HOT = 80;
const cheerTotal = (perf) => Object.values(perf.cheers || {}).reduce((a, b) => a + b, 0);

function cardHtml(room, perf) {
  const m = member(room, perf.memberId);
  const s = scoreOf(perf);
  const clap = cheerTotal(perf);
  const table = standings(room).filter((x) => x.avg != null);
  const rank = table.findIndex((x) => x.member.id === perf.memberId);
  const url = coverUrl(perf.song.releaseId, 250);
  const top = table.slice(0, 3);
  const own = claimsOf(room, perf.song).find((j) => j.memberId === perf.memberId);
  const oreuta = own && isOreuta(room, own);
  const tint = `var(--av-${((Number(m?.channel) || 1) - 1) % 8 + 1})`;
  return `
    <div class="sh-card" role="dialog" aria-modal="true" aria-label="結果発表">
      <p class="sh-kicker footnote">${icon('party-popper', '', 16)}結果発表</p>
      <div class="sh-song">
        <span class="sh-cover" style="--tint: ${tint}">${icon('disc-3', '', 24)}${url ? `<img src="${esc(url)}" alt="" onerror="this.remove()">` : ''}</span>
        <div class="sh-song__text">
          <div class="sh-title ellipsis">${esc(perf.song.title)}</div>
          ${oreuta ? `<span class="badge badge--oreuta sh-oreuta">${icon('crown', '', 14)}オレウタの曲</span>` : ''}
          <div class="sh-who">${avatar(m, 'sm')}<span class="ellipsis">${esc(m?.name || '?')}さん</span></div>
        </div>
      </div>
      <div class="sh-score">
        ${s.avg != null
          ? `<span class="sh-num num" data-to="${s.avg}">0.0</span><span class="sh-unit">点</span>`
          : '<span class="sh-none">採点なし</span>'}
      </div>
      <div class="sh-stats footnote">
        <span>${icon('users', '', 16)}<span class="num">${s.count}</span>人が採点</span>
        <span>${icon('hand-heart', '', 16)}拍手 <span class="num">${clap}</span></span>
      </div>
      ${s.tags.length ? `<div class="sh-tags">${s.tags.slice(0, 3).map((t) => `<span class="chip sh-chip">${esc(t.tag)}<span class="num sh-chip__n">${t.n}</span></span>`).join('')}</div>` : ''}
      ${rank >= 0 ? `
        <div class="sh-rank">
          <p class="sh-rank__head footnote">${iconTile('trophy', 'var(--sys-orange)', 'sm')}今夜の順位 ・ <b class="num">${rank + 1}位</b> / ${table.length}人</p>
          <div class="sh-rank__list">${top.map((x, i) => `
            <div class="sh-rank__row${x.member.id === perf.memberId ? ' is-me' : ''}">
              <span class="sh-rank__i num">${i + 1}</span>${avatar(x.member, 'sm')}
              <span class="grow ellipsis">${esc(x.member.name)}</span><span class="num sh-rank__v">${x.avg.toFixed(1)}</span>
            </div>`).join('')}
          </div>
        </div>` : ''}
      <div class="sh-timer" aria-hidden="true"><span></span></div>
      <p class="sh-hint caption">タップで閉じる</p>
    </div>`;
}

export default {
  ambient: true, overlay: true, css: true,
  mount(el, ctx) {
    let prev = null;          // { code, states: Map(id → state) }
    const shown = new Set();
    const waiting = [];
    let open = null;          // { close() }

    function show(room, perf) {
      shown.add(perf.id);
      if (open) { waiting.push([room, perf]); return; }
      el.innerHTML = `<div class="sh-dim"></div>${cardHtml(room, perf)}`;
      el.classList.add('is-open');
      const card = el.querySelector('.sh-card');
      const dim = el.querySelector('.sh-dim');
      const num = el.querySelector('.sh-num');
      let timer = 0, closed = false;
      // 出し入れは CSS（.is-open / .is-closing）。数え上げは rAF＋最後に正しい値を直接入れる（止まっても残らない）
      const close = () => {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        document.removeEventListener('keydown', onKey);
        el.classList.add('is-closing');
        setTimeout(() => {
          el.innerHTML = ''; el.classList.remove('is-open', 'is-closing'); open = null;
          const nx = waiting.shift();
          if (nx) show(...nx);
        }, 220);
      };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      el.addEventListener('click', close, { once: true });
      open = { close };

      if (num) {
        const to = Number(num.dataset.to || 0);
        const fin = () => { num.textContent = to.toFixed(1); num.classList.toggle('is-hot', to >= HOT); num.classList.add('is-final'); };
        const t0 = performance.now() + 200, ms = 1100;
        const step = (now) => {
          if (closed) return;
          const t = Math.max(0, Math.min(1, (now - t0) / ms));
          num.textContent = (to * (1 - Math.pow(1 - t, 3))).toFixed(1);
          if (t < 1) requestAnimationFrame(step); else fin();
        };
        requestAnimationFrame(step);
        setTimeout(() => { if (!closed && !num.classList.contains('is-final')) fin(); }, 200 + ms + 150);
      }
      const bar = card.querySelector('.sh-timer span');
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transitionDuration = `${SHOW_MS}ms`; bar.style.transform = 'scaleX(0)'; }));
      timer = setTimeout(close, SHOW_MS);
      ctx.store.emit('pulse', { kind: 'rated', strength: 1.2 });
    }

    function update(state) {
      const room = state.room;
      if (!room || !state.me) { prev = null; return; }
      const states = new Map(room.performances.map((p) => [p.id, p.state]));
      if (prev && prev.code === room.code) {
        for (const p of room.performances) {
          // ふつうは singing → done。1.5秒のポーリングの間に始まって終わった曲は queued → done に見えるので、それも拾う
          const was = prev.states.get(p.id);
          if (p.state === 'done' && (was === 'singing' || was === 'queued') && !shown.has(p.id)) show(room, p);
        }
      } else {
        for (const p of room.performances) if (p.state === 'done') shown.add(p.id);   // 入室時点の done は出さない
      }
      prev = { code: room.code, states };
    }

    return { update, unmount() { open?.close(); } };
  },
};
