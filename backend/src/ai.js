// Full optimizer algorithm for train scheduling (demo mode, uses mock data)
const DEFAULTS = {
  maxDelayMinutes: 15,
  stepSeconds: 30,
  priorityWeightFactor: 10,
  maxPlatformShift: 2,
  iterationLimit: 1000,
  safetyHeadwaySeconds: 120,
  sectionCapacity: 3,
  signalingSystem: 'absolute-block', // 'absolute-block', 'automatic-block', 'token', etc.
  sectionWorking: 'double-line', // 'single-line', 'double-line'
  platformBufferSeconds: 60,
  emergencyCategories: ['VIP', 'Medical', 'Breakdown'],
  maintenanceBlocks: [], // [{ blockId, from, to }]
  mockMode: true // Always use mock data for demo
};

function copyReservations(reservations) {
  return (reservations || []).map(r => ({ blockId: r.blockId, trainId: r.trainId, fromISO: r.fromISO, toISO: r.toISO }));
}

function windowToInterval(w) { return [new Date(w.from).getTime(), new Date(w.to).getTime()]; }
function intervalsOverlap(a0, a1, b0, b1) { return !(a1 <= b0 || a0 >= b1); }

function isWindowFreeInSnapshot(snapshotResv, blockId, fromMs, toMs) {
  for (const r of (snapshotResv || [])) {
    if (r.blockId !== blockId) continue;
    const rFrom = new Date(r.fromISO).getTime();
    const rTo = new Date(r.toISO).getTime();
    if (intervalsOverlap(fromMs, toMs, rFrom, rTo)) return false;
  }
  return true;
}

function snapshotIsWindowFree(existingResv, tentativeResv, blockId, fromMs, toMs) {
  if (!isWindowFreeInSnapshot(existingResv, blockId, fromMs, toMs)) return false;
  for (const t of (tentativeResv || [])) {
    if (t.blockId !== blockId) continue;
    if (intervalsOverlap(fromMs, toMs, t.fromMs, t.toMs)) return false;
  }
  return true;
}

function computePenalty(delaySeconds, train, opts) {
  const pf = opts.priorityWeightFactor || DEFAULTS.priorityWeightFactor;
  const priority = (typeof train.priority === 'number' && train.priority > 0) ? train.priority : 1;
  return delaySeconds * (pf / priority);
}

async function computeWindowsForShift(sim, train, shiftMs) {
  const t2 = Object.assign({}, train);
  if (t2.arrival) t2.arrival = new Date(new Date(t2.arrival).getTime() + shiftMs).toISOString();
  if (t2.departure) t2.departure = new Date(new Date(t2.departure).getTime() + shiftMs).toISOString();
  return sim.computeBlockWindows(t2);
}

async function optimizeSchedule(sim, pendingTrains, opts = {}) {
  opts = Object.assign({}, DEFAULTS, opts);
  // All rules below use mock data passed from frontend
  function signalingAllowsMovement(blockId, fromMs, toMs, train) {
    // Use mock signaling system from opts or sim
    const system = opts.signalingSystem || (sim.mockSignalingSystem || 'absolute-block');
    if (system === 'absolute-block') {
      return !trackOccupancy[blockId] || trackOccupancy[blockId] <= fromMs;
    } else if (system === 'automatic-block') {
      return !trackOccupancy[blockId] || (fromMs - trackOccupancy[blockId] >= opts.safetyHeadwaySeconds * 1000);
    } else if (system === 'token') {
      if (train && train.tokenRequired && (!trackOccupancy[blockId] || trackOccupancy[blockId] <= fromMs)) {
        return true;
      }
      return false;
    }
    return true;
  }

  function sectionAllowsMovement(train, blockId) {
    // Use mock section working from opts or sim
    const working = opts.sectionWorking || (sim.mockSectionWorking || 'double-line');
    if (working === 'single-line') {
      return (!sectionOccupancy[blockId] || sectionOccupancy[blockId].length === 0);
    }
    if (working === 'double-line' && train && train.direction) {
      const others = (sectionOccupancy[blockId] || []).filter(t => t.direction && t.direction !== train.direction);
      if (others.length > 0) return false;
    }
    return true;
  }
  const existingResv = copyReservations(sim.db && sim.db.data ? sim.db.data.block_reservations : []);
  const platformSnapshot = {};
  const platforms = await (sim.db && sim.db.getPlatforms ? sim.db.getPlatforms() : Promise.resolve([]));
  for (const p of platforms) platformSnapshot[p.id] = Object.assign({}, p);

  // Track occupancy and section capacity
  const trackOccupancy = {};
  const sectionOccupancy = {};

  const suggestions = [];
  const tentativeResv = [];
  // Sort by priority (higher first)
  const trains = (pendingTrains || []).slice().sort((a,b) => (b.priority || 1) - (a.priority || 1));
  let totalPenalty = 0; const details = [];

  for (const train of trains) {
    let best = null;
    const maxDelayMs = opts.maxDelayMinutes * 60 * 1000;
    for (let shiftMs = 0; shiftMs <= maxDelayMs; shiftMs += opts.stepSeconds * 1000) {
      const windows = await computeWindowsForShift(sim, train, shiftMs);
      const platformCandidates = [];
      if (train.assignedPlatform) platformCandidates.push(train.assignedPlatform);
      for (const pid in platformSnapshot) {
        if (!platformCandidates.includes(pid)) {
          const p = platformSnapshot[pid];
          if (!p.length_m || !train.length_m || p.length_m >= train.length_m) platformCandidates.push(pid);
        }
      }
      let triedCount = 0;
      for (const pid of platformCandidates) {
        if (triedCount >= opts.maxPlatformShift) break; triedCount++;
        const platformWindow = windows.find(w => w.type === 'platform');
        if (platformWindow) {
          const plat = platformSnapshot[pid];
          if (plat && plat.occupied_until) {
            const occUntil = new Date(plat.occupied_until).getTime();
            if (occUntil > new Date(platformWindow.from).getTime()) continue;
          }
        }
        let feasible = true; const toAdd = [];
        let lastTrackEnd = null;
        for (const w of windows) {
          const [fromMs, toMs] = windowToInterval(w);
          // Maintenance block reservation (mock)
          if ((opts.maintenanceBlocks || []).some(mb => mb.blockId === w.blockId && fromMs < new Date(mb.to).getTime() && toMs > new Date(mb.from).getTime())) {
            feasible = false; break;
          }
          // Signaling system check (mock)
          if (!signalingAllowsMovement(w.blockId, fromMs, toMs, train)) { feasible = false; break; }
          // Safety headway: check previous train on same block
          if (trackOccupancy[w.blockId]) {
            const prevEnd = trackOccupancy[w.blockId];
            if (fromMs - prevEnd < opts.safetyHeadwaySeconds * 1000) {
              feasible = false; break;
            }
          }
          // Section working check (mock)
          if (!sectionAllowsMovement(train, w.blockId)) { feasible = false; break; }
          // Section capacity: count trains in section
          sectionOccupancy[w.blockId] = sectionOccupancy[w.blockId] || [];
          sectionOccupancy[w.blockId] = sectionOccupancy[w.blockId].filter(endMs => endMs > fromMs);
          if (sectionOccupancy[w.blockId].length >= opts.sectionCapacity) {
            feasible = false; break;
          }
          // Platform/train type rules (mock)
          const plat = platformSnapshot[pid];
          if (plat && train.length_m && plat.length_m && plat.length_m < train.length_m) { feasible = false; break; }
          if (plat && plat.allowedCategories && train.category && !plat.allowedCategories.includes(train.category)) { feasible = false; break; }
          // Platform occupancy buffer (mock)
          if (plat && plat.occupied_until) {
            const occUntil = new Date(plat.occupied_until).getTime();
            if (occUntil + opts.platformBufferSeconds * 1000 > fromMs) { feasible = false; break; }
          }
          // Train halt restrictions (mock)
          if (train.noHaltStations && train.noHaltStations.includes(w.blockId)) { feasible = false; break; }
          // Emergency precedence (mock)
          if (opts.emergencyCategories.includes(train.category)) {
            // Allow emergency trains to preempt others
            // For demo, skip most checks
          }
          // Platform/track occupancy
          const free = snapshotIsWindowFree(existingResv, tentativeResv.concat(toAdd), w.blockId, fromMs, toMs);
          if (!free) { feasible = false; break; }
          toAdd.push({ blockId: w.blockId, trainId: train.id, fromMs, toMs, direction: train.direction });
        }
// Integration stubs for demo: always return mock data
async function fetchTMSData(trainId) {
  // Return mock train movement data
  return { trainId, status: 'on-time', location: 'MockStation', eta: '2025-09-25T10:00:00Z' };
}

async function fetchCOAData(sectionId) {
  // Return mock section occupancy data
  return { sectionId, trains: ['T1', 'T2'], status: 'normal' };
}

async function fetchNTESData(trainId) {
  // Return mock NTES train status
  return { trainId, status: 'running', lastUpdate: '2025-09-25T09:55:00Z' };
}
        if (!feasible) continue;
        const delaySec = Math.round(shiftMs / 1000);
        const penalty = computePenalty(delaySec, train, opts);
        if (!best || penalty < best.penalty) best = { delaySec, assignedPlatform: pid, windows, toAdd, penalty };
      }
      if (best && best.delaySec === 0) break;
    }
    if (!best) {
      details.push({ trainId: train.id, ok: false, reason: 'no feasible slot within maxDelay' });
      suggestions.push({ trainId: train.id, action: 'cannot_schedule_within_max_delay', recommendedArrival: train.arrival, recommendedDeparture: train.departure, assignedPlatform: train.assignedPlatform || null, expectedDelaySec: null });
      continue;
    }
    // Update occupancy trackers for rapid re-optimization
    for (const a of best.toAdd) {
      tentativeResv.push(a);
      existingResv.push({ blockId: a.blockId, trainId: a.trainId, fromISO: new Date(a.fromMs).toISOString(), toISO: new Date(a.toMs).toISOString() });
      trackOccupancy[a.blockId] = a.toMs;
      sectionOccupancy[a.blockId] = sectionOccupancy[a.blockId] || [];
      sectionOccupancy[a.blockId].push(a.toMs);
    }
    const platformWindow = best.windows.find(w => w.type === 'platform');
    if (platformWindow && best.assignedPlatform) {
      if (!platformSnapshot[best.assignedPlatform]) platformSnapshot[best.assignedPlatform] = {};
      platformSnapshot[best.assignedPlatform].occupied_until = platformWindow.to.toISOString ? platformWindow.to.toISOString() : new Date(platformWindow.to).toISOString();
    }
    totalPenalty += best.penalty;
    details.push({ trainId: train.id, ok: true, penalty: best.penalty, delaySec: best.delaySec, assignedPlatform: best.assignedPlatform });
    suggestions.push({ trainId: train.id, action: best.delaySec === 0 ? 'insert' : 'hold', recommendedArrival: train.arrival ? new Date(new Date(train.arrival).getTime() + best.delaySec*1000).toISOString() : null, recommendedDeparture: train.departure ? new Date(new Date(train.departure).getTime() + best.delaySec*1000).toISOString() : null, assignedPlatform: best.assignedPlatform, expectedDelaySec: best.delaySec });
  }

  return { score: totalPenalty, suggestions, details, tentativeReservations: tentativeResv };
}

module.exports = {
  optimizeSchedule
};