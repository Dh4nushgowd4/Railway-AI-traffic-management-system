const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Client } = require('pg');

(async () => {
  const client = new Client({
    user: process.env.PGUSER || 'postgres',
    host: process.env.PGHOST || '127.0.0.1',
    database: process.env.PGDATABASE || 'raildb',
    password: process.env.PGPASSWORD || 'password',
    port: Number(process.env.PGPORT) || 5432,
  });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      INSERT INTO blocks(block_id, length, capacity)
      VALUES ('B-APPROACH', 800, 1)
      ON CONFLICT (block_id) DO NOTHING
    `);
    await client.query(`
      INSERT INTO blocks(block_id, length, capacity)
      VALUES ('B-PLATFORM', 500, 1)
      ON CONFLICT (block_id) DO NOTHING
    `);
    await client.query(`
      INSERT INTO blocks(block_id, length, capacity)
      VALUES ('B-EXIT', 900, 1)
      ON CONFLICT (block_id) DO NOTHING
    `);
    await client.query('COMMIT');
    console.log('Seeded blocks: B-APPROACH, B-PLATFORM, B-EXIT');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Seed 3 blocks error:', e.message || e);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();