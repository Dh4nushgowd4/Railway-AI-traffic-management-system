const express = require('express');

// Export a router factory that accepts a Simulator instance: createSimulatorRouter(sim)
function createSimulatorRouter(sim) {
  if (!sim) throw new Error('Simulator instance required');

  // create a fresh router per call to avoid cross-call reuse of handlers
  const express = require('express');
  const bodyParser = require('body-parser');
  const AI = require('../ai');

  const router = express.Router();
  router.use(bodyParser.json());

  // --- Network CRUD ---
  router.post('/blocks', async (req, res) => {
    try {
      const sim = req.sim;
      const block = req.body;
      const out = await sim.upsertBlock(block);
      res.json({ ok: true, block: out });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  router.post('/signals', async (req, res) => {
    try {
      const sim = req.sim;
      const signal = req.body;
      const out = await sim.upsertSignal(signal);
      res.json({ ok: true, signal: out });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  router.post('/platforms', async (req, res) => {
    try {
      const sim = req.sim;
      const plat = req.body;
      const out = await sim.upsertPlatform(plat);
      res.json({ ok: true, platform: out });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  router.get('/network', async (req, res) => {
    try {
      const sim = req.sim;
      const net = await sim.getNetwork();
      res.json({ ok: true, network: net });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // --- Insert Train (reservation) ---
  router.post('/trains/insert', async (req, res) => {
    try {
      const sim = req.sim;
      const train = req.body;
      const out = await sim.insertTrain(train);
      if (!out.ok) return res.status(400).json(out);
      // recompute signals after reservation
      await sim.recomputeSignals(new Date());
      res.json(out);
    } catch (err) {
      console.error('insert train error', err);
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // get single block status
  router.get('/block/:id/status', async (req, res) => {
    try {
      const sim = req.sim;
      const status = await sim.getBlockStatus(req.params.id);
      res.json({ ok: true, status });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // AI optimization endpoint: expects { trains: [...] }
  router.post('/optimize', async (req, res) => {
    try {
      const sim = req.sim;
      const pendingTrains = req.body.trains || [];
      const result = await AI.optimizeSchedule(sim, pendingTrains, {
        maxDelayMinutes: 20,
        stepSeconds: 30,
        priorityWeightFactor: 10,
        maxPlatformShift: 3
      });
      res.json({ ok: true, result });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  module.exports = router;

  // get network snapshot
  router.get('/network', async (req, res) => {
    try {
      const net = await sim.getNetwork();
      res.json(net);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'simulator error' });
    }
  });

  // upsert block
  router.post('/block', async (req, res) => {
    try {
      const blk = await sim.upsertBlock(req.body);
      res.json(blk);
    } catch (err) {
      console.error(err);
      res.status(400).json({ error: err.message });
    }
  });

  // upsert signal
  router.post('/signal', async (req, res) => {
    try {
      const sig = await sim.upsertSignal(req.body);
      res.json(sig);
    } catch (err) {
      console.error(err);
      res.status(400).json({ error: err.message });
    }
  });

  // upsert platform
  router.post('/platform', async (req, res) => {
    try {
      const p = await sim.upsertPlatform(req.body);
      res.json(p);
    } catch (err) {
      console.error(err);
      res.status(400).json({ error: err.message });
    }
  });

  // insert train
  router.post('/insert-train', async (req, res) => {
    try {
      const out = await sim.insertTrain(req.body);
      res.json(out);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'simulator insertTrain error' });
    }
  });

  // recompute signals
  router.post('/recompute-signals', async (req, res) => {
    try {
      await sim.recomputeSignals();
      res.json({ ok: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'simulator recompute error' });
    }
  });

  // get block status
  router.get('/block/:id', async (req, res) => {
    try {
      const st = await sim.getBlockStatus(req.params.id);
      res.json(st);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'simulator error' });
    }
  });

  return router;
}

module.exports = { createSimulatorRouter };
