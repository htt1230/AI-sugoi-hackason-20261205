// 見た目（外観）の切り替え：auto（端末に合わせる）／light／dark。選んだものはこの端末に保存する（共有しない）。
// 読み込み直後のちらつきを防ぐため、同じ処理を index.html の <head> にも小さく書いてある。
const KEY = 'oreuta.theme';
const COLORS = { light: '#f2f2f7', dark: '#000000' };

export function getTheme() {
  try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'auto'; } catch { return 'auto'; }
}

export function setTheme(t) {
  try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch {}
  applyTheme(t);
}

export function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
  // ブラウザの上の帯の色（theme-color）も合わせる
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    const own = (m.media || '').includes('dark') ? COLORS.dark : COLORS.light;
    m.content = t === 'auto' ? own : COLORS[t];
  }
}
