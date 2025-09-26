# WARP.md

This file provides guidance to WARP (warp.dev) when working with code in this repository.

## Project Overview

This is an AI-powered Railway Decision Support System (DSS) for Indian Railways traffic management. The system analyzes train schedules, detects conflicts, and provides intelligent suggestions (Hold/Proceed) based on priority and delays. It's a full-stack web application with a Node.js/Express backend, PostgreSQL database, and Next.js frontend.

## Development Commands

### Setup & Database
- **Database setup**: `npm run setup:db` (creates raildb and tables)  
- **Seed database**: `psql -d raildb -f backend/src/seed.sql` (optional prototype data)
- **Test DB connection**: `cd backend && npm run test-db`

### Development
- **Start both services**: `npm run dev` (runs backend on :5000, frontend on :3000)
- **Backend only**: `npm run start:backend` or `cd backend && npm run dev`
- **Frontend only**: `npm run start:frontend` or `cd frontend && npm run dev`
- **Production build**: `npm run build` (builds frontend only)

### Testing
- **Test AI endpoints**: `BASE_URL=http://localhost:5000 node test-ai-endpoints.js`
- **Test 20 trains scenario**: `node test-20-trains.js`

### Database Requirements
- PostgreSQL must be running
- Default connection: `postgres://postgres:password@localhost:5432/raildb`
- Override with `DATABASE_URL` or discrete env vars in `backend/.env`
- Required extensions: `btree_gist` (for overlap constraints)

## Architecture

### Backend Structure (`backend/src/`)
- **`index.js`**: Main Express server with CORS, routes mounting
- **`db.js`**: PostgreSQL connection pool with fallback env handling
- **`routes/ai.js`**: Core AI endpoints for suggestions, analysis, what-if scenarios
- **`routes/trains.js`**: Basic train CRUD operations
- **`routes/auth.js`**: Authentication with bcrypt + JWT
- **`routes/ops.js`**: Operational endpoints (disruptions, messages, alerts)
- **`setupDB.js`**: Comprehensive database schema setup with advanced IR safety features

### Frontend Structure (`frontend/`)
- **Next.js 13** with TypeScript, Tailwind CSS, and Recharts
- **`pages/index.tsx`**: Main controller dashboard with real-time panels
- **`pages/schedule-builder.tsx`**: Schedule management interface  
- **`pages/api/proxy/`**: Next.js API routes proxying to backend
- **`components/Timeline.tsx`**: Train timeline visualization
- **`components/TrainMap.tsx`**: Live train positioning

### Database Schema (Key Tables)
- **Core**: `trains`, `stations`, `schedules` (basic railway entities)
- **AI/Decision**: `suggestions`, `overrides`, `audits` (recommendation tracking)
- **Infrastructure**: `blocks`, `block_reservations`, `routes`, `signals` (advanced IR features)
- **Operations**: `disruptions`, `messages`, `real_time_positions`
- **Safety**: `headway_rules`, `line_speed_limits`, `tsr`, `station_platforms`
- **Advanced**: Block overlap prevention via GiST exclusion constraints

### AI Decision Engine
Located in `routes/ai.js`, implements:
- **Priority system**: Express (3) > Local (2) > Freight (1)
- **Conflict detection**: Time window overlap analysis between trains
- **Suggestions**: HOLD/PROCEED recommendations with confidence scores
- **What-if analysis**: Apply hypothetical changes and recalculate impacts
- **Block reservations**: Prevent overlapping train paths with exclusion constraints
- **IR compliance**: Headway rules, speed limits, platform length validation

## Key Integration Points

### Frontend-Backend Communication
- Frontend uses Next.js API routes in `pages/api/proxy/` to communicate with backend
- Real-time updates via periodic fetching and custom events (`filters-applied`)
- Area/station filtering drives all dashboard panels dynamically
- Global state managed via `window.__areaStation__` for cross-component coordination

### Authentication Flow
- Login endpoint: `/api/auth/login` (username/password → JWT)
- Default admin user: `admin/admin123` (created by setupDB.js)
- JWT stored in localStorage, included in subsequent requests

### Data Flow Pattern
1. User selects area/station filters in main dashboard
2. `filters-applied` event triggers reload across all panels
3. Each panel fetches filtered data from respective proxy endpoints
4. AI suggestions generated based on current filtered train set
5. Manual overrides can be applied, triggering re-analysis

## Development Notes

### Environment Configuration
- Backend uses `.env` file with `DATABASE_URL`, `PORT`, `JWT_SECRET`
- Frontend proxy endpoints default to `http://localhost:5000` backend
- Override backend URL with `BACKEND_URL` environment variable

### State Management
- No external state library used; uses React hooks and localStorage
- Global filter state via `window.__areaStation__`
- Real-time updates through polling and custom events

### Database Evolution
The setupDB.js script is defensive and handles migrations:
- Adds columns with `IF NOT EXISTS`
- Creates indexes only if not present
- Handles constraint conflicts gracefully
- Supports both legacy and new advanced IR features

### Testing Strategy
- API endpoints tested with standalone Node.js scripts
- Database schema tested through setupDB.js defensive operations
- No formal test framework; relies on integration testing via scripts

This system is a **prototype for demonstration** - replace mock logic and seed data when integrating with production railway systems.