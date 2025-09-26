const db = require('./db');

async function seedFreightData() {
  try {
    // Add some wagons
    await db.query(`
      INSERT INTO wagons (number, type, capacity, owner_railway)
      VALUES 
        ('WG001', 'BOXN', 65.0, 'SR'),
        ('WG002', 'BOXN', 65.0, 'SR'),
        ('WG003', 'BOXN', 65.0, 'SR'),
        ('WG004', 'BCN', 58.0, 'CR'),
        ('WG005', 'BCN', 58.0, 'CR'),
        ('TK001', 'BTPN', 55.0, 'NR'),
        ('TK002', 'BTPN', 55.0, 'NR'),
        ('TK003', 'BTPN', 55.0, 'NR')
      ON CONFLICT (number) DO NOTHING;
    `);

    // Add rake compositions
    await db.query(`
      INSERT INTO rake_compositions (rake_id, wagon_count, total_length, gross_weight)
      VALUES
        ('RAKE001', 3, 180.5, 195.0),
        ('RAKE002', 2, 120.3, 116.0),
        ('RAKE003', 3, 180.5, 165.0)
      ON CONFLICT (rake_id) DO NOTHING;
    `);

    // Map wagons to rakes
    await db.query(`
      INSERT INTO rake_wagons (rake_id, wagon_number, position)
      VALUES
        ('RAKE001', 'WG001', 1),
        ('RAKE001', 'WG002', 2),
        ('RAKE001', 'WG003', 3),
        ('RAKE002', 'WG004', 1),
        ('RAKE002', 'WG005', 2),
        ('RAKE003', 'TK001', 1),
        ('RAKE003', 'TK002', 2),
        ('RAKE003', 'TK003', 3)
      ON CONFLICT (rake_id, wagon_number) DO NOTHING;
    `);

    // Add yard positions
    await db.query(`
      INSERT INTO yard_positions (yard_id, yard_name, available_lines, occupied_lines)
      VALUES
        ('YD001', 'Tondiarpet Yard', 6, 2),
        ('YD002', 'Basin Bridge Yard', 8, 3),
        ('YD003', 'Korukkupet Yard', 5, 1)
      ON CONFLICT (yard_id) DO NOTHING;
    `);

    // Add yard rakes
    await db.query(`
      INSERT INTO yard_rakes (yard_id, rake_id, arrival_time, planned_departure, purpose)
      VALUES
        ('YD001', 'RAKE001', NOW() - INTERVAL '2 hours', NOW() + INTERVAL '4 hours', 'LOADING'),
        ('YD002', 'RAKE002', NOW() - INTERVAL '6 hours', NOW() + INTERVAL '2 hours', 'MAINTENANCE'),
        ('YD003', 'RAKE003', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '8 hours', 'FORMATION')
      ON CONFLICT DO NOTHING;
    `);

    // Add freight trains
    await db.query(`
      INSERT INTO freight_trains (train_number, rake_id, loading_point, unloading_point, commodity, expected_loading, expected_unloading, status)
      VALUES
        ('GD001', 'RAKE001', 'Chennai Port', 'Bangalore City', 'Coal', NOW() + INTERVAL '6 hours', NOW() + INTERVAL '24 hours', 'LOADING'),
        ('GD002', 'RAKE002', 'Ennore Port', 'Salem Junction', 'Iron Ore', NOW() + INTERVAL '3 hours', NOW() + INTERVAL '18 hours', 'MAINTENANCE'),
        ('GD003', 'RAKE003', 'Chennai Port', 'Coimbatore Junction', 'POL', NOW() + INTERVAL '9 hours', NOW() + INTERVAL '36 hours', 'FORMATION')
      ON CONFLICT (train_number) DO NOTHING;
    `);

    // Add loading operations
    await db.query(`
      INSERT INTO loading_operations (rake_id, siding, commodity, customer, target_time, loaded_wagons, total_wagons, start_time)
      VALUES
        ('RAKE001', 'Chennai Port Siding 3', 'Coal', 'NTPC Limited', NOW() + INTERVAL '2 hours', 1, 3, NOW()),
        ('RAKE003', 'Chennai Port Siding 5', 'POL', 'Indian Oil Corporation', NOW() + INTERVAL '4 hours', 0, 3, NOW())
      ON CONFLICT DO NOTHING;
    `);

    console.log('Successfully seeded freight data');
  } catch (err) {
    console.error('Error seeding freight data:', err);
    throw err;
  }
}

seedFreightData().catch(console.error);