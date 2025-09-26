const express = require('express');
const router = express.Router();
const db = require('../db');
const authenticateToken = require('../middleware/auth');

// Get all freight trains
router.get('/freight-trains', authenticateToken, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM freight_trains ORDER BY train_number'
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching freight trains:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get rake composition details
router.get('/rakes/:rakeId', authenticateToken, async (req, res) => {
  try {
    const { rakeId } = req.params;
    const { rows } = await db.query(
      'SELECT * FROM rake_compositions WHERE rake_id = $1',
      [rakeId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Rake not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching rake details:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get yard positions
router.get('/yards', authenticateToken, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM yard_positions ORDER BY yard_name'
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching yard positions:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get loading operations
router.get('/loading-operations', authenticateToken, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM loading_operations WHERE completed = false ORDER BY target_time'
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching loading operations:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update freight train status
router.put('/freight-trains/:trainNumber/status', authenticateToken, async (req, res) => {
  try {
    const { trainNumber } = req.params;
    const { status } = req.body;
    const { rows } = await db.query(
      'UPDATE freight_trains SET status = $1 WHERE train_number = $2 RETURNING *',
      [status, trainNumber]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Train not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating freight train status:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create new loading operation
router.post('/loading-operations', authenticateToken, async (req, res) => {
  try {
    const {
      rakeId,
      siding,
      commodity,
      customer,
      targetTime,
      totalWagons
    } = req.body;
    
    const { rows } = await db.query(
      `INSERT INTO loading_operations 
       (rake_id, siding, commodity, customer, target_time, total_wagons, loaded_wagons, start_time)
       VALUES ($1, $2, $3, $4, $5, $6, 0, NOW())
       RETURNING *`,
      [rakeId, siding, commodity, customer, targetTime, totalWagons]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error creating loading operation:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;