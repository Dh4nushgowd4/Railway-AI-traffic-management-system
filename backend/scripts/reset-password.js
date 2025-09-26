const bcrypt = require('bcryptjs');
const pool = require('../src/db');

async function resetPassword(username, newPassword) {
  const hashed = await bcrypt.hash(newPassword, 10);
  const r = await pool.query('UPDATE users SET password = $1, updated_at = NOW() WHERE username = $2 RETURNING id, username, employee_id, password', [hashed, username]);
  return r.rows[0];
}

(async () => {
  try {
    const updated = await resetPassword('devuser2', 'DevUser2@123');
    if (!updated) {
      console.error('User not found or not updated');
      process.exit(1);
    }
    console.log('Updated user:', { id: updated.id, username: updated.username, employee_id: updated.employee_id });
    // Optionally show a truncated hash for verification
    console.log('Password hash (truncated):', updated.password ? updated.password.substr(0, 30) + '...' : null);
    process.exit(0);
  } catch (e) {
    console.error('reset error', e);
    process.exit(1);
  }
})();