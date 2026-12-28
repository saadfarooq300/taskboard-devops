import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createApp, SCHEMA } from '../src/app.js';

let base, db, server;

const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};
const register = async (username) =>
  (await call('POST', '/api/register', { body: { username, password: 'test-pass-1' } })).body.token;

before(async () => {
  db = new PGlite();
  for (const statement of SCHEMA) await db.query(statement);
  server = createApp(db, { jwtSecret: 'unit-test' }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await db.close();
});

test('health and readiness', async () => {
  assert.equal((await call('GET', '/healthz')).status, 200);
  assert.equal((await call('GET', '/readyz')).status, 200);
});

test('register, duplicate, login and wrong password', async () => {
  const body = { username: 'alice', password: 'test-pass-1' };
  assert.equal((await call('POST', '/api/register', { body })).status, 201);
  assert.equal((await call('POST', '/api/register', { body })).status, 409);
  assert.equal((await call('POST', '/api/login', { body })).status, 200);
  assert.equal((await call('POST', '/api/login', { body: { ...body, password: 'wrong-pass' } })).status, 401);
  assert.equal((await call('POST', '/api/register', { body: { username: 'x', password: 'short' } })).status, 400);
});

test('tasks need a valid login', async () => {
  assert.equal((await call('GET', '/api/tasks')).status, 401);
  assert.equal((await call('GET', '/api/tasks', { token: 'fake' })).status, 401);
});

test('create, list, complete and delete a task', async () => {
  const token = await register('bob');
  const created = await call('POST', '/api/tasks', { token, body: { title: ' Buy milk ' } });
  assert.equal(created.status, 201);
  assert.equal(created.body.title, 'Buy milk');
  const path = `/api/tasks/${created.body.id}`;
  assert.equal((await call('PATCH', path, { token, body: { done: true } })).body.done, true);
  assert.equal((await call('GET', '/api/tasks', { token })).body.length, 1);
  assert.equal((await call('DELETE', path, { token })).status, 204);
  assert.deepEqual((await call('GET', '/api/tasks', { token })).body, []);
  assert.equal((await call('POST', '/api/tasks', { token, body: { title: '' } })).status, 400);
  assert.equal((await call('DELETE', '/api/tasks/abc', { token })).status, 404);
});

test("a user cannot see or change another user's task", async () => {
  const owner = await register('carol');
  const other = await register('dave');
  const { body: task } = await call('POST', '/api/tasks', { token: owner, body: { title: 'Private' } });
  assert.deepEqual((await call('GET', '/api/tasks', { token: other })).body, []);
  assert.equal((await call('PATCH', `/api/tasks/${task.id}`, { token: other, body: { done: true } })).status, 404);
  assert.equal((await call('DELETE', `/api/tasks/${task.id}`, { token: other })).status, 404);
});

test('metrics group requests by route', async () => {
  const text = await (await fetch(`${base}/metrics`)).text();
  assert.match(text, /http_request_duration_seconds_count\{method="DELETE",route="\/api\/tasks\/:id",status="204"\}/);
});
