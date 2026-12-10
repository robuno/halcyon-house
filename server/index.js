// Local server: static files + the same /api/action endpoint that Netlify runs,
// backed by an in-memory store. Use this for local / same-Wi-Fi play.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { handle, memoryStore } from './api.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const STATIC = { '/shared/': path.join(ROOT, 'shared'), '/': path.join(ROOT, 'public') };
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};
const store = memoryStore();

function api(req, res) {
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 16 * 1024) req.destroy(); });
  req.on('end', async () => {
    let msg;
    try { msg = JSON.parse(body); } catch { res.writeHead(400); return res.end(); }
    const out = await handle(store, msg);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(out));
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  if (p === '/api/action' && req.method === 'POST') return api(req, res);
  if (p === '/health') { res.writeHead(200); return res.end('ok'); }
  if (p === '/' || /^\/[A-Z]{5}$/i.test(p)) p = '/index.html'; // /ABCDE invite links
  const prefix = p.startsWith('/shared/') ? '/shared/' : '/';
  const base = STATIC[prefix];
  const file = path.normalize(path.join(base, p.slice(prefix.length)));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`\n  Halcyon House is running.\n`);
  console.log(`  This device:   http://localhost:${PORT}`);
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) if (a.family === 'IPv4' && !a.internal) console.log(`  Same Wi-Fi:    http://${a.address}:${PORT}`);
  }
  console.log(`\n  Different networks: deploy to Netlify (see README).\n`);
});
