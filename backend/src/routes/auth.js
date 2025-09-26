const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

// POST /api/auth/login
// Body: { identifier: string, password: string }
// identifier can be username | email | employee_id
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) return res.status(400).json({ error: 'identifier and password required' });

    // Normalize identifier to avoid whitespace/case issues
    const idRaw = String(identifier).trim();
    const idLower = idRaw.toLowerCase();

    const q = await pool.query(
      `SELECT id, username, email, employee_id, role, password
       FROM users
       WHERE LOWER(username) = $1 OR LOWER(email) = $1 OR employee_id = $2
       LIMIT 1`,
      [idLower, idRaw]
    );
    const user = q.rows[0];
    console.debug('auth: db user row:', user ? { id: user.id, username: user.username, employee_id: user.employee_id, hash_trunc: user.password ? user.password.substr(0, 10) + '...' : null } : null);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await bcrypt.compare(String(password), user.password || '');
    console.debug('auth: bcrypt compare result for user', user ? user.username : '<none>', ok);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const payload = { sub: user.id, role: user.role, username: user.username };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email, employee_id: user.employee_id, role: user.role }
    });
  } catch (e) {
    console.error('login error', e);
    res.status(500).json({ error: 'login error' });
  }
});

// DEV: debug login endpoint (temporary)
// POST /api/auth/debug-login { identifier, password }
// Returns whether the user exists and whether bcrypt.compare succeeds (for local debugging only)
router.post('/debug-login', async (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) return res.status(400).json({ error: 'identifier and password required' });
    const idRaw = String(identifier).trim();
    const idLower = idRaw.toLowerCase();
    const q = await pool.query(
      `SELECT id, username, email, employee_id, role, password
       FROM users
       WHERE LOWER(username) = $1 OR LOWER(email) = $1 OR employee_id = $2
       LIMIT 1`,
      [idLower, idRaw]
    );
    const user = q.rows[0];
    if (!user) return res.json({ userFound: false });
    const ok = await bcrypt.compare(String(password), user.password || '');
    return res.json({ userFound: true, bcryptOk: ok, user: { id: user.id, username: user.username, employee_id: user.employee_id, role: user.role } });
  } catch (e) {
    console.error('debug-login error', e);
    return res.status(500).json({ error: 'debug-login error' });
  }
});

module.exports = router;