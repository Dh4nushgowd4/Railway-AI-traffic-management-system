require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./db');

async function ensureUsersTable() {
  // Make sure users table exists in case setup hasn't been run
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE,
      email VARCHAR(120) UNIQUE,
      employee_id VARCHAR(50) UNIQUE,
      password_hash TEXT NOT NULL,
      role VARCHAR(30) NOT NULL DEFAULT 'controller',
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);
}

async function upsertUser({ username, email, employee_id, password, role = 'controller' }) {
  if (!username || !password) throw new Error('username and password are required');
  await ensureUsersTable();
  const password_hash = await bcrypt.hash(password, 10);
  const result = await pool.query(
    `INSERT INTO users(username, email, employee_id, password_hash, role)
     VALUES($1,$2,$3,$4,$5)
     ON CONFLICT (username) DO UPDATE SET email=EXCLUDED.email, employee_id=EXCLUDED.employee_id, password_hash=EXCLUDED.password_hash, role=EXCLUDED.role
     RETURNING id, username, email, employee_id, role`,
    [username, email || null, employee_id || null, password_hash, role]
  );
  return result.rows[0];
}

(async () => {
  try {
    // Values for requested user
    const user = {
      username: 'rahulmishra',
      email: 'rahulmishra@gmail.com',
      employee_id: '585412',
      password: 'Mishra@585412',
      role: 'controller',
    };
    const created = await upsertUser(user);
    console.log('User upserted:', created);
    process.exit(0);
  } catch (err) {
    console.error('Failed to add user:', err);
    process.exit(1);
  }
})();