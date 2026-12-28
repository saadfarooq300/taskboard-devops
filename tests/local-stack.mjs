// Runs the app without Docker, for quick checks: node tests/local-stack.mjs
// It uses the real backend and frontend with an in-memory PostgreSQL (PGlite).
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createApp, SCHEMA } from '../app/backend/src/app.js';

const require = createRequire(new URL('../app/backend/package.json', import.meta.url));
const { default: express } = await import(pathToFileURL(require.resolve('express')));
const { PGlite } = await import(pathToFileURL(require.resolve('@electric-sql/pglite')));

const db = new PGlite();
for (const statement of SCHEMA) await db.query(statement);
const site = express();
// Same rule as nginx, so blocked styles or scripts show up here too.
site.use((_req, res, next) => {
  res.set('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'");
  next();
});
site.use(express.static(fileURLToPath(new URL('../app/frontend', import.meta.url))));
site.use(createApp(db, { jwtSecret: 'local-only' }));
const port = process.env.PORT ?? 8080;
site.listen(port, '127.0.0.1', () => console.log(`TaskBoard on http://localhost:${port}`));
