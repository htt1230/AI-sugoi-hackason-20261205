// QR の作成。qrcode-generator（cdnjs）を最初に必要になったときだけ読み込む。読めなければ null（リンクだけ見せる）。
const SRC = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
let loading = null;

function load() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  loading ||= new Promise((res) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.onload = () => res(window.qrcode || null);
    s.onerror = () => { loading = null; res(null); };
    document.head.append(s);
  });
  return loading;
}

/** テキスト → QR の SVG 文字列（白い地に黒。読み取りのため色は直書き）。失敗は null */
export async function qrSvg(text) {
  const qrcode = await load();
  if (!qrcode) return null;
  try {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(), q = 2;   // q = 余白のマス数（外側の白いカードでも余白を取る）
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
    const s = n + q * 2;
    return `<svg viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="招待リンクの QR コード"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  } catch { return null; }
}
