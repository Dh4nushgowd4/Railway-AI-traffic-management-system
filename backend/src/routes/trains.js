const express = require('express');
const router = express.Router();
const pool = require('../db');

// Get all trains
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM trains ORDER BY id');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// Get single train
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM trains WHERE id=$1', [req.params.id]);
    res.json(result.rows[0] || { error: 'not found' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// Create new train
router.post('/', async (req, res) => {
  try {
    const { name, type, priority } = req.body;
    
    if (!name || !type) {
      return res.status(400).json({ error: 'Name and type are required' });
    }

    const result = await pool.query(`
      INSERT INTO trains (name, type, priority, delay_minutes) 
      VALUES ($1, $2, $3, 0) 
      RETURNING id, name, type, priority, delay_minutes
    `, [name, type, priority || 2]);
    
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating train:', err);
    if (err.code === '23505') { // unique violation
      res.status(409).json({ error: 'Train name already exists' });
    } else {
      res.status(500).json({ error: 'Database error' });
    }
  }
});

module.exports = router;
