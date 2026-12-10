// HTTP static server + WebSocket game server.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room, GameError } from './game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const STATIC = { '/shared/': path.join(ROOT, 'shared'), '/': path.join(ROOT, 'public') };
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

// ---------- static files ----------
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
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

// ---------- rooms ----------
const rooms = new Map();             // code -> Room
const sockets = new Map();           // ws -> {code, pid}
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I/O for readability
function newCode() {
  let c;
  do { c = Array.from({ length: 5 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join(''); } while (rooms.has(c));
  return c;
}

function socketsOf(room) {
  const out = [];
  for (const [ws, s] of sockets) if (s.code === room.code) out.push([ws, s.pid]);
  return out;
}
const sendWs = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };

function broadcast(room) {
  for (const [ws, pid] of socketsOf(room)) sendWs(ws, { type: 'state', state: room.viewFor(pid) });
  for (const { to, msg } of room.outbox) {
    for (const [ws, pid] of socketsOf(room)) if (pid === to) sendWs(ws, msg);
    if (msg.type === 'kicked') for (const [ws, s] of sockets) if (s.pid === to) sockets.delete(ws);
  }
  room.outbox = [];
}

function setConnected(room, pid) {
  const p = room.player(pid);
  if (p) p.connected = socketsOf(room).some(([, id]) => id === pid);
}

function attach(ws, room, player) {
  sockets.set(ws, { code: room.code, pid: player.id });
  player.connected = true;
  sendWs(ws, { type: 'joined', code: room.code, token: player.token, playerId: player.id });
}

function handle(ws, msg) {
  const ses = sockets.get(ws);
  const room = ses ? rooms.get(ses.code) : null;
  const pid = ses?.pid;

  switch (msg.type) {
    case 'create': {
      const r = new Room(newCode());
      rooms.set(r.code, r);
      const p = r.addPlayer(msg.name);
      attach(ws, r, p);
      return broadcast(r);
    }
    case 'join': {
      const code = String(msg.code || '').toUpperCase().trim();
      const r = rooms.get(code);
      if (!r) throw new GameError('Room not found — check the code');
      const p = r.addPlayer(msg.name);
      attach(ws, r, p);
      return broadcast(r);
    }
    case 'resume': {
      const r = rooms.get(String(msg.code || '').toUpperCase());
      const p = r && r.players.find(x => x.token === msg.token);
      if (!p) return sendWs(ws, { type: 'resumeFailed' });
      for (const [other, s] of sockets) if (s.pid === p.id && other !== ws) { sockets.delete(other); try { other.close(); } catch {} }
      attach(ws, r, p);
      r.addLog(`${p.name} reconnected`, 'system', { k: 'reconnected', a: { p: p.name } });
      return broadcast(r);
    }
  }

  if (!room) throw new GameError('You are not in a room');
  room.touch();
  switch (msg.type) {
    case 'pickSuspect': room.pickSuspect(pid, msg.suspect); break;
    case 'settings': room.updateSettings(pid, msg.settings || {}); break;
    case 'kick': room.kick(pid, msg.playerId); break;
    case 'start': room.start(pid); break;
    case 'toLobby': room.toLobby(pid); break;
    case 'roll': room.roll(pid); break;
    case 'move': room.move(pid, msg.target); break;
    case 'passage': room.passage(pid); break;
    case 'stay': room.stay(pid); break;
    case 'suggest': room.suggest(pid, msg.suspect, msg.weapon); break;
    case 'showCard': room.showCard(pid, msg.card); break;
    case 'accuse': room.accuse(pid, msg.suspect, msg.weapon, msg.room); break;
    case 'endTurn': room.endTurn(pid); break;
    case 'hostSkip': room.hostSkip(pid); break;
    case 'hostAutoShow': room.hostAutoShow(pid); break;
    case 'chat': {
      const text = String(msg.text || '').trim().slice(0, 200);
      if (text) room.addLog(`${room.pname(pid)}: ${text}`, 'chat');
      break;
    }
    case 'leave': {
      room.removePlayer(pid);
      sockets.delete(ws);
      if (room.players.length === 0) rooms.delete(room.code);
      sendWs(ws, { type: 'left' });
      break;
    }
    case 'ping': return sendWs(ws, { type: 'pong' });
    default: throw new GameError('Unknown action');
  }
  broadcast(room);
}

// ---------- websocket ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    try { handle(ws, msg); }
    catch (e) {
      if (e instanceof GameError) sendWs(ws, { type: 'error', message: e.message });
      else { console.error(e); sendWs(ws, { type: 'error', message: 'Server error' }); }
    }
  });
  ws.on('close', () => {
    const s = sockets.get(ws);
    sockets.delete(ws);
    if (!s) return;
    const room = rooms.get(s.code);
    if (!room) return;
    setConnected(room, s.pid);
    broadcast(room);
  });
});

// keepalive + timers + cleanup
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 25000);

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    try { if (room.tick(now)) broadcast(room); } catch (e) { console.error(e); }
    const anyone = room.players.some(p => p.connected);
    if (!anyone && now - room.lastActivity > 6 * 3600 * 1000) rooms.delete(room.code);
  }
}, 1000);

server.listen(PORT, () => {
  console.log(`\n  Halcyon House is running.\n`);
  console.log(`  This device:   http://localhost:${PORT}`);
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) if (a.family === 'IPv4' && !a.internal) console.log(`  Same Wi-Fi:    http://${a.address}:${PORT}`);
  }
  console.log(`\n  Different networks: run "npm run tunnel" in another terminal and share the https link.\n`);
});
