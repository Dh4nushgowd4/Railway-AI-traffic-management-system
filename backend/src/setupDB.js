const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Client } = require('pg');

// Helper to read env with defaults for local dev
const pgUser = process.env.PGUSER || 'postgres';
const pgHost = process.env.PGHOST || '127.0.0.1';
const pgPassword = process.env.PGPASSWORD || 'password';
const pgPort = Number(process.env.PGPORT) || 5432;

// Connect to default 'postgres' database
const client = new Client({
  user: pgUser,
  host: pgHost,
  database: 'postgres', // default DB
  password: pgPassword,
  port: pgPort
});

async function setupDatabase() {
  try {
    await client.connect();

    // Create database if not exists
    await client.query(`CREATE DATABASE raildb`)
      .then(() => console.log('Database "raildb" created successfully.'))
      .catch(err => {
        if (err.code === '42P04') { // already exists
          console.log('Database "raildb" already exists, skipping creation.');
        } else {
          throw err;
        }
      });

    await client.end();

    // Connect to the 'raildb' database
    const dbClient = new Client({
      user: pgUser,
      host: pgHost,
      database: 'raildb',
      password: pgPassword,
      port: pgPort
    });

    await dbClient.connect();

    // Create tables
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS stations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        code VARCHAR(10) NOT NULL UNIQUE
      );
    `);

    // Extend stations with metadata columns if missing
    await dbClient.query(`ALTER TABLE stations ADD COLUMN IF NOT EXISTS area VARCHAR(100)`);
    await dbClient.query(`ALTER TABLE stations ADD COLUMN IF NOT EXISTS is_junction BOOLEAN DEFAULT false`);
    await dbClient.query(`ALTER TABLE stations ADD COLUMN IF NOT EXISTS num_tracks INT DEFAULT 2`);
    // Ensure unique index on code for UPSERT support even if legacy table lacked UNIQUE constraint
    await dbClient.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind = 'i'
            AND c.relname = 'idx_stations_code'
            AND n.nspname = 'public'
        ) THEN
          CREATE UNIQUE INDEX idx_stations_code ON stations (code);
        END IF;
      END
      $$;
    `);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS trains (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        type VARCHAR(50) NOT NULL,
        priority INT NOT NULL,
        delay_minutes INT DEFAULT 0
      );
    `);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS schedules (
        id SERIAL PRIMARY KEY,
        train_id INT REFERENCES trains(id),
        station_id INT REFERENCES stations(id),
        arrival_time TIME,
        departure_time TIME
      );
    `);

    // Migrate: ensure new columns exist in existing installations
    await dbClient.query(`ALTER TABLE IF EXISTS trains ADD COLUMN IF NOT EXISTS type VARCHAR(50)`);
    await dbClient.query(`ALTER TABLE IF EXISTS trains ADD COLUMN IF NOT EXISTS priority INT DEFAULT 2`);
    await dbClient.query(`ALTER TABLE IF EXISTS trains ADD COLUMN IF NOT EXISTS delay_minutes INT DEFAULT 0`);

    // Users table for auth
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE,
        email VARCHAR(120) UNIQUE,
        employee_id VARCHAR(50) UNIQUE,
        password_hash TEXT NOT NULL,
        role VARCHAR(30) NOT NULL DEFAULT 'controller',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // Optional demo seed; enable by setting SEED_DEMO=true in env
    if (process.env.SEED_DEMO === 'true') {
      await dbClient.query(`
        INSERT INTO stations (name, code) VALUES 
        ('Mumbai Central', 'BCT'),
        ('Delhi Junction', 'DLI'),
        ('Kolkata', 'KOAA')
        ON CONFLICT DO NOTHING;
      `);

      await dbClient.query(`
        INSERT INTO trains (name, type, priority) VALUES
        ('Rajdhani Express', 'Express', 1),
        ('Local Mumbai', 'Local', 3),
        ('Freight 101', 'Freight', 2)
        ON CONFLICT DO NOTHING;
      `);

      await dbClient.query(`
        INSERT INTO schedules (train_id, station_id, arrival_time, departure_time) VALUES
        (1, 1, '08:00', '08:10'),
        (1, 2, '18:00', '18:05'),
        (2, 1, '09:00', '09:05'),
        (2, 2, '19:00', '19:05'),
        (3, 1, '10:00', '10:15')
        ON CONFLICT DO NOTHING;
      `);
    }

    // Seed admin user if none exists (password: admin123)
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('admin123', 10);
    await dbClient.query(`
      INSERT INTO users(username, email, employee_id, password_hash, role)
      SELECT 'admin','admin@example.com','EMP001', $1, 'admin'
      WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = 'admin')
    `, [hash]);

    // Ops tables for controller actions
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS disruptions (
        id SERIAL PRIMARY KEY,
        area VARCHAR(100) NOT NULL,
        station_id INT REFERENCES stations(id),
        type VARCHAR(50) NOT NULL,
        severity VARCHAR(20) DEFAULT 'medium',
        started_at TIMESTAMP DEFAULT NOW(),
        ended_at TIMESTAMP,
        note TEXT
      );
    `);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        area VARCHAR(100) NOT NULL,
        from_user VARCHAR(100),
        to_role VARCHAR(50),
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        ack BOOLEAN DEFAULT FALSE
      );
    `);

    // Complaints table - separate from general messages for admin-only access
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS complaints (
        id SERIAL PRIMARY KEY,
        category VARCHAR(50) NOT NULL DEFAULT 'Complaint',
        subject VARCHAR(200),
        message TEXT NOT NULL,
        contact VARCHAR(200),
        area VARCHAR(100),
        user_id INT REFERENCES users(id),
        status VARCHAR(50) NOT NULL DEFAULT 'Open',
        priority VARCHAR(20) DEFAULT 'Medium',
        admin_response TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        resolved_at TIMESTAMPTZ,
        resolved_by INT REFERENCES users(id)
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status)`);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_complaints_created ON complaints(created_at DESC)`);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority, status)`);

    // Trigger to update updated_at timestamp
    await dbClient.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'update_updated_at_column') THEN
          CREATE OR REPLACE FUNCTION update_updated_at_column()
          RETURNS TRIGGER AS '
          BEGIN
            NEW.updated_at = NOW();
            RETURN NEW;
          END;
          ' LANGUAGE plpgsql;
        END IF;
      END$$;
    `);

    await dbClient.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_trigger WHERE tgname = 'update_complaints_updated_at'
        ) THEN
          CREATE TRIGGER update_complaints_updated_at
            BEFORE UPDATE ON complaints
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
        END IF;
      END$$;
    `);

    
    // New schema for MVP: infra, realtime, decisioning, auditing
    // Extend trains with performance attributes
    await dbClient.query(`ALTER TABLE IF EXISTS trains ADD COLUMN IF NOT EXISTS max_speed NUMERIC`);
    await dbClient.query(`ALTER TABLE IF EXISTS trains ADD COLUMN IF NOT EXISTS length NUMERIC`);

    // Infrastructure blocks
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS blocks (
        id SERIAL PRIMARY KEY,
        block_id TEXT UNIQUE NOT NULL,
        length NUMERIC,
        capacity INT DEFAULT 1,
        signals JSONB DEFAULT '{}'::jsonb
      );
    `);

    // Real-time positions
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS real_time_positions (
        id SERIAL PRIMARY KEY,
        train_id INT NOT NULL REFERENCES trains(id) ON DELETE CASCADE,
        ts TIMESTAMPTZ NOT NULL DEFAULT now(),
        block_id TEXT REFERENCES blocks(block_id),
        speed NUMERIC,
        lat NUMERIC, lon NUMERIC
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_rtp_train_ts ON real_time_positions(train_id, ts DESC)`);

    // Events (maintenance/incidents)
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS events (
        id SERIAL PRIMARY KEY,
        type TEXT NOT NULL,
        start_ts TIMESTAMPTZ NOT NULL,
        end_ts TIMESTAMPTZ,
        description TEXT
      );
    `);

    // Suggestions produced by engine
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS suggestions (
        id SERIAL PRIMARY KEY,
        train_id INT REFERENCES trains(id) ON DELETE SET NULL,
        action TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        confidence NUMERIC,
        expected_delay_saved_seconds INT,
        reason TEXT,
        alternatives JSONB DEFAULT '[]'::jsonb,
        generated_by TEXT DEFAULT 'engine'
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_suggestions_created ON suggestions(created_at DESC)`);

    // Controller overrides
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS overrides (
        id SERIAL PRIMARY KEY,
        suggestion_id INT REFERENCES suggestions(id) ON DELETE CASCADE,
        controller_id TEXT NOT NULL,
        override_action TEXT NOT NULL,
        reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // Audits for API calls and actions
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS audits (
        id SERIAL PRIMARY KEY,
        ts TIMESTAMPTZ NOT NULL DEFAULT now(),
        user_id TEXT,
        action TEXT NOT NULL,
        details JSONB DEFAULT '{}'::jsonb
      );
    `);

    // IR rules advisory schema
    // Station platforms
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS station_platforms (
        id SERIAL PRIMARY KEY,
        station_id INT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
        platform_no TEXT NOT NULL,
        length NUMERIC,
        usable BOOLEAN DEFAULT TRUE
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_platforms_station ON station_platforms(station_id)`);
    await dbClient.query(`ALTER TABLE IF EXISTS schedules ADD COLUMN IF NOT EXISTS platform_id INT REFERENCES station_platforms(id)`);

    // Headway rules per block by train types
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS headway_rules (
        id SERIAL PRIMARY KEY,
        block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        leading_type TEXT NOT NULL,
        following_type TEXT NOT NULL,
        min_headway_sec INT NOT NULL
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_headway_block ON headway_rules(block_id)`);

    // Line permanent speed limits
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS line_speed_limits (
        id SERIAL PRIMARY KEY,
        block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        max_speed_kmph NUMERIC NOT NULL,
        valid_from TIMESTAMPTZ,
        valid_to TIMESTAMPTZ
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_speed_limits_block ON line_speed_limits(block_id)`);

    // Temporary Speed Restrictions
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS tsr (
        id SERIAL PRIMARY KEY,
        block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        max_speed_kmph NUMERIC NOT NULL,
        start_ts TIMESTAMPTZ NOT NULL,
        end_ts TIMESTAMPTZ,
        reason TEXT
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_tsr_block_time ON tsr(block_id, start_ts, end_ts)`);

    // Maintenance linked to blocks
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS event_blocks (
        event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        PRIMARY KEY(event_id, block_id)
      );
    `);

    // ======================== Advanced IR Safety & Precision Additions ========================
    // 1) Time precision for schedules (keep TIME for compatibility)
    await dbClient.query(`
      ALTER TABLE IF EXISTS schedules
        ADD COLUMN IF NOT EXISTS arr_ts TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS dep_ts TIMESTAMPTZ
    `);
    await dbClient.query(`
      ALTER TABLE IF EXISTS schedules
        ADD COLUMN IF NOT EXISTS service_date DATE
    `);

    // 2) Uniqueness / integrity
    // Create uniq index on trains(name) only if no duplicates exist
    const dupCheck = await dbClient.query(`SELECT name, COUNT(*) c FROM trains GROUP BY name HAVING COUNT(*) > 1 LIMIT 1`);
    if (dupCheck.rowCount === 0) {
      await dbClient.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uniq_trains_name') THEN
            CREATE UNIQUE INDEX uniq_trains_name ON trains (name);
          END IF;

          IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uniq_station_platform') THEN
            CREATE UNIQUE INDEX uniq_station_platform ON station_platforms (station_id, platform_no);
          END IF;
        END$$;
      `);
    } else {
      console.warn('Skipped creating uniq_trains_name due to duplicate train names.');
      // Still ensure platform index
      await dbClient.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uniq_station_platform') THEN
            CREATE UNIQUE INDEX uniq_station_platform ON station_platforms (station_id, platform_no);
          END IF;
        END$$;
      `);
    }
    await dbClient.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_schedules_ts
        ON schedules (train_id, station_id, arr_ts, dep_ts)
        WHERE arr_ts IS NOT NULL AND dep_ts IS NOT NULL
    `);
    // Create schedules unique index only if no duplicates exist
    const dupSched = await dbClient.query(`
      SELECT train_id, station_id, arrival_time, departure_time, COUNT(*) c
      FROM schedules
      WHERE arrival_time IS NOT NULL AND departure_time IS NOT NULL
      GROUP BY train_id, station_id, arrival_time, departure_time
      HAVING COUNT(*) > 1
      LIMIT 1
    `);
    if (dupSched.rowCount === 0) {
      await dbClient.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS uniq_schedules_time
          ON schedules (train_id, station_id, arrival_time, departure_time)
          WHERE arr_ts IS NULL AND dep_ts IS NULL
      `);
    } else {
      console.warn('Skipped creating uniq_schedules_time due to duplicate schedule rows.');
    }

    // 3) Block graph topology
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS block_graph (
        block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        next_block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        direction TEXT NOT NULL,
        permitted_movements JSONB DEFAULT '[]'::jsonb,
        distance_m NUMERIC,
        PRIMARY KEY (block_id, next_block_id, direction)
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_block_graph_block ON block_graph(block_id)`);

    // 4) Interlocking primitives
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS signals (
        id TEXT PRIMARY KEY,
        block_id TEXT REFERENCES blocks(block_id),
        direction TEXT,
        type TEXT,
        location JSONB,
        aspects JSONB DEFAULT '[]'::jsonb
      );
    `);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS turnouts (
        id TEXT PRIMARY KEY,
        from_block_id TEXT REFERENCES blocks(block_id),
        left_block_id TEXT REFERENCES blocks(block_id),
        right_block_id TEXT REFERENCES blocks(block_id),
        state TEXT DEFAULT 'NORMAL'
      );
    `);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS routes (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE,
        start_signal_id TEXT REFERENCES signals(id),
        end_signal_id TEXT REFERENCES signals(id),
        path JSONB NOT NULL,
        locked BOOLEAN DEFAULT FALSE,
        lock_owner TEXT,
        locked_at TIMESTAMPTZ
      );
    `);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS route_locks (
        id SERIAL PRIMARY KEY,
        route_id INT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
        train_id INT REFERENCES trains(id),
        status TEXT NOT NULL DEFAULT 'LOCKED',
        locked_at TIMESTAMPTZ DEFAULT now(),
        released_at TIMESTAMPTZ
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_route_locks_route ON route_locks(route_id)`);

    // 5) Signal aspects & Movement Authorities
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS signal_aspects (
        signal_id TEXT REFERENCES signals(id) ON DELETE CASCADE,
        aspect TEXT NOT NULL,
        meaning TEXT,
        max_speed_kmph NUMERIC,
        PRIMARY KEY (signal_id, aspect)
      );
    `);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS movement_authorities (
        id SERIAL PRIMARY KEY,
        train_id INT NOT NULL REFERENCES trains(id) ON DELETE CASCADE,
        route_id INT REFERENCES routes(id) ON DELETE SET NULL,
        issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        valid_until TIMESTAMPTZ,
        max_speed_kmph NUMERIC,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        revoked_at TIMESTAMPTZ
      );
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_ma_train ON movement_authorities(train_id)`);

    // 6) Reservations (blocks + platforms) with overlap prevention
    await dbClient.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS block_reservations (
        id SERIAL PRIMARY KEY,
        train_id INT NOT NULL REFERENCES trains(id) ON DELETE CASCADE,
        block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        start_ts TIMESTAMPTZ NOT NULL,
        end_ts TIMESTAMPTZ NOT NULL,
        reserved_by TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `);
    await dbClient.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'excl_block_res_overlap'
        ) THEN
          ALTER TABLE block_reservations
            ADD CONSTRAINT excl_block_res_overlap
            EXCLUDE USING gist (
              block_id WITH =,
              tstzrange(start_ts, end_ts) WITH &&
            );
        END IF;
      END$$;
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_block_res_block_time ON block_reservations(block_id, start_ts, end_ts)`);

    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS platform_reservations (
        id SERIAL PRIMARY KEY,
        platform_id INT NOT NULL REFERENCES station_platforms(id) ON DELETE CASCADE,
        train_id INT REFERENCES trains(id) ON DELETE SET NULL,
        arr_ts TIMESTAMPTZ NOT NULL,
        dep_ts TIMESTAMPTZ NOT NULL,
        buffer_before_sec INT DEFAULT 60,
        buffer_after_sec INT DEFAULT 60,
        status TEXT NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `);
    await dbClient.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'excl_platform_res_overlap'
        ) THEN
          ALTER TABLE platform_reservations
            ADD CONSTRAINT excl_platform_res_overlap
            EXCLUDE USING gist (
              platform_id WITH =,
              tstzrange(arr_ts, dep_ts) WITH &&
            );
        END IF;
      END$$;
    `);
    await dbClient.query(`CREATE INDEX IF NOT EXISTS idx_platform_res_time ON platform_reservations(platform_id, arr_ts, dep_ts)`);

    // 7) Compatibility attributes (blocks + trains)
    await dbClient.query(`
      ALTER TABLE IF EXISTS blocks
        ADD COLUMN IF NOT EXISTS gauge TEXT,
        ADD COLUMN IF NOT EXISTS electrification TEXT,
        ADD COLUMN IF NOT EXISTS axle_load_limit NUMERIC,
        ADD COLUMN IF NOT EXISTS gradient_permille NUMERIC,
        ADD COLUMN IF NOT EXISTS directionality TEXT,
        ADD COLUMN IF NOT EXISTS start_station_id INT REFERENCES stations(id),
        ADD COLUMN IF NOT EXISTS end_station_id INT REFERENCES stations(id)
    `);
    await dbClient.query(`
      ALTER TABLE IF EXISTS trains
        ADD COLUMN IF NOT EXISTS axle_load NUMERIC,
        ADD COLUMN IF NOT EXISTS requires_electrification BOOLEAN,
        ADD COLUMN IF NOT EXISTS braking_rate_mps2 NUMERIC,
        ADD COLUMN IF NOT EXISTS accel_mps2 NUMERIC
    `);

    // 8) Precomputed performance per block
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS block_perf (
        train_type TEXT NOT NULL,
        block_id TEXT NOT NULL REFERENCES blocks(block_id) ON DELETE CASCADE,
        nominal_travel_sec INT,
        accel_sec INT,
        brake_sec INT,
        updated_at TIMESTAMPTZ DEFAULT now(),
        PRIMARY KEY (train_type, block_id)
      );
    `);

    // ====================== End Advanced Additions ======================

    console.log('Tables created and mock data inserted successfully.');
    await dbClient.end();
    process.exit(0);

  } catch (err) {
    console.error('Error setting up database:', err);
    process.exit(1);
  }
}

setupDatabase();
