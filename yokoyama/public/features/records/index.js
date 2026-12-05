// 記録（タブ④）：今夜の MVP・ランキング・歌った曲の履歴。入力欄が無いので、中身が変わったときだけ作り直す。
import { esc, icon, avatar } from '../../js/util.js';
import { history, standings, scoreOf, member, members } from '../../js/selectors.js';

const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'いま' : m < 60 ? `${m}分前` : `${Math.floor(m / 60)}時間前`; };
const f1 = (v) => (v == null ? '--' : v.toFixed(1));

function mvpCard(mvp, total) {
  const best = mvp.best;
  return `<section class="card rc-mvp">
    <div class="rc-mvp__top"><span class="badge badge--gold">今夜の MVP</span><span class="footnote num">${total}人中</span></div>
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

function rankList(st) {
  return `<div class="list">${st.map((x, i) => {
    const scored = x.avg != null;
    return `<div class="list-row rc-rrow">
      <span class="rc-pos num${scored && i === 0 ? ' is-top' : ''}">${scored ? i + 1 : '–'}</span>
      ${avatar(x.member)}
      <div class="grow"><div class="rc-name ellipsis">${esc(x.member.name)}</div>
        <div class="footnote">${scored ? `<span class="num">${x.sung}</span>曲歌った` : 'まだ採点がありません'}</div></div>
      <span class="rc-score num${scored ? '' : ' is-none'}">${f1(x.avg)}</span>
    </div>`;
  }).join('')}</div>`;
}

function histList(room) {
  return `<div class="list">${history(room).map((p) => {
    const s = scoreOf(p), m = member(room, p.memberId);
    return `<div class="list-row rc-hrow">
      <div class="grow">
        <div class="rc-song ellipsis">${esc(p.song.title)}</div>
        <div class="footnote ellipsis">${esc(m?.name || '?')}・${esc(p.song.artist)}</div>
        ${s.tags.length ? `<div class="rc-tags">${s.tags.slice(0, 3).map((t) => `<span class="badge badge--gray">${esc(t.tag)}${t.n > 1 ? `<span class="num"> ×${t.n}</span>` : ''}</span>`).join('')}</div>` : ''}
      </div>
      <div class="rc-hr"><span class="rc-score num${s.avg == null ? ' is-none' : ''}">${f1(s.avg)}</span><span class="caption">${ago(p.endedAt)}</span></div>
    </div>`;
  }).join('')}</div>`;
}

function render(room) {
  const st = standings(room);
  const ranked = st.filter((x) => x.avg != null);
  const hist = history(room);
  const head = '<h1 class="large-title">記録</h1>';
  if (!hist.length) {
    return `<div class="rc">${head}<div class="card rc-empty empty">${icon('trophy')}
      <p class="rc-empty__t">まだ歌い終わった曲がありません</p>
      <p>1曲歌い終わると、ここに採点とランキングが残ります。</p>
      <button class="btn btn--sm" type="button" data-go="stage">ステージへ</button></div></div>`;
  }
  return `<div class="rc">${head}
    ${ranked[0] ? mvpCard(ranked[0], ranked.length) : ''}
    <h2 class="section-header">ランキング</h2>${rankList(st)}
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
        const s = JSON.stringify([history(room).map((p) => [p.id, p.ratings]), members(room).map((m) => m.name), Math.floor(Date.now() / 60000)]);
        if (s === sig) return;
        sig = s;
        el.innerHTML = render(room);
      },
      unmount() {},
    };
  },
};
