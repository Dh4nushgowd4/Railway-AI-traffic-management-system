// Load environment variables from .env
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./db'); // PostgreSQL connection
const trainsRouter = require('./routes/trains');
const stationsRouter = require('./routes/stations');
const schedulesRouter = require('./routes/schedules');
const liveLocationRouter = require('./routes/live-location');
const auditRouter = require('./routes/audit');
const aiRouter = require('./routes/ai');
const opsRouter = require('./routes/ops');
const complaintsRouter = require('./routes/complaints');
const { createSimulatorRouter } = require('./routes/simulator');
const createSimulatorControlRouter = require('./routes/simulator-control');
const Simulator = require('./simulator');
const PGDB = require('./simulator-pgdb');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/trains', trainsRouter);
app.use('/api/stations', stationsRouter);
app.use('/api/schedules', schedulesRouter);
app.use('/api/schedules-list', schedulesRouter); // alias for /api/schedules/list
app.use('/api/live-location', liveLocationRouter);
app.use('/api/audit', auditRouter);
app.use('/api/ai', aiRouter);
app.use('/api/ops', opsRouter);
app.use('/api/complaints', complaintsRouter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/fois', require('./routes/fois'));

// create HTTP server and Socket.IO so simulator can emit updates
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Initialize simulator with real-time events
let simulator;
const initializeSimulator = async (db) => {
  simulator = new Simulator({ db, io });
  await simulator.init();
  
  // Mount simulator routes
  app.use('/api/sim', (req, res, next) => {
    req.sim = simulator;
    next();
  }, createSimulatorRouter(simulator));
  
  // Mount simulator control routes
  app.use('/api/sim/control', (req, res, next) => {
    req.sim = simulator;
    next();
  }, createSimulatorControlRouter(simulator));

  console.log('Mounted /api/sim routes (req.sim attached)');
  
  // Start periodic updates for all active trains
  setInterval(async () => {
    const reservations = await db.getAllReservations();
    const activeTrainIds = [...new Set(reservations.map(r => r.trainId))];
    for (const trainId of activeTrainIds) {
      await simulator.updateTrainMovement(trainId);
    }
  }, 5000); // Update every 5 seconds
};

// Start-up sequence: test Postgres connectivity and instantiate Simulator with PG adapter when available.
async function start() {
  let usePg = false;
  try {
    // quick check to see if pool can respond
    await pool.query('SELECT 1');
    usePg = true;
    console.log('Postgres reachable: using PG adapter for simulator');
    // check for simulator tables
    const tblCheck = await pool.query("SELECT to_regclass('public.sim_blocks') as tbl");
    const hasTables = tblCheck.rows[0] && tblCheck.rows[0].tbl !== null;
    if (!hasTables) {
      const autoApply = process.env.SIMULATOR_AUTO_APPLY_SCHEMA === '1' || process.env.SIMULATOR_AUTO_APPLY_SCHEMA === 'true';
      if (autoApply) {
        try {
          const fs = require('fs');
          const sql = fs.readFileSync(path.join(__dirname, 'simulator-schema.sql'), 'utf8');
          await pool.query(sql);
          console.log('Simulator schema auto-applied');
        } catch (e) {
          console.error('Failed to auto-apply simulator schema', e);
          throw new Error('Auto-apply of simulator schema failed');
        }
      } else {
        console.warn('Simulator tables missing. Set SIMULATOR_AUTO_APPLY_SCHEMA=1 to auto-create them from src/simulator-schema.sql');
      }
    }
  } catch (err) {
    console.warn('Postgres not reachable, simulator will use file-backed DB. Error:', err.message);
  }

  const simInstance = usePg ? new Simulator({ db: PGDB, io }) : new Simulator({ io });
  try {
    await simInstance.init();
    console.log('Simulator initialized successfully');
  } catch (err) {
    console.error('Simulator init error', err && err.message ? err.message : err);
  }

    // mount simulator router (router expects req.sim to be set)
  const { createSimulatorRouter } = require('./routes/simulator');
  const simRouter = createSimulatorRouter(simInstance);
  app.use('/api/sim', (req, res, next) => { req.sim = simInstance; next(); }, simRouter);
  console.log('Mounted /api/sim routes (req.sim attached)');

  // lightweight health endpoint for the simulator
  app.get('/api/sim/health', async (req, res) => {
    try {
      console.log('[HEALTH] Health endpoint called');
      const ok = typeof simInstance.getNetwork === 'function';
      console.log('[HEALTH] simInstance.getNetwork type:', typeof simInstance.getNetwork);
      if (!ok) {
        console.error('[HEALTH] Simulator getNetwork not available');
      }
      res.json({ ok: !!ok });
    } catch (e) {
      console.error('[HEALTH] Health endpoint error:', e);
      res.status(500).json({ ok: false, error: e && e.message });
    }
  });

  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => console.log(`Railway DSS backend running on port ${PORT}`));
}

start().catch(err => {
  console.error('Failed to start server', err);
  process.exit(1);
});

// global error handlers to surface unexpected crashes into logs
process.on('unhandledRejection', (reason, p) => {
  console.error('Unhandled Rejection at:', p, 'reason:', reason && reason.stack ? reason.stack : reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err && err.stack ? err.stack : err);
});

// Serve static files from frontend build
const frontendPath = path.join(__dirname, '../../frontend/out');
app.use(express.static(frontendPath));

// Optional: test database connection
app.get('/api/test-db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database test failed' });
  }
});

// Serve frontend for all non-API routes
app.get('*', (req, res) => {
  // Don't serve frontend for API routes
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  
  // Serve index.html for all other routes (SPA routing)
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// server is started inside start()
