const http = require('http');

function get(port, path, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: 'localhost', port, path, timeout }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
  });
}

(async () => {
  const port = process.env.PORT || 5050;
  try {
    console.log('Checking health...');
    const h = await get(port, '/api/sim/health', 2000);
    console.log('health', h.status, h.body);
  } catch (e) {
    console.error('health check failed', e.message);
    process.exit(2);
  }

  try {
    console.log('Fetching network...');
    const r = await get(port, '/api/sim/network', 5000);
    console.log('network status', r.status);
    console.log(r.body.slice(0, 2000));
  } catch (e) {
    console.error('network request failed', e.message);
    process.exit(3);
  }
})();
