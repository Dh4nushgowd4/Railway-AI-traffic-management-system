/**
 * test-ai-endpoints.js
 *
 * Usage:
 *   1. npm install axios
 *   2. BASE_URL=http://localhost:5000 node test-ai-endpoints.js
 */
const axios = require('axios');
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const API = axios.create({ baseURL: BASE_URL, timeout: 10_000 });
// Simple helper to pretty print
function pretty(obj) {
  try { return JSON.stringify(obj, null, 2); } catch (e) { return String(obj); }
}
async function reserveBlocksExample() {
  console.log('\n=== 1) Reserve Blocks ===');
  const payload = {
    train_id: 1,
    reservations: [
      { block_id: 'B1', start_ts: '2025-01-01T10:00:00Z', end_ts: '2025-01-01T10:05:00Z' },
      { block_id: 'B2', start_ts: '2025-01-01T10:05:30Z', end_ts: '2025-01-01T10:12:00Z' }
    ]
  };
  try {
    const r = await API.post('/api/ai/blocks/reserve', payload);
    console.log('reserve response status:', r.status);
    console.log(pretty(r.data));
    return r.data;
  } catch (err) {
    console.error('reserve error:', err.response ? err.response.status : '', err.response ? pretty(err.response.data) : err.message);
    throw err;
  }
}
async function checkConflictsExample(blockId = 'B1', startTs = '2025-01-01T10:00:00Z', endTs = '2025-01-01T10:05:00Z') {
  console.log('\n=== 2) Check Conflicts ===');
  const qs = `block_id=${encodeURIComponent(blockId)}&start_ts=${encodeURIComponent(startTs)}&end_ts=${encodeURIComponent(endTs)}`;
  try {
    const r = await API.get(`/api/ai/blocks/conflicts?${qs}`);
    console.log('conflicts response status:', r.status);
    console.log(pretty(r.data));
    return r.data;
  } catch (err) {
    console.error('conflicts error:', err.response ? err.response.status : '', err.response ? pretty(err.response.data) : err.message);
    throw err;
  }
}
async function lockRouteExample() {
  console.log('\n=== 3) Lock Route (Interlocking) ===');
  const payload = {
    route_id: 5,
    train_id: 1,
    reservations: [
      { block_id: 'B1', start_ts: '2025-01-01T10:00:00Z', end_ts: '2025-01-01T10:05:00Z' },
      { block_id: 'B2', start_ts: '2025-01-01T10:05:30Z', end_ts: '2025-01-01T10:12:00Z' }
    ]
  };
  try {
    const r = await API.post('/api/ai/interlocking/lock-route', payload);
    console.log('lock-route response status:', r.status);
    console.log(pretty(r.data));
    return r.data;
  } catch (err) {
    console.error('lock-route error:', err.response ? err.response.status : '', err.response ? pretty(err.response.data) : err.message);
    throw err;
  }
}
async function issueMAExample() {
  console.log('\n=== 4) Issue Movement Authority (MA) ===');
  const payload = {
    train_id: 1,
    route_id: 5,
    valid_until: '2025-01-01T10:30:00Z'
  };
  try {
    const r = await API.post('/api/ai/ma/issue', payload);
    console.log('ma issue response status:', r.status);
    console.log(pretty(r.data));
    return r.data;
  } catch (err) {
    console.error('ma issue error:', err.response ? err.response.status : '', err.response ? pretty(err.response.data) : err.message);
    throw err;
  }
}
async function runAll() {
  try {
    await reserveBlocksExample();
    await new Promise(res => setTimeout(res, 500));
    await checkConflictsExample('B1', '2025-01-01T10:00:00Z', '2025-01-01T10:05:00Z');
    try { await lockRouteExample(); } catch (e) { console.warn('lock-route failed, continuing'); }
    try { await issueMAExample(); } catch (e) { console.warn('ma.issue failed, done.'); }
    console.log('\nAll tests done.');
    process.exit(0);
  } catch (err) {
    console.error('Test script failed:', err);
    process.exit(2);
  }
}
runAll();