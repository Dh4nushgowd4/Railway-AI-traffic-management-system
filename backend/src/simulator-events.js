// Real-time event handling for railway simulator
class SimulatorEvents {
  constructor(simulator) {
    this.sim = simulator;
    this.weather = { visibility: 'good', rain: false, temperature: 25 };
    this.maintenanceBlocks = new Map();
    this.emergencyAlerts = new Map();
    this.trainPositions = new Map();
  }

  // Train position and status updates
  updateTrainPosition(trainId, data) {
    const train = {
      id: trainId,
      ...data,
      lastUpdate: new Date().toISOString()
    };
    this.trainPositions.set(trainId, train);
    
    if (this.sim.io) {
      this.sim.io.emit('trainUpdated', train);
    }
  }

  // Signal status updates
  async updateSignalStatus(signalId, aspect, reason = '') {
    const signal = await this.sim.db.getSignal(signalId);
    if (signal) {
      signal.aspect = aspect;
      signal.lastChange = new Date().toISOString();
      signal.reason = reason;
      await this.sim.db.upsertSignal(signal);
      
      if (this.sim.io) {
        this.sim.io.emit('signalUpdated', signal);
      }
    }
  }

  // Maintenance block management
  addMaintenanceBlock(blockId, data) {
    const maintenance = {
      id: blockId,
      ...data,
      startTime: data.startTime || new Date().toISOString(),
      status: 'active'
    };
    this.maintenanceBlocks.set(blockId, maintenance);
    
    if (this.sim.io) {
      this.sim.io.emit('maintenanceUpdated', maintenance);
    }
  }

  removeMaintenanceBlock(blockId) {
    if (this.maintenanceBlocks.has(blockId)) {
      const maintenance = this.maintenanceBlocks.get(blockId);
      maintenance.status = 'completed';
      maintenance.endTime = new Date().toISOString();
      
      if (this.sim.io) {
        this.sim.io.emit('maintenanceUpdated', maintenance);
      }
      this.maintenanceBlocks.delete(blockId);
    }
  }

  // Weather updates
  updateWeather(conditions) {
    this.weather = {
      ...this.weather,
      ...conditions,
      lastUpdate: new Date().toISOString()
    };
    
    if (this.sim.io) {
      this.sim.io.emit('weatherUpdated', this.weather);
    }

    // Automatically adjust signals based on weather
    if (conditions.visibility === 'poor' || conditions.rain) {
      this.adjustSignalsForWeather();
    }
  }

  // Emergency alerts
  raiseEmergency(data) {
    const emergency = {
      id: `emg-${Date.now()}`,
      ...data,
      timestamp: new Date().toISOString(),
      status: 'active'
    };
    this.emergencyAlerts.set(emergency.id, emergency);
    
    if (this.sim.io) {
      this.sim.io.emit('emergency', emergency);
    }
  }

  clearEmergency(emergencyId) {
    if (this.emergencyAlerts.has(emergencyId)) {
      const emergency = this.emergencyAlerts.get(emergencyId);
      emergency.status = 'resolved';
      emergency.resolvedAt = new Date().toISOString();
      
      if (this.sim.io) {
        this.sim.io.emit('emergency', emergency);
      }
      this.emergencyAlerts.delete(emergencyId);
    }
  }

  // Helper methods
  async adjustSignalsForWeather() {
    const signals = await this.sim.db.getSignals();
    for (const signal of signals) {
      if (signal.aspect === 'GREEN') {
        await this.updateSignalStatus(signal.id, 'YELLOW', 'Weather conditions');
      }
    }
  }

  // Periodic updates
  startPeriodicUpdates() {
    // Update train positions every 10 seconds
    setInterval(() => {
      this.trainPositions.forEach((train) => {
        // Calculate new position based on speed and time
        this.updateTrainMovement(train);
      });
    }, 10000);

    // Update weather every 5 minutes
    setInterval(() => {
      this.simulateWeatherChanges();
    }, 300000);
  }

  async updateTrainMovement(train) {
    if (!train.route || !train.currentBlockIndex) return;

    const blocks = await this.sim.db.getBlocks();
    const currentBlock = blocks[train.route[train.currentBlockIndex]];
    if (!currentBlock) return;

    // Calculate progress through current block
    const now = Date.now();
    const enteredAt = new Date(train.enteredBlock).getTime();
    const transitTime = (currentBlock.length_m / train.speedKmph) * 3.6; // Convert to seconds
    const progress = (now - enteredAt) / (transitTime * 1000);

    if (progress >= 1 && train.currentBlockIndex < train.route.length - 1) {
      // Move to next block
      train.currentBlockIndex++;
      train.enteredBlock = new Date().toISOString();
      const nextBlock = blocks[train.route[train.currentBlockIndex]];
      
      // Update signals
      if (nextBlock) {
        await this.updateSignalStatus(currentBlock.exitSignal, 'RED');
        await this.updateSignalStatus(nextBlock.entrySignal, 'YELLOW');
      }
    }

    this.updateTrainPosition(train.id, {
      ...train,
      progress,
      delay: this.calculateDelay(train)
    });
  }

  calculateDelay(train) {
    if (!train.schedule) return 0;
    const now = Date.now();
    const scheduled = new Date(train.schedule[train.currentBlockIndex].arrival).getTime();
    return Math.max(0, Math.floor((now - scheduled) / 60000)); // Delay in minutes
  }

  simulateWeatherChanges() {
    const conditions = ['good', 'moderate', 'poor'];
    const randomCondition = conditions[Math.floor(Math.random() * conditions.length)];
    this.updateWeather({
      visibility: randomCondition,
      rain: Math.random() > 0.7,
      temperature: 20 + Math.floor(Math.random() * 15)
    });
  }
}

module.exports = SimulatorEvents;