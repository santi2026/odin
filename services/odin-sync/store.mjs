import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {validSyncRequest} from '../../account-data.js';

const MAX_PROFILE_BYTES = 20 * 1024 * 1024;
const MAX_HISTORY_BYTES = 100 * 1024 * 1024;

export function openOdinStore(filename) {
  // No users, passwords or identity sessions are stored in this database.
  const db = new DatabaseSync(filename);
  const existing = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  if (existing.some(({name}) => !['odin_revisions', 'odin_current'].includes(name))) {
    db.close();
    throw new Error('ODIN_DB debe ser una base exclusiva de ODÍN; no se modificará una base de GYM o Izar.');
  }
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS odin_revisions (
      revision INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL,
      item_id TEXT NOT NULL, value TEXT, created_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS odin_revision_owner ON odin_revisions(user_id, revision);
    CREATE TABLE IF NOT EXISTS odin_current (
      user_id TEXT NOT NULL, item_id TEXT NOT NULL, revision INTEGER NOT NULL,
      value TEXT, PRIMARY KEY(user_id, item_id)
    ) STRICT;`);
  const current = db.prepare('SELECT revision, value FROM odin_current WHERE user_id=? AND item_id=?');
  const add = db.prepare('INSERT INTO odin_revisions(user_id,item_id,value,created_at) VALUES (?,?,?,?)');
  const put = db.prepare(`INSERT INTO odin_current VALUES (?,?,?,?) ON CONFLICT(user_id,item_id)
    DO UPDATE SET revision=excluded.revision,value=excluded.value`);
  const pull = db.prepare('SELECT revision,item_id AS id,value FROM odin_revisions WHERE user_id=? AND revision>? ORDER BY revision LIMIT 100');
  const usage = table => db.prepare(`SELECT COALESCE(SUM(length(CAST(value AS BLOB))),0) AS bytes FROM ${table} WHERE user_id=?`);
  const currentUsage = usage('odin_current'), historyUsage = usage('odin_revisions');

  function sync(userId, input) {
    if (typeof userId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(userId) || !validSyncRequest(input)) {
      throw Object.assign(new Error('Invalid sync'), {status: 400});
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      const accepted = [], conflicts = [];
      let responseBytes = 200, deferred = false, written = false;
      for (const {id, baseRevision, value} of input.changes) {
        const previous = current.get(userId, id);
        const conflict = (previous?.revision ?? 0) !== baseRevision || (!previous && value === null);
        const conflictRow = {id, revision: previous?.revision ?? 0, value: previous?.value ?? null};
        const entryBytes = conflict && previous?.value !== value ? Buffer.byteLength(JSON.stringify(conflictRow)) : 200;
        if (responseBytes + entryBytes > 950_000) { deferred = true; break; }
        responseBytes += entryBytes;
        if (previous && previous.value === value) {
          accepted.push({id, revision: previous.revision});
        } else if (conflict) {
          conflicts.push(conflictRow);
        } else {
          const revision = Number(add.run(userId, id, value, Date.now()).lastInsertRowid);
          put.run(userId, id, revision, value);
          accepted.push({id, revision});
          written = true;
        }
      }
      if (written && (currentUsage.get(userId).bytes > MAX_PROFILE_BYTES || historyUsage.get(userId).bytes > MAX_HISTORY_BYTES)) {
        throw Object.assign(new Error('Profile quota reached'), {status: 507});
      }
      // Bound the response as well as the request. Retain tombstones for offline devices.
      const rows = pull.all(userId, input.cursor);
      let size = Buffer.byteLength(JSON.stringify({accepted, conflicts}));
      const updates = [];
      for (const row of rows) {
        const nextSize = Buffer.byteLength(JSON.stringify(row));
        if (size + nextSize > 980_000) break;
        updates.push(row); size += nextSize;
      }
      const cursor = updates.at(-1)?.revision ?? input.cursor;
      const more = Boolean(db.prepare('SELECT 1 FROM odin_revisions WHERE user_id=? AND revision>? LIMIT 1').get(userId, cursor));
      db.exec('COMMIT');
      return {version: 1, accepted, conflicts, updates, cursor, more, deferred};
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  return {
    sync,
    async backup(destination) {
      if (filename === ':memory:' || resolve(filename) === resolve(destination)) throw new Error('Usa otro archivo para la copia.');
      const {backup} = await import('node:sqlite');
      await backup(db, destination);
    },
    close() { db.close(); },
  };
}
