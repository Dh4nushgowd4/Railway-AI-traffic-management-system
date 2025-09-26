const pool = require('./db');

// Minimal Postgres adapter implementing methods used by Simulator
// Tables expected: sim_blocks, sim_signals, sim_platforms, sim_reservations

async function upsertBlock(block) {
  const now = new Date();
  await pool.query(
    `INSERT INTO sim_blocks(id, data, length_m, type, next_blocks, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, length_m = EXCLUDED.length_m, type = EXCLUDED.type, next_blocks = EXCLUDED.next_blocks, updated_at = EXCLUDED.updated_at`,
    [block.id, block, block.length_m || null, block.type || null, block.next_blocks || [], now]
  );
  return block;
}

async function getBlocks() {
  const res = await pool.query('SELECT data FROM sim_blocks');
  return res.rows.map(r => r.data);
}

async function getBlock(id) {
  const res = await pool.query('SELECT data FROM sim_blocks WHERE id=$1', [id]);
  return res.rows[0] ? res.rows[0].data : null;
}

async function upsertSignal(signal) {
  const now = new Date();
  await pool.query(
    `INSERT INTO sim_signals(id, block_id, aspect, data, updated_at)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (id) DO UPDATE SET block_id = EXCLUDED.block_id, aspect = EXCLUDED.aspect, data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
    [signal.id, signal.block_id, signal.aspect, signal, now]
  );
  return signal;
}

async function getSignals() {
  const res = await pool.query('SELECT data FROM sim_signals');
  return res.rows.map(r => r.data);
}

async function getSignal(id) {
  const res = await pool.query('SELECT data FROM sim_signals WHERE id=$1', [id]);
  return res.rows[0] ? res.rows[0].data : null;
}

async function getSignalByBlockId(blockId) {
  const res = await pool.query('SELECT data FROM sim_signals WHERE block_id=$1 LIMIT 1', [blockId]);
  return res.rows[0] ? res.rows[0].data : null;
}

async function upsertPlatform(platform) {
  const now = new Date();
  await pool.query(
    `INSERT INTO sim_platforms(id, block_id, data, length_m, occupied_until, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO UPDATE SET block_id = EXCLUDED.block_id, data = EXCLUDED.data, length_m = EXCLUDED.length_m, occupied_until = EXCLUDED.occupied_until, updated_at = EXCLUDED.updated_at`,
    [platform.id, platform.blockId || null, platform, platform.length_m || null, platform.occupied_until || null, now]
  );
  return platform;
}

async function getPlatforms() {
  const res = await pool.query('SELECT data FROM sim_platforms');
  return res.rows.map(r => r.data);
}

async function getPlatform(id) {
  const res = await pool.query('SELECT data FROM sim_platforms WHERE id=$1', [id]);
  return res.rows[0] ? res.rows[0].data : null;
}

async function addReservation(resv) {
  await pool.query(`INSERT INTO sim_reservations(block_id, train_id, from_iso, to_iso, data) VALUES ($1,$2,$3,$4,$5)`, [resv.blockId, resv.trainId, resv.fromISO, resv.toISO, resv]);
  return resv;
}

async function deleteReservationsByTrain(trainId) {
  await pool.query('DELETE FROM sim_reservations WHERE train_id=$1', [trainId]);
}

async function getReservationsForBlock(blockId) {
  const res = await pool.query('SELECT data FROM sim_reservations WHERE block_id=$1', [blockId]);
  return res.rows.map(r => r.data);
}

async function getAllReservations() {
  const res = await pool.query('SELECT data FROM sim_reservations');
  return res.rows.map(r => r.data);
}

module.exports = {
  upsertBlock,
  getBlocks,
  getBlock,
  upsertSignal,
  getSignals,
  getSignal,
  getSignalByBlockId,
  upsertPlatform,
  getPlatforms,
  getPlatform,
  addReservation,
  deleteReservationsByTrain,
  getReservationsForBlock,
  getAllReservations
};
