const express = require('express');
const router = express.Router();
const pool = require('../db');

// Create new schedule entry
router.post('/', async (req, res) => {
  try {
    const { train_id, station_code, arrival_time, departure_time } = req.body;
    
    if (!train_id || !station_code) {
      return res.status(400).json({ error: 'train_id and station_code are required' });
    }

    // First, find the station by code
    const stationResult = await pool.query('SELECT id FROM stations WHERE LOWER(code) = LOWER($1)', [station_code]);
    
    if (stationResult.rows.length === 0) {
      return res.status(404).json({ error: 'Station not found with that code' });
    }
    
    const station_id = stationResult.rows[0].id;

    const result = await pool.query(`
      INSERT INTO schedules (train_id, station_id, arrival_time, departure_time) 
      VALUES ($1, $2, $3, $4) 
      RETURNING id, train_id, station_id, arrival_time, departure_time
    `, [train_id, station_id, arrival_time || null, departure_time || null]);
    
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating schedule:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Get schedules for a specific train
router.get('/list', async (req, res) => {
  try {
    const { train_id } = req.query;
    
    if (!train_id) {
      return res.status(400).json({ error: 'train_id is required' });
    }

    const result = await pool.query(`
      SELECT s.id, s.arrival_time, s.departure_time,
             st.name as station_name, st.code as station_code, st.area
      FROM schedules s
      JOIN stations st ON s.station_id = st.id
      WHERE s.train_id = $1
      ORDER BY s.arrival_time, s.departure_time
    `, [train_id]);
    
    res.json({ schedules: result.rows });
  } catch (err) {
    console.error('Error fetching schedules:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Get all schedules
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT s.id, s.train_id, s.arrival_time, s.departure_time,
             t.name as train_name, t.type as train_type,
             st.name as station_name, st.code as station_code, st.area
      FROM schedules s
      JOIN trains t ON s.train_id = t.id
      JOIN stations st ON s.station_id = st.id
      ORDER BY t.name, s.arrival_time, s.departure_time
    `);
    
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching schedules:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Update schedule
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { arrival_time, departure_time } = req.body;

    const result = await pool.query(`
      UPDATE schedules 
      SET arrival_time = $1, departure_time = $2
      WHERE id = $3
      RETURNING id, train_id, station_id, arrival_time, departure_time
    `, [arrival_time || null, departure_time || null, id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Schedule not found' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating schedule:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Delete schedule
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query('DELETE FROM schedules WHERE id = $1 RETURNING id', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Schedule not found' });
    }
    
    res.json({ message: 'Schedule deleted successfully' });
  } catch (err) {
    console.error('Error deleting schedule:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

module.exports = router;