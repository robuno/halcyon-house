// Authoritative game engine. Pure logic: no networking.
import crypto from 'node:crypto';
import { getMode, MODES, DEFAULT_MODE, reachable } from '../shared/board.js';

export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 2;

export const DEFAULT_SETTINGS = {
  mode: DEFAULT_MODE,  // game mode: which suspects / weapons / rooms (see MODES)
  dealMode: 'classic', // 'classic' | 'even'
  dice: 2,             // 1 | 2
  autoShow: false,     // auto-show when refuter has exactly one matching card
  turnTimer: 0,        // seconds, 0 = off
};

const rnd = (n) => crypto.randomInt(n);
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const newId = () => crypto.randomBytes(6).toString('hex');
const newToken = () => crypto.randomBytes(16).toString('hex');

export class GameError extends Error {}
const fail = (msg) => { throw new GameError(msg); };

export class Room {
  constructor(code, opts = {}) {
    this.code = code;
    this.hostId = null;
    this.players = [];          // {id, token, name, suspect, connected, hand, eliminated, summoned, shownToMe, knownSolution}
    this.settings = { ...DEFAULT_SETTINGS };
    this.status = 'lobby';      // lobby | playing | over
    this.game = null;
    this.log = [];
    this.outbox = [];           // [{to, msg}] private messages, flushed by server
    this.lastActivity = Date.now();
    this.rng = opts.rng || null; // test hook: () => number in [0,1)
  }

  // ---------- helpers ----------
  player(id) { return this.players.find(p => p.id === id); }
  get M() { return getMode(this.settings.mode); }
  bySuspect(sid) { return this.players.find(p => p.suspect === sid); }
  pname(id) { const p = this.player(id); return p ? p.name : '?'; }
  addLog(text, kind = 'info', extra = {}) {
    this.log.push({ t: Date.now(), text, kind, ...extra });
    if (this.log.length > 300) this.log.shift();
  }
  send(to, msg) { this.outbox.push({ to, msg }); }
  touch() { this.lastActivity = Date.now(); }
  roll1() { return this.rng ? Math.floor(this.rng() * 6) + 1 : rnd(6) + 1; }

  // ---------- lobby ----------
  addPlayer(name) {
    if (this.status !== 'lobby') fail('Game already started');
    if (this.players.length >= MAX_PLAYERS) fail('Room is full');
    name = String(name || '').trim().slice(0, 16) || 'Player';
    if (this.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      let i = 2; while (this.players.some(p => p.name.toLowerCase() === `${name} ${i}`.toLowerCase())) i++;
      name = `${name} ${i}`;
    }
    const p = {
      id: newId(), token: newToken(), name, suspect: null, connected: true,
      hand: [], eliminated: false, summoned: false, shownToMe: [], knownSolution: null,
    };
    // auto-pick first free suspect
    const free = this.M.SUSPECTS.find(s => !this.bySuspect(s.id));
    p.suspect = free ? free.id : null;
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    this.addLog(`${p.name} joined`, 'system', { k: 'joined', a: { p: p.name } });
    return p;
  }

  removePlayer(id) {
    const p = this.player(id); if (!p) return;
    if (this.status === 'lobby') {
      this.players = this.players.filter(x => x.id !== id);
      this.addLog(`${p.name} left`, 'system', { k: 'left', a: { p: p.name } });
      if (this.hostId === id) this.hostId = this.players[0]?.id || null;
    } else {
      p.connected = false;
    }
  }

  pickSuspect(pid, sid) {
    if (this.status !== 'lobby') fail('Game already started');
    if (!this.M.SUSPECT_BY_ID[sid]) fail('Unknown suspect');
    const other = this.bySuspect(sid);
    if (other && other.id !== pid) fail('That suspect is taken');
    this.player(pid).suspect = sid;
  }

  updateSettings(pid, s) {
    if (pid !== this.hostId) fail('Only the host can change settings');
    if (this.status !== 'lobby') fail('Game already started');
    const n = { ...this.settings };
    if (s.dealMode === 'classic' || s.dealMode === 'even') n.dealMode = s.dealMode;
    if (s.dice === 1 || s.dice === 2) n.dice = s.dice;
    if (typeof s.autoShow === 'boolean') n.autoShow = s.autoShow;
    if ([0, 60, 90, 120].includes(s.turnTimer)) n.turnTimer = s.turnTimer;
    if (MODES[s.mode] && s.mode !== n.mode) {
      // keep each player's seat: suspect #k in the old mode becomes suspect #k in the new one
      const oldList = this.M.SUSPECTS, newList = MODES[s.mode].SUSPECTS;
      for (const p of this.players) {
        const i = oldList.findIndex(x => x.id === p.suspect);
        p.suspect = i >= 0 ? newList[i].id : null;
      }
      n.mode = s.mode;
    }
    this.settings = n;
  }

  kick(pid, target) {
    if (pid !== this.hostId) fail('Only the host can kick');
    if (this.status !== 'lobby') fail('Can only kick in the lobby');
    if (target === pid) fail('You cannot kick yourself');
    const p = this.player(target); if (!p) return;
    this.send(target, { type: 'kicked' });
    this.removePlayer(target);
  }

  // ---------- game setup ----------
  start(pid) {
    if (pid !== this.hostId) fail('Only the host can start');
    if (this.status === 'playing') fail('Game already running');
    if (this.players.length < MIN_PLAYERS) fail(`Need at least ${MIN_PLAYERS} players`);
    if (this.status === 'over') this.resetForRematch();

    // ensure everyone has a unique suspect
    for (const p of this.players) {
      if (!p.suspect || this.players.some(o => o !== p && o.suspect === p.suspect)) {
        p.suspect = this.M.SUSPECTS.find(s => !this.players.some(o => o.suspect === s.id)).id;
      }
    }
    const idx = (p) => this.M.SUSPECTS.findIndex(s => s.id === p.suspect);
    const order = this.players.slice().sort((a, b) => idx(a) - idx(b)).map(p => p.id);

    // case file
    const sol = {
      suspect: shuffle(this.M.SUSPECTS)[0].id,
      weapon: shuffle(this.M.WEAPONS)[0].id,
      room: shuffle(this.M.ROOMS)[0].id,
    };
    const rest = shuffle(this.M.ALL_CARDS.map(c => c.id).filter(id => id !== sol.suspect && id !== sol.weapon && id !== sol.room));
    let dealCount = rest.length;
    if (this.settings.dealMode === 'even') dealCount = Math.floor(rest.length / order.length) * order.length;
    for (const p of this.players) { p.hand = []; p.eliminated = false; p.summoned = false; p.shownToMe = []; p.knownSolution = null; }
    for (let i = 0; i < dealCount; i++) this.player(order[i % order.length]).hand.push(rest[i]);
    const faceUp = rest.slice(dealCount);

    const positions = {};
    for (const s of this.M.SUSPECTS) { const [x, y] = this.M.STARTS[s.id]; positions[s.id] = { x, y }; }
    const weapons = {};
    const roomsShuffled = shuffle(this.M.ROOMS);
    this.M.WEAPONS.forEach((w, i) => { weapons[w.id] = roomsShuffled[i].id; });

    this.game = {
      order, turnIdx: 0, turnNo: 1, solution: sol, faceUp, positions, weapons,
      phase: 'start', dice: null, steps: 0, startRoom: null,
      suggestion: null, // {by, suspect, weapon, room, refuter, shownBy, noRefute}
      refute: null,     // {queue:[pid], current:pid}
      winner: null, turnEndsAt: null,
    };
    this.status = 'playing';
    this.log = this.log.filter(l => l.kind === 'chat').slice(-20);
    this.addLog(`Game started with ${order.length} players. ${faceUp.length ? 'Face-up cards: ' + faceUp.map(c => this.M.CARD_BY_ID[c].name).join(', ') + '.' : ''}`, 'system', { k: 'started', a: { n: order.length, faceUp } });
    this.beginTurn();
  }

  toLobby(pid) {
    if (pid !== this.hostId) fail('Only the host can do that');
    if (this.status !== 'over') fail('Game is still running');
    this.resetForRematch();
    this.addLog('Back in the lobby — new players can join now', 'system', { k: 'lobby' });
  }

  resetForRematch() {
    this.status = 'lobby';
    this.game = null;
    // drop players that never came back
    this.players = this.players.filter(p => p.connected);
    if (!this.player(this.hostId)) this.hostId = this.players[0]?.id || null;
  }

  // ---------- turn flow ----------
  get current() { return this.game ? this.game.order[this.game.turnIdx] : null; }

  beginTurn() {
    const g = this.game;
    g.phase = 'start'; g.dice = null; g.steps = 0; g.suggestion = null; g.refute = null;
    const pos = g.positions[this.player(this.current).suspect];
    g.startRoom = pos.room || null;
    g.turnEndsAt = this.settings.turnTimer ? Date.now() + this.settings.turnTimer * 1000 : null;
    this.addLog(`— Turn ${g.turnNo}: ${this.pname(this.current)} —`, 'turn', { k: 'turn', a: { no: g.turnNo, p: this.pname(this.current) } });
  }

  assertTurn(pid, phases) {
    if (this.status !== 'playing') fail('Game is not running');
    if (pid !== this.current) fail('Not your turn');
    if (phases && !phases.includes(this.game.phase)) fail('You cannot do that now');
  }

  occupiedFor(sid) {
    const occ = new Set();
    for (const [s, pos] of Object.entries(this.game.positions)) {
      if (s !== sid && pos.room === undefined) occ.add(pos.x + ',' + pos.y);
    }
    return occ;
  }

  reachFor(pid) {
    const g = this.game;
    const sid = this.player(pid).suspect;
    const r = reachable(g.positions[sid], g.steps, this.occupiedFor(sid), this.M);
    return { cells: [...r.cells.keys()], rooms: [...r.rooms.keys()] };
  }

  roll(pid) {
    this.assertTurn(pid, ['start']);
    const g = this.game;
    g.dice = Array.from({ length: this.settings.dice }, () => this.roll1());
    g.steps = g.dice.reduce((a, b) => a + b, 0);
    g.phase = 'moving';
    this.addLog(`${this.pname(pid)} rolled ${g.dice.join(' + ')}${g.dice.length > 1 ? ' = ' + g.steps : ''}`, 'info', { k: 'rolled', a: { p: this.pname(pid), dice: g.dice, steps: g.steps } });
  }

  move(pid, target) {
    this.assertTurn(pid, ['moving']);
    const g = this.game;
    const sid = this.player(pid).suspect;
    const reach = this.reachFor(pid);
    if (target && target.room) {
      if (!reach.rooms.includes(target.room)) fail('You cannot reach that room');
      g.positions[sid] = { room: target.room };
      g.phase = 'inRoom';
      this.addLog(`${this.pname(pid)} entered the ${this.M.ROOM_BY_ID[target.room].name}`, 'info', { k: 'entered', a: { p: this.pname(pid), room: target.room } });
    } else if (target && Number.isInteger(target.x) && Number.isInteger(target.y)) {
      if (!reach.cells.includes(target.x + ',' + target.y)) fail('You cannot reach that square');
      g.positions[sid] = { x: target.x, y: target.y };
      g.phase = 'moved';
      this.addLog(`${this.pname(pid)} moved`, 'info', { k: 'moved', a: { p: this.pname(pid) } });
    } else fail('Bad move');
  }

  passage(pid) {
    this.assertTurn(pid, ['start']);
    const g = this.game;
    const sid = this.player(pid).suspect;
    const room = g.positions[sid].room;
    if (!room || !this.M.PASSAGES[room]) fail('No secret passage here');
    g.positions[sid] = { room: this.M.PASSAGES[room] };
    g.phase = 'inRoom';
    this.addLog(`${this.pname(pid)} took the secret passage to the ${this.M.ROOM_BY_ID[this.M.PASSAGES[room]].name}`, 'info', { k: 'passage', a: { p: this.pname(pid), room: this.M.PASSAGES[room] } });
  }

  stay(pid) {
    this.assertTurn(pid, ['start']);
    const p = this.player(pid);
    const pos = this.game.positions[p.suspect];
    if (!p.summoned || !pos.room) fail('You can only stay if you were summoned to this room');
    this.game.phase = 'inRoom';
    this.addLog(`${p.name} stays in the ${this.M.ROOM_BY_ID[pos.room].name}`, 'info', { k: 'stays', a: { p: p.name, room: pos.room } });
  }

  suggest(pid, suspect, weapon) {
    this.assertTurn(pid, ['inRoom']);
    if (!this.M.SUSPECT_BY_ID[suspect] || !this.M.WEAPON_BY_ID[weapon]) fail('Pick a suspect and a weapon');
    const g = this.game;
    const p = this.player(pid);
    const room = g.positions[p.suspect].room;
    // move tokens
    g.positions[suspect] = { room };
    g.weapons[weapon] = room;
    const summoned = this.bySuspect(suspect);
    if (summoned && summoned.id !== pid) summoned.summoned = true;
    g.suggestion = { by: pid, suspect, weapon, room, refuter: null, shownBy: null, noRefute: false };
    this.addLog(`${p.name} suggests: ${this.M.SUSPECT_BY_ID[suspect].name}, with the ${this.M.WEAPON_BY_ID[weapon].name}, in the ${this.M.ROOM_BY_ID[room].name}`, 'suggest', { k: 'suggests', a: { p: p.name, s: suspect, w: weapon, r: room } });

    // refute clockwise
    const i = g.order.indexOf(pid);
    const queue = [];
    for (let k = 1; k < g.order.length; k++) queue.push(g.order[(i + k) % g.order.length]);
    g.refute = { queue, current: null };
    g.phase = 'refuting';
    this.advanceRefute();
  }

  matchingCards(pid) {
    const s = this.game.suggestion;
    return this.player(pid).hand.filter(c => c === s.suspect || c === s.weapon || c === s.room);
  }

  advanceRefute() {
    const g = this.game;
    while (g.refute.queue.length) {
      const next = g.refute.queue.shift();
      const m = this.matchingCards(next);
      if (m.length === 0) { this.addLog(`${this.pname(next)} cannot refute`, 'refute', { k: 'cannotRefute', a: { p: this.pname(next) } }); continue; }
      g.refute.current = next;
      g.suggestion.refuter = next;
      if (this.settings.autoShow && m.length === 1) { this.doShow(next, m[0]); }
      return;
    }
    g.suggestion.noRefute = true;
    g.refute = null;
    g.phase = 'suggested';
    this.addLog('No one could refute the suggestion!', 'refute', { k: 'noRefute' });
  }

  showCard(pid, card) {
    if (this.status !== 'playing' || this.game.phase !== 'refuting') fail('Nothing to refute');
    if (this.game.refute.current !== pid) fail('It is not your turn to show a card');
    if (!this.matchingCards(pid).includes(card)) fail('You must show one of the matching cards');
    this.doShow(pid, card);
  }

  doShow(pid, card) {
    const g = this.game;
    const to = g.suggestion.by;
    g.suggestion.shownBy = pid;
    g.refute = null;
    g.phase = 'suggested';
    this.player(to).shownToMe.push({ by: pid, card, turn: g.turnNo });
    this.send(to, { type: 'shown', by: pid, card });
    this.send(pid, { type: 'youShowed', to, card });
    this.addLog(`${this.pname(pid)} showed a card to ${this.pname(to)}`, 'refute', { k: 'showed', a: { p: this.pname(pid), to: this.pname(to) } });
  }

  accuse(pid, suspect, weapon, room) {
    this.assertTurn(pid, ['start', 'moving', 'moved', 'inRoom', 'suggested']);
    if (!this.M.SUSPECT_BY_ID[suspect] || !this.M.WEAPON_BY_ID[weapon] || !this.M.ROOM_BY_ID[room]) fail('Pick a suspect, weapon and room');
    const g = this.game;
    const p = this.player(pid);
    const s = g.solution;
    this.addLog(`${p.name} ACCUSES: ${this.M.SUSPECT_BY_ID[suspect].name}, with the ${this.M.WEAPON_BY_ID[weapon].name}, in the ${this.M.ROOM_BY_ID[room].name}`, 'accuse', { k: 'accuses', a: { p: p.name, s: suspect, w: weapon, r: room } });
    if (s.suspect === suspect && s.weapon === weapon && s.room === room) {
      this.finish(pid, `${p.name} solved the case!`, 'solved');
      return;
    }
    p.eliminated = true;
    p.knownSolution = { ...s };
    this.send(pid, { type: 'wrongAccusation', solution: s });
    this.addLog(`${p.name} was wrong and is out of the game (still shows cards)`, 'accuse', { k: 'wrong', a: { p: p.name } });
    const active = this.players.filter(x => !x.eliminated);
    if (active.length === 1) return this.finish(active[0].id, `${active[0].name} is the last detective standing and wins!`, 'last');
    if (active.length === 0) return this.finish(null, 'Everyone was wrong — the murderer escapes!', 'none');
    this.nextTurn();
  }

  endTurn(pid) {
    this.assertTurn(pid, ['start', 'moving', 'moved', 'inRoom', 'suggested']);
    this.nextTurn();
  }

  nextTurn() {
    const g = this.game;
    this.player(this.current).summoned = false;
    let i = g.turnIdx;
    for (let k = 0; k < g.order.length; k++) {
      i = (i + 1) % g.order.length;
      if (!this.player(g.order[i]).eliminated) break;
    }
    g.turnIdx = i;
    g.turnNo++;
    this.beginTurn();
  }

  finish(winnerId, text, kind) {
    const g = this.game;
    g.winner = winnerId;
    g.phase = 'over';
    g.refute = null;
    g.turnEndsAt = null;
    this.status = 'over';
    const s = g.solution;
    this.addLog(`${text} It was ${this.M.SUSPECT_BY_ID[s.suspect].name}, with the ${this.M.WEAPON_BY_ID[s.weapon].name}, in the ${this.M.ROOM_BY_ID[s.room].name}.`, 'win', { k: 'win', a: { kind, p: winnerId ? this.pname(winnerId) : '', s: s.suspect, w: s.weapon, r: s.room } });
  }

  // ---------- host / timer helpers ----------
  canModerate(pid) {
    const host = this.player(this.hostId);
    return pid === this.hostId || !host || !host.connected;
  }

  hostSkip(pid) {
    if (!this.canModerate(pid)) fail('Only the host can skip');
    if (this.status !== 'playing') fail('Game is not running');
    if (this.game.phase === 'refuting') return this.hostAutoShow(pid);
    this.addLog(`${this.pname(this.current)}'s turn was skipped`, 'system', { k: 'skipped', a: { p: this.pname(this.current) } });
    this.nextTurn();
  }

  hostAutoShow(pid) {
    if (pid !== null && !this.canModerate(pid)) fail('Only the host can do that');
    const g = this.game;
    if (!g || g.phase !== 'refuting') fail('Nobody is refuting');
    const m = this.matchingCards(g.refute.current);
    this.doShow(g.refute.current, m[rnd(m.length)]);
  }

  /** Called periodically. Returns true if state changed. */
  tick(now = Date.now()) {
    if (this.status !== 'playing') return false;
    const g = this.game;
    if (!g.turnEndsAt || now < g.turnEndsAt) return false;
    if (g.phase === 'refuting') {
      this.hostAutoShow(null);
      g.turnEndsAt = now + 15000; // give suggester time to read the card
      return true;
    }
    this.addLog(`${this.pname(this.current)} ran out of time`, 'system', { k: 'timeout', a: { p: this.pname(this.current) } });
    this.nextTurn();
    return true;
  }

  // ---------- personalised view ----------
  viewFor(pid) {
    const me = this.player(pid);
    const g = this.game;
    const v = {
      code: this.code,
      now: Date.now(),
      you: pid,
      hostId: this.hostId,
      status: this.status,
      settings: this.settings,
      players: this.players.map(p => ({
        id: p.id, name: p.name, suspect: p.suspect, connected: p.connected,
        eliminated: p.eliminated, handCount: p.hand.length,
      })),
      log: this.log.slice(-150),
      hand: me ? me.hand : [],
      shownToMe: me ? me.shownToMe : [],
      knownSolution: me ? me.knownSolution : null,
    };
    if (g) {
      v.game = {
        order: g.order, current: this.current, turnNo: g.turnNo, phase: g.phase,
        dice: g.dice, steps: g.steps, positions: g.positions, weapons: g.weapons,
        faceUp: g.faceUp, suggestion: g.suggestion ? { ...g.suggestion } : null,
        refuter: g.refute ? g.refute.current : null,
        winner: g.winner, turnEndsAt: g.turnEndsAt,
        solution: this.status === 'over' ? g.solution : null,
      };
      if (me && this.status === 'playing') {
        if (pid === this.current) {
          const pos = g.positions[me.suspect];
          v.game.canPassage = g.phase === 'start' && !!(pos.room && this.M.PASSAGES[pos.room]);
          v.game.canStay = g.phase === 'start' && !!(pos.room && me.summoned);
          if (g.phase === 'moving') v.game.reach = this.reachFor(pid);
        }
        if (g.phase === 'refuting' && g.refute.current === pid) v.game.mustShow = this.matchingCards(pid);
      }
    }
    return v;
  }
}
