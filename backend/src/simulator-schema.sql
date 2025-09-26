-- Simulator schema for Postgres
-- Tables: sim_blocks, sim_signals, sim_platforms, sim_reservations

CREATE TABLE IF NOT EXISTS sim_blocks (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  length_m INTEGER,
  type TEXT,
  next_blocks TEXT[],
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS sim_signals (
  id TEXT PRIMARY KEY,
  block_id TEXT,
  aspect TEXT,
  data JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS sim_platforms (
  id TEXT PRIMARY KEY,
  block_id TEXT,
  data JSONB NOT NULL,
  length_m INTEGER,
  occupied_until TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS sim_reservations (
  id BIGSERIAL PRIMARY KEY,
  block_id TEXT,
  train_id TEXT,
  from_iso TIMESTAMP WITH TIME ZONE,
  to_iso TIMESTAMP WITH TIME ZONE,
  data JSONB NOT NULL
);

-- Sample seed: a short 2-block route with a platform
INSERT INTO sim_blocks(id, data, length_m, type, next_blocks, updated_at)
VALUES
('B1', '{"id":"B1","length_m":500,"type":"line","next_blocks":["B2"]}', 500, 'line', ARRAY['B2'], NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO sim_blocks(id, data, length_m, type, next_blocks, updated_at)
VALUES
('B2', '{"id":"B2","length_m":200,"type":"platform"}', 200, 'platform', ARRAY[]::text[], NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO sim_platforms(id, block_id, data, length_m, occupied_until, updated_at)
VALUES
('P1', 'B2', '{"id":"P1","blockId":"B2","length_m":600}', 600, NULL, NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO sim_signals(id, block_id, aspect, data, updated_at)
VALUES
('SIG-B1','B1','GREEN','{"id":"SIG-B1","block_id":"B1","aspect":"GREEN"}', NOW()),
('SIG-B2','B2','GREEN','{"id":"SIG-B2","block_id":"B2","aspect":"GREEN"}', NOW())
ON CONFLICT (id) DO NOTHING;

