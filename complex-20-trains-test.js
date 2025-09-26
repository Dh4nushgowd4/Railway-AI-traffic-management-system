/**
 * complex-20-trains-test.js
 *
 * Simulate 20 trains passing a station with nominal 2-minute gaps and inject complex cases:
 *  - mixed types (Express/Local/Freight)
 *  - randomized delays for a subset
 *  - deliberate overlaps for some trains
 *  - per-train block reservations across approach->platform->exit blocks
 *  - conflict checks, simulation (HOLD) on conflict cases
 *  - attempts to lock-route and issue MA for chosen trains
 *
 * Usage:
 *   npm install axios dayjs
 *   BASE_URL=http://localhost:5000 node complex-20-trains-test.js
 *
 * Edit constants below (blocks, baseTrainName, routeId) to match your environment.
 */

const axios = require('axios');
const dayjs = require('dayjs');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const API = axios.create({ baseURL: BASE_URL, timeout: 15_000 });

function pretty(o) {
  try { return JSON.stringify(o, null, 2); } catch (e) { return String(o); }
}

// ----- CONFIG -----
// Adjust these to match your DB / route / block ids if needed.
const stationName = 'TestStation';      // only for naming/logging in script
const approachBlock = 'B-APPROACH';    // block id for approach block
const platformBlock = 'B-PLATFORM';    // block id for platform block (station)
const exitBlock = 'B-EXIT';            // block id for exit block
const baseTrainName = 'ComplexTrain';  // base name, unique suffix appended
const routeId = 1;                     // route id to attempt lock for some trains
const trainStartId = 1;                // if your train IDs start at 1; otherwise script uses generated names
const startTimeISO = '2025-09-24T08:00:00Z'; // starting reference time for first train
const nominalGapMinutes = 2;           // nominal gap between trains
const totalTrains = 20;                // total trains to generate

// Probability settings for injected complexities
const chanceRandomDelay = 0.25;   // 25% trains get random delay (1–6 min)
const chanceConflictShift = 0.15; // 15% trains will be shifted earlier to force overlap
const chanceTryLockRoute = 0.2;   // 20% trains we try to lock-route and MA

// Helpers
function iso(ts) { return dayjs(ts).toISOString(); }

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Build a train object containing three block reservations (approach, platform, exit)
function buildTrainReservations(trainIndex, baseTimeIso) {
  // nominal schedule: each train starts `trainIndex * nominalGapMinutes` after base
  const nominalStart = dayjs(baseTimeIso).add(trainIndex * nominalGapMinutes, 'minute');

  // create slight random variance for realism
  const jitterSec = randInt(-20, 20); // -20s .. +20s jitter
  let approachStart = nominalStart.add(jitterSec, 'second');

  // travel times (approx) - approach 1.5 min, platform dwell 3 min, exit 1.5 min
  // introduce train-type dependent dwell below
  return { approachStart, nominalStart };
}

// Main runner
(async function run() {
  console.log('Complex 20-train test starting — base URL:', BASE_URL);
  console.log('Station:', stationName, 'blocks:', approachBlock, platformBlock, exitBlock);
  console.log('Start time:', startTimeISO, 'nominal gap (min):', nominalGapMinutes);
  console.log('Total trains:', totalTrains);
  console.log('---\n');

  // keep track of created train names and reservation responses
  const trains = [];

  for (let i = 0; i < totalTrains; i++) {
    const trainName = `${baseTrainName}-${String(i+1).padStart(2,'0')}`;

    // pick a type with probabilities: Express(30%), Local(40%), Freight(30%)
    const r = Math.random();
    const type = r < 0.3 ? 'Express' : (r < 0.7 ? 'Local' : 'Freight');
    const priority = type === 'Express' ? 3 : (type === 'Local' ? 2 : 1);

    // build nominal times
    const { approachStart } = buildTrainReservations(i, startTimeISO);

    // travel approximations (seconds)
    let approachDurationSec = 90; // 1.5 min
    let platformDwellSec = 180; // 3 min
    let exitDurationSec = 90;

    // type adjustments
    if (type === 'Local') {
      platformDwellSec = 120; // short dwell
    } else if (type === 'Freight') {
      platformDwellSec = 240; // longer for freight shunting or siding
      approachDurationSec = 120;
      exitDurationSec = 120;
    }

    // Random delay injection
    let randomDelayMin = 0;
    if (Math.random() < chanceRandomDelay) {
      randomDelayMin = randInt(1, 6); // 1–6 minutes delay
    }

    // Conflict shift: occasionally shift a train earlier than nominal to force overlap
    let conflictShiftMin = 0;
    if (Math.random() < chanceConflictShift) {
      conflictShiftMin = -randInt(1, 3); // shift earlier 1–3 minutes (may create overlap)
    }

    // compute final times
    const approachStartFinal = approachStart.add(conflictShiftMin + randomDelayMin, 'minute');
    const approachEndFinal = approachStartFinal.add(approachDurationSec, 'second');

    const platformStart = approachEndFinal.add(10, 'second'); // small clearance
    const platformEnd = platformStart.add(platformDwellSec, 'second');

    const exitStart = platformEnd.add(10, 'second');
    const exitEnd = exitStart.add(exitDurationSec, 'second');

    // Build reservation array for this train (three blocks)
    const reservations = [
      { block_id: approachBlock, start_ts: iso(approachStartFinal), end_ts: iso(approachEndFinal) },
      { block_id: platformBlock, start_ts: iso(platformStart), end_ts: iso(platformEnd) },
      { block_id: exitBlock, start_ts: iso(exitStart), end_ts: iso(exitEnd) }
    ];

    trains.push({
      index: i+1,
      name: trainName,
      type, priority,
      randomDelayMin, conflictShiftMin,
      reservations,
    });
  }

  // -------------- Stage 1: Create trains (via /trains) and then reserve blocks --------------
  console.log('Stage 1: Create trains and reserve blocks sequentially (will check conflicts after each reserve).');

  for (const t of trains) {
    console.log(`\n--- Train ${t.index}: ${t.name} (${t.type}) ---`);
    // 1) create train (POST /trains) - server may return id or reuse existing
    try {
      const r = await API.post('/api/ai/trains', { name: t.name, type: t.type, priority: t.priority });
      console.log('create train response:', r.status, r.data);
      // server may return id
      t.train_id = r.data.id || null;
    } catch (err) {
      console.warn('create train failed or exists:', err.response ? pretty(err.response.data) : err.message);
      // proceed without id, server endpoints that require train_id may need manual mapping
      t.train_id = t.train_id || null;
    }

    // 2) Reserve blocks (POST /api/ai/blocks/reserve)
    try {
      const payload = { train_id: t.train_id, reservations: t.reservations };
      const r = await API.post('/api/ai/blocks/reserve', payload);
      console.log('blocks.reserve response:', r.status, pretty(r.data));
      t.reserve_result = r.data;
    } catch (err) {
      console.error('blocks.reserve error:', err.response ? err.response.status : '', err.response ? pretty(err.response.data) : err.message);
      t.reserve_error = err.response ? err.response.data : err.message;
    }

    // 3) Check conflicts for platform block window (GET /api/ai/blocks/conflicts)
    try {
      const plat = t.reservations[1];
      const qs = `block_id=${encodeURIComponent(plat.block_id)}&start_ts=${encodeURIComponent(plat.start_ts)}&end_ts=${encodeURIComponent(plat.end_ts)}`;
      const r = await API.get(`/api/ai/blocks/conflicts?${qs}`);
      console.log('blocks.conflicts (platform window):', r.status, pretty(r.data));
      t.conflict_check = r.data;
    } catch (err) {
      console.error('blocks.conflicts error:', err.response ? pretty(err.response.data) : err.message);
    }

    // tiny pause to avoid overwhelming server
    await sleep(120);
  }

  // -------------- Stage 2: Post-processing - find trains with conflicts and simulate HOLD --------------
  console.log('\nStage 2: Identify conflict trains and run simulate (HOLD) to estimate impact.');

  const conflictTrains = trains.filter(t => {
    const c = t.conflict_check && Array.isArray(t.conflict_check.conflicts) ? t.conflict_check.conflicts : [];
    return c.length > 0;
  });

  console.log('Total trains with platform conflicts:', conflictTrains.length);

  for (const t of conflictTrains) {
    console.log(`\n* Simulating HOLD for ${t.name} on platform window`);
    try {
      // call /api/ai/simulate with base trains = list of overlapping trains for that block window
      // For convenience here we pass a simplified 'trains' list using names + start/end (minutes)
      // We'll convert times to simple minute offsets expected by your simulate endpoint (if it expects minutes)
      // but earlier simulate expects minutes in start/end properties. To be safe, we'll send in minutes from epoch.
      const overlapping = (t.conflict_check && t.conflict_check.conflicts) ? t.conflict_check.conflicts : [];
      // Build a simplified baseTrains array from our global trains list for simulate input
      const baseTrains = [];
      for (const other of trains) {
        // if other overlaps the platform block window of t
        const platWindowStart = dayjs(t.reservations[1].start_ts);
        const platWindowEnd = dayjs(t.reservations[1].end_ts);
        const otherPlat = other.reservations[1];
        const otherStart = dayjs(otherPlat.start_ts);
        const otherEnd = dayjs(otherPlat.end_ts);
        if (otherStart.isBefore(platWindowEnd) && otherEnd.isAfter(platWindowStart)) {
          baseTrains.push({
            name: other.name,
            type: other.type,
            // convert to minutes since epoch (simulate earlier used minutes; adapt if your simulate expects HH:MM)
            start: Math.round(otherStart.unix() / 60),
            end: Math.round(otherEnd.unix() / 60),
            delay: other.randomDelayMin || 0
          });
        }
      }

      // Proposed action: HOLD this train
      const proposed = { name: t.name, action: 'HOLD' };

      const r = await API.post('/api/ai/simulate', { trains: baseTrains, proposed_action: proposed });
      console.log('simulate result:', r.status, pretty(r.data));
      t.simulate = r.data;
    } catch (err) {
      console.error('simulate error for', t.name, err.response ? pretty(err.response.data) : err.message);
    }
    await sleep(100);
  }

  // -------------- Stage 3: Attempt to lock-route and issue MA for a few selected trains --------------
  console.log('\nStage 3: Try lock-route and issue MA for a subset of trains (probabilistic).');

  for (const t of trains) {
    if (Math.random() < chanceTryLockRoute) {
      console.log(`\n-> Trying lock-route for ${t.name}`);
      try {
        // payload: route_id (config), train_id, reservations array (we reuse t.reservations)
        const payload = { route_id: routeId, train_id: t.train_id, reservations: t.reservations };
        const r = await API.post('/api/ai/interlocking/lock-route', payload);
        console.log('lock-route response:', r.status, pretty(r.data));
        t.lock_route_result = r.data;
      } catch (err) {
        console.error('lock-route error for', t.name, err.response ? pretty(err.response.data) : err.message);
        t.lock_route_error = err.response ? err.response.data : err.message;
      }

      // If lock successful, try to issue MA
      if (t.lock_route_result && t.lock_route_result.ok) {
        try {
          const maPayload = { train_id: t.train_id, route_id: routeId, valid_until: dayjs(t.reservations[2].end_ts).add(5, 'minute').toISOString() };
          const rma = await API.post('/api/ai/ma/issue', maPayload);
          console.log('ma.issue response:', rma.status, pretty(rma.data));
          t.ma = rma.data;
        } catch (err) {
          console.error('ma.issue error for', t.name, err.response ? pretty(err.response.data) : err.message);
          t.ma_error = err.response ? err.response.data : err.message;
        }
      }
      await sleep(200);
    }
  }

  // -------------- Final summary --------------
  console.log('\n=== FINAL SUMMARY ===');
  const summary = trains.map(t => ({
    name: t.name,
    type: t.type,
    randomDelayMin: t.randomDelayMin,
    conflictShiftMin: t.conflictShiftMin,
    reserve_ok: t.reserve_result ? true : false,
    conflict_count: (t.conflict_check && t.conflict_check.conflicts) ? t.conflict_check.conflicts.length : 0,
    simulate: t.simulate ? t.simulate.impact : null,
    lock_route_ok: t.lock_route_result ? t.lock_route_result.ok : false,
    ma_id: t.ma ? t.ma.id : null
  }));
  console.log(pretty(summary));

  console.log('\nComplex 20-train test completed.');
  process.exit(0);

})().catch(err => {
  console.error('Fatal error running test script:', err && err.stack ? err.stack : err);
  process.exit(2);
});
