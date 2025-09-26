// Minimal seed for testing AI endpoints
// - Ensures train id=1 exists
// - Inserts blocks B1, B2
// - Inserts route id=5 with path B1->B2

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Client } = require('pg');

async function seed() {
  const client = new Client({
    user: process.env.PGUSER || 'postgres',
    host: process.env.PGHOST || '127.0.0.1',
    database: 'raildb',
    password: process.env.PGPASSWORD || 'password',
    port: Number(process.env.PGPORT) || 5432
  });

  await client.connect();
  try {
    await client.query('BEGIN');

    // Ensure a train with id=1 exists
    await client.query(
      `INSERT INTO trains(id, name, type, priority, length)
       VALUES (1, 'Test Train 1', 'Express', 1, 200)
       ON CONFLICT (id) DO NOTHING`
    );

    // Ensure blocks B1, B2 exist
    await client.query(
      `INSERT INTO blocks(block_id, length, capacity)
       VALUES ('B1', 1000, 1)
       ON CONFLICT (block_id) DO NOTHING`
    );
    await client.query(
      `INSERT INTO blocks(block_id, length, capacity)
       VALUES ('B2', 1200, 1)
       ON CONFLICT (block_id) DO NOTHING`
    );

    // Ensure route id=5 exists with path B1->B2
    await client.query(
      `INSERT INTO routes(id, name, path, locked)
       VALUES (5, 'Test Route B1->B2', '[{"block_id":"B1"},{"block_id":"B2"}]'::jsonb, FALSE)
       ON CONFLICT (id) DO NOTHING`
    );

    await client.query('COMMIT');
    console.log('Minimal seed inserted (train=1, blocks=B1/B2, route=5).');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Seed error:', e.message || e);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

seed();