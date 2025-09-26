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
  
  try {
    await client.connect();
    await client.query('BEGIN');
    
    // Ensure stations for the test area
    await client.query(`
      INSERT INTO stations(name, code, area, is_junction, num_tracks)
      VALUES ('TestStation', 'TST', 'TestArea', false, 3)
      ON CONFLICT (code) DO UPDATE SET 
        name = EXCLUDED.name,
        area = EXCLUDED.area,
        is_junction = EXCLUDED.is_junction,
        num_tracks = EXCLUDED.num_tracks
    `);
    
    // Create platforms for the test station
    const stationRes = await client.query(`SELECT id FROM stations WHERE code = 'TST'`);
    const stationId = stationRes.rows[0]?.id;
    
    if (stationId) {
      await client.query(`
        INSERT INTO station_platforms(station_id, platform_no, length, usable)
        VALUES 
          (${stationId}, 'Platform-1', 400, true),
          (${stationId}, 'Platform-2', 400, true),
          (${stationId}, 'Platform-3', 600, true)
        ON CONFLICT (station_id, platform_no) DO UPDATE SET
          length = EXCLUDED.length,
          usable = EXCLUDED.usable
      `);
    }
    
    // Ensure blocks are properly seeded (redundant with seed-3blocks.js but defensive)
    await client.query(`
      INSERT INTO blocks(block_id, length, capacity, gauge, electrification)
      VALUES 
        ('B-APPROACH', 800, 1, 'BG', 'AC'),
        ('B-PLATFORM', 500, 1, 'BG', 'AC'),
        ('B-EXIT', 900, 1, 'BG', 'AC')
      ON CONFLICT (block_id) DO UPDATE SET
        length = EXCLUDED.length,
        capacity = EXCLUDED.capacity,
        gauge = EXCLUDED.gauge,
        electrification = EXCLUDED.electrification
    `);
    
    // Create a basic route linking the blocks
    await client.query(`
      INSERT INTO routes(name, path, locked, lock_owner)
      VALUES (
        'TestRoute-ApproachToExit',
        '["B-APPROACH", "B-PLATFORM", "B-EXIT"]'::jsonb,
        false,
        null
      )
      ON CONFLICT (name) DO UPDATE SET
        path = EXCLUDED.path,
        locked = false,
        lock_owner = null
    `);
    
    // Create some headway rules for different train types
    await client.query(`
      INSERT INTO headway_rules(block_id, leading_type, following_type, min_headway_sec)
      VALUES 
        ('B-PLATFORM', 'Express', 'Express', 300),
        ('B-PLATFORM', 'Express', 'Local', 180),
        ('B-PLATFORM', 'Express', 'Freight', 120),
        ('B-PLATFORM', 'Local', 'Express', 240),
        ('B-PLATFORM', 'Local', 'Local', 120),
        ('B-PLATFORM', 'Local', 'Freight', 90),
        ('B-PLATFORM', 'Freight', 'Express', 360),
        ('B-PLATFORM', 'Freight', 'Local', 240),
        ('B-PLATFORM', 'Freight', 'Freight', 300)
      ON CONFLICT DO NOTHING
    `);
    
    // Add some speed limits
    await client.query(`
      INSERT INTO line_speed_limits(block_id, max_speed_kmph)
      VALUES 
        ('B-APPROACH', 80),
        ('B-PLATFORM', 30),
        ('B-EXIT', 100)
      ON CONFLICT DO NOTHING
    `);
    
    await client.query('COMMIT');
    console.log('Complex test data seeded successfully:');
    console.log('- TestStation with 3 platforms');
    console.log('- 3 blocks with metadata');
    console.log('- TestRoute linking all blocks');
    console.log('- Headway rules for all train type combinations');
    console.log('- Speed limits per block');
    
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Complex test seed error:', e.message || e);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();