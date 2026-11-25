// Application factory: wires the router, static file serving for the frontend,
// CORS, JSON parsing and centralised error handling into one HTTP request handler.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('./db');
const { buildRoutes } = require('./routes');
const { HttpError, sendJson, readJsonBody } = require('./router');

const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function serveStatic(req, res, pathname) {
  const safe = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(FRONTEND_DIR, safe === '/' ? 'index.html' : safe);
  if (!file.startsWith(FRONTEND_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(FRONTEND_DIR, 'index.html'); // SPA fallback
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function createApp({ dbFile } = {}) {
  const db = openDatabase(dbFile);
  const router = buildRoutes(db);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);

    const started = Date.now();
    try {
      const match = router.match(req.method, url.pathname);
      if (!match) throw new HttpError(404, `No route for ${req.method} ${url.pathname}`);

      const ctx = { req, res, params: match.params, query: url.searchParams, body: {}, user: null };
      if (['POST', 'PUT'].includes(req.method)) ctx.body = await readJsonBody(req);

      let result;
      for (const handler of match.handlers) result = await handler(ctx); // guards run first, last handler returns
      const status = (result && result.status) || 200;
      if (status === 204) { res.writeHead(204); res.end(); }
      else sendJson(res, status, result.data);
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error(err);
      sendJson(res, status, { error: status === 500 ? 'Internal server error' : err.message });
    } finally {
      if (process.env.NODE_ENV !== 'test') console.log(`${req.method} ${url.pathname} -> ${res.statusCode} (${Date.now() - started}ms)`);
    }
  });

  return { server, db };
}

module.exports = { createApp };
