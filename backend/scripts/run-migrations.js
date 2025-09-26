const fs = require('fs');
const path = require('path');
const pool = require('../src/db');

async function run() {
  const migrationsDir = path.join(__dirname, '..', 'migrations', 'sql');
  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
  for (const f of files) {
    const p = path.join(migrationsDir, f);
    console.log('Applying migration', f);
    const sql = fs.readFileSync(p, 'utf8');
    try {
      await pool.query(sql);
      console.log('Applied', f);
    } catch (e) {
      console.error('Failed to apply', f, e);
      process.exit(1);
    }
  }
  console.log('All migrations applied');
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
