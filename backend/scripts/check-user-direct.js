const pool = require('../src/db');
const bcrypt = require('bcryptjs');

async function check() {
  try {
    const r = await pool.query('SELECT id, username, password, employee_id FROM users WHERE username = $1 LIMIT 1', ['devuser2']);
    const user = r.rows[0];
    if (!user) { console.log('user not found'); process.exit(1); }
    const ok = await bcrypt.compare('DevUser2@123', user.password);
    console.log('user', user.username, 'employee_id', user.employee_id, 'password ok?', ok);
    process.exit(0);
  } catch (e) {
    console.error('error', e); process.exit(1);
  }
}

check();