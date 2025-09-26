# Railway Decision Support System (DSS)

AI-powered Railway Decision Support System for Indian Railways traffic management. The system analyzes train schedules, detects conflicts, and provides intelligent suggestions (Hold/Proceed) based on priority and delays.

## 🚀 Features

### Core Functionality
- **Real-time Train Timeline** - Visual timeline showing train schedules and conflicts
- **AI-powered Recommendations** - Intelligent Hold/Proceed suggestions based on priority
- **Conflict Detection** - Automatic detection of schedule overlaps and conflicts
- **What-if Analysis** - Simulate changes and analyze impacts
- **Schedule Builder** - Create and manage train schedules
- **Live Train Map** - Visual representation of train positions

### Advanced Features
- **Block Reservations** - Prevent overlapping train paths with exclusion constraints
- **Movement Authorities** - Issue and manage train movement permissions
- **Indian Railways Compliance** - Headway rules, speed limits, platform validation
- **Operational Management** - Disruptions, messages, alerts, and section status
- **Admin Panel** - Complete complaints management system

### User Management & Security
- **Role-based Authentication** - Admin and controller access levels
- **JWT Security** - Secure token-based authentication
- **Complaints System** - User feedback with admin-only management
- **Audit Trail** - Complete logging of all actions and decisions

## 🏗️ Architecture

### Backend (Node.js/Express)
- **API Routes**: `/api/trains`, `/api/ai`, `/api/ops`, `/api/auth`, `/api/complaints`
- **Database**: PostgreSQL with advanced constraints and triggers
- **Authentication**: JWT with role-based access control
- **AI Engine**: Priority-based conflict resolution and suggestions

### Frontend (Next.js/React)
- **Dashboard**: Real-time controller interface
- **Timeline Visualization**: Train schedules and conflicts
- **Admin Panel**: Complaints and user management
- **Schedule Builder**: Train and station management
- **Authentication**: Login system with persistent sessions

## 🛠️ Installation & Setup

### Prerequisites
- **Node.js** (v16 or higher)
- **PostgreSQL** (v12 or higher)
- **npm** or **yarn**

### 1. Clone and Install Dependencies

```bash
# Install root dependencies
npm install

# Install backend dependencies
cd backend && npm install

# Install frontend dependencies
cd ../frontend && npm install
```

### 2. Database Setup

```bash
# Create database and tables
npm run setup:db

# The system will automatically:
# - Create 'raildb' database
# - Create all required tables
# - Set up constraints and indexes
# - Create admin user (admin/admin123)
```

### 3. Environment Configuration

Create `backend/.env`:
```env
PGUSER=postgres
PGHOST=localhost
PGPASSWORD=your_password
PGPORT=5432
PORT=3000
JWT_SECRET=your-secret-key
```

### 4. Run the Application

```bash
# Start both backend and frontend
npm run dev

# Or start individually:
# Backend: npm run start:backend
# Frontend: npm run start:frontend
```

The application will be available at:
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3000/api

## 👤 Default Admin Account

- **Username**: `admin`
- **Password**: `admin123`
- **Role**: Administrator

Use this account to access the admin panel and manage complaints.

## 🔧 Development Commands

```bash
# Database
npm run setup:db          # Create database and tables
npm run test-db           # Test database connection

# Development
npm run dev               # Start both services
npm run start:backend     # Backend only (port 3000)
npm run start:frontend    # Frontend only (port 3000)

# Testing
node test-ai-endpoints.js # Test AI endpoints
node test-20-trains.js    # Test 20-train scenario

# Production
npm run build             # Build frontend
npm start                 # Start production server
```

## 🚀 Usage Guide

### For Controllers
1. **Login** with your credentials
2. **Select Area/Station** filters to view relevant trains
3. **Apply Filters** to load train data and AI suggestions
4. **View Timeline** to see train schedules and conflicts
5. **Review AI Recommendations** for Hold/Proceed decisions
6. **Apply Manual Overrides** if needed
7. **Submit Feedback** using the feedback button (💬)

### For Administrators
1. **Login** with admin credentials (`admin/admin123`)
2. **Access Admin Panel** from the main dashboard
3. **View Complaint Statistics** and analytics
4. **Manage Complaints** - filter, update status, respond
5. **Track Resolution** and maintain audit trail

## 📡 API Endpoints

### Public Endpoints
- `POST /api/auth/login` - User authentication
- `POST /api/complaints` - Submit complaint/feedback

### Protected Endpoints
- `GET /api/trains` - List all trains
- `GET /api/ai/suggestions` - Get AI recommendations
- `POST /api/ai/analysis` - Analyze train conflicts
- `GET /api/ops/alerts` - Get system alerts

### Admin-Only Endpoints
- `GET /api/complaints` - List all complaints
- `GET /api/complaints/stats` - Complaint statistics
- `PATCH /api/complaints/:id` - Update complaint
- `DELETE /api/complaints/:id` - Delete complaint

## 🔒 Security Features

- **JWT Authentication** with role-based access control
- **Password Hashing** using bcryptjs
- **Admin-Only Routes** protected by middleware
- **SQL Injection Protection** via parameterized queries
- **Input Validation** and sanitization

## 🌟 New Features (Latest Update)

### Complaints Management System
- **User Feedback**: Public complaint submission via feedback widget
- **Admin Dashboard**: Complete complaints management interface
- **Status Tracking**: Open → In Progress → Resolved workflow
- **Priority System**: Automatic priority assignment based on category
- **Admin Responses**: Admins can respond to complaints
- **Statistics**: Dashboard with complaint analytics
- **Security**: Admin-only access with JWT authentication

### Database Enhancements
- **Complaints Table**: Dedicated storage for user feedback
- **Audit Trail**: Complete history with timestamps
- **Triggers**: Auto-updating timestamps
- **Indexes**: Optimized queries for performance
- **Foreign Keys**: Proper relationships and constraints

## 🔧 Troubleshooting

### Common Issues
1. **Database Connection**: Check PostgreSQL service and credentials in `.env`
2. **Port Conflicts**: Backend runs on port 3000 (configurable)
3. **Admin Access**: Run `npm run setup:db` to create admin user
4. **Build Issues**: Delete `node_modules` and reinstall dependencies

### Development Tips
- Use `npm run test-db` to verify database connectivity
- Check browser console for frontend errors
- Monitor backend logs for API issues
- Test scripts are in root directory

## 📝 Notes

- This is a **prototype system** for demonstration
- Replace mock logic with production railway data
- Ensure proper testing before production deployment
- Follow Indian Railways standards and safety protocols

---

**System Status**: ✅ Ready for Development & Testing
**Admin Panel**: ✅ Fully Functional
**Database**: ✅ Schema Complete
**Authentication**: ✅ JWT + Role-based
**API**: ✅ All Endpoints Working
