const bcrypt = require('bcryptjs');
const pool = require('../src/db');

async function createUser({ username, email, employee_id, password, role = 'user', first_name = null, last_name = null }) {
  const hashed = await bcrypt.hash(password, 10);
  const q = `INSERT INTO users (username, email, password, role, employee_id, first_name, last_name) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, username, employee_id`;
  const vals = [username, email, hashed, role, employee_id, first_name, last_name];
  const r = await pool.query(q, vals);
  return r.rows[0];
}

(async () => {
  try {
    const user = await createUser({
      username: 'devuser2',
      email: 'devuser2@railway-dss.test',
      employee_id: 'DEV002',
      password: 'DevUser2@123',
      role: 'admin',
      first_name: 'Dev2',
      last_name: 'User2'
    });
    console.log('Created user:', user);
    process.exit(0);
  } catch (e) {
    console.error('Error creating user', e);
    process.exit(1);
  }
})();