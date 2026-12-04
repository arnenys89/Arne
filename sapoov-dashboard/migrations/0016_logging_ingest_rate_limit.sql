CREATE TABLE IF NOT EXISTS sapoov_log_ingest_limits (
  ip_hash TEXT NOT NULL,
  minute_bucket TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(ip_hash, minute_bucket)
);
CREATE INDEX IF NOT EXISTS idx_sapoov_log_limits_bucket
  ON sapoov_log_ingest_limits(minute_bucket);