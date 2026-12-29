CREATE TABLE IF NOT EXISTS wa_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER);
CREATE INDEX IF NOT EXISTS wa_kv_expiry ON wa_kv(expires);
CREATE TABLE IF NOT EXISTS wa_scores (key TEXT NOT NULL, member TEXT NOT NULL, score REAL NOT NULL, PRIMARY KEY(key, member));
CREATE INDEX IF NOT EXISTS wa_scores_order ON wa_scores(key, score DESC);
