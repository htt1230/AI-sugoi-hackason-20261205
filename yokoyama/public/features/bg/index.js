// 背景の常駐演出：等幅グリフで描く「卓の向こうで鳴っている音」。歌唱中は振幅と拍が上がり、pulse で一瞬強く反応する。
// 30fps・DPR 上限 2・タブ非表示で停止・prefers-reduced-motion では 2.5 秒に1回だけ描き直す（静止寄り）。
import { createField } from './field.js';

const FPS = 30;

export default {
  ambient: true, css: true,
  mount(el, { store }) {
    const canvas = document.createElement('canvas');
    canvas.className = 'bg-field';
    el.append(canvas);
    const css = getComputedStyle(document.documentElement);
    const field = createField(canvas, { ink: css.getPropertyValue('--ink').trim() || '#e8ecf2', live: css.getPropertyValue('--live').trim() || '#ff4a2b' });
    const rm = matchMedia('(prefers-reduced-motion: reduce)');

    let raf = 0, last = 0, acc = 0, timer = 0;
    const t0 = performance.now();
    const now = () => (performance.now() - t0) / 1000;
    const still = () => field.draw(now(), 1 / 30, { still: true });

    function loop(ts) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (ts - last) / 1000 || 0);
      last = ts; acc += dt;
      if (acc < 1 / FPS - 0.002) return;
      field.draw(now(), acc); acc = 0;
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; clearInterval(timer); timer = 0; }
    function start() {
      stop();
      if (document.hidden) return;
      if (rm.matches) { still(); timer = setInterval(still, 2500); return; }
      last = performance.now(); raf = requestAnimationFrame(loop);
    }

    const onResize = () => { field.resize(); if (rm.matches || document.hidden) still(); };
    const onVis = () => (document.hidden ? stop() : start());
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    rm.addEventListener?.('change', start);
    const offPulse = store.on('pulse', (p) => field.pulse(p?.kind, p?.strength ?? 1, now()));

    field.resize();
    // 等幅フォントが届いたら測り直す（届く前は代替の等幅で描く）
    document.fonts?.load('500 12px "JetBrains Mono"').then(() => field.resize()).catch(() => {});
    start();
    window.__juhachiBg = field; // デバッグ用（撮影スクリプトから状態を読む）

    return {
      update(state) {
        const room = state.room;
        const singing = room?.performances?.find((p) => p.state === 'singing') || null;
        const tabs = document.getElementById('tabs');
        const baselinePx = room && tabs ? tabs.getBoundingClientRect().height : 0;
        field.setState({ singingId: singing?.id || null, baselinePx });
      },
      unmount() {
        stop(); offPulse?.();
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVis);
        rm.removeEventListener?.('change', start);
        canvas.remove();
      },
    };
  },
};
