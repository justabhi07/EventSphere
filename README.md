# EventSphere – Campus Event Management Portal

A full-stack web application for discovering, registering for and managing college events (hackathons, workshops, fests, sports and seminars).
Built for **Full Stack Technologies (22CSE71) – AAT-1** by **Naveen M (1NH23CS165)**, New Horizon College of Engineering.

![Dashboard](docs/screenshots/01-dashboard.png)

## Features

| Area | What it does |
|------|--------------|
| **Authentication** | Sign up / log in as a *student* or *organizer*. Passwords hashed with `scrypt`; stateless JWT-style (HS256) bearer tokens. |
| **Dashboard** | Live stats (events, upcoming, registrations, users), events-by-category chart, next-up list. |
| **Event browsing** | Search (title / venue / description), category filter, upcoming-only toggle, seat-capacity bar. |
| **Registrations** | Register / cancel with one click. Server enforces capacity, no duplicates, and no registration for past events. |
| **Organizer tools** | Create, edit and delete own events; view attendee list. Role- and ownership-based authorisation. |
| **Testing** | 21 automated API integration tests (`node:test`) on an in-memory database. |

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | HTML5, CSS3 (responsive, CSS variables), vanilla JavaScript SPA with hash routing, Fetch API |
| Backend | Node.js 22 `http` module, custom Express-style router with middleware guards, REST/JSON API |
| Database | SQLite via built-in `node:sqlite` (relational schema, foreign keys, cascading deletes, indexes) |
| Security | `crypto.scrypt` password hashing, HMAC-SHA256 signed tokens, parameterised SQL, output escaping (XSS) |
| Testing | Node.js built-in test runner (`node:test`) + `assert` |
| Version control | Git & GitHub |

> **Zero third-party dependencies** – the whole stack runs on Node.js 22.5+ alone, so `npm install` is not even required.

## Project Structure

```
EventSphere/
├── backend/
│   ├── server.js      # entry point (port 5000)
│   ├── app.js         # HTTP app: CORS, static files, routing, error handling
│   ├── router.js      # mini router (path params, JSON body parsing)
│   ├── routes.js      # REST API endpoints + validation + auth guards
│   ├── auth.js        # password hashing & token signing/verification
│   ├── db.js          # SQLite connection + schema
│   └── seed.js        # demo data
├── frontend/
│   ├── index.html     # SPA shell
│   ├── styles.css     # dark theme, responsive layout
│   ├── api.js         # fetch wrapper (token handling, errors)
│   └── app.js         # views: dashboard, events, my registrations, manage, login
├── testing/
│   └── api.test.js    # 21 integration tests
├── docs/screenshots/  # UI screenshots
└── package.json
```

## Getting Started

Requires **Node.js 22.5 or newer** (`node -v`).

```bash
git clone https://github.com/NaveenM-05/EventSphere.git
cd EventSphere
npm run seed     # create the database with demo data
npm start        # http://localhost:5000
npm test         # run the API test suite
```

Demo accounts (password `password123`):

| Role | Email |
|------|-------|
| Organizer | `organizer@nhce.edu` |
| Student | `student@nhce.edu` |

## REST API

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | – | Create account, returns token |
| POST | `/api/auth/login` | – | Log in, returns token |
| GET | `/api/auth/me` | User | Current user |
| GET | `/api/events?search=&category=&upcoming=true` | – | List / filter events |
| GET | `/api/events/:id` | – | Event details |
| POST | `/api/events` | Organizer | Create event |
| PUT | `/api/events/:id` | Owner | Update event |
| DELETE | `/api/events/:id` | Owner | Delete event (cascades registrations) |
| POST | `/api/events/:id/register` | User | Register for event |
| DELETE | `/api/events/:id/register` | User | Cancel registration |
| GET | `/api/events/:id/attendees` | Owner | Attendee list |
| GET | `/api/my/registrations` | User | My registered events |
| GET | `/api/stats` | – | Dashboard statistics |

Errors are returned as `{ "error": "message" }` with proper status codes (400, 401, 403, 404, 409, 413, 422).

## Database Schema

```
users(id PK, name, email UNIQUE, password_hash, role CHECK(student|organizer), created_at)
events(id PK, title, description, category CHECK(...), venue, event_date, capacity CHECK(>0), organizer_id FK→users)
registrations(id PK, user_id FK→users, event_id FK→events, registered_at, UNIQUE(user_id, event_id))
```

## Screenshots

| Events (student) | Manage events (organizer) |
|---|---|
| ![Events](docs/screenshots/03-events-student.png) | ![Manage](docs/screenshots/06-manage.png) |
| **Create event** | **Attendees** |
| ![Create](docs/screenshots/07-create-event.png) | ![Attendees](docs/screenshots/08-attendees.png) |

## Author

**Naveen M** – USN 1NH23CS165 – Dept. of CSE, New Horizon College of Engineering
