// 記録（タブ④）：今夜の MVP・ランキング・採点の履歴（各人の採点の分布）。操作中の状態が無いので、中身が変わったときだけ作り直す。
import { esc, gsap } from '/js/util.js';
import { history, standings, scoreOf, member, chLabel, members } from '/js/selectors.js';

const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'いま' : m < 60 ? `${m}分前` : `${Math.floor(m / 60)}時間前`; };
const f1 = (v) => (v == null ? '--' : v.toFixed(1));
const chTag = (m, me) => `<span class="ch${m?.id === me.id ? ' ch--me' : ''}">${chLabel(m)}</span>`;

/** 0–100 の横目盛り（ヘアライン）と針 */
function scale(v) {
  let t = '';
  for (let x = 0; x <= 100; x += 5) t += `<line x1="${x * 3}" x2="${x * 3}" y1="${x % 25 ? 14 : 8}" y2="20"/>`;
  for (const x of [0, 25, 50, 75, 100]) t += `<text x="${x * 3}" y="32" text-anchor="${x === 0 ? 'start' : x === 100 ? 'end' : 'middle'}">${x}</text>`;
  return `<svg class="rc-scale" viewBox="-2 0 304 36" aria-hidden="true"><line class="rc-scale__base" x1="0" x2="300" y1="20" y2="20"/>${t}
    <g class="rc-scale__ptr" data-v="${v}" transform="translate(0 0)"><path d="M0 20 L-5 2 L5 2 Z"/><line x1="0" x2="0" y1="2" y2="20"/></g></svg>`;
}

/** 各人の採点の分布（小さな縦棒、下に CH 番号） */
function dist(perf, room) {
  const rs = Object.entries(perf.ratings || {}).map(([id, r]) => ({ m: member(room, id), s: r.score })).sort((a, b) => (a.m?.channel ?? 0) - (b.m?.channel ?? 0));
  const w = Math.max(3, rs.length) * 16;
  const H = 40, F = 40;                       // 40〜100 を拡大して差を見せる（床 40）
  const h = (v) => Math.max(2, ((Math.max(F, v) - F) / (100 - F)) * H);
  return `<svg class="rc-dist" viewBox="0 0 ${w} 54" width="${w}" aria-label="採点の分布">
    <line class="rc-dist__ref" x1="0" x2="${w}" y1="${H - h(80)}" y2="${H - h(80)}"/>
    <line class="rc-dist__base" x1="0" x2="${w}" y1="${H}" y2="${H}"/>
    ${rs.map((r, i) => `<rect class="rc-bar" x="${i * 16 + 4}" y="${H - h(r.s)}" width="8" height="${h(r.s)}"><title>${esc(r.m?.name)} ${r.s}</title></rect>
      <text x="${i * 16 + 8}" y="52" text-anchor="middle">${String(r.m?.channel ?? 0).padStart(2, '0')}</text>`).join('')}
  </svg>`;
}

function render(room, me) {
  const st = standings(room);
  const ranked = st.filter((x) => x.avg != null);
  const mvp = ranked[0];
  const hist = history(room);
  if (!hist.length) {
    return `<div class="rc"><div class="panel rc-empty"><p class="rc-empty__t">まだ歌い終わった曲がありません</p>
      <p class="rc-empty__s">1曲歌い終わると、ここに採点とランキングが残ります</p>
      <button class="btn btn--live" type="button" data-go="stage">ステージへ</button></div></div>`;
  }
  const best = mvp?.best;
  return `<div class="rc">
    ${mvp ? `<section class="panel rc-mvp">
      <div class="rc-mvp__top"><span class="onair">今夜の MVP</span><span class="label-ja"><span class="label num">${ranked.length}</span> 人中</span></div>
      <div class="rc-mvp__body">
        <div class="grow">
          <div class="rc-mvp__who">${chTag(mvp.member, me)}<span class="rc-mvp__name ellipsis">${esc(mvp.member.name)}</span></div>
          <p class="rc-mvp__best">最高の1曲 <b>${esc(best.p.song.title)}</b> <span class="num">${f1(best.s.avg)}</span></p>
        </div>
        <div class="rc-mvp__avg"><span class="num rc-mvp__n" data-n="${mvp.avg}">${f1(mvp.avg)}</span><span class="label">AVG</span></div>
      </div>
      ${scale(mvp.avg)}
    </section>` : ''}

    <section class="rc-sec">
      <div class="rc-head"><span class="label-ja">ランキング</span><span class="label-ja">平均点の順</span></div>
      <ol class="rc-rank">${st.map((x, i) => `
        <li class="rc-rrow${x.avg == null ? ' is-none' : ''}${i === 0 && x.avg != null ? ' is-top' : ''}">
          <span class="num rc-pos">${x.avg == null ? '—' : i + 1}</span>
          ${chTag(x.member, me)}
          <div class="grow">
            <div class="rc-rname"><span class="ellipsis">${esc(x.member.name)}</span><span class="num rc-ravg">${f1(x.avg)}</span></div>
            <div class="rc-track"><span class="rc-fill" style="--w:${x.avg ?? 0}%"></span><span class="rc-tick"></span></div>
            <div class="rc-rsub ellipsis">${x.avg == null ? 'まだ採点された曲がありません' : `<span class="num">${x.sung}</span>曲 ・ 最高「${esc(x.best.p.song.title)}」<span class="num">${f1(x.best.s.avg)}</span>`}</div>
          </div>
        </li>`).join('')}</ol>
    </section>

    <section class="rc-sec">
      <div class="rc-head"><span class="label-ja">履歴</span><span><span class="label num">${String(hist.length).padStart(2, '0')}</span> <span class="label-ja">曲</span></span></div>
      <ol class="rc-hist">${hist.map((p) => {
        const s = scoreOf(p), m = member(room, p.memberId);
        const others = members(room).length - 1;
        return `<li class="rc-hrow">
          <div class="grow">
            <div class="rc-ht ellipsis">${esc(p.song.title)}</div>
            <div class="rc-ha">${chTag(m, me)}<span class="ellipsis">${esc(m?.name || '?')} ・ ${esc(p.song.artist)}</span></div>
            <div class="rc-tags">${s.tags.slice(0, 3).map((t) => `<span class="rc-tag">${esc(t.tag)}${t.n > 1 ? `<span class="num"> ×${t.n}</span>` : ''}</span>`).join('')}<span class="rc-when">${ago(p.endedAt)}</span></div>
          </div>
          ${dist(p, room)}
          <div class="rc-havg"><span class="num">${f1(s.avg)}</span><span class="rc-cnt num">${s.count}/${others}</span></div>
        </li>`;
      }).join('')}</ol>
    </section>
  </div>`;
}

export default {
  tab: true, order: 4, label: '記録', key: 'RANK', css: true,
  mount(el, ctx) {
    let sig = '', first = true;
    el.addEventListener('click', (e) => { if (e.target.closest('[data-go]')) ctx.navigate('stage'); });
    return {
      update(state) {
        const { room, me } = state;
        if (!room || !me) return;
        const s = JSON.stringify([history(room).map((p) => [p.id, p.ratings]), Object.values(room.members).map((m) => m.name), me.id]);
        if (s === sig) return;
        sig = s;
        el.innerHTML = render(room, me);
        const g = gsap();
        if (!g) return;
        // 針と数値は 0 から確定値へ。初回は行も順に入る
        const ptr = el.querySelector('.rc-scale__ptr');
        if (ptr) g.fromTo(ptr, { x: 0 }, { x: Number(ptr.dataset.v) * 3, duration: 1.4, ease: 'elastic.out(1,0.6)' });
        const n = el.querySelector('.rc-mvp__n');
        if (n) { const o = { v: 0 }; g.to(o, { v: Number(n.dataset.n), duration: 1.2, ease: 'expo.out', onUpdate: () => { n.textContent = o.v.toFixed(1); } }); }
        g.fromTo(el.querySelectorAll('.rc-fill'), { scaleX: 0 }, { scaleX: 1, duration: 1, ease: 'expo.out', stagger: 0.06 });
        g.from(el.querySelectorAll('.rc-bar'), { scaleY: 0, transformOrigin: '50% 100%', duration: 0.8, ease: 'expo.out', stagger: 0.02 });
        if (first) g.from(el.querySelectorAll('.rc-mvp, .rc-rrow, .rc-hrow'), { autoAlpha: 0, y: 10, duration: 0.6, ease: 'expo.out', stagger: 0.04 });
        first = false;
      },
      unmount() {},
    };
  },
};
