// 記録（タブ④）：今夜の MVP とオレウタ王・ランキング（オレウタの数つき）・歌った曲の履歴。入力欄が無いので、中身が変わったときだけ作り直す。
import { esc, icon, iconTile, avatar } from '../../js/util.js';
import { history, standings, scoreOf, member, members, isOreuta, oreutaOf, contestedCount } from '../../js/selectors.js';

const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'いま' : m < 60 ? `${m}分前` : `${Math.floor(m / 60)}時間前`; };
const f1 = (v) => (v == null ? '--' : v.toFixed(1));
const MEDAL = ['var(--sys-orange)', 'var(--sys-gray)', 'var(--av-8)'];   // 1位 2位 3位

/** メンバーごとのオレウタの数（同率のオレウタも1曲に数える） */
function oreutaCounts(room) {
  const n = {};
  for (const j of room.juhachiban) if (isOreuta(room, j)) n[j.memberId] = (n[j.memberId] || 0) + 1;
  return n;
}

function mvpCard(mvp, total) {
  const best = mvp.best;
  return `<section class="card rc-mvp">
    <div class="rc-mvp__top"><span class="rc-lab">${iconTile('trophy', 'var(--sys-orange)', 'sm')}<span class="footnote">今夜の MVP</span></span><span class="footnote num">${total}人中</span></div>
    <div class="rc-mvp__body">
      ${avatar(mvp.member, 'lg')}
      <div class="grow">
        <div class="rc-mvp__name ellipsis">${esc(mvp.member.name)}</div>
        <div class="footnote rc-mvp__best ellipsis">最高の1曲「${esc(best.p.song.title)}」<span class="num">${f1(best.s.avg)}</span></div>
      </div>
      <div class="rc-avg"><span class="rc-avg__n num">${f1(mvp.avg)}</span><span class="caption">平均点</span></div>
    </div>
  </section>`;
}

/** オレウタ王（オレウタの数が一番多い人）と、オレウタ争いの曲数 */
function oreutaPair(room, counts) {
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const king = top && member(room, top[0]);
  const hot = contestedCount(room);
  if (!king && !hot) return '';
  return `<div class="rc-pair">
    <section class="card rc-mini">
      <span class="rc-lab">${iconTile('crown', 'var(--sys-orange)', 'sm')}<span class="footnote">オレウタ王</span></span>
      ${king ? `<div class="rc-mini__who">${avatar(king, 'sm')}<span class="rc-mini__name ellipsis">${esc(king.name)}</span></div>
        <div class="footnote"><span class="num rc-mini__n">${top[1]}</span>曲のオレウタ</div>` : '<div class="footnote">まだいません</div>'}
    </section>
    <section class="card rc-mini">
      <span class="rc-lab">${iconTile('flame', 'var(--sys-red)', 'sm')}<span class="footnote">オレウタ争い</span></span>
      <div class="rc-mini__big num">${hot}<span class="footnote">曲</span></div>
      <div class="footnote">2人以上が推している曲</div>
    </section>
  </div>`;
}

function rankList(st, counts) {
  return `<div class="list">${st.map((x, i) => {
    const scored = x.avg != null;
    const o = counts[x.member.id] || 0;
    return `<div class="list-row rc-rrow">
      <span class="rc-pos num">${scored && i < 3 ? `<span style="color:${MEDAL[i]}">${icon('medal', '', 24)}</span>` : scored ? i + 1 : '–'}</span>
      ${avatar(x.member)}
      <div class="grow"><div class="rc-name"><span class="ellipsis">${esc(x.member.name)}</span>${o ? `<span class="badge badge--gold">${icon('crown', '', 12)}<span class="num">${o}</span></span>` : ''}</div>
        <div class="footnote">${scored ? `<span class="num">${x.sung}</span>曲歌った` : 'まだ採点がありません'}${o ? `・オレウタ<span class="num">${o}</span>曲` : ''}</div></div>
      <span class="rc-score num${scored ? '' : ' is-none'}">${f1(x.avg)}</span>
    </div>`;
  }).join('')}</div>`;
}

function histList(room) {
  return `<div class="list">${history(room).map((p) => {
    const s = scoreOf(p), m = member(room, p.memberId);
    const mineO = oreutaOf(room, p.song).some((j) => j.memberId === p.memberId);
    const badges = [mineO ? `<span class="badge badge--gold">${icon('crown', '', 12)}オレウタ</span>` : '',
      ...s.tags.slice(0, 3).map((t) => `<span class="badge badge--gray">${esc(t.tag)}${t.n > 1 ? `<span class="num"> ×${t.n}</span>` : ''}</span>`)].join('');
    return `<div class="list-row rc-hrow">
      ${avatar(m)}
      <div class="grow">
        <div class="rc-song ellipsis">${esc(p.song.title)}</div>
        <div class="footnote ellipsis">${esc(m?.name || '?')}・${esc(p.song.artist)}</div>
        ${badges ? `<div class="rc-tags">${badges}</div>` : ''}
      </div>
      <div class="rc-hr"><span class="rc-score num${s.avg == null ? ' is-none' : ''}">${f1(s.avg)}</span><span class="caption">${ago(p.endedAt)}</span></div>
    </div>`;
  }).join('')}</div>`;
}

function render(room) {
  const st = standings(room);
  const ranked = st.filter((x) => x.avg != null);
  const hist = history(room);
  const counts = oreutaCounts(room);
  const head = '<h1 class="large-title">記録</h1>';
  if (!hist.length) {
    return `<div class="rc">${head}<div class="card rc-empty empty">${icon('trophy', '', 40)}
      <p class="rc-empty__t">まだ歌い終わった曲がありません</p>
      <p>1曲歌い終わると、ここに採点とランキングが残ります。</p>
      <button class="btn btn--sm" type="button" data-go="stage">ステージへ</button></div>
      ${oreutaPair(room, counts)}</div>`;
  }
  return `<div class="rc">${head}
    ${ranked[0] ? mvpCard(ranked[0], ranked.length) : ''}
    ${oreutaPair(room, counts)}
    <h2 class="section-header">ランキング</h2>${rankList(st, counts)}
    <h2 class="section-header">履歴</h2>${histList(room)}
  </div>`;
}

export default {
  tab: true, order: 4, label: '記録', key: 'RANK', css: true,
  mount(el, ctx) {
    let sig = '';
    el.addEventListener('click', (e) => { if (e.target.closest('[data-go]')) ctx.navigate('stage'); });
    return {
      update(state) {
        const { room, me } = state;
        if (!room || !me) return;
        const s = JSON.stringify([history(room).map((p) => [p.id, p.ratings]), room.juhachiban.map((j) => [j.id, j.memberId, j.level]), members(room).map((m) => m.name), Math.floor(Date.now() / 60000)]);
        if (s === sig) return;
        sig = s;
        el.innerHTML = render(room);
      },
      unmount() {},
    };
  },
};
