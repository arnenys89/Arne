CREATE TABLE IF NOT EXISTS sapoov_technical_logs (
  id TEXT PRIMARY KEY,
  occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  severity TEXT NOT NULL CHECK(severity IN ('debug','info','warning','error','critical')),
  category TEXT NOT NULL CHECK(category IN ('frontend','backend','api','network','performance','security','deployment','system')),
  application_id TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'production' CHECK(environment IN ('production','development')),
  source TEXT NOT NULL DEFAULT 'browser',
  message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 2000),
  stack TEXT,
  route TEXT,
  correlation_id TEXT,
  actor_user_id TEXT REFERENCES users(id),
  actor_email_hash TEXT,
  http_status INTEGER,
  duration_ms INTEGER,
  fingerprint TEXT,
  context_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_sapoov_logs_time ON sapoov_technical_logs(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_sapoov_logs_app_time ON sapoov_technical_logs(application_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_sapoov_logs_severity_time ON sapoov_technical_logs(severity,occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_sapoov_logs_fingerprint ON sapoov_technical_logs(fingerprint,occurred_at DESC);
CREATE TABLE IF NOT EXISTS sapoov_log_alert_state (
  fingerprint TEXT PRIMARY KEY,
  last_alerted_at TEXT NOT NULL,
  occurrence_count INTEGER NOT NULL DEFAULT 1
);