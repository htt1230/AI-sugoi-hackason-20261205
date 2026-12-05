// 同じ歌手のラベル同士を細い線（SVG ヘアライン）で結ぶ。線はラベルの下をくぐる
import { gsap } from '/js/util.js';
import * as sel from '/js/selectors.js';

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

/** labels: [{ el, entry, strip }]（strip = 左から何番目のストリップか）。戻り値：{ pairs, links: Map(entryId→Set(entryId)) } */
export function drawLines(board, svg, labels, animate) {
  svg.replaceChildren();
  const br = board.getBoundingClientRect();
  const W = board.scrollWidth, H = board.scrollHeight;
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const groups = [];
  for (const l of labels) {
    const g = groups.find((x) => sel.sameArtist(x[0].entry, l.entry));
    if (g) g.push(l); else groups.push([l]);
  }
  const links = new Map();
  let pairs = 0;
  const box = (l) => { const r = l.el.getBoundingClientRect(); return { l: r.left - br.left, r: r.right - br.left, y: r.top - br.top + r.height / 2 }; };
  const link = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) { if (!links.has(x)) links.set(x, new Set()); links.get(x).add(y); } };

  for (const g of groups) {
    if (g.length < 2) continue;
    g.sort((a, b) => a.strip - b.strip || a.el.offsetTop - b.el.offsetTop);
    for (let i = 0; i < g.length - 1; i++) {
      const a = g[i], b = g[i + 1];
      const A = box(a), B = box(b);
      let d, p1, p2;
      if (a.strip === b.strip) { // 同じチャンネルの中：右縁のかっこ
        const x = A.r + 3;
        d = `M${A.r} ${A.y} C${x + 9} ${A.y} ${x + 9} ${B.y} ${B.r} ${B.y}`; p1 = [A.r, A.y]; p2 = [B.r, B.y];
      } else {
        const dx = Math.max(10, (B.l - A.r) * 0.45);
        d = `M${A.r} ${A.y} C${A.r + dx} ${A.y} ${B.l - dx} ${B.y} ${B.l} ${B.y}`; p1 = [A.r, A.y]; p2 = [B.l, B.y];
      }
      const path = mk('path', { d, class: 'bd-line', 'data-a': a.entry.id, 'data-b': b.entry.id });
      svg.append(path, mk('circle', { cx: p1[0], cy: p1[1], r: 2.6, class: 'bd-dot' }), mk('circle', { cx: p2[0], cy: p2[1], r: 2.6, class: 'bd-dot' }));
      link(a.entry.id, b.entry.id);
      pairs++;
      const g2 = gsap();
      if (animate && g2) {
        const len = path.getTotalLength();
        g2.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.9, delay: 0.5 + pairs * 0.12, ease: 'power2.inOut', onComplete: () => { path.style.strokeDasharray = ''; } });
      }
    }
  }
  return { pairs, links };
}
