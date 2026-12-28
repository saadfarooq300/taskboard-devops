import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import client from 'prom-client';

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    done BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
];

// db only needs a query(sql, params) method that returns { rows }.
export function createApp(db, { jwtSecret }) {
  const app = express();
  app.disable('x-powered-by');

  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry });
  const duration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP response time in seconds',
    labelNames: ['method', 'route', 'status'],
    registers: [registry],
  });

  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'database unavailable' });
    }
  });
  app.get('/metrics', async (_req, res) => {
    res.type(registry.contentType).send(await registry.metrics());
  });

  app.use((req, res, next) => {
    const stop = duration.startTimer({ method: req.method });
    // Label by route pattern, not URL, so /tasks/1 and /tasks/2 are one series.
    res.on('finish', () => stop({ route: req.route?.path ?? 'unmatched', status: res.statusCode }));
    next();
  });
  app.use(express.json({ limit: '10kb' }));

  const tokenFor = (user) =>
    jwt.sign({ username: user.username }, jwtSecret, { subject: String(user.id), expiresIn: '2h' });

  const readCredentials = (req) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') return null;
    const name = username.trim();
    // bcrypt only uses the first 72 bytes of a password.
    if (name.length < 3 || name.length > 50 || password.length < 8 || Buffer.byteLength(password) > 72) return null;
    return { username: name, password };
  };

  const requireLogin = (req, res, next) => {
    const token = req.get('authorization')?.replace(/^Bearer /, '');
    try {
      req.userId = Number(jwt.verify(token ?? '', jwtSecret, { algorithms: ['HS256'] }).sub);
    } catch {
      return res.status(401).json({ error: 'Please log in' });
    }
    next();
  };

  const requireId = (req, res, next) => {
    if (!/^\d{1,9}$/.test(req.params.id)) return res.status(404).json({ error: 'Task not found' });
    next();
  };

  app.post('/api/register', async (req, res) => {
    const input = readCredentials(req);
    if (!input) return res.status(400).json({ error: 'Username needs 3-50 characters and password 8-72' });
    const { rows } = await db.query(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id, username',
      [input.username, await bcrypt.hash(input.password, 10)],
    );
    if (!rows.length) return res.status(409).json({ error: 'Username is already taken' });
    res.status(201).json({ token: tokenFor(rows[0]), username: rows[0].username });
  });

  app.post('/api/login', async (req, res) => {
    const input = readCredentials(req);
    const { rows } = input
      ? await db.query('SELECT * FROM users WHERE username = $1', [input.username])
      : { rows: [] };
    if (!rows.length || !(await bcrypt.compare(input.password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Wrong username or password' });
    }
    res.json({ token: tokenFor(rows[0]), username: rows[0].username });
  });

  app.get('/api/tasks', requireLogin, async (req, res) => {
    const { rows } = await db.query('SELECT id, title, done FROM tasks WHERE user_id = $1 ORDER BY id', [req.userId]);
    res.json(rows);
  });

  app.post('/api/tasks', requireLogin, async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 200) return res.status(400).json({ error: 'Title needs 1-200 characters' });
    const { rows } = await db.query(
      'INSERT INTO tasks (user_id, title) VALUES ($1, $2) RETURNING id, title, done',
      [req.userId, title],
    );
    res.status(201).json(rows[0]);
  });

  app.patch('/api/tasks/:id', requireLogin, requireId, async (req, res) => {
    if (typeof req.body?.done !== 'boolean') return res.status(400).json({ error: 'done must be true or false' });
    const { rows } = await db.query(
      'UPDATE tasks SET done = $1 WHERE id = $2 AND user_id = $3 RETURNING id, title, done',
      [req.body.done, req.params.id, req.userId],
    );
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    res.json(rows[0]);
  });

  app.delete('/api/tasks/:id', requireLogin, requireId, async (req, res) => {
    const { rows } = await db.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id', [
      req.params.id,
      req.userId,
    ]);
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    res.status(204).end();
  });

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, _req, res, _next) => {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Server error' : 'Bad request' });
  });

  return app;
}
