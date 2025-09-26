const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change';

// Middleware to verify JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    
    req.user = decoded; // { sub: userId, role: userRole, username: username }
    next();
  });
}

// Middleware to check if user has admin role
function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  next();
}

// Middleware to check if user is admin or the resource owner
function requireAdminOrOwner(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  
  const isAdmin = req.user.role === 'admin';
  const isOwner = req.user.sub && req.user.sub.toString() === req.params.userId;
  
  if (!isAdmin && !isOwner) {
    return res.status(403).json({ error: 'Admin access or resource ownership required' });
  }
  
  next();
}

module.exports = authenticateToken;
module.exports.requireAdmin = requireAdmin;
module.exports.requireAdminOrOwner = requireAdminOrOwner;