// REST API routes for EventSphere.
// Auth:          POST /api/auth/register, POST /api/auth/login, GET /api/auth/me
// Events (CRUD): GET/POST /api/events, GET/PUT/DELETE /api/events/:id
// Registration:  POST/DELETE /api/events/:id/register, GET /api/events/:id/attendees, GET /api/my/registrations
// Dashboard:     GET /api/stats
const { Router, HttpError } = require('./router');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./auth');

const CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Workshop', 'Seminar'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function buildRoutes(db) {
  const router = new Router();

  // ---------- guards (middleware) ----------
  const requireAuth = (ctx) => {
    const header = ctx.req.headers.authorization || '';
    const payload = verifyToken(header.startsWith('Bearer ') ? header.slice(7) : null);
    if (!payload) throw new HttpError(401, 'Authentication required');
    const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(payload.sub);
    if (!user) throw new HttpError(401, 'User no longer exists');
    ctx.user = user;
  };
  const requireOrganizer = (ctx) => {
    if (ctx.user.role !== 'organizer') throw new HttpError(403, 'Only organizers can perform this action');
  };

  // ---------- validation ----------
  function validateEvent(b, partial = false) {
    const errors = [];
    const need = (f) => !partial || b[f] !== undefined;
    if (need('title') && (!b.title || String(b.title).trim().length < 3)) errors.push('title must be at least 3 characters');
    if (need('category') && !CATEGORIES.includes(b.category)) errors.push(`category must be one of ${CATEGORIES.join(', ')}`);
    if (need('venue') && !String(b.venue || '').trim()) errors.push('venue is required');
    if (need('event_date') && Number.isNaN(Date.parse(b.event_date))) errors.push('event_date must be a valid date (YYYY-MM-DD)');
    if (need('capacity') && !(Number.isInteger(Number(b.capacity)) && Number(b.capacity) > 0)) errors.push('capacity must be a positive integer');
    if (errors.length) throw new HttpError(422, errors.join('; '));
  }

  const EVENT_SELECT = `
    SELECT e.*, u.name AS organizer_name,
           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
    FROM events e JOIN users u ON u.id = e.organizer_id`;

  const getEvent = (id) => {
    const ev = db.prepare(`${EVENT_SELECT} WHERE e.id = ?`).get(id);
    if (!ev) throw new HttpError(404, 'Event not found');
    return ev;
  };

  // ---------- auth ----------
  router.post('/api/auth/register', ({ body }) => {
    const { name, email, password, role = 'student' } = body;
    if (!name || !EMAIL_RE.test(email || '') || !password || password.length < 6)
      throw new HttpError(422, 'name, a valid email and a password of at least 6 characters are required');
    if (!['student', 'organizer'].includes(role)) throw new HttpError(422, 'role must be student or organizer');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.toLowerCase()))
      throw new HttpError(409, 'Email is already registered');

    const info = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name.trim(), email.toLowerCase(), hashPassword(password), role);
    const user = { id: Number(info.lastInsertRowid), name: name.trim(), email: email.toLowerCase(), role };
    return { status: 201, data: { token: signToken({ sub: user.id, role }), user } };
  });

  router.post('/api/auth/login', ({ body }) => {
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(String(body.email || '').toLowerCase());
    if (!row || !verifyPassword(String(body.password || ''), row.password_hash))
      throw new HttpError(401, 'Invalid email or password');
    const user = { id: row.id, name: row.name, email: row.email, role: row.role };
    return { data: { token: signToken({ sub: row.id, role: row.role }), user } };
  });

  router.get('/api/auth/me', requireAuth, (ctx) => ({ data: ctx.user }));

  // ---------- events ----------
  router.get('/api/events', ({ query }) => {
    const where = [];
    const args = [];
    if (query.get('search')) { where.push('(e.title LIKE ? OR e.description LIKE ? OR e.venue LIKE ?)'); const s = `%${query.get('search')}%`; args.push(s, s, s); }
    if (query.get('category')) { where.push('e.category = ?'); args.push(query.get('category')); }
    if (query.get('upcoming') === 'true') { where.push("e.event_date >= date('now')"); }
    const sql = `${EVENT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.event_date ASC`;
    return { data: db.prepare(sql).all(...args) };
  });

  router.get('/api/events/:id', ({ params }) => ({ data: getEvent(params.id) }));

  router.post('/api/events', requireAuth, requireOrganizer, ({ body, user }) => {
    validateEvent(body);
    const info = db.prepare(`INSERT INTO events (title, description, category, venue, event_date, capacity, organizer_id)
                             VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(body.title.trim(), String(body.description || '').trim(), body.category, body.venue.trim(), body.event_date, Number(body.capacity), user.id);
    return { status: 201, data: getEvent(info.lastInsertRowid) };
  });

  router.put('/api/events/:id', requireAuth, requireOrganizer, ({ params, body, user }) => {
    const ev = getEvent(params.id);
    if (ev.organizer_id !== user.id) throw new HttpError(403, 'You can only edit events you created');
    validateEvent(body, true);
    const merged = { ...ev, ...body };
    if (Number(merged.capacity) < ev.registered_count)
      throw new HttpError(422, `capacity cannot be lower than current registrations (${ev.registered_count})`);
    db.prepare(`UPDATE events SET title = ?, description = ?, category = ?, venue = ?, event_date = ?, capacity = ? WHERE id = ?`)
      .run(merged.title, merged.description, merged.category, merged.venue, merged.event_date, Number(merged.capacity), ev.id);
    return { data: getEvent(ev.id) };
  });

  router.delete('/api/events/:id', requireAuth, requireOrganizer, ({ params, user }) => {
    const ev = getEvent(params.id);
    if (ev.organizer_id !== user.id) throw new HttpError(403, 'You can only delete events you created');
    db.prepare('DELETE FROM events WHERE id = ?').run(ev.id);
    return { status: 204 };
  });

  // ---------- registrations ----------
  router.post('/api/events/:id/register', requireAuth, ({ params, user }) => {
    const ev = getEvent(params.id);
    if (Date.parse(ev.event_date) < Date.parse(new Date().toISOString().slice(0, 10)))
      throw new HttpError(422, 'Registration is closed for past events');
    if (ev.registered_count >= ev.capacity) throw new HttpError(409, 'Event is full');
    if (db.prepare('SELECT 1 FROM registrations WHERE user_id = ? AND event_id = ?').get(user.id, ev.id))
      throw new HttpError(409, 'You are already registered for this event');
    db.prepare('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)').run(user.id, ev.id);
    return { status: 201, data: getEvent(ev.id) };
  });

  router.delete('/api/events/:id/register', requireAuth, ({ params, user }) => {
    const info = db.prepare('DELETE FROM registrations WHERE user_id = ? AND event_id = ?').run(user.id, params.id);
    if (info.changes === 0) throw new HttpError(404, 'You are not registered for this event');
    return { data: getEvent(params.id) };
  });

  router.get('/api/events/:id/attendees', requireAuth, requireOrganizer, ({ params, user }) => {
    const ev = getEvent(params.id);
    if (ev.organizer_id !== user.id) throw new HttpError(403, 'You can only view attendees of your own events');
    const rows = db.prepare(`SELECT u.id, u.name, u.email, r.registered_at FROM registrations r
                             JOIN users u ON u.id = r.user_id WHERE r.event_id = ? ORDER BY r.registered_at`).all(ev.id);
    return { data: rows };
  });

  router.get('/api/my/registrations', requireAuth, ({ user }) => ({
    data: db.prepare(`${EVENT_SELECT} JOIN registrations r ON r.event_id = e.id WHERE r.user_id = ? ORDER BY e.event_date`).all(user.id),
  }));

  // ---------- dashboard stats ----------
  router.get('/api/stats', () => {
    const one = (sql) => db.prepare(sql).get().c;
    return {
      data: {
        totalEvents: one('SELECT COUNT(*) AS c FROM events'),
        upcomingEvents: one("SELECT COUNT(*) AS c FROM events WHERE event_date >= date('now')"),
        totalRegistrations: one('SELECT COUNT(*) AS c FROM registrations'),
        totalUsers: one('SELECT COUNT(*) AS c FROM users'),
        byCategory: db.prepare('SELECT category, COUNT(*) AS count FROM events GROUP BY category ORDER BY count DESC').all(),
      },
    };
  });

  router.get('/api/health', () => ({ data: { status: 'ok', time: new Date().toISOString() } }));

  return router;
}

module.exports = { buildRoutes, CATEGORIES };
