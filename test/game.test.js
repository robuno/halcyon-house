import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/game.js';
import { W, H, ROOMS, STARTS, cellAt, isCorridor, reachable, ALL_CARDS } from '../shared/board.js';

function setup(n = 3, settings = {}) {
  const r = new Room('TESTX');
  const ps = Array.from({ length: n }, (_, i) => r.addPlayer('P' + i));
  Object.assign(r.settings, settings);
  r.start(ps[0].id);
  return { r, ps };
}

test('board: all corridor squares are connected and every door/start is a corridor', () => {
  for (const room of ROOMS) for (const [x, y] of room.doors) assert.ok(isCorridor(x, y), `door ${x},${y} of ${room.id}`);
  for (const [s, [x, y]] of Object.entries(STARTS)) assert.ok(isCorridor(x, y), `start of ${s}`);
  const all = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cellAt(x, y) === 'corridor') all.push(x + ',' + y);
  const [sx, sy] = STARTS.vale;
  const r = reachable({ x: sx, y: sy }, 999, new Set());
  assert.equal(r.cells.size + 1, all.length, 'every corridor reachable from a start');
  assert.equal(r.rooms.size, ROOMS.length, 'every room reachable');
});

test('deal: solution has one of each type and all other cards are dealt', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    const { r } = setup(n);
    const sol = r.game.solution;
    const dealt = r.players.flatMap(p => p.hand);
    assert.equal(dealt.length, 18);
    assert.equal(new Set([...dealt, sol.suspect, sol.weapon, sol.room]).size, ALL_CARDS.length);
    const sizes = r.players.map(p => p.hand.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
  }
});

test('even deal leaves face-up cards', () => {
  const { r } = setup(4, { dealMode: 'even' });
  assert.equal(r.game.faceUp.length, 2);
  assert.ok(r.players.every(p => p.hand.length === 4));
});

test('turn order follows suspect order and skips nobody', () => {
  const { r, ps } = setup(3);
  assert.equal(r.current, ps[0].id); // P0 auto-picked first suspect
  r.endTurn(ps[0].id);
  assert.equal(r.current, ps[1].id);
  assert.throws(() => r.roll(ps[0].id), /Not your turn/);
});

test('movement: cannot exceed roll; room entry ends move', () => {
  const { r, ps } = setup(3);
  r.rng = () => 0; // dice = 1 + 1
  r.roll(ps[0].id);
  assert.equal(r.game.steps, 2);
  const reach = r.reachFor(ps[0].id);
  assert.ok(reach.cells.every(k => { const [x, y] = k.split(',').map(Number); return Math.abs(x - 6) + Math.abs(y - 0) <= 2; }));
  assert.throws(() => r.move(ps[0].id, { x: 6, y: 5 }), /cannot reach/);
  r.move(ps[0].id, { x: 6, y: 2 });
  assert.equal(r.game.phase, 'moved');
});

test('suggestion: refutation goes clockwise to first holder; summons suspect', () => {
  const { r, ps } = setup(3);
  const [a, b, c] = ps;
  const room = 'gallery';
  r.game.positions[a.suspect] = { room };
  r.game.phase = 'inRoom';
  // give c a card in the suggestion, b none of them
  b.hand = ['teacup']; c.hand = ['bust', 'chapel'];
  r.suggest(a.id, c.suspect, 'bust');
  assert.equal(r.game.phase, 'refuting');
  assert.equal(r.game.refute.current, c.id);
  assert.deepEqual(r.game.positions[c.suspect], { room });
  assert.equal(r.game.weapons.bust, room);
  assert.equal(c.summoned, true);
  assert.throws(() => r.showCard(c.id, 'chapel'), /matching/);
  r.showCard(c.id, 'bust');
  assert.equal(r.game.phase, 'suggested');
  assert.deepEqual(a.shownToMe.at(-1), { by: c.id, card: 'bust', turn: 1 });
  assert.ok(r.outbox.some(o => o.to === a.id && o.msg.type === 'shown'));
  assert.ok(!r.log.some(l => l.text.includes('Marble Bust') && l.kind === 'refute'), 'card name not leaked in log');
  // view for b must not reveal the card
  assert.ok(!JSON.stringify(r.viewFor(b.id)).includes('"card":"bust"'));
});

test('no refute when nobody holds the cards', () => {
  const { r, ps } = setup(3);
  const [a, b, c] = ps;
  r.game.positions[a.suspect] = { room: 'chapel' };
  r.game.phase = 'inRoom';
  b.hand = []; c.hand = [];
  r.suggest(a.id, 'hart', 'scarf');
  assert.equal(r.game.phase, 'suggested');
  assert.equal(r.game.suggestion.noRefute, true);
});

test('summoned player may stay and suggest next turn', () => {
  const { r, ps } = setup(3);
  const [a, b, c] = ps;
  r.game.positions[a.suspect] = { room: 'chapel' };
  r.game.phase = 'inRoom';
  b.hand = []; c.hand = [];
  r.suggest(a.id, b.suspect, 'scarf');
  r.endTurn(a.id);
  assert.equal(r.current, b.id);
  assert.equal(r.viewFor(b.id).game.canStay, true);
  r.stay(b.id);
  assert.equal(r.game.phase, 'inRoom');
});

test('secret passage', () => {
  const { r, ps } = setup(2);
  r.game.positions[ps[0].suspect] = { room: 'greenhouse' };
  r.passage(ps[0].id);
  assert.deepEqual(r.game.positions[ps[0].suspect], { room: 'salon' });
  assert.equal(r.game.phase, 'inRoom');
});

test('accusation: wrong eliminates, last player standing wins; correct wins', () => {
  let { r, ps } = setup(3);
  const s = r.game.solution;
  const wrongRoom = ROOMS.find(x => x.id !== s.room).id;
  r.accuse(ps[0].id, s.suspect, s.weapon, wrongRoom);
  assert.equal(ps[0].eliminated, true);
  assert.equal(r.current, ps[1].id);
  r.accuse(ps[1].id, s.suspect, s.weapon, wrongRoom);
  assert.equal(r.status, 'over');
  assert.equal(r.game.winner, ps[2].id);

  ({ r, ps } = setup(3));
  const sol = r.game.solution;
  r.accuse(ps[0].id, sol.suspect, sol.weapon, sol.room);
  assert.equal(r.status, 'over');
  assert.equal(r.game.winner, ps[0].id);
});

test('eliminated players are skipped but still refute', () => {
  const { r, ps } = setup(3);
  const [a, b, c] = ps;
  const s = r.game.solution;
  r.accuse(a.id, s.suspect, s.weapon, ROOMS.find(x => x.id !== s.room).id);
  r.endTurn(b.id);
  assert.equal(r.current, c.id);
  r.game.positions[c.suspect] = { room: 'chapel' };
  r.game.phase = 'inRoom';
  a.hand = ['scarf']; b.hand = [];
  r.suggest(c.id, 'hart', 'scarf');
  assert.equal(r.game.refute.current, a.id);
  r.showCard(a.id, 'scarf');
  r.endTurn(c.id);
  assert.equal(r.current, b.id);
});

test('views never leak other hands or the solution', () => {
  const { r, ps } = setup(4);
  const v = r.viewFor(ps[1].id);
  assert.equal(v.game.solution, null);
  assert.ok(!('hand' in v.players[0]));
  assert.deepEqual(v.hand, ps[1].hand);
});

test('turn timer ends the turn', () => {
  const { r, ps } = setup(2, { turnTimer: 60 });
  r.beginTurn();
  assert.equal(r.tick(r.game.turnEndsAt + 1), true);
  assert.equal(r.current, ps[1].id);
});

test('log entries carry structured data for translation', () => {
  const r = new Room('TESTX');
  r.addPlayer('Ann');
  assert.equal(r.log[0].k, 'joined');
  assert.deepEqual(r.log[0].a, { p: 'Ann' });
});

test('Classic Manor mode: own cards, seats remapped, rooms reachable', async () => {
  const { MODES, getMode } = await import('../shared/board.js');
  const r = new Room('MODEX');
  const ps = [r.addPlayer('A'), r.addPlayer('B')];
  assert.equal(ps[1].suspect, 'holloway');
  r.updateSettings(ps[0].id, { mode: 'manor' });
  assert.equal(r.settings.mode, 'manor');
  assert.deepEqual(ps.map(p => p.suspect), ['ashworth', 'blackwood'], 'suspects keep their seat index');
  assert.throws(() => r.updateSettings(ps[1].id, { mode: 'halcyon' }), /host/);
  r.start(ps[0].id);
  const M = getMode('manor');
  const ids = new Set(M.ALL_CARDS.map(c => c.id));
  const sol = r.game.solution;
  assert.ok(ids.has(sol.suspect) && ids.has(sol.weapon) && ids.has(sol.room));
  for (const p of r.players) for (const c of p.hand) assert.ok(ids.has(c), c);
  assert.deepEqual(Object.keys(r.game.positions).sort(), M.SUSPECTS.map(s => s.id).sort());
  assert.ok(Object.values(r.game.weapons).every(rid => M.ROOM_BY_ID[rid]));
  // every manor room is reachable and passages link opposite corners
  const [sx, sy] = M.STARTS.ashworth;
  const reach = reachable({ x: sx, y: sy }, 999, new Set(), M);
  assert.equal(reach.rooms.size, 9);
  assert.equal(M.PASSAGES.library, 'lounge');
  assert.equal(M.PASSAGES.kitchen, 'conservatory');
  // card ids never collide between modes
  const all = Object.values(MODES).flatMap(m => m.ALL_CARDS.map(c => c.id));
  assert.equal(new Set(all).size, all.length);
});
