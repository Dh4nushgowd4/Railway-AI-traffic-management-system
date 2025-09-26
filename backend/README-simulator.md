# Simulator (backend)

This folder adds a lightweight simulation & reservation engine for blocks, signals and platforms.

Files added
- `src/simulator.js` - Simulator implementation (file DB fallback, reservations, compute windows, signalling)
- `src/simulator-pgdb.js` - Optional Postgres adapter; implements the same methods used by Simulator
- `src/simulator-schema.sql` - SQL schema and sample seed data for the simulator tables
- `src/routes/simulator.js` - Router factory: mount with a simulator instance

Mount point
- The simulator API is mounted at `/api/sim`.

Endpoints
- GET /api/sim/network -- network snapshot
- POST /api/sim/block -- upsert a block
- POST /api/sim/signal -- upsert a signal
- POST /api/sim/platform -- upsert a platform
- POST /api/sim/insert-train -- insert a train (reservations)
- POST /api/sim/recompute-signals -- recompute signal aspects
- GET /api/sim/block/:id -- block status

Quick start (local)
1. Ensure Postgres is running and your `.env` contains DATABASE_URL or the `PG*` vars used in `src/db.js`.
2. Load the simulator schema and seed data using psql:

```powershell
psql -d your_db_name -f backend/src/simulator-schema.sql
```

3. Start the backend (from repo root):

```powershell
cd "railway dss/railway-dss-official/backend"
node src/index.js
```

4. Example curl commands:

```powershell
# network snapshot
curl http://localhost:5000/api/sim/network

# upsert a block
curl -X POST http://localhost:5000/api/sim/block -H "Content-Type: application/json" -d "{\"id\":\"B3\",\"length_m\":300,\"type\":\"line\",\"next_blocks\":[] }"

# insert a train (attempt to reserve)
curl -X POST http://localhost:5000/api/sim/insert-train -H "Content-Type: application/json" -d "{\"id\":\"T100\",\"route\":[\"B1\",\"B2\"],\"arrival\":\"2025-09-25T12:00:00Z\",\"departure\":\"2025-09-25T12:04:00Z\",\"length_m\":200,\"assignedPlatform\":\"P1\"}"
```

Notes
- The Postgres adapter stores full object JSON in `data` columns and keeps simplified columns for queries. It's intentionally minimal; for production workloads adapt indexing and normalization as needed.
- If you don't have Postgres, the simulator falls back to a file-backed DB (`backend/data/simdb.json`).

If you'd like, I can:
- Add automated tests for the simulator flows
- Move seed SQL execution into an npm script
- Add authentication to the simulator endpoints

