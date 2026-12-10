// Transport-independent request handler.
// Every request loads the room from a store, applies one action with the game
// engine, and saves it back. Used by the local Node server (in-memory store)
// and by the Netlify Function (Netlify Blobs store).
import crypto from 'node:crypto';
import { Room, GameError } from './game.js';

const ONLINE_MS = 20000;   // a player counts as connected if they polled within this window
const SEEN_EVERY_MS = 5000; // how often a poll refreshes a player's lastSeen
const INBOX_KEEP = 30;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I/O for readability
const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');

/**
 * Store interface:
 *   get(code)              -> { data, etag } | null
 *   set(code, data, etag)  -> true if written. etag null = create only if new,
 *                             otherwise write only if the stored etag still matches.
 *   del(code)
 */
export function memoryStore() {
  const m = new Map(); // code -> { json, etag }
  let n = 0;
  return {
    async get(code) { const e = m.get(code); return e ? { data: JSON.parse(e.json), etag: e.etag } : null; },
    async set(code, data, etag) {
      const cur = m.get(code);
      if (etag == null ? cur : (!cur || cur.etag !== etag)) return false;
      m.set(code, { json: JSON.stringify(data), etag: String(++n) });
      return true;
    },
    async del(code) { m.delete(code); },
  };
}

// ---------- (de)serialisation ----------
function hydrate(data) {
  const r = Object.assign(new Room(data.code), data);
  r.outbox = [];
  r.inbox ||= {};
  r.kicked ||= [];
  r.seq ||= 0;
  r.rev ||= 0;
  return r;
}
function dump(room) {
  const { outbox, rng, ...data } = room;
  return data;
}

function deriveConnected(room, now) {
  for (const p of room.players) p.connected = !!p.lastSeen && now - p.lastSeen < ONLINE_MS;
}

/** Move private messages from the engine's outbox into per-player inboxes. */
function flushOutbox(room) {
  for (const { to, msg } of room.outbox) {
    if (!room.player(to)) continue;
    const box = (room.inbox[to] ||= []);
    box.push({ ...msg, seq: ++room.seq });
    if (box.length > INBOX_KEEP) box.shift();
  }
  room.outbox = [];
}

function version(room) {
  return room.rev + ':' + room.players.map(p => (p.connected ? 1 : 0)).join('');
}

/** Build the response for one player: state (if changed) plus unseen private messages. */
function reply(room, pid, req, extra = [], fresh = false) {
  const msgs = [...extra];
  const v = version(room);
  if (fresh || req.v !== v) msgs.push({ type: 'state', state: room.viewFor(pid) });
  const since = fresh ? room.seq : Number(req.since) || 0;
  if (!fresh) for (const m of room.inbox[pid] || []) if (m.seq > since) msgs.push(m);
  return { msgs, v, seq: Math.max(since, ...(room.inbox[pid] || []).map(m => m.seq)) };
}

// ---------- optimistic-concurrency update loop ----------
async function mutate(store, code, fn) {
  const out = (res) => (typeof res.out === 'function' ? res.out() : res.out);
  for (let attempt = 0; attempt < 8; attempt++) {
    const got = await store.get(code);
    if (!got) return out(fn(null));
    const room = hydrate(got.data);
    deriveConnected(room, Date.now());
    const res = fn(room);
    if (res.del) { await store.del(code); return out(res); }
    if (!res.save) return out(res);
    flushOutbox(room);
    room.rev++;
    if (await store.set(code, dump(room), got.etag)) return out(res);
    await new Promise(r => setTimeout(r, 20 + Math.random() * 80 * (attempt + 1)));
  }
  throw new GameError('The server is busy, please try again');
}

function findPlayer(room, token) {
  return room && token ? room.players.find(p => p.token === token) : null;
}

// ---------- main entry ----------
export async function handle(store, req) {
  try {
    return await dispatch(store, req || {});
  } catch (e) {
    if (e instanceof GameError) return { msgs: [{ type: 'error', message: e.message }] };
    console.error(e);
    return { msgs: [{ type: 'error', message: 'Server error' }] };
  }
}

async function dispatch(store, req) {
  const now = Date.now();
  const code = String(req.code || '').toUpperCase().trim();

  if (req.type === 'create') {
    for (let i = 0; i < 10; i++) {
      const room = hydrate({ code: newCode() });
      const p = room.addPlayer(req.name);
      p.lastSeen = now;
      room.rev = 1;
      if (await store.set(room.code, dump(room), null)) {
        return reply(room, p.id, req, [{ type: 'joined', code: room.code, token: p.token, playerId: p.id }], true);
      }
    }
    throw new GameError('Server error');
  }

  if (req.type === 'join') {
    if (!/^[A-Z]{5}$/.test(code)) throw new GameError('Room not found — check the code');
    let p;
    return mutate(store, code, (room) => {
      if (!room) throw new GameError('Room not found — check the code');
      p = room.addPlayer(req.name);
      p.lastSeen = now;
      p.connected = true;
      return { save: true, out: () => reply(room, p.id, req, [{ type: 'joined', code: room.code, token: p.token, playerId: p.id }], true) };
    });
  }

  if (!/^[A-Z]{5}$/.test(code)) return { msgs: [{ type: 'resumeFailed' }] };

  return mutate(store, code, (room) => {
    const p = findPlayer(room, req.token);
    if (!p) {
      if (room && room.kicked.includes(req.token)) return { out: { msgs: [{ type: 'kicked' }] } };
      return { out: { msgs: [{ type: 'resumeFailed' }] } };
    }
    const pid = p.id;
    const wasOnline = p.connected;
    const stale = !p.lastSeen || now - p.lastSeen > SEEN_EVERY_MS;
    p.lastSeen = now;
    p.connected = true;

    switch (req.type) {
      case 'resume': {
        if (!wasOnline) room.addLog(`${p.name} reconnected`, 'system', { k: 'reconnected', a: { p: p.name } });
        room.tick(now);
        return { save: true, out: () => reply(room, pid, req, [{ type: 'joined', code: room.code, token: p.token, playerId: pid }], true) };
      }
      case 'sync': {
        const ticked = room.tick(now);
        const save = ticked || stale || !wasOnline;
        return { save, out: () => reply(room, pid, req) };
      }
      case 'leave': {
        room.removePlayer(pid);
        p.lastSeen = 0;
        p.connected = false;
        if (room.players.length === 0) return { del: true, out: { msgs: [{ type: 'left' }] } };
        return { save: true, out: { msgs: [{ type: 'left' }] } };
      }
    }

    room.touch();
    switch (req.type) {
      case 'pickSuspect': room.pickSuspect(pid, req.suspect); break;
      case 'settings': room.updateSettings(pid, req.settings || {}); break;
      case 'kick': {
        const target = room.player(req.playerId);
        room.kick(pid, req.playerId);
        if (target && !room.player(target.id)) {
          room.kicked.push(target.token);
          if (room.kicked.length > 20) room.kicked.shift();
        }
        break;
      }
      case 'start': room.start(pid); break;
      case 'toLobby': room.toLobby(pid); break;
      case 'roll': room.roll(pid); break;
      case 'move': room.move(pid, req.target); break;
      case 'passage': room.passage(pid); break;
      case 'stay': room.stay(pid); break;
      case 'suggest': room.suggest(pid, req.suspect, req.weapon); break;
      case 'showCard': room.showCard(pid, req.card); break;
      case 'accuse': room.accuse(pid, req.suspect, req.weapon, req.room); break;
      case 'endTurn': room.endTurn(pid); break;
      case 'hostSkip': room.hostSkip(pid); break;
      case 'hostAutoShow': room.hostAutoShow(pid); break;
      case 'chat': {
        const text = String(req.text || '').trim().slice(0, 200);
        if (text) room.addLog(`${room.pname(pid)}: ${text}`, 'chat');
        break;
      }
      default: throw new GameError('Unknown action');
    }
    room.tick(now);
    return { save: true, out: () => reply(room, pid, req) };
  });
}
