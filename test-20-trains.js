/**
 * test-20-trains.js
 * Shorter stress test: 20 trains, 2-min gaps, random delays/overlaps
 *
 * Usage:
 *   npm install axios dayjs
 *   BASE_URL=http://localhost:5000 node test-20-trains.js
 */
const axios = require('axios');
const dayjs = require('dayjs');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const API = axios.create({ baseURL: BASE_URL, timeout: 10_000 });

const approachBlock = 'B-APPROACH';
const platformBlock = 'B-PLATFORM';
const exitBlock = 'B-EXIT';

const startTimeISO = '2025-09-24T08:00:00Z';
const gapMinutes = 2;
const totalTrains = 20;

function iso(ts) { return dayjs(ts).toISOString(); }
function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

async function main() {
  console.log(`Running 20-train test on ${BASE_URL}`);

  const trains = [];
  for (let i = 0; i < totalTrains; i++) {
    const name = `T${i+1}`;
    const type = i % 3 === 0 ? 'Express' : (i % 3 === 1 ? 'Local' : 'Freight');
    const base = dayjs(startTimeISO).add(i * gapMinutes, 'minute');

    // inject random delay or overlap
    const offset = rand(-1, 4); // -1 to 4 minutes
    const approachStart = base.add(offset, 'minute');
    const approachEnd = approachStart.add(90, 'second');
    const platformStart = approachEnd.add(10, 'second');
    const platformEnd = platformStart.add(type === 'Freight' ? 240 : 180, 'second');
    const exitStart = platformEnd.add(10, 'second');
    const exitEnd = exitStart.add(90, 'second');

    trains.push({
      name, type,
      reservations: [
        { block_id: approachBlock, start_ts: iso(approachStart), end_ts: iso(approachEnd) },
        { block_id: platformBlock, start_ts: iso(platformStart), end_ts: iso(platformEnd) },
        { block_id: exitBlock, start_ts: iso(exitStart), end_ts: iso(exitEnd) },
      ]
    });
  }

  for (const t of trains) {
    console.log(`\n--- Train ${t.name} (${t.type}) ---`);
    try {
      // Create train
      const r1 = await API.post('/api/ai/trains', { name: t.name, type: t.type });
      t.train_id = r1.data.id;

      // Reserve blocks
      const r2 = await API.post('/api/ai/blocks/reserve', { train_id: t.train_id, reservations: t.reservations });
      console.log('reserve:', r2.data);

      // Check conflicts for platform
      const plat = t.reservations[1];
      const qs = `block_id=${plat.block_id}&start_ts=${plat.start_ts}&end_ts=${plat.end_ts}`;
      const r3 = await API.get(`/api/ai/blocks/conflicts?${qs}`);
      console.log('conflicts:', r3.data);

      // If conflict, simulate HOLD
      if (r3.data.conflicts.length > 0) {
        const baseTrains = [
          { name: t.name, type: t.type, start: dayjs(plat.start_ts).unix()/60, end: dayjs(plat.end_ts).unix()/60, delay: 0 }
        ];
        const r4 = await API.post('/api/ai/simulate', { trains: baseTrains, proposed_action: { name: t.name, action: 'HOLD' } });
        console.log('simulate:', r4.data);
      }
    } catch (err) {
      console.error('error:', err.response ? err.response.data : err.message);
    }
  }

  console.log('\nTest done.');
}

main();