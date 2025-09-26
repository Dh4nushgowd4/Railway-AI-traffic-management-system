const fs = require('fs');
const path = require('path');

const DEFAULT_DATA_FILE = path.join(__dirname, '..', 'data', 'simdb.json');

function ensureDir(dirname) {
  try { fs.mkdirSync(dirname, { recursive: true }); } catch (e) {}
}

class FileDB {
  constructor(filePath = DEFAULT_DATA_FILE) {
    this.filePath = filePath;
    ensureDir(path.dirname(filePath));
    if (!fs.existsSync(this.filePath)) {
      this.data = { blocks: {}, signals: {}, platforms: {}, block_reservations: [] };
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2));
    } else {
      try { this.data = JSON.parse(fs.readFileSync(this.filePath, 'utf8')); } catch (e) { this.data = { blocks: {}, signals: {}, platforms: {}, block_reservations: [] }; }
    }
  }
  async save() { fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2)); }

  async upsertBlock(block) { this.data.blocks[block.id] = block; await this.save(); return block; }
  async getBlocks() { return Object.values(this.data.blocks); }
  async getBlock(id) { return this.data.blocks[id] || null; }

  async upsertSignal(signal) { this.data.signals[signal.id] = signal; await this.save(); return signal; }
  async getSignals() { return Object.values(this.data.signals); }
  async getSignal(id) { return this.data.signals[id] || null; }
  async getSignalByBlockId(blockId) { return Object.values(this.data.signals).find(s => s.block_id === blockId) || null; }

  async upsertPlatform(platform) { this.data.platforms[platform.id] = platform; await this.save(); return platform; }
  async getPlatforms() { return Object.values(this.data.platforms); }
  async getPlatform(id) { return this.data.platforms[id] || null; }

  async addReservation(res) { this.data.block_reservations.push(res); await this.save(); return res; }
  async deleteReservationsByTrain(trainId) { this.data.block_reservations = this.data.block_reservations.filter(r => r.trainId !== trainId); await this.save(); }
  async getReservationsForBlock(blockId) { return this.data.block_reservations.filter(r => r.blockId === blockId); }
  async getAllReservations() { return this.data.block_reservations; }
}

const SimulatorEvents = require('./simulator-events');

class Simulator {
  constructor(opts = {}) {
    this.db = opts.db || new FileDB(opts.dataFile);
    this.io = opts.io || null;
    this.avgSpeedKmph = opts.avgSpeedKmph || 40;
    this.safetyBufferSec = opts.safetyBufferSec || 60;
    this.SIGNAL_ASPECTS = ['RED', 'YELLOW', 'DOUBLE_YELLOW', 'GREEN'];
    this.events = new SimulatorEvents(this);
  }

  async init() { 
    await this.emitNetworkUpdate();
    // Start periodic updates for real-time simulation
    if (this.io) {
      this.events.startPeriodicUpdates();

      // Initial weather condition
      this.events.updateWeather({
        visibility: 'good',
        temperature: 25,
        rain: false
      });
    }
  }

  async upsertBlock(block) {
    if (!block.id) throw new Error('block.id required');
    if (!block.next_blocks) block.next_blocks = [];
    await this.db.upsertBlock(block);
    await this.emitNetworkUpdate();
    return block;
  }

  async upsertSignal(signal) {
    if (!signal.id) throw new Error('signal.id required');
    if (!this.SIGNAL_ASPECTS.includes(signal.aspect)) signal.aspect = 'RED';
    await this.db.upsertSignal(signal);
    await this.emitNetworkUpdate();
    return signal;
  }

  async upsertPlatform(platform) {
    if (!platform.id) throw new Error('platform.id required');
    await this.db.upsertPlatform(platform);
    await this.emitNetworkUpdate();
    return platform;
  }

  async getNetwork() {
    const blocks = await this.db.getBlocks();
    const signals = await this.db.getSignals();
    const platforms = await this.db.getPlatforms();
    const reservations = await this.db.getAllReservations();
    return { blocks, signals, platforms, reservations };
  }

  async updateTrainMovement(trainId) {
    const reservations = await this.db.getAllReservations();
    const trainResv = reservations.filter(r => r.trainId === trainId);
    if (!trainResv.length) return;

    // Sort by time to get sequence
    trainResv.sort((a, b) => new Date(a.fromISO) - new Date(b.fromISO));
    
    const now = new Date();
    let currentBlock = null;
    let nextBlock = null;
    let progress = 0;
    let delay = 0;

    for (let i = 0; i < trainResv.length; i++) {
      const r = trainResv[i];
      const start = new Date(r.fromISO);
      const end = new Date(r.toISO);

      if (now >= start && now <= end) {
        currentBlock = await this.db.getBlock(r.blockId);
        nextBlock = i < trainResv.length - 1 ? await this.db.getBlock(trainResv[i + 1].blockId) : null;
        progress = (now - start) / (end - start);
        
        // Calculate delay if train is behind schedule
        if (i > 0) {
          const scheduledStart = new Date(r.fromISO);
          delay = Math.max(0, Math.floor((now - scheduledStart) / 60000));
        }
        break;
      }
    }

    if (currentBlock) {
      // Update train position and status
      this.events.updateTrainPosition(trainId, {
        currentBlock: currentBlock.id,
        nextBlock: nextBlock?.id,
        progress: progress,
        delay: delay,
        status: delay > 15 ? 'HOLD' : delay > 5 ? 'WARNING' : 'PROCEED',
        speedKmph: this.avgSpeedKmph
      });

      // Update signals
      if (nextBlock) {
        const exitSignal = await this.db.getSignalByBlockId(currentBlock.id);
        const entrySignal = await this.db.getSignalByBlockId(nextBlock.id);
        
        if (exitSignal) {
          await this.events.updateSignalStatus(exitSignal.id, progress > 0.8 ? 'RED' : 'YELLOW');
        }
        if (entrySignal) {
          await this.events.updateSignalStatus(entrySignal.id, progress > 0.8 ? 'YELLOW' : 'GREEN');
        }
      }
    }
  }

  async emitNetworkUpdate() {
    if (this.io && typeof this.io.emit === 'function') {
      const net = await this.getNetwork();
      this.io.emit('network:update', net);
    }
  }

  computeBlockWindows(train) {
    const windows = [];
    if (!train.route || train.route.length === 0) return windows;
    let speedKmph = train.avgSpeedKmph || this.avgSpeedKmph;
    let speedMps = (speedKmph * 1000) / 3600.0;
    let currentTime = train.arrival ? new Date(train.arrival) : new Date();
    const dwellSeconds = train.dwellSeconds || (train.arrival && train.departure ? (new Date(train.departure) - new Date(train.arrival)) / 1000 : 120);

    for (let i = 0; i < train.route.length; i++) {
      const blockId = train.route[i];
      const block = this.db.data.blocks[blockId] || { length_m: 1000, type: 'line' };
      const length = block.length_m || 1000;
      let transitSec = Math.max(5, Math.round(length / Math.max(1, speedMps)));
      if (block.type === 'platform') {
        const from = new Date(currentTime);
        const to = new Date(from.getTime() + (dwellSeconds * 1000) + (this.safetyBufferSec * 1000));
        windows.push({ blockId, from, to, type: 'platform' });
        currentTime = new Date(to.getTime());
      } else {
        const from = new Date(currentTime);
        const to = new Date(from.getTime() + ((transitSec + this.safetyBufferSec) * 1000));
        windows.push({ blockId, from, to, type: block.type || 'line' });
        currentTime = new Date(to.getTime());
      }
    }
    return windows;
  }

  async isBlockFree(blockId, from, to) {
    const reservations = await this.db.getReservationsForBlock(blockId);
    const fromMs = (new Date(from)).getTime();
    const toMs = (new Date(to)).getTime();
    for (const r of reservations) {
      const rFrom = new Date(r.fromISO).getTime();
      const rTo = new Date(r.toISO).getTime();
      if (!(rTo <= fromMs || rFrom >= toMs)) return false;
    }
    return true;
  }

  async reserveBlock(trainId, blockId, from, to) {
    const free = await this.isBlockFree(blockId, from, to);
    if (!free) return false;
    await this.db.addReservation({ blockId, trainId, fromISO: (new Date(from)).toISOString(), toISO: (new Date(to)).toISOString() });
    return true;
  }

  async clearReservationsForTrain(trainId) { await this.db.deleteReservationsByTrain(trainId); await this.emitNetworkUpdate(); }

  async getSignalAspectForBlock(blockId) { const sig = await this.db.getSignalByBlockId(blockId); return (sig && sig.aspect) ? sig.aspect : 'GREEN'; }

  async insertTrain(train) {
    if (!train || !train.id || !train.route || train.route.length === 0) return { ok: false, reason: 'Invalid train payload' };
    const windows = this.computeBlockWindows(train);
    if (train.assignedPlatform) {
      const platform = await this.db.getPlatform(train.assignedPlatform);
      if (!platform) return { ok: false, reason: `Platform ${train.assignedPlatform} not found` };
      if (platform.length_m && train.length_m > platform.length_m) return { ok: false, reason: `Train longer (${train.length_m}m) than platform (${platform.length_m}m)` };
      const platformWindow = windows.find(w => w.type === 'platform' && w.blockId && (platform.blockId ? platform.blockId === w.blockId : true));
      if (platformWindow && platform.occupied_until) {
        const occUntil = new Date(platform.occupied_until).getTime();
        if (occUntil > new Date(platformWindow.from).getTime()) return { ok: false, reason: `Assigned platform busy until ${platform.occupied_until}` };
      }
    }

    for (const w of windows) {
      const aspect = await this.getSignalAspectForBlock(w.blockId);
      if (aspect === 'RED') return { ok: false, reason: `Signal RED on block ${w.blockId}` };
    }

    const reserved = [];
    for (const w of windows) {
      const ok = await this.reserveBlock(train.id, w.blockId, w.from, w.to);
      if (!ok) { await this.clearReservationsForTrain(train.id); return { ok: false, reason: `Block ${w.blockId} busy during ${w.from.toISOString()} - ${w.to.toISOString()}` }; }
      reserved.push({ blockId: w.blockId, fromISO: w.from.toISOString(), toISO: w.to.toISOString() });
    }

    if (train.assignedPlatform) {
      const platform = await this.db.getPlatform(train.assignedPlatform);
      const platformWindow = windows.find(w => w.type === 'platform');
      const untilISO = platformWindow ? platformWindow.to.toISOString() : (train.departure || new Date(Date.now() + 5*60*1000).toISOString());
      platform.occupied_until = untilISO;
      await this.db.upsertPlatform(platform);
    }

    await this.emitNetworkUpdate();
    return { ok: true, reservations: reserved };
  }

  async recomputeSignals(now = new Date()) {
    const blocks = await this.db.getBlocks();
    const nowMs = now.getTime();
    for (const b of blocks) {
      const resv = await this.db.getReservationsForBlock(b.id);
      const busyNow = resv.some(r => { const rf = new Date(r.fromISO).getTime(); const rt = new Date(r.toISO).getTime(); return rf <= nowMs && nowMs < rt; });
      if (busyNow) {
        const sig = await this.db.getSignalByBlockId(b.id);
        if (sig) { sig.aspect = 'RED'; await this.db.upsertSignal(sig); } else { await this.db.upsertSignal({ id: `SIG-${b.id}`, block_id: b.id, aspect: 'RED' }); }
        continue;
      }

      const nextId = (b.next_blocks && b.next_blocks[0]) ? b.next_blocks[0] : null;
      let nextBusy = false; let nextNextBusy = false;
      if (nextId) {
        const rns = await this.db.getReservationsForBlock(nextId);
        nextBusy = rns.some(r => new Date(r.toISO).getTime() > nowMs);
        const nextBlockObj = this.db.data.blocks[nextId];
        if (nextBlockObj && nextBlockObj.next_blocks && nextBlockObj.next_blocks[0]) {
          const next2 = nextBlockObj.next_blocks[0];
          const rns2 = await this.db.getReservationsForBlock(next2);
          nextNextBusy = rns2.some(r => new Date(r.toISO).getTime() > nowMs);
        }
      }

      let aspect = 'GREEN';
      if (!nextId) aspect = 'GREEN'; else if (!nextBusy && !nextNextBusy) aspect = 'GREEN'; else if (!nextBusy && nextNextBusy) aspect = 'DOUBLE_YELLOW'; else if (nextBusy) aspect = 'YELLOW';

      const sig = await this.db.getSignalByBlockId(b.id);
      if (sig) { sig.aspect = aspect; await this.db.upsertSignal(sig); } else { await this.db.upsertSignal({ id: `SIG-${b.id}`, block_id: b.id, aspect }); }
    }
    await this.emitNetworkUpdate();
    return true;
  }

  async getBlockStatus(blockId) {
    const b = await this.db.getBlock(blockId);
    const sig = await this.db.getSignalByBlockId(blockId);
    const resv = await this.db.getReservationsForBlock(blockId);
    return { block: b, signal: sig || { aspect: 'GREEN' }, reservations: resv };
  }
}

module.exports = Simulator;
