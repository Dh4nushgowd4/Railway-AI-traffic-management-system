const express = require('express');
const bodyParser = require('body-parser');

function createSimulatorRouter(sim) {
  if (!sim) throw new Error('Simulator instance required');

  const router = express.Router();
  router.use(bodyParser.json());

  // Real-time control endpoints
  router.post('/maintenance/block', async (req, res) => {
    try {
      const { blockId, description, duration } = req.body;
      if (!blockId) return res.status(400).json({ error: 'blockId required' });

      sim.events.addMaintenanceBlock(blockId, {
        description,
        duration,
        blockName: blockId,
        affectedTrains: [], // Will be populated by simulator
        startTime: new Date().toISOString()
      });

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/maintenance/clear', async (req, res) => {
    try {
      const { blockId } = req.body;
      if (!blockId) return res.status(400).json({ error: 'blockId required' });

      sim.events.removeMaintenanceBlock(blockId);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/emergency/raise', async (req, res) => {
    try {
      const { type, message, location } = req.body;
      if (!type || !message) return res.status(400).json({ error: 'type and message required' });

      sim.events.raiseEmergency({
        type,
        message,
        location,
        severity: req.body.severity || 'high'
      });

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/emergency/clear', async (req, res) => {
    try {
      const { id } = req.body;
      if (!id) return res.status(400).json({ error: 'emergency id required' });

      sim.events.clearEmergency(id);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/weather/update', async (req, res) => {
    try {
      const { visibility, rain, temperature } = req.body;
      
      sim.events.updateWeather({
        visibility: visibility || 'good',
        rain: !!rain,
        temperature: temperature || 25
      });

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Status endpoints
  router.get('/status/trains', async (req, res) => {
    try {
      const trains = Array.from(sim.events.trainPositions.values());
      res.json({ ok: true, trains });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/status/signals', async (req, res) => {
    try {
      const signals = await sim.db.getSignals();
      res.json({ ok: true, signals });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/status/maintenance', async (req, res) => {
    try {
      const blocks = Array.from(sim.events.maintenanceBlocks.values());
      res.json({ ok: true, blocks });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/status/weather', async (req, res) => {
    try {
      res.json({ ok: true, weather: sim.events.weather });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/status/emergency', async (req, res) => {
    try {
      const alerts = Array.from(sim.events.emergencyAlerts.values());
      res.json({ ok: true, alerts });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}

module.exports = createSimulatorRouter;