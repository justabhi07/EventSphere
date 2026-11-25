// Seeds demo users, events and registrations: `npm run seed`
// Demo logins (password for all: password123)
//   organizer@nhce.edu (organizer)   student@nhce.edu (student)
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('./db');
const { hashPassword } = require('./auth');

const dbFile = process.env.DB_FILE || path.join(__dirname, 'data', 'eventsphere.db');
if (dbFile !== ':memory:' && fs.existsSync(dbFile)) fs.rmSync(dbFile);
const db = openDatabase(dbFile);

const addUser = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
const pw = hashPassword('password123');
const organizer = Number(addUser.run('Naveen M', 'organizer@nhce.edu', pw, 'organizer').lastInsertRowid);
const organizer2 = Number(addUser.run('Tech Club NHCE', 'techclub@nhce.edu', pw, 'organizer').lastInsertRowid);
const students = [
  ['Demo Student', 'student@nhce.edu'], ['Ananya R', 'ananya@nhce.edu'], ['Rahul S', 'rahul@nhce.edu'],
  ['Priya K', 'priya@nhce.edu'], ['Karthik B', 'karthik@nhce.edu'], ['Sneha P', 'sneha@nhce.edu'],
].map(([n, e]) => Number(addUser.run(n, e, pw, 'student').lastInsertRowid));

const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
const addEvent = db.prepare('INSERT INTO events (title, description, category, venue, event_date, capacity, organizer_id) VALUES (?, ?, ?, ?, ?, ?, ?)');
const events = [
  ['HackNHCE 24-Hour Hackathon', 'Build a full-stack product in 24 hours. Teams of 2-4, mentors on site.', 'Technical', 'Main Auditorium', day(6), 120, organizer2],
  ['Intro to Docker & Kubernetes', 'Hands-on workshop: containers, images, deployments and services.', 'Workshop', 'Lab 4, CSE Block', day(3), 40, organizer],
  ['Inter-Department Cricket Cup', 'T10 knockout tournament between departments.', 'Sports', 'College Ground', day(10), 88, organizer],
  ['Sargam Cultural Night', 'Music, dance and drama performances by student clubs.', 'Cultural', 'Open Air Theatre', day(14), 300, organizer2],
  ['AI in Healthcare – Guest Seminar', 'Industry talk on applied ML for diagnosis and hospital operations.', 'Seminar', 'Seminar Hall 2', day(8), 150, organizer],
  ['Git & GitHub Bootcamp', 'Branching, pull requests and resolving merge conflicts.', 'Workshop', 'Lab 2, CSE Block', day(-5), 50, organizer],
  ['REST API Design Clinic', 'Designing clean REST endpoints, status codes and validation.', 'Technical', 'Lab 1, CSE Block', day(20), 6, organizer],
].map((e) => Number(addEvent.run(...e).lastInsertRowid));

const reg = db.prepare('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)');
const plan = { 0: [0, 1, 2, 3, 4, 5], 1: [0, 1, 2, 3], 2: [1, 4], 3: [0, 2, 3, 5], 4: [0, 1, 3], 5: [1, 2, 3, 4, 5], 6: [1, 2] };
for (const [ev, studs] of Object.entries(plan)) studs.forEach((s) => reg.run(students[s], events[ev]));

console.log(`Seeded ${2 + students.length} users, ${events.length} events into ${dbFile}`);
console.log('Login: organizer@nhce.edu / password123  or  student@nhce.edu / password123');
