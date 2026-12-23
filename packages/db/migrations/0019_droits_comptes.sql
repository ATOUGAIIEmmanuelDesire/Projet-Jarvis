CREATE TABLE IF NOT EXISTS user_permissions (
  user_id uuid NOT NULL REFERENCES users(id),
  permission text NOT NULL,
  enabled boolean NOT NULL,
  PRIMARY KEY (user_id, permission)
);
