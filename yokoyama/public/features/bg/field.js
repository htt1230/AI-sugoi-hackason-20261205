// 背景の音の世界：等幅グリフだけで描くスペクトラム（下）＋その残光が上へ流れるウォーターフォール＋オシロの波形。
// 信号は手続きで作る（実音は使わない）。singing = 歌唱中で振幅と拍が上がる。pulse は一瞬の出来事。
const RAMP = ' .·:-=+*#';          // 濃さの段（ウォーターフォール）
const TOPS = ' ▁▂▃▄▅▆▇█';             // バーの先端の端数
const SPARK = ['*', '+', '×', '·', '.'];
const FREQS = [[63, '63'], [125, '125'], [250, '250'], [500, '500'], [1000, '1k'], [2000, '2k'], [4000, '4k'], [8000, '8k'], [16000, '16k']];
const F_MIN = 40, F_MAX = 18000;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // ペンタ寄りの音階（半音）

const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
// 決まった乱数（列ごとのゆらぎ）
const vnoise = (x, t) => {
  const s = Math.sin(x * 12.9898 + Math.floor(t) * 78.233) * 43758.5453;
  const s2 = Math.sin(x * 12.9898 + (Math.floor(t) + 1) * 78.233) * 43758.5453;
  const a = s - Math.floor(s), b = s2 - Math.floor(s2), f = t - Math.floor(t);
  return a + (b - a) * (f * f * (3 - 2 * f));
};

export function createField(canvas, { ink = '#e8ecf2', live = '#ff4a2b' } = {}) {
  const g = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, cw = 7, chh = 13, cols = 0, rows = 0, nb = 0;
  let spec = [], peak = [], peakV = [], hist = [], histHead = 0, histRows = 0;
  let sparks = [], pulses = [];
  let baseline = 0;                 // 下から何px（タブの高さ）を避けるか
  let song = null;                  // { seed, bpm, key }
  let level = 0;                    // 0 = 静か, 1 = 歌唱中（なめらかに追う）
  let frame = 0;
  const buckets = new Map();

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const fs = W < 520 ? 11 : 12;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = `500 ${fs}px "JetBrains Mono", ui-monospace, monospace`;
    g.textBaseline = 'top';
    cw = g.measureText('M').width || fs * 0.6; chh = Math.round(fs * 1.28);
    cols = Math.ceil(W / cw); rows = Math.ceil(H / chh);
    nb = Math.ceil(cols / 2);
    spec = new Array(nb).fill(0); peak = new Array(nb).fill(0); peakV = new Array(nb).fill(0);
    histRows = rows; hist = Array.from({ length: histRows }, () => new Float32Array(cols)); histHead = 0;
  }

  const binOf = (f) => (Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN)) * nb;

  // 一瞬の出来事
  function pulse(kind, strength = 1, t) {
    if (kind === 'cheer') {
      // 拍手 = 1回ごとに小さな「パン」：1点から細かいグリフが放射状に弾ける（rated の横に走る波とは別の形）
      const cx = (0.08 + Math.random() * 0.84) * W, cy = (0.12 + Math.random() * 0.62) * (H - baseline);
      const n = Math.round(7 + Math.min(1.5, strength) * 8);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5, sp = 70 + Math.random() * 120;
        sparks.push({ x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.8, born: t, life: 0.55 + Math.random() * 0.45, a: 0.55 + 0.3 * Math.min(1, strength) });
      }
      if (sparks.length > 300) sparks.splice(0, sparks.length - 300);
      return;
    }
    pulses.push({ kind, s: strength, t0: t, at: Math.random() });
    if (pulses.length > 24) pulses.shift();
  }

  function setState({ singingId = null, baselinePx = 0 } = {}) {
    baseline = baselinePx;
    if (singingId && (!song || song.id !== singingId)) {
      const h = hash(singingId);
      song = { id: singingId, bpm: 84 + Math.round(h * 48), key: 196 * Math.pow(2, Math.floor(h * 7) / 12), note: 0, nextAt: 0 };
    } else if (!singingId) song = null;
  }

  const barRows = () => Math.max(7, Math.floor((H - baseline) * 0.17 / chh));
  const floorY = () => H - baseline - chh * 1.6;       // バーの根元（目盛りの上）
  const barTop = (b) => floorY() - spec[b] * barRows() * chh;

  // 1フレーム分の信号を作る
  function step(t, dt) {
    const target = song ? 1 : 0;
    level += (target - level) * Math.min(1, dt * 1.6);
    let beat = 0, melody = null;
    if (song) {
      const spb = 60 / song.bpm, ph = (t % spb) / spb;
      beat = Math.exp(-ph * 7);
      if (t >= song.nextAt) { song.note = SCALE[Math.floor(Math.random() * SCALE.length)]; song.nextAt = t + spb * (Math.random() < 0.6 ? 1 : 2); }
      melody = song.key * Math.pow(2, song.note / 12) * (1 + 0.006 * Math.sin(t * 31)); // ビブラート
    }
    // 出来事の影響（0..1 の包絡）
    const env = [];
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i], a = t - p.t0, life = p.kind === 'start' ? 1.6 : p.kind === 'taken' ? 1.4 : 0.9;
      if (a > life) { pulses.splice(i, 1); continue; }
      env.push({ ...p, a, k: 1 - a / life });
    }
    for (let b = 0; b < nb; b++) {
      const x = b / nb;
      // 室内のざわめき（ピンク寄り：低い帯ほど少し高い）
      let v = (0.10 + 0.16 * (1 - x)) * (0.55 + 0.45 * vnoise(b * 0.37, t * 0.9 + b * 0.05));
      v += 0.08 * Math.max(0, Math.sin(t * 0.21 + x * 5.5)); // ゆっくり漂う山
      v += 0.10 * Math.max(0, Math.sin(t * 0.13 - x * 3.1 + 1.7));  // 二つ目の山（逆向きに漂う）
      v *= 0.95 + level * 0.3;
      if (melody) {
        for (let hN = 1; hN <= 6; hN++) {
          const d = b - binOf(melody * hN);
          v += (0.55 / hN) * Math.exp(-d * d * 0.9) * level;
        }
        v += beat * 0.32 * Math.exp(-x * 7) * level;              // キック（低域）
        v += beat * 0.12 * Math.max(0, vnoise(b, t * 8) - 0.5) * level; // ハット（高域）
      }
      for (const e of env) {
        if (e.kind === 'rated') { const front = e.a * 1.4, d = Math.abs(x - 0.5) * 2 - front; v += 0.7 * e.s * Math.exp(-d * d * 40) * e.k; }
        else if (e.kind === 'start') v += 0.3 * e.s * e.k * e.k;
        else if (e.kind === 'claimed') { const d = x - e.at; v += 0.6 * e.s * Math.exp(-d * d * 300) * e.k; }
        else if (e.kind === 'fader') { const d = x - Math.min(1, Math.max(0, e.s)); v += 0.45 * Math.exp(-d * d * 120) * e.k; }
        else if (e.kind === 'taken') v += 0.25 * e.k * (vnoise(b * 3.1, t * 20) > 0.6 ? 1 : 0);
        else v += 0.3 * e.s * e.k * Math.exp(-((x - e.at) ** 2) * 60);
      }
      v = Math.min(1, v);
      spec[b] += (v - spec[b]) * (v > spec[b] ? 0.55 : 0.18);       // 上がりは速く、下がりはゆっくり
      if (spec[b] >= peak[b]) { peak[b] = spec[b]; peakV[b] = 0; }
      else { peakV[b] += dt * 0.9; peak[b] = Math.max(spec[b], peak[b] - peakV[b] * dt); } // VU の残光（ピークホールド）
    }
    // 残光の行を積む（2フレームに1回 ≒ 15行/秒）
    if (frame % 2 === 0) {
      histHead = (histHead + 1) % histRows;
      const row = hist[histHead];
      for (let c = 0; c < cols; c++) {
        const b0 = c >> 1, b1 = Math.min(nb - 1, b0 + (c & 1));
        row[c] = (spec[b0] + spec[b1]) * 0.5;
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      if (t - s.born > s.life) { sparks.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.9; s.vy = s.vy * 0.9 + 30 * dt;
    }
    return env;
  }

  function put(alpha, ch, x, y, red = false) {
    if (alpha < 0.02 || ch === ' ') return;
    const key = (red ? 100 : 0) + Math.min(40, Math.round(alpha * 40));
    let list = buckets.get(key);
    if (!list) buckets.set(key, (list = []));
    list.push(ch, x, y);
  }

  function draw(t, dt, { still = false } = {}) {
    frame++;
    const env = step(t, still ? 1 / 30 : dt);
    for (const l of buckets.values()) l.length = 0;
    g.clearRect(0, 0, W, H);
    const fy = floorY(), br = barRows();
    const wfBottom = fy - Math.round(br * 0.55) * chh;      // ウォーターフォールはバーの中ほどから上（静かな時に空白帯を作らない）
    const wfRows = Math.max(0, Math.floor(wfBottom / chh));
    const taken = env.find((e) => e.kind === 'taken');
    const start = env.find((e) => e.kind === 'start');

    // 1) ウォーターフォール：新しい行ほど下、古い行ほど上で薄く（残光）
    for (let r = 0; r < wfRows; r++) {
      const age = r / wfRows;
      const row = hist[(histHead - r + histRows * 4) % histRows];
      const y = wfBottom - (r + 1) * chh;
      const fade = 0.22 + 0.78 * Math.pow(1 - age, 1.3);
      for (let c = 0; c < cols; c++) {
        const e = row[c];
        const gi = Math.min(RAMP.length - 1, Math.floor(Math.pow(e, 0.9) * 1.25 * RAMP.length));
        let ch = RAMP[gi];
        // 混線：斜めの帯で文字が「╳」にすり替わる
        if (taken && ((c + r * 2 + Math.floor(t * 40)) % 17 === 0) && Math.random() < taken.k) ch = (c + r) % 2 ? '╳' : '/';
        put((0.07 + Math.min(1, e) * 0.25) * fade, ch, c * cw, y);
      }
    }
    // 歌いはじめ：赤い走査線が残光を下から上へ駆け上がる
    if (start) {
      const r = Math.floor((1 - start.k) * wfRows * 1.1), y = wfBottom - (r + 1) * chh;
      if (r < wfRows) for (let c = 0; c < cols; c++) put(0.55 * start.k, '━', c * cw, y, true);
    }

    // 2) オシロの波形（画面の上 1/3 あたりを横切る）
    const sy = Math.max(chh * 6, H * 0.36), samp = (1.2 + level * 5) * chh * (taken ? 1.6 : 1);
    const SUB = ['‾', '-', '_'];      // 1行を3段に割って波形をなめらかに
    for (let c = 0; c < cols; c++) {
      const x = c / cols;
      let w = Math.sin(x * 9 + t * 2.1) * 0.5 + Math.sin(x * 23 - t * 3.3) * 0.25 * (0.4 + level) + Math.sin(x * 51 + t * 7) * 0.12 * level;
      if (taken) w += Math.sin(x * 37 - t * 13) * 0.5 * taken.k; // 2本の信号が干渉する
      const yr = (sy + w * samp) / chh, row = Math.floor(yr), sub = Math.min(2, Math.floor((yr - row) * 3));
      put(0.2 + level * 0.16, SUB[sub], c * cw, row * chh);
    }

    // 3) スペクトラムのバー（偶数列）＋ピークホールド
    for (let b = 0; b < nb; b++) {
      const x = b * 2 * cw, hgt = spec[b] * br, full = Math.floor(hgt);
      for (let k = 0; k < full; k++) put(0.14 + 0.22 * (k / br), '┃', x, fy - (k + 1) * chh);
      const frac = Math.floor((hgt - full) * (TOPS.length - 1));
      if (frac > 0) put(0.36, TOPS[frac], x, fy - (full + 1) * chh);
      const py = fy - Math.ceil(peak[b] * br + 0.6) * chh;
      put(song ? 0.62 : 0.40, '▔', x, py, !!song);        // 歌唱中だけピークが赤（いま歌っている）
    }
    // 目盛り（周波数）
    for (let c = 0; c < cols; c++) put(0.22, c % 2 ? '·' : '┴', c * cw, fy);
    for (const [f, lab] of FREQS) {
      const c = Math.round(binOf(f) * 2);
      if (c >= 0 && c < cols - lab.length) for (let i = 0; i < lab.length; i++) put(0.42, lab[i], (c + i) * cw, fy + chh * 0.85);
    }

    // 4) 拍手：細かい粒が弾けて上へ散る

    for (const [key, list] of buckets) {
      if (!list.length) continue;
      g.globalAlpha = (key % 100) / 40;
      g.fillStyle = key >= 100 ? live : ink;
      for (let i = 0; i < list.length; i += 3) g.fillText(list[i], list[i + 1], list[i + 2]);
    }
    // 4) 拍手の粒は一回り大きい太字で（背景より一段前に弾ける）
    if (sparks.length) {
      const f0 = g.font;
      g.font = `700 ${Math.round(chh * 1.15)}px "JetBrains Mono", ui-monospace, monospace`;
      g.fillStyle = ink;
      for (const s of sparks) {
        const a = (t - s.born) / s.life;
        g.globalAlpha = Math.max(0, s.a * (1 - a * a));
        g.fillText(SPARK[Math.min(SPARK.length - 1, Math.floor(a * SPARK.length))], Math.round(s.x / cw) * cw, Math.round(s.y / chh) * chh);
      }
      g.font = f0;
    }
    g.globalAlpha = 1;
  }

  return { resize, draw, pulse, setState, debug: () => ({ song, level, baseline, cols, rows, nb }) };
}
