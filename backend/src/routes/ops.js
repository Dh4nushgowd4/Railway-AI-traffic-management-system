const express = require('express');
const router = express.Router();
const pool = require('../db');

// Helper: priority from type
function priorityValue(type) {
  if (!type) return 0;
  switch ((type || '').toLowerCase()) {
    case 'express': return 3;
    case 'local': return 2;
    case 'freight': return 1;
    default: return 0;
  }
}

// Helper: minutes from TIME 'HH:MM:SS' or 'HH:MM'
function toMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = String(timeStr).split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

// GET /api/ops/alerts -> aggregate HOLD/WARNING from suggestions + active disruptions
router.get('/alerts', async (req, res) => {
  try {
    const area = (req.query.area || '').toString().toLowerCase().trim();
    const station = (req.query.station || '').toString().toLowerCase().trim();

    // Build trains timeframe from DB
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

    // Compute conflicts and suggestions
    const alerts = [];
    for (let i = 0; i < trains.length; i++) {
      for (let j = i + 1; j < trains.length; j++) {
        const a = trains[i];
        const b = trains[j];
        const overlap = (a.start < b.end && b.start < a.end);
        if (overlap) {
          const aP = priorityValue(a.type), bP = priorityValue(b.type);
          if (aP === bP) {
            alerts.push({ level: 'warning', title: 'Equal priority overlap', detail: `${a.name} vs ${b.name}` });
          } else if (aP < bP) {
            alerts.push({ level: 'hold', title: 'Yield to higher priority', detail: `${a.name} yields to ${b.name}` });
          } else {
            alerts.push({ level: 'proceed', title: 'Higher priority proceed', detail: `${a.name} proceeds before ${b.name}` });
          }
        }
      }
    }

    // Active disruptions
    const disWhere = [];
    const disParams = [];
    if (area) { disWhere.push(`LOWER(area) = $${disWhere.length + 1}`); disParams.push(area); }
    const disSql = `SELECT id, area, station_id, type, severity, started_at, ended_at, note
                    FROM disruptions
                    ${disWhere.length ? ('WHERE ' + disWhere.join(' AND ') + ' AND ended_at IS NULL') : 'WHERE ended_at IS NULL'}
                    ORDER BY started_at DESC LIMIT 100`;
    let disruptions = [];
    try {
      const dr = await pool.query(disSql, disParams);
      disruptions = dr.rows;
    } catch(e) {
      // table might not exist yet
    }

    const disAlerts = disruptions.map(d => ({ level: 'alert', title: `Disruption: ${d.type}`, detail: `${d.area || ''}${d.station_id ? ' station#'+d.station_id : ''} — severity ${d.severity}` }));

    return res.json({ alerts: [...disAlerts, ...alerts] });
  } catch (e) {
    console.error('alerts error', e);
    return res.status(500).json({ error: 'alerts error' });
  }
});

// GET /api/ops/metrics -> avg delay, trains/hour, punctuality
router.get('/metrics', async (req, res) => {
  try {
    const area = (req.query.area || '').toString().toLowerCase().trim();
    const station = (req.query.station || '').toString().toLowerCase().trim();

    let sql = `
      SELECT t.id, t.name, t.type, COALESCE(t.delay_minutes,0) AS delay_minutes,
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
    sql += ` GROUP BY t.id, t.name, t.type, t.delay_minutes ORDER BY t.id`;

    const r = await pool.query(sql, params);
    const now = new Date();
    const nowMin = now.getHours()*60 + now.getMinutes();
    const trains = r.rows.map(row => ({
      id: row.id,
      delay: Number(row.delay_minutes) || 0,
      start: toMinutes(row.first_departure),
      end: toMinutes(row.last_arrival)
    })).filter(t => Number.isFinite(t.start) && Number.isFinite(t.end) && t.end > t.start);

    const count = trains.length;
    const totalDelay = trains.reduce((s,t)=>s + (t.delay||0), 0);
    const avgDelay = count ? Math.round(totalDelay / count) : 0;
    const trainsRunningNow = trains.filter(t => t.start <= nowMin && nowMin < t.end).length;
    const punctual = trains.filter(t => (t.delay||0) === 0).length;
    const punctuality = count ? Math.round((punctual / count) * 100) : 100;

    return res.json({ metrics: { count, avgDelay, trainsPerHour: trainsRunningNow, punctuality } });
  } catch (e) {
    console.error('metrics error', e);
    return res.status(500).json({ error: 'metrics error' });
  }
});

// Helper function to get user info from JWT token
function getUserFromToken(req) {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '') || req.cookies?.token;
    if (!token) return null;
    
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
    return {
      id: payload.sub || payload.id,
      username: payload.username,
      role: payload.role
    };
  } catch (err) {
    return null;
  }
}

// POST /api/ops/overrides/adjust-train -> apply delay minutes to a train (and its schedules)
router.post('/overrides/adjust-train', async (req, res) => {
  const client = await pool.connect();
  try {
    const user = getUserFromToken(req);
    
    const { 
      train_id, 
      delay_minutes, 
      reason, 
      original_suggestion,
      suggestion_id,
      area,
      station,
      context,
      safety_consideration 
    } = req.body || {};
    
    if (!train_id || !Number.isFinite(Number(delay_minutes))) {
      return res.status(400).json({ error: 'train_id and delay_minutes required' });
    }
    
    const mins = Number(delay_minutes);
    
    await client.query('BEGIN');
    
    // Get train details for audit trail
    const trainResult = await client.query('SELECT name FROM trains WHERE id = $1', [train_id]);
    const trainName = trainResult.rows[0]?.name || `Train ${train_id}`;
    
    // Apply the delay override
    await client.query('UPDATE trains SET delay_minutes = COALESCE(delay_minutes,0) + $1 WHERE id=$2', [mins, train_id]);
    await client.query(`
      UPDATE schedules
      SET arrival_time = CASE WHEN arrival_time IS NULL THEN arrival_time ELSE arrival_time + make_interval(mins => $1) END,
          departure_time = CASE WHEN departure_time IS NULL THEN departure_time ELSE departure_time + make_interval(mins => $1) END
      WHERE train_id = $2
    `, [mins, train_id]);
    
    // Record audit trail if this was an override
    if (user && (original_suggestion || reason)) {
      const auditDetails = {
        type: 'AI_SUGGESTION_OVERRIDE',
        user: {
          id: user.id,
          username: user.username,
          role: user.role
        },
        override: {
          suggestion_id: suggestion_id || null,
          original_suggestion: original_suggestion || 'AI suggested different action',
          override_action: `Applied ${mins} minute delay to train`,
          reason: reason || 'Manual override applied',
          context: context || null,
          safety_consideration: safety_consideration || null
        },
        train: {
          id: train_id,
          name: trainName
        },
        location: {
          area: area || null,
          station: station || null
        },
        timestamp: new Date().toISOString()
      };
      
      await client.query(`
        INSERT INTO audits (ts, user_id, action, details)
        VALUES (NOW(), $1, 'AI_SUGGESTION_OVERRIDE', $2)
      `, [user.username, JSON.stringify(auditDetails)]);
      
      // Create override record if suggestion_id exists
      if (suggestion_id) {
        await client.query(`
          INSERT INTO overrides (suggestion_id, controller_id, override_action, reason, created_at)
          VALUES ($1, $2, $3, $4, NOW())
        `, [suggestion_id, user.username, `Applied ${mins} minute delay`, reason || 'Manual override']);
      }
      
      // Send notification to admins
      await client.query(`
        INSERT INTO messages (area, from_user, to_role, content, created_at, ack)
        VALUES ($1, $2, 'admin', $3, NOW(), false)
      `, [
        area || 'SYSTEM',
        user.username,
        `🚨 AI Override: ${user.username} applied ${mins}min delay to ${trainName}. Reason: ${reason || 'Manual adjustment'}`
      ]);
    }
    
    await client.query('COMMIT');
    return res.json({ 
      ok: true, 
      message: `Applied ${mins} minute delay to ${trainName}`,
      audit_recorded: !!(user && (original_suggestion || reason))
    });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('override adjust-train error', e);
    return res.status(500).json({ error: 'override error' });
  } finally {
    client.release();
  }
});

// Disruptions CRUD
router.get('/disruptions', async (req, res) => {
  try {
    const area = (req.query.area || '').toString().toLowerCase().trim();
    const activeOnly = String(req.query.active || 'true').toLowerCase() !== 'false';
    const where = [];
    const params = [];
    if (area) { where.push(`LOWER(area) = $${where.length + 1}`); params.push(area); }
    if (activeOnly) where.push(`ended_at IS NULL`);
    const sql = `SELECT id, area, station_id, type, severity, started_at, ended_at, note FROM disruptions ${where.length?('WHERE '+where.join(' AND ')) : ''} ORDER BY started_at DESC LIMIT 200`;
    const r = await pool.query(sql, params);
    res.json({ disruptions: r.rows });
  } catch (e) {
    console.error('disruptions list error', e);
    res.status(500).json({ error: 'disruptions error' });
  }
});

router.post('/disruptions', async (req, res) => {
  try {
    const { area, station_id, type, severity, note } = req.body || {};
    if (!area || !type) return res.status(400).json({ error: 'area and type required' });
    const r = await pool.query(
      `INSERT INTO disruptions(area, station_id, type, severity, note)
       VALUES(LOWER($1), $2, $3, COALESCE($4,'medium'), $5)
       RETURNING id`, [area, station_id || null, type, severity || 'medium', note || null]
    );
    res.json({ id: r.rows[0].id });
  } catch (e) {
    console.error('disruption create error', e);
    res.status(500).json({ error: 'disruption create error' });
  }
});

router.post('/disruptions/:id/resolve', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: 'id required' });
    await pool.query('UPDATE disruptions SET ended_at = NOW() WHERE id=$1 AND ended_at IS NULL', [id]);
    res.json({ ok: true });
  } catch (e) {
    console.error('disruption resolve error', e);
    res.status(500).json({ error: 'disruption resolve error' });
  }
});

// Messages
router.get('/messages', async (req, res) => {
  try {
    const area = (req.query.area || '').toString().toLowerCase().trim();
    const params = [];
    let sql = 'SELECT id, area, from_user, to_role, content, created_at, ack FROM messages';
    if (area) { sql += ' WHERE LOWER(area) = $1'; params.push(area); }
    sql += ' ORDER BY created_at DESC LIMIT 200';
    const r = await pool.query(sql, params);
    res.json({ messages: r.rows });
  } catch (e) {
    console.error('messages list error', e);
    res.status(500).json({ error: 'messages error' });
  }
});

router.post('/messages', async (req, res) => {
  try {
    const { area, content, to_role } = req.body || {};
    if (!area || !content) return res.status(400).json({ error: 'area and content required' });
    const r = await pool.query(
      `INSERT INTO messages(area, to_role, content) VALUES(LOWER($1), $2, $3) RETURNING id`,
      [area, to_role || null, content]
    );
    res.json({ id: r.rows[0].id });
  } catch (e) {
    console.error('message create error', e);
    res.status(500).json({ error: 'message create error' });
  }
});

router.post('/messages/:id/ack', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: 'id required' });
    await pool.query('UPDATE messages SET ack = TRUE WHERE id=$1', [id]);
    res.json({ ok: true });
  } catch (e) {
    console.error('message ack error', e);
    res.status(500).json({ error: 'message ack error' });
  }
});

// GET /api/ops/sections -> section/block occupancy and status by area
router.get('/sections', async (req, res) => {
  try {
    const area = (req.query.area || '').toString().toLowerCase().trim();
    if (!area) return res.json({ sections: [] });

    // 1) Ordered stations in area (simple alpha order as proxy for route order)
    const st = await pool.query(
      `SELECT id, name, num_tracks FROM stations WHERE LOWER(area) = $1 ORDER BY name`,
      [area]
    );
    const stations = st.rows;
    if (!stations.length) return res.json({ sections: [] });

    // Build sections as adjacent station pairs
    const sections = [];
    for (let i = 0; i < stations.length - 1; i++) {
      const a = stations[i], b = stations[i+1];
      sections.push({
        key: `${a.id}-${b.id}`,
        from_id: a.id, from: a.name,
        to_id: b.id, to: b.name,
        capacity: Math.min(a.num_tracks || 1, b.num_tracks || 1),
        status: 'free',
        trains: []
      });
    }

    // 2) Load schedules in area to detect which section is currently occupied
    const sched = await pool.query(`
      SELECT s.train_id, s.station_id, s.arrival_time, s.departure_time, t.name AS train_name, t.type AS train_type
      FROM schedules s
      JOIN trains t ON t.id = s.train_id
      JOIN stations st ON st.id = s.station_id
      WHERE LOWER(st.area) = $1
    `, [area]);

    // Group schedules by train
    const byTrain = new Map();
    for (const r of sched.rows) {
      if (!byTrain.has(r.train_id)) byTrain.set(r.train_id, []);
      byTrain.get(r.train_id).push(r);
    }

    // Helper for minutes
    const toMin = (ts) => {
      if (!ts) return null;
      const [h, m] = String(ts).split(':').map(Number);
      return h*60 + m;
    };
    const now = new Date();
    const nowMin = now.getHours()*60 + now.getMinutes();

    // Map station order for quick index
    const indexByStationId = new Map(stations.map((s, idx) => [s.id, idx]));

    for (const [trainId, points] of byTrain.entries()) {
      // Order points by station order within area
      points.sort((a, b) => (indexByStationId.get(a.station_id) ?? 0) - (indexByStationId.get(b.station_id) ?? 0));
      for (let i = 0; i < points.length - 1; i++) {
        const A = points[i];
        const B = points[i+1];
        const dep = toMin(A.departure_time);
        const arr = toMin(B.arrival_time);
        if (dep != null && arr != null && dep <= nowMin && nowMin < arr) {
          // Train is between station A and B now
          const key1 = `${A.station_id}-${B.station_id}`;
          const key2 = `${B.station_id}-${A.station_id}`;
          const sec = sections.find(s => s.key === key1 || s.key === key2);
          if (sec) {
            sec.status = 'occupied';
            sec.trains.push({ id: trainId, name: points[i].train_name });
          }
        }
      }
    }

    // 3) Apply disruptions to mark sections as blocked/restricted
    try {
      const dr = await pool.query(`SELECT station_id, type, severity FROM disruptions WHERE LOWER(area) = $1 AND ended_at IS NULL`, [area]);
      for (const d of dr.rows) {
        const mark = (sec) => {
          if (d.type === 'block' || d.type === 'breakdown') {
            sec.status = 'blocked';
          } else if (d.type === 'weather' || d.type === 'congestion') {
            if (sec.status !== 'blocked') sec.status = 'restricted';
          }
        };
        if (d.station_id) {
          // Affect adjacent sections for that station
          for (const sec of sections) {
            if (sec.from_id === d.station_id || sec.to_id === d.station_id) mark(sec);
          }
        } else {
          // Area-wide: affect all sections
          for (const sec of sections) mark(sec);
        }
      }
    } catch (e) {
      // disruptions table may not exist yet in some envs
    }

    // Normalize status precedence: blocked > occupied > restricted > free
    const rank = { blocked: 3, occupied: 2, restricted: 1, free: 0 };
    // If multiple trains marked, keep 'occupied'
    for (const sec of sections) {
      if (sec.trains.length > 0 && sec.status === 'restricted') sec.status = 'occupied';
    }

    return res.json({ sections: sections.map(({key, ...rest}) => rest) });
  } catch (e) {
    console.error('sections error', e);
    return res.status(500).json({ error: 'sections error' });
  }
});

module.exports = router;