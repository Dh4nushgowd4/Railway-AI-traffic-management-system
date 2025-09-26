// Test script for backend/src/ai.js optimizer
const { optimizeSchedule } = require('../src/ai');

async function runTests() {
  const fakeSim = {
    db: { data: { block_reservations: [] }, getPlatforms: async () => [
      { id: 'P1', length_m: 200 },
      { id: 'P2', length_m: 300 },
      { id: 'P3', length_m: 150 }
    ] },
    computeBlockWindows: async (train) => [
      { blockId: 'B1', from: train.arrival || '2025-09-25T10:00:00Z', to: train.departure || '2025-09-25T10:30:00Z', type: 'platform' }
    ]
  };

  const opts = { maxDelayMinutes: 10, stepSeconds: 60 };

  // 1. Basic test (original)
  const pendingTrains1 = [
    { id: 'T1', arrival: '2025-09-25T10:00:00Z', departure: '2025-09-25T10:30:00Z', assignedPlatform: 'P1', length_m: 200, priority: 1 },
    { id: 'T2', arrival: '2025-09-25T10:40:00Z', departure: '2025-09-25T11:00:00Z', assignedPlatform: 'P2', length_m: 250, priority: 2 }
  ];
  console.log('\nTest 1: Basic two trains');
  const result1 = await optimizeSchedule(fakeSim, pendingTrains1, opts);
  console.log('Output:', JSON.stringify(result1, null, 2));
  console.log('Explanation: Both trains have non-overlapping schedules and fit their assigned platforms. Optimizer should assign as requested, with a high score.');

  // 2. Overlapping trains on same platform
  const pendingTrains2 = [
    { id: 'T3', arrival: '2025-09-25T10:00:00Z', departure: '2025-09-25T10:30:00Z', assignedPlatform: 'P1', length_m: 200, priority: 1 },
    { id: 'T4', arrival: '2025-09-25T10:15:00Z', departure: '2025-09-25T10:45:00Z', assignedPlatform: 'P1', length_m: 180, priority: 2 }
  ];
  console.log('\nTest 2: Overlapping trains on same platform');
  const result2 = await optimizeSchedule(fakeSim, pendingTrains2, opts);
  console.log('Output:', JSON.stringify(result2, null, 2));
  console.log('Explanation: Trains T3 and T4 overlap on platform P1. Optimizer should resolve the conflict, possibly by delaying one train or reassigning platform.');

  // 3. Platform length mismatch
  const pendingTrains3 = [
    { id: 'T5', arrival: '2025-09-25T11:00:00Z', departure: '2025-09-25T11:30:00Z', assignedPlatform: 'P3', length_m: 180, priority: 1 }
  ];
  console.log('\nTest 3: Train too long for platform');
  const result3 = await optimizeSchedule(fakeSim, pendingTrains3, opts);
  console.log('Output:', JSON.stringify(result3, null, 2));
  console.log('Explanation: Train T5 is longer than platform P3. Optimizer should either reject, reassign, or flag the assignment as invalid.');

  // 4. Simultaneous arrivals on different platforms
  const pendingTrains4 = [
    { id: 'T6', arrival: '2025-09-25T12:00:00Z', departure: '2025-09-25T12:30:00Z', assignedPlatform: 'P1', length_m: 200, priority: 1 },
    { id: 'T7', arrival: '2025-09-25T12:00:00Z', departure: '2025-09-25T12:30:00Z', assignedPlatform: 'P2', length_m: 250, priority: 2 }
  ];
  console.log('\nTest 4: Simultaneous arrivals on different platforms');
  const result4 = await optimizeSchedule(fakeSim, pendingTrains4, opts);
  console.log('Output:', JSON.stringify(result4, null, 2));
  console.log('Explanation: Both trains arrive at the same time but on different platforms. Optimizer should allow both without conflict.');

  // 5. Empty train list
  const pendingTrains5 = [];
  console.log('\nTest 5: Empty train list');
  const result5 = await optimizeSchedule(fakeSim, pendingTrains5, opts);
  console.log('Output:', JSON.stringify(result5, null, 2));
  console.log('Explanation: No trains to schedule. Optimizer should return empty suggestions/details and score 0 or neutral.');

  // 6. Invalid train data
  const pendingTrains6 = [
    { id: 'T8', arrival: null, departure: null, assignedPlatform: 'P1', length_m: 200, priority: 1 }
  ];
  console.log('\nTest 6: Invalid train data (missing arrival/departure)');
  try {
    const result6 = await optimizeSchedule(fakeSim, pendingTrains6, opts);
    console.log('Output:', JSON.stringify(result6, null, 2));
    console.log('Explanation: Train T8 has missing arrival/departure. Optimizer should handle gracefully, either by defaulting times or flagging error.');
  } catch (e) {
    console.log('Caught error:', e.message);
    console.log('Explanation: Optimizer threw error due to invalid train data.');
  }

  // Feature checks for basic test only
  if (!result1.suggestions || result1.suggestions.length !== pendingTrains1.length) {
    console.error('FAIL: Suggestions missing or wrong length');
    process.exit(1);
  }
  if (!result1.details || result1.details.length !== pendingTrains1.length) {
    console.error('FAIL: Details missing or wrong length');
    process.exit(1);
  }
  if (typeof result1.score !== 'number') {
    console.error('FAIL: Score missing or not a number');
    process.exit(1);
  }
  console.log('PASS: All AI optimizer features work as expected for basic test.');
}

runTests().catch(e => {
  console.error('FAIL: Optimizer threw error', e);
  process.exit(1);
});