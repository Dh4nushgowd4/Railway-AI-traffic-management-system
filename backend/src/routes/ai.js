const express = require('express');
const router = express.Router();
const pool = require('../db');

// Ensure stations schema exists (runs once per process)
let stationsSchemaEnsured = false;
async function ensureStationsSchema() {
  if (stationsSchemaEnsured) return;
  try {
    // Create table if missing
    await pool.query(`
      CREATE TABLE IF NOT EXISTS stations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        code VARCHAR(10) NOT NULL
      )
    `);
    // Add columns if missing
    await pool.query(`ALTER TABLE stations ADD COLUMN IF NOT EXISTS area VARCHAR(100)`);
    await pool.query(`ALTER TABLE stations ADD COLUMN IF NOT EXISTS is_junction BOOLEAN DEFAULT false`);
    await pool.query(`ALTER TABLE stations ADD COLUMN IF NOT EXISTS num_tracks INT DEFAULT 2`);
    // Ensure there is at least one unique constraint on code (index is fine)
    await pool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='idx_stations_code'
        ) THEN
          CREATE UNIQUE INDEX idx_stations_code ON stations (code);
        END IF;
      END$$;
    `);
    stationsSchemaEnsured = true;
  } catch (e) {
    console.error('ensureStationsSchema error', e?.message || e);
  }
}

// Assign priority based on type
function priorityValue(type) {
  if (!type) return 0;
  switch ((type || '').toLowerCase()) {
    case 'express': return 3;
    case 'local': return 2;
    case 'freight': return 1;
    default: return 0;
  }
}

// Helper: convert TIME string 'HH:MM' to minutes
function toMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = String(timeStr).split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

// GET /api/ai/suggestions -> compute conflicts based on DB data only (no fallbacks)
router.get('/suggestions', async (req, res) => {
  try {
    const area = (req.query.area || '').toString().toLowerCase().trim();
    const station = (req.query.station || '').toString().toLowerCase().trim();

    // Join trains with schedules (and optionally stations) to compute times from DB
    let sql = `
      SELECT t.id, t.name, t.type,
             MIN(s.departure_time) AS first_departure,
             MAX(s.arrival_time) AS last_arrival
      FROM trains t
      LEFT JOIN schedules s ON t.id = s.train_id
      LEFT JOIN stations st ON s.station_id = st.id
    `;
    const where = [];
    const params = [];
    if (area) { where.push(`LOWER(st.area) = $${where.length + 1}`); params.push(area); }
    if (station) { where.push(`LOWER(st.name) = $${where.length + 1}`); params.push(station); }
    if (where.length) sql += ` WHERE ` + where.join(' AND ');
    sql += ` GROUP BY t.id, t.name, t.type ORDER BY t.id`;

    const result = await pool.query(sql, params);

    const trains = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      type: row.type,
      start: toMinutes(row.first_departure),
      end: toMinutes(row.last_arrival),
      delay: 0,
    })).filter(t => Number.isFinite(t.start) && Number.isFinite(t.end) && t.end > t.start);

    // Detect overlaps and generate suggestions with impact/confidence/alternatives
    const suggestions = trains.map((a, i) => {
      let status = 'PROCEED';
      let reason = 'No conflicts detected';
      let anyOverlap = false;
      for (let j = 0; j < trains.length; j++) {
        if (i === j) continue;
        const b = trains[j];
        if (a.start < b.end && b.start < a.end) {
          anyOverlap = true;
          if (priorityValue(a.type) < priorityValue(b.type)) {
            status = 'HOLD';
            reason = `${a.name} yields to higher-priority ${b.type} (${b.name})`;
          } else if (priorityValue(a.type) === priorityValue(b.type)) {
            status = (a.delay > b.delay) ? 'HOLD' : 'PROCEED';
            reason = 'Equal priority; resolving by higher accumulated delay';
          } else {
            status = 'PROCEED';
            reason = `${a.name} has precedence over ${b.name}`;
          }
        }
      }
      // Heuristic impact: sum of overlap windows across others
      let sumOverlapSec = 0;
      for (let k = 0; k < trains.length; k++) {
        if (k === i) continue;
        const o = trains[k];
        const start = Math.max(a.start, o.start);
        const end = Math.min(a.end, o.end);
        const overlapMin = Math.max(0, end - start);
        sumOverlapSec += overlapMin * 60; // convert minutes to seconds
      }
      const expected_delay_saved_seconds =
        status === 'HOLD' ? Math.round(sumOverlapSec * 0.8) :
        status === 'PROCEED' ? Math.round(sumOverlapSec * -0.5) :
        Math.round(sumOverlapSec * 0.3);
      const confidence = anyOverlap ? 0.7 : 0.5; // MVP heuristic
      const alternatives = [
        { action: 'HOLD', impact_seconds: Math.round(sumOverlapSec * 0.8), reason: 'Yield to avoid conflict window' },
        { action: 'PROCEED', impact_seconds: Math.round(sumOverlapSec * -0.5), reason: 'Proceed if path is clear or higher priority' }
      ];
      return { train: a.name, status, reason, expected_delay_saved_seconds, confidence, alternatives, train_id: a.id };
    });

    return res.json({ trains, suggestions });
  } catch (err) {
    console.error('AI suggestions error:', err?.message || err);
    return res.status(500).json({ error: 'suggestions error' });
  }
});

// Helper to slugify area into id
function slugify(s) {
  return (s || '').toString().trim().toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// GET /api/ai/routes -> derive routes from DB stations (empty if none). No hard-coded data.
router.get('/routes', async (req, res) => {
  try {
    const areaFilter = (req.query.area || '').toString().toLowerCase().trim();
    let sql = `SELECT LOWER(area) AS area, array_agg(name ORDER BY name) AS stations FROM stations WHERE area IS NOT NULL`;
    const params = [];
    if (areaFilter) { sql += ` AND LOWER(area) = $1`; params.push(areaFilter); }
    sql += ` GROUP BY LOWER(area) ORDER BY LOWER(area)`;

    const r = await pool.query(sql, params);
    const routes = (r.rows || []).map((row) => ({
      id: slugify(row.area),
      name: row.area,
      area: row.area,
      stations: row.stations || [],
    }));
    return res.json({ routes });
  } catch (e) {
    console.error('routes error', e);
    return res.json({ routes: [] });
  }
});

// STATIONS CRUD (minimal)
router.get('/stations', async (req, res) => {
  try {
    const area = (req.query.area || '').toString().toLowerCase().trim();
    let sql = 'SELECT id, name, code, area, is_junction, num_tracks FROM stations';
    const params = [];
    if (area) { sql += ' WHERE LOWER(area) = $1'; params.push(area); }
    sql += ' ORDER BY name';
    const r = await pool.query(sql, params);
    res.json({ stations: r.rows });
  } catch (e) {
    console.error('stations list error', e);
    res.status(500).json({ error: 'stations error' });
  }
});

router.post('/stations', async (req, res) => {
  const client = await pool.connect();
  try {
    await ensureStationsSchema();
    const { name, code, area, is_junction, num_tracks } = req.body || {};
    const nameTrim = String(name || '').trim();
    const codeNorm = String(code || '').trim().toUpperCase();
    if (!nameTrim || !codeNorm) return res.status(400).json({ error: 'name and code required' });
    if (codeNorm.length > 10) return res.status(400).json({ error: 'code must be <= 10 characters' });

    await client.query('BEGIN');
    // Try update first by code (case-insensitive), then insert if missing.
    const upd = await client.query(
      `UPDATE stations
       SET name=$1, area=$2, is_junction=COALESCE($3,false), num_tracks=COALESCE($4,2)
       WHERE UPPER(code)=UPPER($5)
       RETURNING id, name, code, area, is_junction, num_tracks`,
      [nameTrim, area || null, is_junction === true, num_tracks || 2, codeNorm]
    );
    if (upd.rows.length) {
      await client.query('COMMIT');
      return res.json({ station: upd.rows[0] });
    }
    const ins = await client.query(
      `INSERT INTO stations(name, code, area, is_junction, num_tracks)
       VALUES($1,$2,$3,COALESCE($4,false),COALESCE($5,2))
       RETURNING id, name, code, area, is_junction, num_tracks`,
      [nameTrim, codeNorm, area || null, is_junction === true, num_tracks || 2]
    );
    await client.query('COMMIT');
    res.json({ station: ins.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('stations upsert error', e?.message || e);
    res.status(500).json({ error: 'stations upsert error' });
  } finally {
    client.release();
  }
});

// TRAINS minimal upsert by name
router.post('/trains', async (req, res) => {
  try {
    const { name, type, priority } = req.body || {};
    if (!name || !type) return res.status(400).json({ error: 'name and type required' });
    const r = await pool.query(
      `INSERT INTO trains(name, type, priority) VALUES($1,$2,COALESCE($3,2))
       ON CONFLICT DO NOTHING RETURNING id` , [name, type, priority || 2]
    );
    let id;
    if (r.rows[0]) id = r.rows[0].id; else {
      const q = await pool.query('SELECT id FROM trains WHERE name=$1 LIMIT 1', [name]);
      id = q.rows[0]?.id;
    }
    res.json({ id, name });
  } catch (e) {
    console.error('train upsert error', e);
    res.status(500).json({ error: 'train upsert error' });
  }
});

// SCHEDULE create
router.post('/schedules', async (req, res) => {
  try {
    const { train_id, station_code, station_id, arrival_time, departure_time } = req.body || {};
    if (!train_id) return res.status(400).json({ error: 'train_id required' });
    let stId = station_id;
    if (!stId && station_code) {
      const s = await pool.query('SELECT id FROM stations WHERE code=$1 LIMIT 1', [station_code]);
      stId = s.rows[0]?.id || null;
    }
    const r = await pool.query(
      `INSERT INTO schedules(train_id, station_id, arrival_time, departure_time)
       VALUES($1,$2,$3,$4)
       RETURNING id`,
      [train_id, stId, arrival_time || null, departure_time || null]
    );
    res.json({ id: r.rows[0].id });
  } catch (e) {
    console.error('schedule insert error', e);
    res.status(500).json({ error: 'schedule insert error' });
  }
});

// POST /api/ai/analysis -> requires trains in request body; no demo defaults
router.post('/analysis', async (req, res) => {
  try {
    const trains = Array.isArray(req.body?.trains) ? req.body.trains : [];
    if (!trains.length) return res.status(400).json({ error: 'trains required' });

    // Conflict detection
    const conflicts = [];
    for (let i = 0; i < trains.length; i++) {
      for (let j = i + 1; j < trains.length; j++) {
        const a = trains[i];
        const b = trains[j];
        const overlap = (a.start < b.end && b.start < a.end);
        if (overlap) {
          const priorityFor = priorityValue(a.type) >= priorityValue(b.type) ? a.name : b.name;
          const yieldBy = priorityFor === a.name ? b.name : a.name;
          conflicts.push({ a: a.name, b: b.name, overlap: true, priorityFor, yieldBy });
        }
      }
    }

    // Precedence ranking by type, then earliest start
    const precedence = [...trains]
      .map(t => ({ ...t, p: priorityValue(t.type) }))
      .sort((x, y) => y.p - x.p || x.start - y.start)
      .map((t, i) => ({ rank: i + 1, name: t.name, type: t.type }));

    // Delay metric: simple sum of delays
    const totalDelay = trains.reduce((sum, t) => sum + (t.delay || 0), 0);

    res.json({ trains, conflicts, precedence, metrics: { totalDelay } });
  } catch (err) {
    console.error('analysis error', err);
    res.status(500).json({ error: 'analysis error' });
  }
});

// POST /api/ai/what-if -> requires base trains; apply optional changes overlay
router.post('/what-if', async (req, res) => {
  try {
    const baseTrains = Array.isArray(req.body?.trains) ? req.body.trains : [];
    if (!baseTrains.length) return res.status(400).json({ error: 'trains required' });
    const changes = Array.isArray(req.body?.changes) ? req.body.changes : [];

    const trains = baseTrains.map(t => {
      const override = changes.find(c => c.name === t.name);
      return override ? { ...t, ...override } : t;
    });

    // Reuse conflict and metrics logic
    const conflicts = [];
    for (let i = 0; i < trains.length; i++) {
      for (let j = i + 1; j < trains.length; j++) {
        const a = trains[i];
        const b = trains[j];
        const overlap = (a.start < b.end && b.start < a.end);
        if (overlap) {
          const priorityFor = priorityValue(a.type) >= priorityValue(b.type) ? a.name : b.name;
          const yieldBy = priorityFor === a.name ? b.name : a.name;
          conflicts.push({ a: a.name, b: b.name, overlap: true, priorityFor, yieldBy });
        }
      }
    }
    const totalDelay = trains.reduce((sum, t) => sum + (t.delay || 0), 0);
    res.json({ trains, conflicts, metrics: { totalDelay } });
  } catch (err) {
    console.error('what-if error', err);
    res.status(500).json({ error: 'what-if error' });
  }
});

// POST /api/ai/simulate -> minimal placeholder to support tests (apply proposed action)
router.post('/simulate', async (req, res) => {
  try {
    const trains = Array.isArray(req.body?.trains) ? req.body.trains : [];
    const proposed = req.body?.proposed_action || {};
    return res.json({ ok: true, applied: proposed, trains_count: trains.length });
  } catch (e) {
    console.error('simulate error', e?.message || e);
    return res.status(500).json({ error: 'simulate error' });
  }
});

// GET /api/ai/schedules?train_id=123
router.get('/schedules', async (req, res) => {
  try {
    const trainId = Number(req.query.train_id);
    if (!trainId) return res.status(400).json({ error: 'train_id required' });
    const r = await pool.query(`
      SELECT s.id, s.train_id, s.station_id,
             st.name AS station_name, st.code AS station_code, st.area,
             to_char(s.arrival_time, 'HH24:MI') AS arrival_time,
             to_char(s.departure_time, 'HH24:MI') AS departure_time
      FROM schedules s
      JOIN stations st ON st.id = s.station_id
      WHERE s.train_id = $1
      ORDER BY st.name
    `, [trainId]);
    res.json({ schedules: r.rows });
  } catch (e) {
    console.error('schedules list error', e);
    res.status(500).json({ error: 'schedules list error' });
  }
});

// POST /api/ai/simulate -> test a suggestion before applying
router.post('/simulate', async (req, res) => {
  try {
    const trains = Array.isArray(req.body?.trains) ? req.body.trains : [];
    const proposed = req.body?.proposed_action || { name: null, action: null };
    if (!trains.length || !proposed?.name || !proposed?.action) {
      return res.status(400).json({ error: 'trains, proposed_action{name,action} required' });
    }
    // Baseline total overlap
    const overlap = (x, y) => Math.max(0, Math.min(x.end, y.end) - Math.max(x.start, y.start));
    const totalOverlap = (arr) => {
      let total = 0;
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          total += overlap(arr[i], arr[j]);
        }
      }
      return total * 60; // seconds
    };
    const baseline = totalOverlap(trains);

    // Apply naive effect of action: HOLD delays selected train by 5 minutes, PROCEED = no change
    const mod = trains.map(t => ({ ...t }));
    const idx = mod.findIndex(t => t.name === proposed.name);
    if (idx >= 0 && proposed.action === 'HOLD') {
      mod[idx].start += 5; // minutes
      mod[idx].end += 5;
    }
    const after = totalOverlap(mod);
    const delay_saved_seconds = Math.round(baseline - after);

    return res.json({ impact: { delay_saved_seconds, baseline_seconds: Math.round(baseline), after_seconds: Math.round(after) } });
  } catch (e) {
    console.error('simulate error', e);
    return res.status(500).json({ error: 'simulate error' });
  }
});

// POST /api/ai/overrides -> log controller overrides
router.post('/overrides', async (req, res) => {
  try {
    const { suggestion_id, controller_id, override_action, reason } = req.body || {};
    if (!suggestion_id || !controller_id || !override_action) {
      return res.status(400).json({ error: 'suggestion_id, controller_id, override_action required' });
    }
    const r = await pool.query(
      `INSERT INTO overrides(suggestion_id, controller_id, override_action, reason)
       VALUES($1,$2,$3,$4) RETURNING id`,
      [suggestion_id, controller_id, override_action, reason || null]
    );
    await pool.query(
      `INSERT INTO audits(action, details) VALUES('override', $1::jsonb)`,
      [JSON.stringify({ suggestion_id, controller_id, override_action, reason })]
    );
    return res.json({ id: r.rows[0].id });
  } catch (e) {
    console.error('override error', e);
    return res.status(500).json({ error: 'override error' });
  }
});

// IR advisory rule checks for Indian Railways
// This endpoint evaluates schedules/trains against headway, speed limits/TSR, and platform length
router.post('/rules/violations', async (req, res) => {
  try {
    const payload = req.body || {};
    const area = (payload.area || '').toString().toLowerCase().trim();

    // Fetch base data
    // 1) Trains with simple windows (from schedules)
    const trainsRes = await pool.query(`
      SELECT t.id, t.name, t.type,
             MIN(s.departure_time) AS start_time,
             MAX(s.arrival_time) AS end_time
      FROM trains t
      LEFT JOIN schedules s ON s.train_id = t.id
      GROUP BY t.id, t.name, t.type
      ORDER BY t.id
    `);
    const toMin = (tt) => {
      if (!tt) return null; const [h, m] = String(tt).split(':').map(Number); return h*60 + m;
    };
    const trains = trainsRes.rows.map(r => ({ id: r.id, name: r.name, type: r.type, start: toMin(r.start_time), end: toMin(r.end_time) }))
      .filter(t => Number.isFinite(t.start) && Number.isFinite(t.end) && t.end > t.start);

    // 2) Headway rules (per block)
    const headwayRes = await pool.query(`SELECT block_id, leading_type, following_type, min_headway_sec FROM headway_rules`);
    const headways = headwayRes.rows || [];

    // 3) Speed limits and TSR
    const speedRes = await pool.query(`SELECT block_id, max_speed_kmph, valid_from, valid_to FROM line_speed_limits`);
    const tsrRes = await pool.query(`SELECT block_id, max_speed_kmph, start_ts, end_ts FROM tsr`);

    // 4) Platform data
    const platRes = await pool.query(`
      SELECT sp.id AS platform_id, sp.station_id, sp.platform_no, sp.length AS platform_length,
             st.name AS station_name, st.code AS station_code
      FROM station_platforms sp
      JOIN stations st ON st.id = sp.station_id
      WHERE sp.usable = TRUE
    `);
    const platforms = platRes.rows || [];

    // 5) Schedules with optional platform assignment
    const schRes = await pool.query(`
      SELECT s.id, s.train_id, s.station_id, s.platform_id,
             to_char(s.arrival_time,'HH24:MI') AS at,
             to_char(s.departure_time,'HH24:MI') AS dt
      FROM schedules s
    `);
    const schedules = schRes.rows || [];

    // Heuristic violations (advisory):
    const violations = [];

    // A) Headway advisory: if two trains overlap in same block window (no block-time map yet), use simple window overlap + type rule as proxy
    for (let i = 0; i < trains.length; i++) {
      for (let j = i + 1; j < trains.length; j++) {
        const a = trains[i], b = trains[j];
        const overlapMin = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
        if (overlapMin > 0) {
          // Find worst-case min headway between types
          const rule = headways.find(h => h.leading_type.toLowerCase() === a.type.toLowerCase() && h.following_type.toLowerCase() === b.type.toLowerCase());
          if (rule) {
            const requiredMin = Math.ceil(rule.min_headway_sec / 60);
            if (overlapMin > 0) {
              violations.push({
                kind: 'HEADWAY', severity: 'high',
                trains: [a.name, b.name],
                detail: `Overlap ${overlapMin} min; requires ≥ ${requiredMin} min separation (${a.type}→${b.type}).`
              });
            }
          } else {
            violations.push({ kind: 'HEADWAY', severity: 'medium', trains: [a.name, b.name], detail: 'Overlap with no matching headway rule; review.' });
          }
        }
      }
    }

    // B) Platform length advisory: if platform assigned and train length known, ensure capacity
    const trainDetails = await pool.query(`SELECT id, length FROM trains`);
    const lengthByTrain = Object.fromEntries((trainDetails.rows||[]).map(r => [r.id, Number(r.length)||null]));

    for (const s of schedules) {
      if (!s.platform_id) continue;
      const plat = platforms.find(p => p.platform_id === s.platform_id);
      const tlen = lengthByTrain[s.train_id];
      if (plat && tlen && plat.platform_length && Number(plat.platform_length) < tlen) {
        violations.push({
          kind: 'PLATFORM_LENGTH', severity: 'high',
          trains: [s.train_id],
          detail: `Train length ${tlen}m exceeds platform ${plat.platform_no} at ${plat.station_name} (${plat.platform_length}m).`
        });
      }
    }

    // C) Speed advisories: present limiting speeds in response (not a hard violation without timing map)
    const speedSummary = {
      permanent_limits: speedRes.rows.length,
      tsr_active: tsrRes.rows.length
    };

    return res.json({ violations, speed_summary: speedSummary, meta: { mode: 'advisory', ruleset: 'IR' } });
  } catch (e) {
    console.error('rules violations error', e?.message || e);
    return res.status(500).json({ error: 'rules violations error' });
  }
});

// Reserve blocks for a train; prevents overlaps via DB exclusion constraint
router.post('/blocks/reserve', async (req, res) => {
  try {
    const { train_id, reservations } = req.body || {};
    if (!train_id || !Array.isArray(reservations) || reservations.length === 0) {
      return res.status(400).json({ error: 'train_id and reservations[{block_id,start_ts,end_ts, reserved_by?}] required' });
    }

    const inserted = [];
    const conflicts = [];
    for (const r of reservations) {
      const { block_id, start_ts, end_ts, reserved_by } = r || {};
      if (!block_id || !start_ts || !end_ts) {
        conflicts.push({ block_id, error: 'block_id, start_ts, end_ts required' });
        continue;
      }
      try {
        const ins = await pool.query(
          `INSERT INTO block_reservations(train_id, block_id, start_ts, end_ts, reserved_by, status)
           VALUES($1,$2,$3,$4,$5,'PENDING') RETURNING id`,
          [train_id, block_id, start_ts, end_ts, reserved_by || 'optimizer']
        );
        inserted.push({ id: ins.rows[0].id, block_id, start_ts, end_ts });
      } catch (e) {
        // Exclusion constraint violation => return conflicting reservations
        if ((e.code || '') === '23P01') {
          const conf = await pool.query(
            `SELECT id, train_id, block_id, start_ts, end_ts, status
             FROM block_reservations
             WHERE block_id = $1
               AND tstzrange(start_ts, end_ts) && tstzrange($2::timestamptz, $3::timestamptz)`,
            [block_id, start_ts, end_ts]
          );
          conflicts.push({ block_id, start_ts, end_ts, conflicts: conf.rows });
        } else {
          conflicts.push({ block_id, start_ts, end_ts, error: e.message || 'insert error' });
        }
      }
    }
    return res.json({ ok: conflicts.length === 0, inserted, conflicts });
  } catch (e) {
    console.error('blocks/reserve error', e);
    return res.status(500).json({ error: 'blocks reserve error' });
  }
});

// Detect overlapping reservations within a time window (optionally for one block)
router.get('/blocks/conflicts', async (req, res) => {
  try {
    const { block_id } = req.query || {};
    const start_ts = req.query.start_ts || new Date(Date.now() - 15*60*1000).toISOString();
    const end_ts = req.query.end_ts || new Date(Date.now() + 60*60*1000).toISOString();

    const params = [start_ts, end_ts];
    let sql = `
      SELECT a.id AS a_id, a.block_id, a.train_id AS a_train, a.start_ts AS a_start, a.end_ts AS a_end,
             b.id AS b_id, b.train_id AS b_train, b.start_ts AS b_start, b.end_ts AS b_end
      FROM block_reservations a
      JOIN block_reservations b
        ON a.block_id = b.block_id AND a.id < b.id
       AND tstzrange(a.start_ts, a.end_ts) && tstzrange(b.start_ts, b.end_ts)
      WHERE tstzrange(a.start_ts, a.end_ts) && tstzrange($1::timestamptz, $2::timestamptz)
         OR tstzrange(b.start_ts, b.end_ts) && tstzrange($1::timestamptz, $2::timestamptz)
    `;
    if (block_id) { sql += ` AND a.block_id = $3`; params.push(block_id); }

    const r = await pool.query(sql, params);
    return res.json({ window: { start_ts, end_ts }, conflicts: r.rows });
  } catch (e) {
    console.error('blocks/conflicts error', e);
    return res.status(500).json({ error: 'blocks conflicts error' });
  }
});

// Lock a route (interlocking). Optionally create block reservations passed in payload
router.post('/interlocking/lock-route', async (req, res) => {
  const client = await pool.connect();
  try {
    const { route_id, train_id, lock_owner, reservations } = req.body || {};
    if (!route_id || !train_id) return res.status(400).json({ error: 'route_id and train_id required' });

    await client.query('BEGIN');

    // Ensure required tables exist (defensive in case setup step was skipped)
    await client.query(`
      CREATE TABLE IF NOT EXISTS routes (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE,
        start_signal_id TEXT,
        end_signal_id TEXT,
        path JSONB NOT NULL,
        locked BOOLEAN DEFAULT FALSE,
        lock_owner TEXT,
        locked_at TIMESTAMPTZ
      )`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS route_locks (
        id SERIAL PRIMARY KEY,
        route_id INT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
        train_id INT,
        status TEXT NOT NULL DEFAULT 'LOCKED',
        locked_at TIMESTAMPTZ DEFAULT now(),
        released_at TIMESTAMPTZ
      )`);

    const route = await client.query(`SELECT id, locked FROM routes WHERE id = $1`, [route_id]);
    if (!route.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'route not found' }); }
    if (route.rows[0].locked) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'route already locked' }); }

    await client.query(`UPDATE routes SET locked = TRUE, lock_owner = $1, locked_at = now() WHERE id = $2`, [lock_owner || 'controller', route_id]);
    const lockIns = await client.query(
      `INSERT INTO route_locks(route_id, train_id, status) VALUES($1,$2,'LOCKED') RETURNING id`,
      [route_id, train_id]
    );

    // Optional: create reservations atomically, tolerate conflicts
    const inserted = [];
    const conflicts = [];
    if (Array.isArray(reservations)) {
      for (const r of reservations) {
        const { block_id, start_ts, end_ts, reserved_by } = r || {};
        if (!block_id || !start_ts || !end_ts) {
          conflicts.push({ block_id, error: 'block_id, start_ts, end_ts required' });
          continue;
        }
        // Use a SAVEPOINT to prevent the whole transaction from aborting on one conflict
        const spName = `sp_${Math.random().toString(36).slice(2, 8)}`;
        await client.query(`SAVEPOINT ${spName}`);
        try {
          await client.query(
            `INSERT INTO block_reservations(train_id, block_id, start_ts, end_ts, reserved_by, status)
             VALUES($1,$2,$3,$4,$5,'PENDING')`,
            [train_id, block_id, start_ts, end_ts, reserved_by || 'optimizer']
          );
          inserted.push({ block_id, start_ts, end_ts });
          await client.query(`RELEASE SAVEPOINT ${spName}`);
        } catch (e) {
          // Handle exclusion constraint violation by reporting conflicts and continuing
          if ((e.code || '') === '23P01') {
            await client.query(`ROLLBACK TO SAVEPOINT ${spName}`);
            const conf = await client.query(
              `SELECT id, train_id, block_id, start_ts, end_ts, status
               FROM block_reservations
               WHERE block_id = $1
                 AND tstzrange(start_ts, end_ts) && tstzrange($2::timestamptz, $3::timestamptz)`,
              [block_id, start_ts, end_ts]
            );
            conflicts.push({ block_id, start_ts, end_ts, conflicts: conf.rows });
          } else {
            await client.query(`ROLLBACK TO SAVEPOINT ${spName}`);
            conflicts.push({ block_id, start_ts, end_ts, error: e.message || 'insert error' });
          }
        }
      }
    }

    await client.query('COMMIT');
    return res.json({ route_lock_id: lockIns.rows[0].id, ok: conflicts.length === 0, inserted, conflicts });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error('interlocking/lock-route error', e);
    return res.status(500).json({ error: 'lock route error' });
  } finally {
    client.release();
  }
});

// Issue a movement authority for a train (linked to a route)
router.post('/ma/issue', async (req, res) => {
  try {
    const { train_id, route_id, valid_until, max_speed_kmph } = req.body || {};
    if (!train_id) return res.status(400).json({ error: 'train_id required' });
    const r = await pool.query(
      `INSERT INTO movement_authorities(train_id, route_id, valid_until, max_speed_kmph, status)
       VALUES($1,$2,$3,$4,'ACTIVE') RETURNING id`,
      [train_id, route_id || null, valid_until || null, max_speed_kmph || null]
    );
    return res.json({ id: r.rows[0].id });
  } catch (e) {
    console.error('ma/issue error', e);
    return res.status(500).json({ error: 'ma issue error' });
  }
});

module.exports = router;