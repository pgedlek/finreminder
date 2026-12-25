CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  cycle TEXT NOT NULL CHECK (cycle IN ('weekly','monthly','quarterly','yearly')),
  -- Any real payment date. Later payments are calculated from it, never stored.
  anchor_date TEXT NOT NULL,
  is_trial INTEGER NOT NULL DEFAULT 0,
  remind_days INTEGER NOT NULL,
  cancel_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelling','cancelled')),
  cancelled_on TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_subscriptions_owner ON subscriptions(owner_id);

CREATE TABLE reminders (
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  due_date TEXT NOT NULL,
  last_sent_on TEXT,
  response TEXT CHECK (response IN ('keep','cancel')),
  PRIMARY KEY (subscription_id, due_date)
);

CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  origin TEXT NOT NULL
);

CREATE TABLE login_failures (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX idx_login_failures ON login_failures(ip, at);
