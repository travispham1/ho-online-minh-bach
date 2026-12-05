import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { RoomError } from './rooms.js';

// Separate the lookup identifier from the key used to encrypt the original session.
const digest = (purpose, code) => createHash('sha256').update(purpose + ':' + code).digest();
const address = code => 'recovery-' + digest('lookup', code).toString('hex');

function openRecord(record, code) {
  const decipher = createDecipheriv('aes-256-gcm', digest('session', code), Buffer.from(record.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(record.tag, 'hex'));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(record.data, 'hex')), decipher.final()]);
  return JSON.parse(plaintext.toString());
}

export async function issueCode(store, id, key) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const mac = createHmac('sha256', key).update('recovery:' + id + ':' + attempt).digest('hex');
    let number = BigInt('0x' + mac);
    let code = '';
    for (let i = 0; i < 12; i++) {
      code += String.fromCharCode(65 + Number(number % 26n));
      number /= 26n;
    }
    const path = address(code);
    const existing = await store.read(path);
    if (existing) {
      const saved = openRecord(existing.room, code);
      if (saved.id === id && saved.key === key) return { code };
      continue;
    }
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', digest('session', code), iv);
    const data = Buffer.concat([cipher.update(JSON.stringify({ id, key })), cipher.final()]);
    const record = { iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex'), data: data.toString('hex') };
    if (await store.write(path, record, null)) return { code };
    const winner = await store.read(path);
    if (winner) {
      const saved = openRecord(winner.room, code);
      if (saved.id === id && saved.key === key) return { code };
    }
  }
  throw new RoomError(503, 'Chưa thể cấp mã. Vui lòng thử lại.');
}

export async function recoverSession(store, code) {
  if (typeof code !== 'string' || !/^[A-Z]{12}$/.test(code)) throw new RoomError(400, 'Mã cần đúng 12 chữ cái in hoa.');
  const record = await store.read(address(code));
  if (!record) throw new RoomError(403, 'Mã cá nhân không hợp lệ.');
  return openRecord(record.room, code);
}
