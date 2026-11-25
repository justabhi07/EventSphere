// EventSphere single-page application: hash-based routing and view rendering.
const $view = document.getElementById('view');
const CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Workshop', 'Seminar'];
let myEventIds = new Set();

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const isPast = (d) => d < new Date().toISOString().slice(0, 10);

function toast(msg, type = 'ok') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = `show ${type}`;
  clearTimeout(t._timer); t._timer = setTimeout(() => (t.className = ''), 2800);
}

function renderUserbox() {
  const user = API.session.user;
  document.body.classList.toggle('logged-in', !!user);
  document.body.classList.toggle('is-organizer', user?.role === 'organizer');
  document.getElementById('userbox').innerHTML = user
    ? `<span class="who">${esc(user.name)} <small class="role ${user.role}">${user.role}</small></span>
       <button class="btn ghost" id="logout">Log out</button>`
    : `<a class="btn" href="#/login">Log in</a>`;
  document.getElementById('logout')?.addEventListener('click', () => { API.session.clear(); myEventIds.clear(); toast('Logged out'); location.hash = '#/'; renderUserbox(); });
}

async function refreshMyRegistrations() {
  myEventIds = new Set();
  if (!API.session.user) return;
  try { (await API.myRegistrations()).forEach((e) => myEventIds.add(e.id)); } catch { /* token expired */ renderUserbox(); }
}

function eventCard(e, { manage = false } = {}) {
  const full = e.registered_count >= e.capacity;
  const pct = Math.min(100, Math.round((e.registered_count / e.capacity) * 100));
  const mine = myEventIds.has(e.id);
  let action = '';
  if (manage) {
    action = `<button class="btn ghost" data-act="attendees" data-id="${e.id}">Attendees</button>
              <button class="btn ghost" data-act="edit" data-id="${e.id}">Edit</button>
              <button class="btn danger" data-act="delete" data-id="${e.id}">Delete</button>`;
  } else if (isPast(e.event_date)) action = `<span class="pill muted">Completed</span>`;
  else if (mine) action = `<button class="btn ghost" data-act="cancel" data-id="${e.id}">Cancel registration</button>`;
  else if (full) action = `<span class="pill warn">Full</span>`;
  else action = `<button class="btn" data-act="register" data-id="${e.id}">Register</button>`;

  return `<article class="card event ${isPast(e.event_date) ? 'past' : ''}">
    <div class="card-head"><span class="cat cat-${e.category.toLowerCase()}">${e.category}</span>${mine ? '<span class="pill ok">Registered</span>' : ''}</div>
    <h3>${esc(e.title)}</h3>
    <p class="desc">${esc(e.description)}</p>
    <ul class="meta"><li>📅 ${fmtDate(e.event_date)}</li><li>📍 ${esc(e.venue)}</li><li>👤 ${esc(e.organizer_name)}</li></ul>
    <div class="cap"><div class="bar"><span style="width:${pct}%"></span></div><small>${e.registered_count} / ${e.capacity} seats</small></div>
    <div class="actions">${action}</div>
  </article>`;
}

// ---------- views ----------
const views = {
  async dashboard() {
    const [s, upcoming] = await Promise.all([API.stats(), API.events({ upcoming: 'true' })]);
    const max = Math.max(1, ...s.byCategory.map((c) => c.count));
    $view.innerHTML = `
      <section class="hero"><h1>Campus events, in one place.</h1>
        <p>Discover, register and manage college events — hackathons, workshops, fests and more.</p></section>
      <section class="stats">
        <div class="stat"><b>${s.totalEvents}</b><span>Total events</span></div>
        <div class="stat"><b>${s.upcomingEvents}</b><span>Upcoming</span></div>
        <div class="stat"><b>${s.totalRegistrations}</b><span>Registrations</span></div>
        <div class="stat"><b>${s.totalUsers}</b><span>Users</span></div>
      </section>
      <section class="grid2">
        <div class="card"><h2>Events by category</h2>
          ${s.byCategory.map((c) => `<div class="hbar"><span class="lbl">${c.category}</span>
             <div class="track"><span class="cat-${c.category.toLowerCase()}" style="width:${(c.count / max) * 100}%"></span></div><b>${c.count}</b></div>`).join('')}
        </div>
        <div class="card"><h2>Next up</h2>
          <ul class="upnext">${upcoming.slice(0, 4).map((e) => `<li><span class="date">${fmtDate(e.event_date)}</span><span>${esc(e.title)}</span><small>${e.registered_count}/${e.capacity}</small></li>`).join('') || '<li>No upcoming events</li>'}</ul>
          <a class="btn" href="#/events">Browse all events →</a>
        </div>
      </section>`;
  },

  async events() {
    $view.innerHTML = `
      <div class="toolbar"><h1>Events</h1>
        <input id="search" type="search" placeholder="Search title, venue, description…" />
        <select id="category"><option value="">All categories</option>${CATEGORIES.map((c) => `<option>${c}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" id="upcoming" checked /> Upcoming only</label>
      </div>
      <div id="list" class="cards"></div>`;
    const load = async () => {
      const q = { search: document.getElementById('search').value, category: document.getElementById('category').value };
      if (document.getElementById('upcoming').checked) q.upcoming = 'true';
      const list = await API.events(q);
      document.getElementById('list').innerHTML = list.map((e) => eventCard(e)).join('') || '<p class="empty">No events match your filters.</p>';
    };
    let t; document.getElementById('search').addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 250); });
    document.getElementById('category').addEventListener('change', load);
    document.getElementById('upcoming').addEventListener('change', load);
    await load();
  },

  async my() {
    if (!API.session.user) return (location.hash = '#/login');
    const list = await API.myRegistrations();
    $view.innerHTML = `<h1>My Registrations</h1><div class="cards">${list.map((e) => eventCard(e)).join('') || '<p class="empty">You have not registered for any events yet. <a href="#/events">Browse events</a>.</p>'}</div>`;
  },

  async manage() {
    const user = API.session.user;
    if (user?.role !== 'organizer') return (location.hash = '#/login');
    const list = (await API.events()).filter((e) => e.organizer_id === user.id);
    $view.innerHTML = `<div class="toolbar"><h1>Manage Events</h1><button class="btn" data-act="new">+ New event</button></div>
      <div class="cards">${list.map((e) => eventCard(e, { manage: true })).join('') || '<p class="empty">You have not created any events yet.</p>'}</div>`;
  },

  async login() {
    $view.innerHTML = `<div class="auth card">
      <div class="tabs"><button class="tab active" data-tab="login">Log in</button><button class="tab" data-tab="register">Sign up</button></div>
      <form id="auth-form">
        <label class="reg-only">Full name<input name="name" /></label>
        <label>Email<input name="email" type="email" required value="student@nhce.edu" /></label>
        <label>Password<input name="password" type="password" required minlength="6" value="password123" /></label>
        <label class="reg-only">I am a<select name="role"><option value="student">Student</option><option value="organizer">Organizer</option></select></label>
        <button class="btn block" type="submit">Log in</button>
        <p class="hint">Demo: <code>student@nhce.edu</code> or <code>organizer@nhce.edu</code> / <code>password123</code></p>
      </form></div>`;
    let mode = 'login';
    const form = document.getElementById('auth-form');
    $view.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
      mode = b.dataset.tab;
      $view.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
      form.classList.toggle('registering', mode === 'register');
      form.querySelector('[type=submit]').textContent = mode === 'login' ? 'Log in' : 'Create account';
    }));
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      try {
        const res = mode === 'login' ? await API.login(data) : await API.register(data);
        API.session.save(res);
        renderUserbox(); await refreshMyRegistrations();
        toast(`Welcome, ${res.user.name}!`);
        location.hash = res.user.role === 'organizer' ? '#/manage' : '#/events';
      } catch (e) { toast(e.message, 'err'); }
    });
  },
};

// ---------- event form modal ----------
function openEventForm(e = {}) {
  const modal = document.getElementById('modal');
  document.getElementById('modal-body').innerHTML = `
    <h2>${e.id ? 'Edit event' : 'Create event'}</h2>
    <form id="event-form" class="form-grid">
      <label class="full">Title<input name="title" required minlength="3" value="${esc(e.title)}" /></label>
      <label class="full">Description<textarea name="description" rows="3">${esc(e.description)}</textarea></label>
      <label>Category<select name="category">${CATEGORIES.map((c) => `<option ${c === e.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>Date<input name="event_date" type="date" required value="${esc(e.event_date)}" /></label>
      <label>Venue<input name="venue" required value="${esc(e.venue)}" /></label>
      <label>Capacity<input name="capacity" type="number" min="1" required value="${e.capacity ?? 50}" /></label>
      <div class="full actions"><button type="button" class="btn ghost" id="close-modal">Cancel</button><button class="btn" type="submit">${e.id ? 'Save changes' : 'Create event'}</button></div>
    </form>`;
  modal.showModal();
  document.getElementById('close-modal').onclick = () => modal.close();
  document.getElementById('event-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const body = Object.fromEntries(new FormData(ev.target));
    body.capacity = Number(body.capacity);
    try {
      e.id ? await API.updateEvent(e.id, body) : await API.createEvent(body);
      modal.close(); toast(e.id ? 'Event updated' : 'Event created'); route();
    } catch (err) { toast(err.message, 'err'); }
  };
}

async function showAttendees(id) {
  const [e, list] = await Promise.all([API.event(id), API.attendees(id)]);
  document.getElementById('modal-body').innerHTML = `<h2>Attendees – ${esc(e.title)}</h2>
    <table class="table"><thead><tr><th>#</th><th>Name</th><th>Email</th><th>Registered</th></tr></thead>
    <tbody>${list.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.name)}</td><td>${esc(a.email)}</td><td>${esc(a.registered_at.slice(0, 16))}</td></tr>`).join('') || '<tr><td colspan="4">No registrations yet</td></tr>'}</tbody></table>
    <div class="actions"><button class="btn" onclick="document.getElementById('modal').close()">Close</button></div>`;
  document.getElementById('modal').showModal();
}

// ---------- global click actions ----------
document.addEventListener('click', async (ev) => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  try {
    switch (btn.dataset.act) {
      case 'register':
        if (!API.session.user) { toast('Please log in to register', 'err'); return (location.hash = '#/login'); }
        await API.registerFor(id); myEventIds.add(id); toast('Registered successfully 🎉'); break;
      case 'cancel': await API.cancel(id); myEventIds.delete(id); toast('Registration cancelled'); break;
      case 'new': return openEventForm();
      case 'edit': return openEventForm(await API.event(id));
      case 'attendees': return showAttendees(id);
      case 'delete':
        if (!confirm('Delete this event and all its registrations?')) return;
        await API.deleteEvent(id); toast('Event deleted'); break;
    }
    route();
  } catch (e) { toast(e.message, 'err'); }
});

// ---------- router ----------
async function route() {
  const name = (location.hash.replace('#/', '') || 'dashboard').split('?')[0];
  const view = views[name] || views.dashboard;
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === name || (!views[name] && a.dataset.route === 'dashboard')));
  try { await view(); } catch (e) { $view.innerHTML = `<p class="empty">Something went wrong: ${esc(e.message)}</p>`; }
}

window.addEventListener('hashchange', route);
(async () => { renderUserbox(); await refreshMyRegistrations(); route(); })();
