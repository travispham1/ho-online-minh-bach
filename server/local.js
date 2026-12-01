import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { handler } from './service.js';

export function localApi() {
  mkdirSync('.data', { recursive: true });
  const db = new DatabaseSync('.data/rooms.sqlite');
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, state TEXT NOT NULL, rev INTEGER NOT NULL)');
  const read = db.prepare('SELECT state, rev FROM rooms WHERE id = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO rooms VALUES (?, ?, 1)');
  const update = db.prepare('UPDATE rooms SET state = ?, rev = rev + 1 WHERE id = ? AND rev = ?');
  return handler({
    read(id) { const row = read.get(id); return row && { room: JSON.parse(row.state), version: row.rev }; },
    write(id, room, version) {
      const state = JSON.stringify(room);
      const result = version === null ? insert.run(id, state) : update.run(state, id, version);
      return result.changes === 1;
    },
  });
}
