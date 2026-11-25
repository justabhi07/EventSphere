// Thin API client: wraps fetch(), attaches the bearer token and normalises errors.
const API = (() => {
  const TOKEN_KEY = 'eventsphere_token';
  const USER_KEY = 'eventsphere_user';

  const session = {
    get token() { return localStorage.getItem(TOKEN_KEY); },
    get user() { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; } },
    save({ token, user }) { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)); },
    clear() { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); },
  };

  async function request(method, url, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (session.token) headers.Authorization = `Bearer ${session.token}`;
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && session.token) session.clear();
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  return {
    session,
    register: (b) => request('POST', '/api/auth/register', b),
    login: (b) => request('POST', '/api/auth/login', b),
    stats: () => request('GET', '/api/stats'),
    events: (q = {}) => request('GET', '/api/events?' + new URLSearchParams(q)),
    event: (id) => request('GET', `/api/events/${id}`),
    createEvent: (b) => request('POST', '/api/events', b),
    updateEvent: (id, b) => request('PUT', `/api/events/${id}`, b),
    deleteEvent: (id) => request('DELETE', `/api/events/${id}`),
    registerFor: (id) => request('POST', `/api/events/${id}/register`),
    cancel: (id) => request('DELETE', `/api/events/${id}/register`),
    attendees: (id) => request('GET', `/api/events/${id}/attendees`),
    myRegistrations: () => request('GET', '/api/my/registrations'),
  };
})();
