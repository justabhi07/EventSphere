// Integration tests for the EventSphere REST API using Node's built-in test runner.
// Run with: npm test   (spins up the server on a random port with an in-memory database)
process.env.NODE_ENV = 'test';
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../backend/app');

let server, base;
const future = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

async function call(method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = res.status === 204 ? null : await res.json();
  return { status: res.status, data };
}

before(async () => {
  ({ server } = createApp({ dbFile: ':memory:' }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const state = {};

describe('Authentication', () => {
  test('registers an organizer and a student', async () => {
    const org = await call('POST', '/api/auth/register', { body: { name: 'Org', email: 'org@test.com', password: 'secret1', role: 'organizer' } });
    assert.equal(org.status, 201);
    assert.ok(org.data.token);
    assert.equal(org.data.user.role, 'organizer');
    state.org = org.data.token;

    const stu = await call('POST', '/api/auth/register', { body: { name: 'Stu', email: 'stu@test.com', password: 'secret1' } });
    assert.equal(stu.status, 201);
    assert.equal(stu.data.user.role, 'student');
    state.stu = stu.data.token;
  });

  test('rejects duplicate email with 409', async () => {
    const r = await call('POST', '/api/auth/register', { body: { name: 'X', email: 'ORG@test.com', password: 'secret1' } });
    assert.equal(r.status, 409);
  });

  test('rejects invalid registration input with 422', async () => {
    const r = await call('POST', '/api/auth/register', { body: { name: 'X', email: 'not-an-email', password: '1' } });
    assert.equal(r.status, 422);
  });

  test('logs in with correct credentials and rejects wrong password', async () => {
    assert.equal((await call('POST', '/api/auth/login', { body: { email: 'stu@test.com', password: 'secret1' } })).status, 200);
    assert.equal((await call('POST', '/api/auth/login', { body: { email: 'stu@test.com', password: 'wrong!!' } })).status, 401);
  });

  test('GET /api/auth/me requires a valid token', async () => {
    assert.equal((await call('GET', '/api/auth/me')).status, 401);
    assert.equal((await call('GET', '/api/auth/me', { token: 'bad.token.here' })).status, 401);
    const me = await call('GET', '/api/auth/me', { token: state.stu });
    assert.equal(me.data.email, 'stu@test.com');
    assert.equal(me.data.password_hash, undefined, 'password hash must never be returned');
  });
});

describe('Event CRUD', () => {
  const ev = { title: 'Test Hackathon', description: 'desc', category: 'Technical', venue: 'Lab 1', event_date: future(5), capacity: 2 };

  test('students cannot create events (403)', async () => {
    assert.equal((await call('POST', '/api/events', { body: ev, token: state.stu })).status, 403);
  });

  test('unauthenticated users cannot create events (401)', async () => {
    assert.equal((await call('POST', '/api/events', { body: ev })).status, 401);
  });

  test('validates event fields (422)', async () => {
    const r = await call('POST', '/api/events', { body: { ...ev, category: 'Party', capacity: 0 }, token: state.org });
    assert.equal(r.status, 422);
    assert.match(r.data.error, /category/);
    assert.match(r.data.error, /capacity/);
  });

  test('organizer creates an event (201)', async () => {
    const r = await call('POST', '/api/events', { body: ev, token: state.org });
    assert.equal(r.status, 201);
    assert.equal(r.data.title, 'Test Hackathon');
    assert.equal(r.data.registered_count, 0);
    state.eventId = r.data.id;
  });

  test('lists and filters events', async () => {
    assert.equal((await call('GET', '/api/events')).data.length, 1);
    assert.equal((await call('GET', '/api/events?search=hack')).data.length, 1);
    assert.equal((await call('GET', '/api/events?category=Sports')).data.length, 0);
  });

  test('updates an event (PUT)', async () => {
    const r = await call('PUT', `/api/events/${state.eventId}`, { body: { venue: 'Main Auditorium' }, token: state.org });
    assert.equal(r.status, 200);
    assert.equal(r.data.venue, 'Main Auditorium');
  });

  test('returns 404 for unknown event', async () => {
    assert.equal((await call('GET', '/api/events/9999')).status, 404);
  });
});

describe('Registrations', () => {
  test('student registers for an event and count increases', async () => {
    const r = await call('POST', `/api/events/${state.eventId}/register`, { token: state.stu });
    assert.equal(r.status, 201);
    assert.equal(r.data.registered_count, 1);
  });

  test('duplicate registration is rejected (409)', async () => {
    assert.equal((await call('POST', `/api/events/${state.eventId}/register`, { token: state.stu })).status, 409);
  });

  test('capacity is enforced', async () => {
    const extra = [];
    for (const n of [1, 2]) {
      const r = await call('POST', '/api/auth/register', { body: { name: `S${n}`, email: `s${n}@test.com`, password: 'secret1' } });
      extra.push(r.data.token);
    }
    assert.equal((await call('POST', `/api/events/${state.eventId}/register`, { token: extra[0] })).status, 201);
    const full = await call('POST', `/api/events/${state.eventId}/register`, { token: extra[1] });
    assert.equal(full.status, 409);
    assert.match(full.data.error, /full/i);
  });

  test('capacity cannot be reduced below current registrations', async () => {
    const r = await call('PUT', `/api/events/${state.eventId}`, { body: { capacity: 1 }, token: state.org });
    assert.equal(r.status, 422);
  });

  test('organizer can see attendees; student cannot', async () => {
    const r = await call('GET', `/api/events/${state.eventId}/attendees`, { token: state.org });
    assert.equal(r.status, 200);
    assert.equal(r.data.length, 2);
    assert.equal((await call('GET', `/api/events/${state.eventId}/attendees`, { token: state.stu })).status, 403);
  });

  test('student sees and cancels own registration', async () => {
    assert.equal((await call('GET', '/api/my/registrations', { token: state.stu })).data.length, 1);
    const r = await call('DELETE', `/api/events/${state.eventId}/register`, { token: state.stu });
    assert.equal(r.status, 200);
    assert.equal(r.data.registered_count, 1);
    assert.equal((await call('GET', '/api/my/registrations', { token: state.stu })).data.length, 0);
  });
});

describe('Dashboard and cleanup', () => {
  test('stats endpoint aggregates counts', async () => {
    const r = await call('GET', '/api/stats');
    assert.equal(r.data.totalEvents, 1);
    assert.equal(r.data.totalUsers, 4);
    assert.equal(r.data.totalRegistrations, 1);
    assert.deepEqual(r.data.byCategory, [{ category: 'Technical', count: 1 }]);
  });

  test('organizer deletes event; registrations cascade', async () => {
    assert.equal((await call('DELETE', `/api/events/${state.eventId}`, { token: state.org })).status, 204);
    assert.equal((await call('GET', '/api/stats')).data.totalRegistrations, 0);
  });

  test('unknown API route returns 404 JSON', async () => {
    const r = await call('GET', '/api/nope');
    assert.equal(r.status, 404);
    assert.ok(r.data.error);
  });
});
