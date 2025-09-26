const express = require('express');
const router = express.Router();
const pool = require('../db');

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

// POST /api/audit/override - Record an AI suggestion override
router.post('/override', async (req, res) => {
  const client = await pool.connect();
  try {
    const user = getUserFromToken(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const {
      suggestion_id,
      original_suggestion,
      override_action,
      reason,
      train_id,
      train_name,
      area,
      station,
      context,
      impact_assessment,
      safety_consideration
    } = req.body;

    if (!original_suggestion || !override_action || !reason) {
      return res.status(400).json({ 
        error: 'original_suggestion, override_action, and reason are required' 
      });
    }

    await client.query('BEGIN');

    // Insert audit record
    const auditResult = await client.query(`
      INSERT INTO audits (
        ts, user_id, action, details
      ) VALUES (
        NOW(), $1, 'AI_SUGGESTION_OVERRIDE', $2
      ) RETURNING id, ts
    `, [
      user.username,
      JSON.stringify({
        type: 'AI_SUGGESTION_OVERRIDE',
        user: {
          id: user.id,
          username: user.username,
          role: user.role
        },
        override: {
          suggestion_id: suggestion_id || null,
          original_suggestion,
          override_action,
          reason,
          context: context || null,
          impact_assessment: impact_assessment || null,
          safety_consideration: safety_consideration || null
        },
        train: {
          id: train_id || null,
          name: train_name || null
        },
        location: {
          area: area || null,
          station: station || null
        },
        timestamp: new Date().toISOString()
      })
    ]);

    // If suggestion_id exists, create override record
    if (suggestion_id) {
      await client.query(`
        INSERT INTO overrides (
          suggestion_id, controller_id, override_action, reason, created_at
        ) VALUES ($1, $2, $3, $4, NOW())
      `, [suggestion_id, user.username, override_action, reason]);
    }

    // Insert notification for admin review
    await client.query(`
      INSERT INTO messages (area, from_user, to_role, content, created_at, ack)
      VALUES ($1, $2, 'admin', $3, NOW(), false)
    `, [
      area || 'SYSTEM',
      user.username,
      `AI Override Alert: ${user.username} overrode AI suggestion for ${train_name || `Train ${train_id}`}. Reason: ${reason}`
    ]);

    await client.query('COMMIT');

    res.status(201).json({
      audit_id: auditResult.rows[0].id,
      timestamp: auditResult.rows[0].ts,
      message: 'Override recorded successfully'
    });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error recording override audit:', err);
    res.status(500).json({ error: 'Failed to record audit trail' });
  } finally {
    client.release();
  }
});

// GET /api/audit/overrides - Get override audit trail
router.get('/overrides', async (req, res) => {
  try {
    const user = getUserFromToken(req);
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const {
      start_date,
      end_date,
      user_filter,
      train_id,
      area,
      limit = 100,
      offset = 0
    } = req.query;

    let whereClause = `WHERE action = 'AI_SUGGESTION_OVERRIDE'`;
    const params = [];
    let paramCount = 0;

    if (start_date) {
      paramCount++;
      whereClause += ` AND ts >= $${paramCount}`;
      params.push(start_date);
    }

    if (end_date) {
      paramCount++;
      whereClause += ` AND ts <= $${paramCount}`;
      params.push(end_date);
    }

    if (user_filter) {
      paramCount++;
      whereClause += ` AND user_id = $${paramCount}`;
      params.push(user_filter);
    }

    if (area) {
      paramCount++;
      whereClause += ` AND details->>'location'->>'area' = $${paramCount}`;
      params.push(area);
    }

    paramCount++;
    const limitClause = `LIMIT $${paramCount}`;
    params.push(parseInt(limit));

    paramCount++;
    const offsetClause = `OFFSET $${paramCount}`;
    params.push(parseInt(offset));

    const query = `
      SELECT 
        id,
        ts,
        user_id,
        action,
        details
      FROM audits 
      ${whereClause}
      ORDER BY ts DESC 
      ${limitClause} ${offsetClause}
    `;

    const result = await pool.query(query, params);

    // Get total count
    const countQuery = `SELECT COUNT(*) as total FROM audits ${whereClause}`;
    const countResult = await pool.query(countQuery, params.slice(0, -2));

    const auditRecords = result.rows.map(row => ({
      id: row.id,
      timestamp: row.ts,
      user: row.user_id,
      action: row.action,
      details: row.details,
      // Extract key information for easy display
      summary: {
        user: row.details?.user?.username,
        role: row.details?.user?.role,
        train: row.details?.train?.name || `Train ${row.details?.train?.id}`,
        original_suggestion: row.details?.override?.original_suggestion,
        override_action: row.details?.override?.override_action,
        reason: row.details?.override?.reason,
        area: row.details?.location?.area,
        station: row.details?.location?.station
      }
    }));

    res.json({
      overrides: auditRecords,
      pagination: {
        total: parseInt(countResult.rows[0].total),
        limit: parseInt(limit),
        offset: parseInt(offset),
        has_more: (parseInt(offset) + parseInt(limit)) < parseInt(countResult.rows[0].total)
      }
    });

  } catch (err) {
    console.error('Error fetching audit trail:', err);
    res.status(500).json({ error: 'Failed to fetch audit trail' });
  }
});

// GET /api/audit/overrides/stats - Get override statistics
router.get('/overrides/stats', async (req, res) => {
  try {
    const user = getUserFromToken(req);
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { period = '7d' } = req.query;
    
    let dateFilter = '';
    switch (period) {
      case '24h':
        dateFilter = "AND ts >= NOW() - INTERVAL '24 hours'";
        break;
      case '7d':
        dateFilter = "AND ts >= NOW() - INTERVAL '7 days'";
        break;
      case '30d':
        dateFilter = "AND ts >= NOW() - INTERVAL '30 days'";
        break;
      default:
        dateFilter = "AND ts >= NOW() - INTERVAL '7 days'";
    }

    // Overall statistics
    const overallStats = await pool.query(`
      SELECT 
        COUNT(*) as total_overrides,
        COUNT(DISTINCT user_id) as unique_controllers,
        COUNT(DISTINCT details->>'train'->>'id') as trains_affected
      FROM audits 
      WHERE action = 'AI_SUGGESTION_OVERRIDE' ${dateFilter}
    `);

    // By user statistics
    const userStats = await pool.query(`
      SELECT 
        user_id,
        details->>'user'->>'role' as role,
        COUNT(*) as override_count,
        array_agg(DISTINCT details->>'override'->>'reason') as common_reasons
      FROM audits 
      WHERE action = 'AI_SUGGESTION_OVERRIDE' ${dateFilter}
      GROUP BY user_id, details->>'user'->>'role'
      ORDER BY override_count DESC
      LIMIT 10
    `);

    // By reason statistics
    const reasonStats = await pool.query(`
      SELECT 
        details->>'override'->>'reason' as reason,
        COUNT(*) as count
      FROM audits 
      WHERE action = 'AI_SUGGESTION_OVERRIDE' ${dateFilter}
        AND details->>'override'->>'reason' IS NOT NULL
      GROUP BY details->>'override'->>'reason'
      ORDER BY count DESC
      LIMIT 10
    `);

    // By area statistics
    const areaStats = await pool.query(`
      SELECT 
        details->>'location'->>'area' as area,
        COUNT(*) as count
      FROM audits 
      WHERE action = 'AI_SUGGESTION_OVERRIDE' ${dateFilter}
        AND details->>'location'->>'area' IS NOT NULL
      GROUP BY details->>'location'->>'area'
      ORDER BY count DESC
      LIMIT 10
    `);

    // Daily trend
    const dailyTrend = await pool.query(`
      SELECT 
        DATE(ts) as date,
        COUNT(*) as overrides
      FROM audits 
      WHERE action = 'AI_SUGGESTION_OVERRIDE' ${dateFilter}
      GROUP BY DATE(ts)
      ORDER BY date DESC
      LIMIT 30
    `);

    res.json({
      period,
      overall: overallStats.rows[0],
      by_user: userStats.rows,
      by_reason: reasonStats.rows,
      by_area: areaStats.rows,
      daily_trend: dailyTrend.rows
    });

  } catch (err) {
    console.error('Error fetching override statistics:', err);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

// GET /api/audit/overrides/:id - Get detailed override information
router.get('/overrides/:id', async (req, res) => {
  try {
    const user = getUserFromToken(req);
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { id } = req.params;
    
    const result = await pool.query(`
      SELECT 
        id,
        ts,
        user_id,
        action,
        details
      FROM audits 
      WHERE id = $1 AND action = 'AI_SUGGESTION_OVERRIDE'
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Override record not found' });
    }

    const record = result.rows[0];

    res.json({
      audit_record: {
        id: record.id,
        timestamp: record.ts,
        user: record.user_id,
        action: record.action,
        full_details: record.details
      }
    });

  } catch (err) {
    console.error('Error fetching override details:', err);
    res.status(500).json({ error: 'Failed to fetch override details' });
  }
});

module.exports = router;