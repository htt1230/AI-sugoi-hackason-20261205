// API の中身（手元の server/index.mjs と Vercel の api/index.mjs の両方から使う）。
// handle({ method, pathname, query, body }) → { status, body }。部屋を変えた API は必ず最新の room を返す。
import { loadRoom, saveRoom } from './store.mjs';
import * as rooms from './rooms.mjs';
import { searchRecordings } from './musicbrainz.mjs';
import { resetDemo } from './demo.mjs';

const ok = (body, status = 200) => ({ status, body });
const fail = (r) => ({ status: r.status || 400, body: r });

export async function handle({ method: m, pathname: p, query, body = {} }) {
  const parts = p.split('/').filter(Boolean); // ['api', ...]
  try {
    if (p === '/api/mb/search' && m === 'GET') return ok({ items: await searchRecordings(query.get('q'), query.get('artist')) });
    if (p === '/api/meta' && m === 'GET') return ok({ ratingTags: rooms.RATING_TAGS, maxJuhachiban: rooms.MAX_JUHACHIBAN });
    if (p === '/api/demo/reset' && m === 'POST') return ok({ room: await saveRoom(resetDemo()) });
    if (p === '/api/rooms' && m === 'POST') {
      const r = await rooms.create(body);
      await saveRoom(r.room);
      return ok(r, 201);
    }

    if (parts[1] === 'rooms' && parts[2]) {
      const code = parts[2].toUpperCase();
      if (parts.length === 4 && parts[3] === 'join' && m === 'POST') {
        const r = await rooms.join(code, body);
        if (r.error) return fail(r);
        await saveRoom(r.room);
        return ok(r);
      }
      const room = await loadRoom(code);
      if (!room) return ok({ error: 'room_not_found' }, 404);
      if (parts.length === 3 && m === 'GET') {
        // 変わっていなければ中身を返さない（ポーリングを軽くする）
        if (query.get('since') && Number(query.get('since')) === room.updatedAt) return ok({ unchanged: true });
        return ok({ room });
      }
      let r = null;
      let created = false;
      if (parts[3] === 'juhachiban') {
        if (parts.length === 4 && m === 'POST') { r = await rooms.claim(room, body); created = true; }
        if (parts.length === 5 && m === 'PATCH') r = rooms.setLevel(room, { ...body, entryId: parts[4] });
        if (parts.length === 5 && m === 'DELETE') r = rooms.unclaim(room, { memberId: query.get('memberId') || body.memberId, entryId: parts[4] });
      }
      if (parts[3] === 'members' && parts[4] && m === 'PATCH') r = rooms.rename(room, { ...body, memberId: parts[4] });
      if (parts[3] === 'performances') {
        if (parts.length === 4 && m === 'POST') { r = rooms.enqueue(room, body); created = true; }
        if (parts[5] === 'state' && m === 'POST') r = rooms.setState(room, { ...body, perfId: parts[4] });
        if (parts[5] === 'ratings' && m === 'POST') r = rooms.rate(room, { ...body, perfId: parts[4] });
        if (parts[5] === 'cheer' && m === 'POST') r = rooms.cheer(room, { ...body, perfId: parts[4] });
      }
      if (r) {
        if (r.error) return fail({ ...r, room });
        await saveRoom(room);
        return ok({ ...r, room }, created ? 201 : 200);
      }
    }
    return ok({ error: 'no_route' }, 404);
  } catch (e) {
    console.error(e);
    return ok({ error: 'upstream', message: String(e.message || e) }, 502);
  }
}
