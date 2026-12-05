import { createRoom, changeRoom, roomView, identity, RoomError } from './rooms.js';

import { issueCode, recoverSession } from './recovery.js';
const actions = new Set(['issueCode', 'recover', 'create', 'read', 'join', 'approve', 'reject', 'start', 'bid', 'setRate', 'finalize', 'confirm', 'received']);
const maxBytes = 8192;

export async function roomRequest(store, secret, body) {
  if (!body || typeof body !== 'object') throw new RoomError(400, 'Dữ liệu yêu cầu không hợp lệ.');
  const { id, action } = body;
  if (!actions.has(action)) throw new RoomError(400, 'Thao tác không hợp lệ.');
  if (action === 'recover') return recoverSession(store, body.code);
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
    if (action === 'issueCode') {
      roomView(room, key);
      return issueCode(store, id, secret);
    }
    if (action === 'create' || action === 'read') return roomView(room, key);
    if (action === 'join' && room.members.some(member => member.key === key)) return roomView(room, key);
    changeRoom(room, key, body);
    room.revision += 1;
    if (await store.write(id, room, saved.version)) return roomView(room, key);
  }
  throw new RoomError(409, 'Có nhiều cập nhật cùng lúc. Vui lòng thử lại.');
}

export function handler(store) {
  // A bounded per-instance limit for the public room creation endpoint.
  const creations = new Map();
  const recoveries = new Map();
  let windowEnds = 0;
  function limitRequests(req, counts, limit) {
    const now = Date.now();
    if (now >= windowEnds) {
      creations.clear();
      recoveries.clear();
      windowEnds = now + 60000;
    }
    const client = process.env.VERCEL === '1'
      ? req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for']
      : req.socket?.remoteAddress;
    const count = counts.get(client) || 0;
    if (count >= limit || (!count && counts.size >= 4096)) {
      throw new RoomError(429, 'Đã gửi nhiều yêu cầu. Vui lòng thử lại sau một phút.');
    }
    counts.set(client, count + 1);
  }
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.method !== 'POST') throw new RoomError(405, 'Yêu cầu phương thức POST.');
      if (req.headers['sec-fetch-site'] === 'cross-site') throw new RoomError(403, 'Yêu cầu khác trang bị từ chối.');
      if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw new RoomError(415, 'Yêu cầu JSON.');
      if (Number(req.headers['content-length']) > maxBytes) throw new RoomError(413, 'Yêu cầu quá lớn.');
      let body = req.body;
      if (body === undefined) {
        const chunks = [];
        let size = 0;
        for await (const part of req) {
          size += part.length;
          if (size > maxBytes) throw new RoomError(413, 'Yêu cầu quá lớn.');
          chunks.push(part);
        }
        body = Buffer.concat(chunks).toString('utf8');
      }
      const encoded = typeof body === 'string' ? body : JSON.stringify(body);
      if (Buffer.byteLength(encoded) > maxBytes) throw new RoomError(413, 'Yêu cầu quá lớn.');
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch { throw new RoomError(400, 'JSON không hợp lệ.'); }
      }
      const secret = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization || '')?.[1];
      if (body?.action === 'create') {
        identity(body.id, secret);
        limitRequests(req, creations, 8);
      }
      if (body?.action === 'recover') limitRequests(req, recoveries, 20);
      res.end(JSON.stringify(await roomRequest(store, secret, body)));
    } catch (err) {
      if (err.status === 429) res.setHeader('Retry-After', '60');
      res.statusCode = err instanceof RoomError ? err.status : 503;
      res.end(JSON.stringify({ error: err instanceof RoomError ? err.message : 'Máy chủ chưa truy cập được kho sổ. Vui lòng thử lại sau.' }));
    }
  };
}
