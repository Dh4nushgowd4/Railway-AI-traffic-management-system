const pool = require('../src/db');

// Expected tables gathered from setupDB.js and simulator migrations
const expectedTables = [
  'stations','trains','schedules','users','disruptions','messages','complaints',
  'blocks','real_time_positions','events','suggestions','overrides','audits',
  'station_platforms','headway_rules','line_speed_limits','tsr','event_blocks',
  'block_graph','signals','turnouts','routes','route_locks','signal_aspects',
  'movement_authorities','block_reservations','platform_reservations','block_perf',
  // simulator-specific
  'sim_blocks','sim_signals','sim_platforms','sim_reservations'
];

(async function(){
  try{
    const res = await pool.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
    const present = new Set(res.rows.map(r=>r.tablename));
    const missing = expectedTables.filter(t=>!present.has(t));
    console.log('Present tables count:', present.size);
    if(missing.length===0){
      console.log('All expected tables are present.');
      process.exit(0);
    } else {
      console.warn('Missing tables:', missing);
      process.exit(2);
    }
  }catch(e){
    console.error('DB check failed', e);
    process.exit(1);
  } finally {
    // pool will be closed by Node exit
  }
})();
