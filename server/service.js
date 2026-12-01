import { createRoom, changeRoom, roomView, identity, RoomError } from './rooms.js';

export async function roomRequest(store, secret, body) {
  if (!body || typeof body !== 'object') throw new RoomError(400, 'Dữ liệu yêu cầu không hợp lệ.');
  const { id, action } = body;
  const key = identity(id, secret);
  for (let attempt = 0; attempt < 4; attempt++) {
    const saved = await store.read(id);
    if (action === 'create' && !saved) {
      const created = createRoom(id, key, body);
      if (await store.write(id, created, null)) return roomView(created, key);
      continue;
    }
    if (!saved) throw new RoomError(404, 'Không tìm thấy dây họ.');
    const room = saved.room;
    if (action === 'create' || action === 'read') return roomView(room, key);
    changeRoom(room, key, body);
    room.revision += 1;
    if (await store.write(id, room, saved.version)) return roomView(room, key);
  }
  throw new RoomError(409, 'Có nhiều cập nhật cùng lúc. Vui lòng thử lại.');
}

export function handler(store) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.method !== 'POST') throw new RoomError(405, 'Yêu cầu phương thức POST.');
      if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new RoomError(415, 'Yêu cầu JSON.');
      let body = req.body;
      if (body === undefined) {
        const chunks = [];
        let size = 0;
        for await (const part of req) {
          size += part.length;
          if (size > 8192) throw new RoomError(413, 'Yêu cầu quá lớn.');
          chunks.push(part);
        }
        body = Buffer.concat(chunks).toString('utf8');
      }
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch { throw new RoomError(400, 'JSON không hợp lệ.'); }
      }
      const secret = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization || '')?.[1];
      res.end(JSON.stringify(await roomRequest(store, secret, body)));
    } catch (err) {
      res.statusCode = err instanceof RoomError ? err.status : 503;
      res.end(JSON.stringify({ error: err instanceof RoomError ? err.message : 'Máy chủ chưa truy cập được kho sổ. Vui lòng thử lại sau.' }));
    }
  };
}
