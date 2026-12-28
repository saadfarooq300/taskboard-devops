import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { createApp, SCHEMA } from './app.js';

const { JWT_SECRET, PORT = 3000 } = process.env;
if (!JWT_SECRET) throw new Error('JWT_SECRET is required');

// Connection details come from PGHOST, PGUSER, PGPASSWORD and PGDATABASE.
const pool = new pg.Pool();
pool.on('error', (err) => console.error('Idle database connection failed:', err.message));

for (let attempt = 1; ; attempt++) {
  try {
    for (const statement of SCHEMA) await pool.query(statement);
    break;
  } catch (err) {
    if (attempt === 30) throw err;
    console.log(`Database not ready (attempt ${attempt}): ${err.message}`);
    await sleep(2000);
  }
}

const server = createApp(pool, { jwtSecret: JWT_SECRET }).listen(PORT, () => console.log(`API on port ${PORT}`));

process.on('SIGTERM', () => server.close(() => pool.end()));
