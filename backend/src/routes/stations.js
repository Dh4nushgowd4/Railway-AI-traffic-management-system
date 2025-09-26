const express = require('express');
const router = express.Router();
const pool = require('../db');

// Get all stations
router.get('/', async (req, res) => {
  try {
    const { area } = req.query;
    let query = `
      SELECT id, name, code, area, is_junction, num_tracks 
      FROM stations
    `;
    const params = [];
    
    if (area) {
      query += ` WHERE LOWER(area) = LOWER($1)`;
      params.push(area);
    }
    
    query += ` ORDER BY name`;
    
    const result = await pool.query(query, params);
    res.json({ stations: result.rows });
  } catch (err) {
    console.error('Error fetching stations:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Get station by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT id, name, code, area, is_junction, num_tracks 
      FROM stations 
      WHERE id = $1
    `, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Station not found' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching station:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Create new station
router.post('/', async (req, res) => {
  try {
    const { name, code, area, is_junction, num_tracks } = req.body;
    
    if (!name || !code) {
      return res.status(400).json({ error: 'Name and code are required' });
    }

    const result = await pool.query(`
      INSERT INTO stations (name, code, area, is_junction, num_tracks) 
      VALUES ($1, $2, $3, $4, $5) 
      RETURNING id, name, code, area, is_junction, num_tracks
    `, [name, code, area || null, is_junction || false, num_tracks || 2]);
    
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating station:', err);
    if (err.code === '23505') { // unique violation
      res.status(409).json({ error: 'Station code already exists' });
    } else {
      res.status(500).json({ error: 'Database error' });
    }
  }
});

// Update station
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, area, is_junction, num_tracks } = req.body;
    
    if (!name || !code) {
      return res.status(400).json({ error: 'Name and code are required' });
    }

    const result = await pool.query(`
      UPDATE stations 
      SET name = $1, code = $2, area = $3, is_junction = $4, num_tracks = $5
      WHERE id = $6
      RETURNING id, name, code, area, is_junction, num_tracks
    `, [name, code, area || null, is_junction || false, num_tracks || 2, id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Station not found' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating station:', err);
    if (err.code === '23505') { // unique violation
      res.status(409).json({ error: 'Station code already exists' });
    } else {
      res.status(500).json({ error: 'Database error' });
    }
  }
});

// Delete station
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query('DELETE FROM stations WHERE id = $1 RETURNING id', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Station not found' });
    }
    
    res.json({ message: 'Station deleted successfully' });
  } catch (err) {
    console.error('Error deleting station:', err);
    if (err.code === '23503') { // foreign key violation
      res.status(409).json({ error: 'Cannot delete station: it is referenced by schedules' });
    } else {
      res.status(500).json({ error: 'Database error' });
    }
  }
});

module.exports = router;