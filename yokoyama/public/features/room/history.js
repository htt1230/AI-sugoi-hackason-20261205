// 「最近の部屋」の記録（この端末だけ）。[{ code, name, memberName, people, at }]、新しい順。profile が入室を見て書き、room と profile が読む。
// people = [{ name, channel }]（最大4人。行の小さなアイコンの重なり用）
const KEY = 'juhachi.history';
const MAX = 8;

export function loadHistory() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a.filter((h) => h && h.code && h.memberName) : [];
  } catch { return []; }
}
function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch {} }

/** 入った部屋を先頭に記録（同じコードは1つにまとめる） */
export function remember({ code, name, memberName, people = [] }) {
  const rest = loadHistory().filter((h) => h.code !== code);
  save([{ code, name: name || code, memberName, people: people.slice(0, 4), at: Date.now() }, ...rest]);
}
/** 無くなった部屋を一覧から消す */
export function forget(code) { save(loadHistory().filter((h) => h.code !== code)); }
