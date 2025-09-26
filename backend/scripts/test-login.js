const http = require('http');

const data = JSON.stringify({ identifier: 'devuser2', password: 'DevUser2@123' });

const options = {
  hostname: 'localhost',
  port: 5050,
  path: '/api/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, (res) => {
  let body = '';
  res.on('data', (chunk) => body += chunk);
  res.on('end', () => {
    console.log('status', res.statusCode);
    try {
      console.log('body', JSON.parse(body));
    } catch (e) {
      console.log('body text', body);
    }
    process.exit(0);
  });
});

req.on('error', (e) => { console.error('request error', e); process.exit(1); });
req.write(data);
req.end();
