const express = require('express');
const router = express.Router();
const pool = require('../db');
const authenticateToken = require('../middleware/auth');
const { requireAdmin } = require('../middleware/auth');

// POST /api/complaints - Submit a complaint (public endpoint)
router.post('/', async (req, res) => {
  try {
    const { category, subject, message, contact, area } = req.body || {};
    
    if (!message || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Auto-assign priority based on category
    let priority = 'Medium';
    if (category === 'Bug Report') priority = 'High';
    else if (category === 'Complaint') priority = 'High';
    else if (category === 'Suggestion') priority = 'Low';

    const result = await pool.query(`
      INSERT INTO complaints (category, subject, message, contact, area, priority)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, created_at
    `, [
      category || 'Complaint',
      subject || null,
      message.trim(),
      contact || null,
      area || null,
      priority
    ]);

    res.status(201).json({
      success: true,
      id: result.rows[0].id,
      created_at: result.rows[0].created_at,
      message: 'Complaint submitted successfully'
    });
  } catch (error) {
    console.error('Error submitting complaint:', error);
    res.status(500).json({ error: 'Failed to submit complaint' });
  }
});

// All routes below require admin authentication
router.use(authenticateToken);
router.use(requireAdmin);

// GET /api/complaints - List all complaints (admin only)
router.get('/', async (req, res) => {
  try {
    const {
      status = 'all',
      priority = 'all',
      category = 'all',
      limit = '50',
      offset = '0',
      sort = 'created_at',
      order = 'DESC'
    } = req.query;

    const validSorts = ['created_at', 'updated_at', 'priority', 'status', 'category'];
    const validOrders = ['ASC', 'DESC'];
    const sortField = validSorts.includes(sort) ? sort : 'created_at';
    const sortOrder = validOrders.includes(order.toUpperCase()) ? order.toUpperCase() : 'DESC';

    let whereConditions = [];
    let queryParams = [];

    if (status !== 'all') {
      whereConditions.push(`status = $${queryParams.length + 1}`);
      queryParams.push(status);
    }

    if (priority !== 'all') {
      whereConditions.push(`priority = $${queryParams.length + 1}`);
      queryParams.push(priority);
    }

    if (category !== 'all') {
      whereConditions.push(`category = $${queryParams.length + 1}`);
      queryParams.push(category);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Get total count
    const countQuery = `SELECT COUNT(*) as total FROM complaints ${whereClause}`;
    const countResult = await pool.query(countQuery, queryParams);
    const totalComplaints = parseInt(countResult.rows[0].total);

    // Get complaints with pagination
    queryParams.push(parseInt(limit), parseInt(offset));
    const complaintsQuery = `
      SELECT 
        c.*,
        u.username as resolved_by_username,
        submitter.username as user_username
      FROM complaints c
      LEFT JOIN users u ON c.resolved_by = u.id
      LEFT JOIN users submitter ON c.user_id = submitter.id
      ${whereClause}
      ORDER BY ${sortField} ${sortOrder}
      LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}
    `;

    const result = await pool.query(complaintsQuery, queryParams);

    res.json({
      complaints: result.rows,
      pagination: {
        total: totalComplaints,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: (parseInt(offset) + parseInt(limit)) < totalComplaints
      }
    });
  } catch (error) {
    console.error('Error fetching complaints:', error);
    res.status(500).json({ error: 'Failed to fetch complaints' });
  }
});

// GET /api/complaints/stats - Get complaint statistics (admin only)
router.get('/stats', async (req, res) => {
  try {
    const statsQuery = `
      SELECT 
        COUNT(*) as total_complaints,
        COUNT(*) FILTER (WHERE status = 'Open') as open_complaints,
        COUNT(*) FILTER (WHERE status = 'In Progress') as in_progress_complaints,
        COUNT(*) FILTER (WHERE status = 'Resolved') as resolved_complaints,
        COUNT(*) FILTER (WHERE priority = 'High') as high_priority,
        COUNT(*) FILTER (WHERE priority = 'Medium') as medium_priority,
        COUNT(*) FILTER (WHERE priority = 'Low') as low_priority,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') as recent_complaints
      FROM complaints
    `;

    const categoryStatsQuery = `
      SELECT category, COUNT(*) as count
      FROM complaints
      GROUP BY category
      ORDER BY count DESC
    `;

    const [statsResult, categoryResult] = await Promise.all([
      pool.query(statsQuery),
      pool.query(categoryStatsQuery)
    ]);

    res.json({
      stats: statsResult.rows[0],
      category_breakdown: categoryResult.rows
    });
  } catch (error) {
    console.error('Error fetching complaint stats:', error);
    res.status(500).json({ error: 'Failed to fetch complaint statistics' });
  }
});

// GET /api/complaints/:id - Get specific complaint (admin only)
router.get('/:id', async (req, res) => {
  try {
    const complaintId = parseInt(req.params.id);
    
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }

    const result = await pool.query(`
      SELECT 
        c.*,
        u.username as resolved_by_username,
        submitter.username as user_username
      FROM complaints c
      LEFT JOIN users u ON c.resolved_by = u.id
      LEFT JOIN users submitter ON c.user_id = submitter.id
      WHERE c.id = $1
    `, [complaintId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    res.json({ complaint: result.rows[0] });
  } catch (error) {
    console.error('Error fetching complaint:', error);
    res.status(500).json({ error: 'Failed to fetch complaint' });
  }
});

// PATCH /api/complaints/:id - Update complaint (admin only)
router.patch('/:id', async (req, res) => {
  const client = await pool.connect();
  
  try {
    const complaintId = parseInt(req.params.id);
    const { status, priority, admin_response } = req.body || {};
    
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }

    await client.query('BEGIN');

    const updateFields = [];
    const updateValues = [complaintId];
    let paramIndex = 2;

    if (status) {
      updateFields.push(`status = $${paramIndex}`);
      updateValues.push(status);
      paramIndex++;
    }

    if (priority) {
      updateFields.push(`priority = $${paramIndex}`);
      updateValues.push(priority);
      paramIndex++;
    }

    if (admin_response !== undefined) {
      updateFields.push(`admin_response = $${paramIndex}`);
      updateValues.push(admin_response);
      paramIndex++;
    }

    // If status is being changed to 'Resolved', set resolved_at and resolved_by
    if (status === 'Resolved') {
      updateFields.push(`resolved_at = NOW()`);
      updateFields.push(`resolved_by = $${paramIndex}`);
      updateValues.push(req.user.sub); // admin user ID from JWT
      paramIndex++;
    }

    if (updateFields.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const updateQuery = `
      UPDATE complaints 
      SET ${updateFields.join(', ')}
      WHERE id = $1
      RETURNING *
    `;

    const result = await client.query(updateQuery, updateValues);

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Complaint not found' });
    }

    await client.query('COMMIT');

    res.json({
      success: true,
      complaint: result.rows[0],
      message: 'Complaint updated successfully'
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating complaint:', error);
    res.status(500).json({ error: 'Failed to update complaint' });
  } finally {
    client.release();
  }
});

// DELETE /api/complaints/:id - Delete complaint (admin only)
router.delete('/:id', async (req, res) => {
  try {
    const complaintId = parseInt(req.params.id);
    
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }

    const result = await pool.query(`
      DELETE FROM complaints 
      WHERE id = $1
      RETURNING id
    `, [complaintId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    res.json({
      success: true,
      message: 'Complaint deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting complaint:', error);
    res.status(500).json({ error: 'Failed to delete complaint' });
  }
});

module.exports = router;