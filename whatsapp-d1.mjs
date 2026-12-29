// Cloudflare D1 storage for the WhatsApp bot. Create the tables with cloudflare/schema.sql.
export function createD1Store(db) {
  return {ready:Boolean(db), async command(...args) {
    const [op, key, value, ...options] = args;
    const query = (sql, ...params) => db.prepare(sql).bind(...params);
    if (op === 'GET') {
      const row = await query('SELECT value FROM wa_kv WHERE key = ? AND (expires IS NULL OR expires > unixepoch())', key).first();
      return row?.value ?? null;
    }
    if (op === 'SET') {
      const opts = [value, ...options];
      const ex = opts.indexOf('EX');
      const ttl = ex >= 0 ? Number(opts[ex + 1]) : null;
      const expires = ttl === null ? null : Math.floor(Date.now()/1000) + ttl;
      const nx = opts.includes('NX');
      const sql = 'INSERT INTO wa_kv (key,value,expires) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, expires=excluded.expires' +
        (nx ? ' WHERE wa_kv.expires IS NOT NULL AND wa_kv.expires <= unixepoch()' : '');
      const result = await query(sql, key, String(value), expires).run();
      return result.meta.changes ? 'OK' : null;
    }
    if (op === 'DEL') return (await query('DELETE FROM wa_kv WHERE key = ?', key).run()).meta.changes;
    if (op === 'ZADD') {
      await query('INSERT INTO wa_scores (key,member,score) VALUES (?,?,?) ON CONFLICT(key,member) DO UPDATE SET score=excluded.score', key, String(args[3]), Number(value)).run();
      return 1;
    }
    if (op === 'ZREM') return (await query('DELETE FROM wa_scores WHERE key = ? AND member = ?', key, String(value)).run()).meta.changes;
    if (op === 'ZREVRANGE') {
      const start = Number(value), end = Number(args[3]);
      const result = await query('SELECT member FROM wa_scores WHERE key = ? ORDER BY score DESC, member DESC LIMIT ? OFFSET ?', key, end-start+1, start).all();
      return result.results.map(row => row.member);
    }
    throw new Error('Unsupported storage command');
  }};
}
