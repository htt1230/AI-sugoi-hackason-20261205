// サーバーとの通信（契約）。形は docs/CONTRACT.md。失敗は ApiError を投げる（e.status, e.body.error）。
export class ApiError extends Error {
  constructor(status, body) { super(body?.error || `HTTP ${status}`); this.status = status; this.body = body || {}; }
}

async function req(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  // 部屋を変える API は最新の room を返すので、すぐ画面に反映する（store.js が onRoom を差し込む）
  if (method !== 'GET' && json.room && api.onRoom) api.onRoom(json.room);
  if (!res.ok) throw new ApiError(res.status, json);
  return json;
}

export const api = {
  meta: () => req('GET', '/api/meta'),
  search: (q, artist = '') => req('GET', `/api/mb/search?q=${encodeURIComponent(q)}&artist=${encodeURIComponent(artist)}`),
  createRoom: (roomName, memberName) => req('POST', '/api/rooms', { roomName, memberName }),
  joinRoom: (code, memberName) => req('POST', `/api/rooms/${code}/join`, { memberName }),
  getRoom: (code, since) => req('GET', `/api/rooms/${code}${since ? `?since=${since}` : ''}`),
  resetDemo: () => req('POST', '/api/demo/reset'),
  claim: (code, memberId, song) => req('POST', `/api/rooms/${code}/juhachiban`, { memberId, song }),
  /** 十八番の「どれくらい歌える？」（1..5） */
  setLevel: (code, memberId, entryId, level) => req('PATCH', `/api/rooms/${code}/juhachiban/${entryId}`, { memberId, level }),
  /** 自分の名前を変える */
  rename: (code, memberId, name) => req('PATCH', `/api/rooms/${code}/members/${memberId}`, { name }),
  unclaim: (code, memberId, entryId) => req('DELETE', `/api/rooms/${code}/juhachiban/${entryId}?memberId=${memberId}`),
  enqueue: (code, memberId, song) => req('POST', `/api/rooms/${code}/performances`, { memberId, song }),
  setState: (code, memberId, perfId, state) => req('POST', `/api/rooms/${code}/performances/${perfId}/state`, { memberId, state }),
  rate: (code, memberId, perfId, { score, tags = [], comment = '' }) =>
    req('POST', `/api/rooms/${code}/performances/${perfId}/ratings`, { memberId, score, tags, comment }),
  /** 歌っている曲に拍手（n 回分まとめて送れる） */
  cheer: (code, memberId, perfId, n = 1) => req('POST', `/api/rooms/${code}/performances/${perfId}/cheer`, { memberId, n }),
  onRoom: null,
};

/** Cover Art Archive のジャケット画像（無い曲は読み込み失敗するので onerror で隠す） */
export const coverUrl = (releaseId, size = 250) => (releaseId ? `https://coverartarchive.org/release/${releaseId}/front-${size}` : null);
