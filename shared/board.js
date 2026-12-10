// Shared board + card definitions (used by server and browser).
// Coordinates: x = column (0..W-1), y = row (0..H-1).

export const W = 21;
export const H = 21;

// ---------- game modes ----------
// Every mode shares the same board geometry (room rectangles, doors, start squares).
// A mode only changes who/what/where: suspects, weapons and room names/icons.
// Room slots are matched by index to GEOMETRY, suspects by index to START_SQUARES.

const GEOMETRY = [
  { rect: [0, 0, 4, 4],     doors: [[5, 2], [2, 5]] },
  { rect: [7, 0, 13, 3],    doors: [[6, 2], [14, 2], [10, 4]] },
  { rect: [16, 0, 20, 4],   doors: [[15, 3], [18, 5]] },
  { rect: [0, 7, 4, 12],    doors: [[2, 6], [5, 10], [2, 13]] },
  { rect: [8, 7, 12, 12],   doors: [[10, 6], [7, 10], [13, 9], [10, 13]] },
  { rect: [17, 7, 20, 13],  doors: [[16, 8], [16, 12], [19, 14]] },
  { rect: [0, 16, 4, 20],   doors: [[2, 15], [5, 18]] },
  { rect: [7, 17, 13, 20],  doors: [[8, 16], [12, 16], [6, 19], [14, 18]] },
  { rect: [16, 16, 20, 20], doors: [[15, 17], [18, 15]] },
];
const START_SQUARES = [[6, 0], [14, 0], [20, 6], [15, 20], [5, 20], [0, 14]];
// Secret passages link opposite corners (slot indexes).
const PASSAGE_SLOTS = [[0, 8], [2, 6]];

const MODE_DATA = {
  halcyon: {
    id: 'halcyon',
    name: 'Halcyon House',
    suspects: [
      { id: 'vale',      name: 'Baroness Ingrid Vale',     short: 'Vale',      color: '#c0233a', icon: '👑' },
      { id: 'holloway',  name: 'Captain Rhys Holloway',    short: 'Holloway',  color: '#23408e', icon: '⚓' },
      { id: 'duval',     name: 'Madame Celeste Duval',     short: 'Duval',     color: '#d4a017', icon: '🎭' },
      { id: 'okoro',     name: 'Dr. Felix Okoro',          short: 'Okoro',     color: '#138a8a', icon: '🩺' },
      { id: 'lindqvist', name: 'Professor Hugo Lindqvist', short: 'Lindqvist', color: '#2f7d32', icon: '📚' },
      { id: 'hart',      name: 'Miss Juniper Hart',        short: 'Hart',      color: '#e0679b', icon: '🌸' },
    ],
    weapons: [
      { id: 'teacup',  name: 'Poisoned Teacup', icon: '☕', color: '#7e57c2' },
      { id: 'opener',  name: 'Letter Opener',   icon: '🗡️', color: '#3f6fb0' },
      { id: 'poker',   name: 'Fireplace Poker', icon: '🔥', color: '#d35400' },
      { id: 'scarf',   name: 'Silk Scarf',      icon: '🧣', color: '#c2185b' },
      { id: 'crossbow',name: 'Crossbow',        icon: '🏹', color: '#6d4c41' },
      { id: 'bust',    name: 'Marble Bust',     icon: '🗿', color: '#607d8b' },
    ],
    rooms: [
      { id: 'greenhouse',  name: 'Greenhouse',  color: '#cfe8c4', card: '#3f9b4a', icon: '🌿' },
      { id: 'gallery',     name: 'Gallery',     color: '#e8dcc4', card: '#c49a2c', icon: '🖼️' },
      { id: 'music',       name: 'Music Room',  color: '#dccfe8', card: '#8e44ad', icon: '🎻' },
      { id: 'observatory', name: 'Observatory', color: '#c4d4e8', card: '#1f6fd1', icon: '🔭' },
      { id: 'courtyard',   name: 'Courtyard',   color: '#d8e8d0', card: '#12917f', icon: '⛲' },
      { id: 'chapel',      name: 'Chapel',      color: '#ece4d4', card: '#9a7b5c', icon: '🕯️' },
      { id: 'trophy',      name: 'Trophy Room', color: '#e8d4c4', card: '#e07a1f', icon: '🏆' },
      { id: 'cellar',      name: 'Wine Cellar', color: '#e0c8cc', card: '#7b1e3a', icon: '🍷' },
      { id: 'salon',       name: 'Tea Salon',   color: '#f0dce0', card: '#e05a8a', icon: '🫖' },
    ],
  },
  manor: {
    id: 'manor',
    name: 'Classic Manor',
    suspects: [
      { id: 'ashworth',  name: 'Lady Evelyn Ashworth',   short: 'Ashworth',  color: '#9b2335', icon: '💎' },
      { id: 'blackwood', name: 'Major Thomas Blackwood', short: 'Blackwood', color: '#5d4037', icon: '🎖️' },
      { id: 'moretti',   name: 'Signora Lucia Moretti',  short: 'Moretti',   color: '#e67e22', icon: '🎼' },
      { id: 'penrose',   name: 'Mr. Arthur Penrose',     short: 'Penrose',   color: '#34495e', icon: '💼' },
      { id: 'calloway',  name: 'Miss Iris Calloway',     short: 'Calloway',  color: '#2980b9', icon: '📰' },
      { id: 'fairfax',   name: 'Sir Edmund Fairfax',     short: 'Fairfax',   color: '#6b8e23', icon: '🏇' },
    ],
    weapons: [
      { id: 'rope',        name: 'Rope',        icon: '🪢', color: '#8d6e63' },
      { id: 'dagger',      name: 'Dagger',      icon: '🗡️', color: '#3f6fb0' },
      { id: 'wrench',      name: 'Wrench',      icon: '🔧', color: '#607d8b' },
      { id: 'revolver',    name: 'Revolver',    icon: '🔫', color: '#37474f' },
      { id: 'candlestick', name: 'Candlestick', icon: '🕯️', color: '#c49a2c' },
      { id: 'leadpipe',    name: 'Lead Pipe',   icon: '🔩', color: '#78909c' },
    ],
    rooms: [
      { id: 'library',      name: 'Library',       color: '#e8dcc4', card: '#8d5524', icon: '📚' },
      { id: 'ballroom',     name: 'Ballroom',      color: '#dccfe8', card: '#8e44ad', icon: '💃' },
      { id: 'kitchen',      name: 'Kitchen',       color: '#f0e6d0', card: '#e07a1f', icon: '🍳' },
      { id: 'study',        name: 'Study',         color: '#d8d0c4', card: '#6d4c41', icon: '🖋️' },
      { id: 'hall',         name: 'Hall',          color: '#e0d8cc', card: '#9a7b5c', icon: '🚪' },
      { id: 'dining',       name: 'Dining Room',   color: '#f0d4cc', card: '#c0392b', icon: '🍽️' },
      { id: 'conservatory', name: 'Conservatory',  color: '#cfe8c4', card: '#3f9b4a', icon: '🪴' },
      { id: 'billiard',     name: 'Billiard Room', color: '#c8e0d0', card: '#12917f', icon: '🎱' },
      { id: 'lounge',       name: 'Lounge',        color: '#c4d4e8', card: '#1f6fd1', icon: '🛋️' },
    ],
  },
};

function buildMode(d) {
  const rooms = d.rooms.map((r, i) => ({ ...r, rect: GEOMETRY[i].rect, doors: GEOMETRY[i].doors }));
  const passages = {};
  for (const [a, b] of PASSAGE_SLOTS) { passages[rooms[a].id] = rooms[b].id; passages[rooms[b].id] = rooms[a].id; }
  const starts = Object.fromEntries(d.suspects.map((s, i) => [s.id, START_SQUARES[i]]));
  const allCards = [
    ...d.suspects.map(s => ({ id: s.id, type: 'suspect', name: s.name })),
    ...d.weapons.map(w => ({ id: w.id, type: 'weapon', name: w.name })),
    ...rooms.map(r => ({ id: r.id, type: 'room', name: r.name })),
  ];
  const doorMap = new Map();
  for (const r of rooms) for (const [x, y] of r.doors) {
    const k = x + ',' + y;
    if (!doorMap.has(k)) doorMap.set(k, []);
    doorMap.get(k).push(r.id);
  }
  return {
    id: d.id, name: d.name,
    SUSPECTS: d.suspects, WEAPONS: d.weapons, ROOMS: rooms, PASSAGES: passages, STARTS: starts,
    ALL_CARDS: allCards,
    CARD_BY_ID: Object.fromEntries(allCards.map(c => [c.id, c])),
    ROOM_BY_ID: Object.fromEntries(rooms.map(r => [r.id, r])),
    SUSPECT_BY_ID: Object.fromEntries(d.suspects.map(s => [s.id, s])),
    WEAPON_BY_ID: Object.fromEntries(d.weapons.map(w => [w.id, w])),
    doorMap,
  };
}

export const MODES = Object.fromEntries(Object.values(MODE_DATA).map(d => [d.id, buildMode(d)]));
export const MODE_IDS = Object.keys(MODES);
export const DEFAULT_MODE = 'halcyon';
export const getMode = (id) => MODES[id] || MODES[DEFAULT_MODE];

// Every card of every mode (ids are unique across modes), for names and translations.
export const ANY_CARD_BY_ID = Object.assign({}, ...Object.values(MODES).map(m => m.CARD_BY_ID));

// The "active" mode. These are live bindings: the browser calls setMode() when the room's
// mode changes, and every importer sees the new lists. The server never relies on them;
// it passes a mode object explicitly.
export let MODE = getMode(DEFAULT_MODE);
export let SUSPECTS, WEAPONS, ROOMS, PASSAGES, STARTS, ALL_CARDS, CARD_BY_ID, ROOM_BY_ID, SUSPECT_BY_ID, WEAPON_BY_ID;
export function setMode(id) {
  MODE = getMode(id);
  ({ SUSPECTS, WEAPONS, ROOMS, PASSAGES, STARTS, ALL_CARDS, CARD_BY_ID, ROOM_BY_ID, SUSPECT_BY_ID, WEAPON_BY_ID } = MODE);
  return MODE;
}
setMode(DEFAULT_MODE);

// Squares that are walls / out of play (decorative gaps).
const BLOCKED = new Set([
  '0,5', '0,6', '0,13', '0,15', // around left edge lanes we keep (0,14) as start
  '20,5', '20,7', '20,14', '20,15',
  '5,0', '7,4', '13,4', '15,0', '16,0',
  '5,1', '15,1',
  '7,16', '13,16', '6,20', '14,20', '16,15', '4,15', '4,13', '4,6', '16,5', '16,13',
]);
// Make sure we never block a door or a start square.
for (const g of GEOMETRY) for (const d of g.doors) BLOCKED.delete(d.join(','));
for (const s of START_SQUARES) BLOCKED.delete(s.join(','));

// Cell type grid: 'room:<id>' | 'corridor' | 'blocked'
export function cellAt(x, y, mode = MODE) {
  if (x < 0 || y < 0 || x >= W || y >= H) return 'blocked';
  for (const r of mode.ROOMS) {
    const [x0, y0, x1, y1] = r.rect;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return 'room:' + r.id;
  }
  if (BLOCKED.has(x + ',' + y)) return 'blocked';
  return 'corridor';
}

export const isCorridor = (x, y) => cellAt(x, y) === 'corridor';

export const roomsFromDoor = (x, y, mode = MODE) => mode.doorMap.get(x + ',' + y) || [];

/**
 * Compute reachable destinations.
 * @param {object} from  {room} or {x,y}
 * @param {number} steps maximum steps
 * @param {Set<string>} occupied corridor squares ("x,y") occupied by other tokens
 * @param {object} [mode] game mode (defaults to the active one)
 * @returns {{cells: Map<string,number>, rooms: Map<string,number>}} destination -> distance
 */
export function reachable(from, steps, occupied, mode = MODE) {
  const cells = new Map();
  const rooms = new Map();
  const dist = new Map();
  const queue = [];
  const startRoom = from.room || null;

  if (startRoom) {
    for (const [x, y] of mode.ROOM_BY_ID[startRoom].doors) {
      const k = x + ',' + y;
      if (occupied.has(k) || !isCorridor(x, y)) continue;
      if (!dist.has(k)) { dist.set(k, 1); queue.push([x, y]); }
    }
  } else {
    const k = from.x + ',' + from.y;
    dist.set(k, 0);
    queue.push([from.x, from.y]);
  }

  while (queue.length) {
    const [x, y] = queue.shift();
    const k = x + ',' + y;
    const d = dist.get(k);
    if (d > steps) continue;
    if (d > 0) cells.set(k, d);
    // enter rooms from a door (costs one step)
    if (d + 1 <= steps) {
      for (const rid of roomsFromDoor(x, y, mode)) {
        if (rid === startRoom) continue;
        if (!rooms.has(rid) || rooms.get(rid) > d + 1) rooms.set(rid, d + 1);
      }
    }
    if (d === steps) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, nk = nx + ',' + ny;
      if (!isCorridor(nx, ny) || occupied.has(nk) || dist.has(nk)) continue;
      dist.set(nk, d + 1);
      queue.push([nx, ny]);
    }
  }
  return { cells, rooms };
}
