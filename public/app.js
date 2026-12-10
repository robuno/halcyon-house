import {
  W, H, SUSPECTS, WEAPONS, ROOMS, PASSAGES, STARTS, ALL_CARDS,
  SUSPECT_BY_ID, WEAPON_BY_ID, ROOM_BY_ID, CARD_BY_ID, cellAt, MODE, MODES, setMode,
} from '/shared/board.js';
import { t, setLang, getLang, LANGS, nm, nmDat, triple, upper, errText, logText, RULES } from '/shared/i18n.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

// ---------------- device preferences ----------------
const PREF_DEFAULTS = { dice: true, alerts: true, sound: true, vibrate: true };
const prefs = { ...PREF_DEFAULTS, ...JSON.parse(localStorage.getItem('hh-prefs') || '{}') };
const savePrefs = () => localStorage.setItem('hh-prefs', JSON.stringify(prefs));
const vib = (pattern) => { if (prefs.vibrate) navigator.vibrate?.(pattern); };

// ---------------- state ----------------
let state = null;
let clockOffset = 0;
let session = JSON.parse(localStorage.getItem('hh-session') || 'null');
let selectedCell = null;
let modalKind = null;
let lastLogLen = 0;
let prevTurnKey = null;
let overShown = false;
let activeTab = 'board';

const me = () => state?.players.find(p => p.id === state.you);
const pById = (id) => state?.players.find(p => p.id === id);
const pName = (id) => pById(id)?.name ?? '?';
const sn = (id) => (getLang() === 'tr' ? nm(id).split(' ').pop() : SUSPECT_BY_ID[id].short);
const isHost = () => state && state.hostId === state.you;
const hostAway = () => { const h = pById(state.hostId); return !h || !h.connected; };
const canModerate = () => isHost() || hostAway();
const cardIcon = (id) => {
  const c = CARD_BY_ID[id];
  if (c.type === 'weapon') return WEAPON_BY_ID[id].icon;
  if (c.type === 'room') return ROOM_BY_ID[id].icon;
  return SUSPECT_BY_ID[id].icon;
};
const TYPE_COLOR = { suspect: '#7a1f33', weapon: '#1f2d3d', room: '#245c31' };
const itemColor = (id) => {
  const c = CARD_BY_ID[id];
  if (c.type === 'suspect') return SUSPECT_BY_ID[id].color;
  if (c.type === 'weapon') return WEAPON_BY_ID[id].color;
  return ROOM_BY_ID[id].card || ROOM_BY_ID[id].color; // strong card color; the board keeps soft pastels
};
const isLight = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 165;
};
const tokDot = (sid, size) => sid ? `<span class="tok" style="background:${SUSPECT_BY_ID[sid].color}${size ? `;width:${size}px;height:${size}px` : ''}"></span>` : '';

// ---------------- connection (HTTP actions + polling) ----------------
// Works on serverless hosts (Netlify): every action is a POST to /api/action and
// each device polls for updates. Requests run one at a time so responses never
// arrive out of order.
const POLL_MS = 1200;
let since = 0;       // last private-message seq we've handled
let ver = null;      // server state version we last received
let failures = 0;
let pollTimer = null;
let queue = Promise.resolve();
let busy = 0;

function request(msg) {
  busy++;
  const run = async () => {
    const body = { ...msg, since, v: ver };
    if (session && msg.type !== 'create' && msg.type !== 'join') { body.code = session.code; body.token = session.token; }
    try {
      const res = await fetch('/api/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      failures = 0;
      $('conn').classList.add('hidden');
      if (data.v != null) ver = data.v;
      for (const m of data.msgs || []) {
        if (m.seq != null) { if (m.seq <= since) continue; since = m.seq; }
        onMessage(m);
      }
      if (data.seq != null) since = Math.max(since, data.seq);
    } catch (e) {
      failures++;
      if (session) $('conn').classList.remove('hidden');
      if (msg.type !== 'sync') { if (diceAnim && !diceAnim.key) finishDice(); toast(t('Reconnecting…')); }
    } finally { busy--; }
  };
  queue = queue.then(run);
  return queue;
}

function send(type, data = {}) { return request({ type, ...data }); }

function schedulePoll(delay = POLL_MS) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, delay);
}
async function poll() {
  if (!session || document.hidden) return;
  if (!busy) await request({ type: 'sync' });
  schedulePoll(failures ? Math.min(1000 * 2 ** failures, 8000) : POLL_MS);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && session) schedulePoll(0); });

function startSession() {
  if (session) { ver = null; send('resume').then(() => schedulePoll()); }
}

function saveSession(s) {
  session = s;
  if (s) localStorage.setItem('hh-session', JSON.stringify(s)); else localStorage.removeItem('hh-session');
}

function goHome(msg) {
  clearTimeout(pollTimer);
  ver = null; since = 0;
  saveSession(null);
  state = null;
  overShown = false;
  history.replaceState(null, '', '/');
  closeModal();
  show('home');
  if (msg) toast(msg);
}

function onMessage(m) {
  switch (m.type) {
    case 'joined':
      saveSession({ code: m.code, token: m.token, playerId: m.playerId });
      history.replaceState(null, '', '/' + m.code);
      schedulePoll();
      break;
    case 'state':
      clockOffset = m.state.now - Date.now();
      state = m.state;
      if (state.settings?.mode && state.settings.mode !== MODE.id) {
        setMode(state.settings.mode);
        staticSvg = null; // board labels/colors belong to the old mode
      }
      render();
      break;
    case 'resumeFailed': goHome(t('That game is no longer available')); break;
    case 'error': if (diceAnim && !diceAnim.key) finishDice(); toast(errText(m.message)); break;
    case 'kicked': goHome(t('You were removed from the room')); break;
    case 'left': goHome(); break;
    case 'shown': onShown(m); break;
    case 'youShowed': toast(getLang() === 'tr' ? `${pName(m.to)} adlı oyuncuya ${nm(m.card)} kartını gösterdin` : `You showed ${nm(m.card)} to ${pName(m.to)}`); break;
    case 'wrongAccusation': onWrong(m); break;
  }
}

// ---------------- screens ----------------
function show(id) {
  for (const s of ['home', 'lobby', 'game']) $(s).classList.toggle('hidden', s !== id);
}

function render() {
  applyStatic();
  if (!state) return;
  if (state.status === 'lobby') { overShown = false; show('lobby'); renderLobby(); if (modalKind && modalKind !== 'rules' && modalKind !== 'settings') closeModal(); }
  else { show('game'); renderGame(); }
}

// ---------------- home ----------------
$('name').value = localStorage.getItem('hh-name') || '';
const codeInPath = location.pathname.match(/^\/([A-Za-z]{5})$/);
if (codeInPath) $('joinCode').value = codeInPath[1].toUpperCase();

function needName() {
  const n = $('name').value.trim();
  if (!n) { toast(t('Enter your name first')); $('name').focus(); return null; }
  localStorage.setItem('hh-name', n);
  return n;
}
$('btnCreate').onclick = () => { const n = needName(); if (n) { saveSession(null); send('create', { name: n }); } };
$('btnJoin').onclick = () => {
  const n = needName(); if (!n) return;
  const code = $('joinCode').value.trim().toUpperCase();
  if (code.length !== 5) return toast(t('Invite codes have 5 letters'));
  saveSession(null);
  send('join', { code, name: n });
};
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoin').click(); });
$('btnRules').onclick = openRules;
document.querySelectorAll('.js-rules').forEach(b => b.onclick = openRules);

// ---------------- lobby ----------------
$('btnLeave').onclick = () => { if (confirm(t('Leave this room?'))) send('leave'); };
$('btnShare').onclick = async () => {
  const url = `${location.origin}/${state.code}`;
  const text = t('Join my Halcyon House game! Code: {code}', { code: state.code });
  if (navigator.share) { try { await navigator.share({ title: 'Halcyon House', text, url }); return; } catch {} }
  try { await navigator.clipboard.writeText(url); toast(t('Invite link copied')); } catch { prompt(t('Copy this link:'), url); }
};
$('btnStart').onclick = () => send('start');

function renderLobby() {
  $('lobbyCode').textContent = state.code;
  $('playerCount').textContent = `(${state.players.length}/6)`;
  $('lobbyPlayers').innerHTML = state.players.map(p => `
    <li>${tokDot(p.suspect)}<span class="pname">${esc(p.name)}${p.id === state.you ? ` (${t('you')})` : ''}
      <div class="muted" style="font-size:12px">${p.suspect ? esc(nm(p.suspect)) : t('choosing…')}</div></span>
      ${p.id === state.hostId ? `<span class="badge gold">${t('host')}</span>` : ''}
      ${!p.connected ? `<span class="badge red">${t('offline')}</span>` : ''}
      ${isHost() && p.id !== state.you ? `<button class="btn small ghost" data-kick="${p.id}">✕</button>` : ''}
    </li>`).join('');
  $('lobbyPlayers').querySelectorAll('[data-kick]').forEach(b => b.onclick = () => {
    if (confirm(t('Remove {name}?', { name: pName(b.dataset.kick) }))) send('kick', { playerId: b.dataset.kick });
  });

  const mine = me()?.suspect;
  $('suspectPick').innerHTML = SUSPECTS.map(s => {
    const owner = state.players.find(p => p.suspect === s.id);
    const taken = owner && owner.id !== state.you;
    return `<button class="sus ${mine === s.id ? 'mine' : ''}" data-s="${s.id}" ${taken ? 'disabled' : ''}>
      ${tokDot(s.id)}<span>${esc(nm(s.id))}${taken ? `<br><span class="muted">${esc(owner.name)}</span>` : ''}</span></button>`;
  }).join('');
  $('suspectPick').querySelectorAll('[data-s]').forEach(b => b.onclick = () => send('pickSuspect', { suspect: b.dataset.s }));

  const st = state.settings;
  const host = isHost();
  const sel = (key, opts, val) => host
    ? `<select data-set="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`).join('')}</select>`
    : `<b>${opts.find(([v]) => String(v) === String(val))?.[1]}</b>`;
  $('settingsBox').innerHTML = `
    <div class="setting"><span>${t('Game mode')}</span>${sel('mode', Object.values(MODES).map(m => [m.id, t(m.name)]), st.mode)}</div>
    <div class="setting"><span>${t('Dealing')}</span>${sel('dealMode', [['classic', t('Deal all cards')], ['even', t('Even deal + face-up')]], st.dealMode)}</div>
    <div class="setting"><span>${t('Dice')}</span>${sel('dice', [[2, t('Two dice')], [1, t('One die')]], st.dice)}</div>
    <div class="setting"><span>${t('Showing cards')}</span>${sel('autoShow', [[false, t('Always choose')], [true, t('Auto if only one')]], st.autoShow)}</div>
    <div class="setting"><span>${t('Turn timer')}</span>${sel('turnTimer', [[0, t('Off')], ...[60, 90, 120].map(n => [n, t('{n} s', { n })])], st.turnTimer)}</div>`;
  $('settingsBox').querySelectorAll('[data-set]').forEach(s => s.onchange = () => {
    const k = s.dataset.set; let v = s.value;
    if (k === 'dice' || k === 'turnTimer') v = Number(v);
    if (k === 'autoShow') v = v === 'true';
    send('settings', { settings: { [k]: v } });
  });

  $('btnStart').classList.toggle('hidden', !host);
  $('btnStart').disabled = state.players.length < 2;
  $('lobbyWait').textContent = host
    ? (state.players.length < 2 ? t('Waiting for at least one more player… (3–6 is best)') : t('{n} players ready', { n: state.players.length }))
    : t('Waiting for {name} to start the game…', { name: pName(state.hostId) });
}

// ---------------- game ----------------
$('gameCode').onclick = () => toast(t('Room code: {code}', { code: state?.code }));
document.querySelectorAll('.tabbar button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
function setTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab').forEach(el => el.classList.toggle('active', el.id === 'tab-' + tab));
  if (tab === 'log') { $('logDot').classList.add('hidden'); const l = $('logList'); l.scrollTop = l.scrollHeight; }
}
$('btnZoom').onclick = () => {
  const w = $('boardWrap');
  w.classList.toggle('zoom');
  $('btnZoom').textContent = t(w.classList.contains('zoom') ? '🔍 Fit' : '🔍 Zoom');
  if (w.classList.contains('zoom')) scrollToMe();
};
$('chatForm').onsubmit = (e) => {
  e.preventDefault();
  const msg = $('chatInput').value.trim();
  if (msg) send('chat', { text: msg });
  $('chatInput').value = '';
};

function myTurn() { return state.status === 'playing' && state.game.current === state.you; }

function renderGame() {
  const g = state.game;
  const cur = pById(g.current);
  // header
  if (state.status === 'over') {
    $('turnInfo').innerHTML = `<span>${t('🏁 Game over')}</span>`;
  } else {
    $('turnInfo').innerHTML = `${tokDot(cur?.suspect)}<span>${myTurn() ? t('Your turn') : t("{name}'s turn", { name: esc(cur?.name) })}</span>`;
  }
  $('gameCode').textContent = state.code;

  // turn notification
  const key = g.turnNo + ':' + g.current;
  if (key !== prevTurnKey) {
    selectedCell = null;
    if (myTurn() && prevTurnKey !== null) { vib(200); toast(t('🎲 It’s your turn!')); }
    prevTurnKey = key;
  }

  detectEvents(g, cur);
  renderBanner();
  renderBoard();
  renderActions();
  renderNotes();
  renderCards();
  renderLog();
  updateTimer();

  // mandatory modals
  if (g.mustShow && modalKind !== 'show') openShowModal();
  if (!g.mustShow && modalKind === 'show') closeModal();
  if (state.status === 'over' && !overShown) { overShown = true; afterSplash(openGameOver); }
  if (modalKind && ['suggest', 'accuse'].includes(modalKind) && !myTurn()) closeModal();
}

function renderBanner() {
  const s = state.game.suggestion;
  const b = $('suggestBanner');
  if (!s || state.status !== 'playing') { b.classList.add('hidden'); return; }
  let res;
  if (s.shownBy) res = s.by === state.you ? t('{a} showed a card to you.', { a: esc(pName(s.shownBy)) }) : t('{a} showed a card to {b}.', { a: esc(pName(s.shownBy)), b: esc(pName(s.by)) });
  else if (s.noRefute) res = t('No one could refute!');
  else res = s.refuter === state.you ? t('Waiting for <b>you</b> to show a card…') : t('Waiting for {x} to show a card…', { x: esc(pName(s.refuter)) });
  b.innerHTML = `🔎 ${esc(pName(s.by))}: <b>${esc(sn(s.suspect))}</b> · <b>${esc(nm(s.weapon))}</b> · <b>${esc(nm(s.room))}</b> — ${res}`;
  b.classList.remove('hidden');
}

// ---------------- board (SVG) ----------------
let staticSvg = null;
function buildStatic() {
  let s = '';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = cellAt(x, y);
    if (c === 'corridor') s += `<rect class="cell" x="${x}" y="${y}" width="1" height="1"/>`;
    else if (c === 'blocked') s += `<rect class="cell blocked" x="${x}" y="${y}" width="1" height="1"/>`;
  }
  for (const r of ROOMS) {
    const [x0, y0, x1, y1] = r.rect;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    s += `<rect class="room-rect" x="${x0 + .05}" y="${y0 + .05}" width="${w - .1}" height="${h - .1}" rx=".3" fill="${r.color}"/>`;
    s += `<text class="room-icon" x="${x0 + w / 2}" y="${y0 + h / 2 + .6}">${r.icon}</text>`;
    s += `<text class="room-label" x="${x0 + w / 2}" y="${y0 + .85}">${esc(upper(nm(r.id)))}</text>`;
    for (const [dx, dy] of r.doors) {
      // door marker on shared edge
      if (dx === x0 - 1) s += `<rect class="door" x="${x0 - .08}" y="${dy + .15}" width=".22" height=".7"/>`;
      else if (dx === x1 + 1) s += `<rect class="door" x="${x1 + 1 - .14}" y="${dy + .15}" width=".22" height=".7"/>`;
      else if (dy === y0 - 1) s += `<rect class="door" x="${dx + .15}" y="${y0 - .08}" width=".7" height=".22"/>`;
      else if (dy === y1 + 1) s += `<rect class="door" x="${dx + .15}" y="${y1 + 1 - .14}" width=".7" height=".22"/>`;
    }
    if (PASSAGES[r.id]) {
      const top = y0 === 0, left = x0 === 0;
      const px = left ? x0 + .25 : x1 + .75, py = y1 + .78;
      s += `<text class="passage" x="${px}" y="${py}" text-anchor="${left ? 'start' : 'end'}">⇲ ${esc(nm(PASSAGES[r.id]))}</text>`;
    }
  }
  for (const sus of SUSPECTS) {
    const [x, y] = STARTS[sus.id];
    s += `<rect class="startsq" x="${x + .1}" y="${y + .1}" width=".8" height=".8" rx=".15" stroke="${sus.color}"/>`;
  }
  return s;
}

function roomSlots(roomId) {
  const [x0, y0, x1, y1] = ROOM_BY_ID[roomId].rect;
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function renderBoard() {
  if (!staticSvg) staticSvg = buildStatic();
  const g = state.game;
  const mySus = me()?.suspect;
  let dyn = '';

  // reach highlights
  const reach = myTurn() && g.phase === 'moving' && !diceAnim ? g.reach : null;
  if (reach) {
    for (const rid of reach.rooms) {
      const [x0, y0, x1, y1] = ROOM_BY_ID[rid].rect;
      dyn += `<rect class="reach-room" data-room="${rid}" x="${x0 + .1}" y="${y0 + .1}" width="${x1 - x0 + .8}" height="${y1 - y0 + .8}" rx=".3"/>`;
    }
    for (const k of reach.cells) {
      const [x, y] = k.split(',').map(Number);
      const sel = selectedCell === k;
      dyn += `<rect class="reach" data-cell="${k}" x="${x + .06}" y="${y + .06}" width=".88" height=".88" rx=".12" ${sel ? 'style="fill:rgba(217,180,90,.9);stroke:#fff"' : ''}/>`;
    }
  }

  // weapons in rooms (row under the label)
  const byRoomW = {};
  for (const [wid, rid] of Object.entries(g.weapons)) (byRoomW[rid] ||= []).push(wid);
  for (const [rid, ws] of Object.entries(byRoomW)) {
    const r = roomSlots(rid);
    const step = Math.min(.9, (r.w - .4) / ws.length);
    const sx = r.x0 + r.w / 2 - (step * (ws.length - 1)) / 2;
    ws.forEach((wid, i) => {
      dyn += `<text class="weapon-txt" data-w="${wid}" x="${sx + i * step}" y="${r.y0 + 1.65}">${WEAPON_BY_ID[wid].icon}</text>`;
    });
  }

  // suspect tokens
  const byRoomS = {};
  for (const s of SUSPECTS) {
    const pos = g.positions[s.id];
    if (pos.room) (byRoomS[pos.room] ||= []).push(s.id);
  }
  const tokenSvg = (sid, cx, cy, r = .4) => {
    const sus = SUSPECT_BY_ID[sid];
    const owner = state.players.find(p => p.suspect === sid);
    const cls = sid === mySus ? 'token me' : 'token';
    const op = owner?.eliminated ? ' opacity=".55"' : '';
    return `<g data-tok="${sid}"${op}><circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}" fill="${sus.color}"/>` +
      `<text class="token-txt" x="${cx}" y="${cy}">${sn(sid).slice(0, 2)}</text></g>`;
  };
  for (const s of SUSPECTS) {
    const pos = g.positions[s.id];
    if (!pos.room) dyn += tokenSvg(s.id, pos.x + .5, pos.y + .5);
  }
  for (const [rid, list] of Object.entries(byRoomS)) {
    const r = roomSlots(rid);
    const perRow = Math.max(1, Math.floor((r.w - .2) / .95));
    list.forEach((sid, i) => {
      const row = Math.floor(i / perRow), col = i % perRow;
      const inRow = Math.min(perRow, list.length - row * perRow);
      const cx = r.x0 + r.w / 2 - (.95 * (inRow - 1)) / 2 + col * .95;
      const cy = r.y0 + 2.65 + row * .95;
      dyn += tokenSvg(sid, cx, Math.min(cy, r.y1 + .5), .4);
    });
  }

  $('board').innerHTML = `<svg viewBox="-.1 -.1 ${W + .2} ${H + .2}" xmlns="http://www.w3.org/2000/svg">${staticSvg}${dyn}</svg>`;

  // legend
  $('legend').innerHTML = g.order.map(pid => {
    const p = pById(pid);
    return `<span class="lg ${pid === state.you ? 'me' : ''}">${tokDot(p.suspect)}${esc(p.name)}${p.eliminated ? ' ✗' : ''}${!p.connected ? ' 📴' : ''}</span>`;
  }).join('');
}

$('board').addEventListener('click', (e) => {
  if (!state?.game) return;
  const el = e.target.closest('[data-cell],[data-room],[data-tok],[data-w]');
  if (!el) return;
  if (el.dataset.room) { doMove({ room: el.dataset.room }); return; }
  if (el.dataset.cell) {
    if (selectedCell === el.dataset.cell) { const [x, y] = el.dataset.cell.split(',').map(Number); doMove({ x, y }); }
    else { selectedCell = el.dataset.cell; renderBoard(); renderActions(); }
    return;
  }
  if (el.dataset.tok) {
    const owner = state.players.find(p => p.suspect === el.dataset.tok);
    toast(`${nm(el.dataset.tok)}${owner ? ' — ' + owner.name : ''}`);
  }
  if (el.dataset.w) toast(nm(el.dataset.w));
});

function doMove(target) { selectedCell = null; send('move', { target }); }

function scrollToMe() {
  const pos = state?.game?.positions[me()?.suspect];
  if (!pos) return;
  const w = $('boardWrap');
  let x = pos.x, y = pos.y;
  if (pos.room) { const [x0, y0, x1, y1] = ROOM_BY_ID[pos.room].rect; x = (x0 + x1) / 2; y = (y0 + y1) / 2; }
  requestAnimationFrame(() => {
    const cell = $('board').clientWidth / W;
    w.scrollTo({ left: x * cell - w.clientWidth / 2, top: y * cell - w.clientHeight / 2, behavior: 'smooth' });
  });
}

// ---------------- actions ----------------
function renderActions() {
  const g = state.game;
  const a = $('actions');
  const cur = pById(g.current);
  const mine = me();
  const btn = (act, label, cls = '') => `<button class="btn ${cls}" data-act="${act}">${label}</button>`;
  let h = '';

  if (state.status === 'over') {
    const w = pById(g.winner);
    h = `<div class="msg">${w ? t('🏆 <b>{name}</b> solved the case!', { name: esc(w.name) }) : t('The murderer escaped.')}</div>`;
    h += `<div class="row">${btn('reveal', t('See solution'))}${isHost() ? btn('again', t('Play again'), 'primary') + btn('lobby', t('Lobby')) : ''}${btn('leave', t('Leave'), 'ghost')}</div>`;
  } else if (myTurn() && diceAnim && (g.phase === 'start' || g.phase === 'moving')) {
    h = `<div class="msg dice-wait">${t('🎲 Rolling…')}</div>`;
  } else if (myTurn()) {
    const myPos = g.positions[mine.suspect];
    switch (g.phase) {
      case 'start':
        h = `<div class="msg">${myPos.room ? t('Your turn — you are in the <b>{room}</b>', { room: esc(nm(myPos.room)) }) : t('Your turn')}</div><div class="row">${btn('roll', t('🎲 Roll dice'), 'primary')}`;
        if (g.canPassage) h += btn('passage', t('⇲ Passage to {room}', { room: esc(nm(PASSAGES[myPos.room])) }));
        if (g.canStay) h += btn('stay', t('🔎 Stay & suggest'));
        h += `</div><div class="row">${btn('accuse', t('⚖️ Accuse'), 'danger')}${btn('end', t('End turn'), 'ghost')}</div>`;
        break;
      case 'moving': {
        const nothing = !g.reach.cells.length && !g.reach.rooms.length;
        h = `<div class="msg"><span class="dice">${g.dice.map(d => DICE[d]).join('')}</span> ${t('Move up to <b>{n}</b> squares{extra}', { n: g.steps, extra: nothing ? t(' — but you are blocked!') : t(': tap a green square or room') })}</div>`;
        if (g.reach.rooms.length) h += `<div class="roombtns">${g.reach.rooms.map(r => `<button class="btn small" data-room="${r}">${ROOM_BY_ID[r].icon} ${esc(nm(r))}</button>`).join('')}</div>`;
        h += `<div class="row">${selectedCell ? btn('moveSel', t('Move here'), 'primary') : ''}${btn('accuse', t('⚖️ Accuse'), 'danger')}${btn('end', t('End turn'), 'ghost')}</div>`;
        break;
      }
      case 'moved':
        h = `<div class="msg">${t('You moved. Not in a room, so no suggestion this turn.')}</div><div class="row">${btn('accuse', t('⚖️ Accuse'), 'danger')}${btn('end', t('End turn'), 'primary')}</div>`;
        break;
      case 'inRoom':
        h = `<div class="msg">${t('You are in the <b>{room}</b>.', { room: esc(nm(myPos.room)) })}</div><div class="row">${btn('suggest', t('🔎 Make a suggestion'), 'primary')}</div><div class="row">${btn('accuse', t('⚖️ Accuse'), 'danger')}${btn('end', t('End turn'), 'ghost')}</div>`;
        break;
      case 'refuting':
        h = `<div class="msg">${t('Waiting for <b>{name}</b> to show you a card…', { name: esc(pName(g.refuter)) })}</div>`;
        if (!pById(g.refuter)?.connected && canModerate()) h += `<div class="row">${btn('autoshow', t('They are offline — auto-show'))}</div>`;
        break;
      case 'suggested':
        h = `<div class="msg">${g.suggestion.noRefute ? t('Nobody could refute your suggestion! 🤔') : t('{name} showed you a card (see Cards tab).', { name: esc(pName(g.suggestion.shownBy)) })}</div><div class="row">${btn('accuse', t('⚖️ Accuse'), 'danger')}${btn('end', t('End turn'), 'primary')}</div>`;
        break;
    }
  } else {
    const what = t({ start: 'is starting their turn', moving: 'is moving', moved: 'has moved', inRoom: 'is in a room', refuting: 'made a suggestion', suggested: 'is thinking…' }[g.phase] || '');
    h = `<div class="msg">${mine?.eliminated ? t('❌ You are out, but you still show cards. ') : ''}<b>${esc(cur?.name)}</b> ${what}</div>`;
    const row = [];
    if (g.mustShow) row.push(btn('showcard', t('🃏 Show a card'), 'primary'));
    if (canModerate()) {
      if (g.phase === 'refuting' && !pById(g.refuter)?.connected) row.push(btn('autoshow', t('Auto-show for {name}', { name: esc(pName(g.refuter)) })));
      else if (!cur?.connected) row.push(btn('skip', t('Skip {name} (offline)', { name: esc(cur?.name) })));
    }
    if (row.length) h += `<div class="row">${row.join('')}</div>`;
  }
  a.innerHTML = h;
  a.querySelectorAll('[data-room]').forEach(b => b.onclick = () => doMove({ room: b.dataset.room }));
  a.querySelectorAll('[data-act]').forEach(b => b.onclick = () => onAction(b.dataset.act));
}

function onAction(act) {
  switch (act) {
    case 'roll': if (diceAnim) break; startDice(state.settings.dice, t('Rolling…'), true); send('roll'); break;
    case 'passage': send('passage'); break;
    case 'stay': send('stay'); break;
    case 'end': send('endTurn'); break;
    case 'suggest': openPicker('suggest'); break;
    case 'accuse': openPicker('accuse'); break;
    case 'moveSel': { const [x, y] = selectedCell.split(',').map(Number); doMove({ x, y }); break; }
    case 'autoshow': send('hostAutoShow'); break;
    case 'skip': if (confirm(t('Skip this player’s turn?'))) send('hostSkip'); break;
    case 'showcard': openShowModal(); break;
    case 'reveal': openGameOver(); break;
    case 'again': closeModal(); overShown = false; send('start'); break;
    case 'lobby': closeModal(); send('toLobby'); break;
    case 'leave': if (confirm(t('Leave this room?'))) send('leave'); break;
  }
}

// ---------------- timer ----------------
function updateTimer() {
  const el = $('timer');
  const end = state?.game?.turnEndsAt;
  if (!end || state.status !== 'playing') { el.classList.add('hidden'); return; }
  const left = Math.max(0, Math.ceil((end - (Date.now() + clockOffset)) / 1000));
  el.textContent = t('⏱ {n}s', { n: left });
  el.classList.toggle('low', left <= 10);
  el.classList.remove('hidden');
}
setInterval(updateTimer, 500);

// ---------------- notes ----------------
const MARKS = ['', 'x', 'y', 'q'];
const MARK_TXT = { '': '', x: '✗', y: '✓', q: '?' };
function notesKey() { return `hh-notes-${state.code}-${state.you}-${[...state.hand].sort().join('.')}`; }
function loadNotes() {
  const k = notesKey();
  let n = JSON.parse(localStorage.getItem(k) || 'null');
  if (!n) {
    n = { cells: {}, text: '' };
    for (const c of state.hand) {
      n.cells[c] = {};
      for (const pid of state.game.order) n.cells[c][pid] = pid === state.you ? 'y' : 'x';
    }
    for (const c of state.game.faceUp) {
      n.cells[c] = {};
      for (const pid of state.game.order) n.cells[c][pid] = 'x';
    }
    localStorage.setItem(k, JSON.stringify(n));
  }
  // apply cards shown to me
  for (const s of state.shownToMe) {
    n.cells[s.card] ||= {};
    if (!n.cells[s.card][s.by]) n.cells[s.card][s.by] = 'y';
  }
  return n;
}
function saveNotes(n) { localStorage.setItem(notesKey(), JSON.stringify(n)); }
function rowSummary(n, cid) {
  const row = n.cells[cid] || {};
  const v = Object.values(row);
  if (v.includes('y')) return 'y';
  if (v.includes('q')) return 'q';
  return '';
}

let pen = localStorage.getItem('hh-pen') || 'cycle';
const PENS = [['cycle', '🔁'], ['x', '✗'], ['y', '✓'], ['q', '?'], ['', '⌫']];

function notesLabel(c) {
  if (c.type === 'suspect') return `${tokDot(c.id, 14)} ${esc(sn(c.id))}`;
  const icon = c.type === 'weapon' ? WEAPON_BY_ID[c.id].icon : ROOM_BY_ID[c.id].icon;
  return `<span class="ni">${icon}</span> ${esc(nm(c.id))}`;
}

function renderNotes() {
  const el = $('tab-notes');
  if (activeTab !== 'notes' && el.dataset.ready) return;
  const n = loadNotes();
  const cols = state.game.order;
  const head = `<thead><tr><th class="nmh"></th>${cols.map(pid => { const p = pById(pid); return `<th class="col">${tokDot(p.suspect)}<span>${esc(p.name.slice(0, 5))}</span></th>`; }).join('')}</tr></thead>`;
  const group = (title, list) => `<tr><th class="group" colspan="${cols.length + 1}">${title}</th></tr>` + list.map(c => {
    const mine = state.hand.includes(c.id), face = state.game.faceUp.includes(c.id);
    return `<tr><td class="nm ${mine ? 'mine' : ''} ${face ? 'face' : ''}" style="--c:${itemColor(c.id)}">${notesLabel(c)}</td>${cols.map(pid => {
      const m = n.cells[c.id]?.[pid] || '';
      return `<td class="mark" data-c="${c.id}" data-p="${pid}"><span class="box ${m}">${MARK_TXT[m]}</span></td>`;
    }).join('')}</tr>`;
  }).join('');
  const scroll = el.scrollTop;
  el.innerHTML = `
    <div class="penbar">${PENS.map(([k, label]) => `<button class="pen pen-${k || 'clear'} ${pen === k ? 'on' : ''}" data-pen="${k}">${label}</button>`).join('')}</div>
    <div class="notes-help">${t('Pick a pen, then tap the boxes. 🔁 cycles ✗ → ✓ → ?')}</div>
    <table class="notes-table">${head}<tbody>
      ${group(t('Who?'), ALL_CARDS.filter(c => c.type === 'suspect'))}
      ${group(t('With what?'), ALL_CARDS.filter(c => c.type === 'weapon'))}
      ${group(t('Where?'), ALL_CARDS.filter(c => c.type === 'room'))}
    </tbody></table>
    <h3>${t('Notes')}</h3>
    <textarea id="freeNotes" placeholder="${t('Anything you noticed…')}">${esc(n.text)}</textarea>`;
  el.scrollTop = scroll;
  el.dataset.ready = '1';
  el.querySelectorAll('.pen').forEach(b => b.onclick = () => {
    pen = b.dataset.pen;
    localStorage.setItem('hh-pen', pen);
    el.querySelectorAll('.pen').forEach(x => x.classList.toggle('on', x === b));
  });
  el.querySelectorAll('.mark').forEach(td => td.onclick = () => {
    const nn = loadNotes();
    nn.cells[td.dataset.c] ||= {};
    const cur = nn.cells[td.dataset.c][td.dataset.p] || '';
    let next;
    if (pen === 'cycle') next = MARKS[(MARKS.indexOf(cur) + 1) % MARKS.length];
    else next = cur === pen ? '' : pen; // tapping the same mark again clears it
    nn.cells[td.dataset.c][td.dataset.p] = next;
    saveNotes(nn);
    const box = td.firstElementChild;
    box.className = `box ${next} pop`;
    box.textContent = MARK_TXT[next];
    vib(10);
  });
  $('freeNotes').oninput = (e) => { const nn = loadNotes(); nn.text = e.target.value; saveNotes(nn); };
}
document.querySelector('[data-tab="notes"]').addEventListener('click', () => { if (state?.game) { $('tab-notes').dataset.ready = ''; renderNotes(); } });

// ---------------- cards ----------------
function cardHtml(id, extra = '') {
  const c = CARD_BY_ID[id];
  const col = itemColor(id);
  return `<div class="gcard ${c.type} ${isLight(col) ? 'light' : ''} ${extra}" data-card="${id}" style="--c:${col};--tc:${TYPE_COLOR[c.type]}">` +
    `<div class="ty">${t(c.type)}</div><div class="ic">${cardIcon(id)}</div><div class="cn">${esc(nm(id))}</div></div>`;
}
function renderCards() {
  const g = state.game;
  let h = `<h3 style="margin-top:4px">${t('Your cards ({n})', { n: state.hand.length })}</h3><div class="hand">${state.hand.map(c => cardHtml(c)).join('') || `<span class="muted">${t('No cards')}</span>`}</div>`;
  if (g.faceUp.length) h += `<h3>${t('Face-up cards (everyone sees these)')}</h3><div class="hand">${g.faceUp.map(c => cardHtml(c, 'dim')).join('')}</div>`;
  h += `<h3>${t('Cards shown to you')}</h3>`;
  h += state.shownToMe.length
    ? `<ul class="hist">${state.shownToMe.slice().reverse().map(s => `<li>${t('Turn {n}: <b>{by}</b> showed <b>{card}</b>', { n: s.turn, by: esc(pName(s.by)), card: esc(nm(s.card)) })}</li>`).join('')}</ul>`
    : `<div class="muted">${t('Nothing yet. Make suggestions to see other players’ cards.')}</div>`;
  if (state.knownSolution) {
    const s = state.knownSolution;
    h += `<h3>${t('The truth (you accused wrongly)')}</h3><div class="muted">${esc(nm(s.suspect))} · ${esc(nm(s.weapon))} · ${esc(nm(s.room))}</div>`;
  }
  h += `<h3>${t('Players')}</h3><ul class="plist">${g.order.map(pid => { const p = pById(pid); return `<li>${tokDot(p.suspect)}<span class="pname">${esc(p.name)}<div class="muted" style="font-size:12px">${esc(nm(p.suspect))} · ${t('{n} cards', { n: p.handCount })}</div></span>${p.eliminated ? `<span class="badge red">${t('out')}</span>` : ''}${!p.connected ? `<span class="badge">${t('offline')}</span>` : ''}</li>`; }).join('')}</ul>`;
  h += `<div style="margin-top:16px;display:flex;gap:8px"><button class="btn small ghost js-rules2">${t('Rules')}</button><button class="btn small ghost js-settings">${t('⚙️ Settings')}</button><button class="btn small ghost js-lang">${LANGS[otherLang()]}</button><button class="btn small ghost js-leave2">${t('Leave game')}</button></div>`;
  $('tab-cards').innerHTML = h;
  bindLang($('tab-cards'));
  $('tab-cards').querySelector('.js-rules2').onclick = openRules;
  $('tab-cards').querySelector('.js-settings').onclick = openSettings;
  $('tab-cards').querySelector('.js-leave2').onclick = () => { if (confirm(t('Leave the game? Your seat stays (others can skip your turns), but you cannot rejoin.'))) { send('leave'); } };
}

// ---------------- log ----------------
function renderLog() {
  const l = $('logList');
  const atBottom = l.scrollHeight - l.scrollTop - l.clientHeight < 40;
  l.innerHTML = state.log.map(e => `<div class="e ${e.kind}">${esc(logText(e))}</div>`).join('');
  if (atBottom || activeTab !== 'log') l.scrollTop = l.scrollHeight;
  if (state.log.length !== lastLogLen && activeTab !== 'log' && lastLogLen) {
    const last = state.log[state.log.length - 1];
    if (last?.kind === 'chat') $('logDot').classList.remove('hidden');
  }
  lastLogLen = state.log.length;
}

// ---------------- modals ----------------
function openModal(kind, html) {
  modalKind = kind;
  $('sheet').innerHTML = html;
  $('modal').classList.remove('hidden');
}
function closeModal() { modalKind = null; $('modal').classList.add('hidden'); $('sheet').innerHTML = ''; }
$('modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && modalKind !== 'show') closeModal(); });

function openPicker(kind) {
  const accuse = kind === 'accuse';
  const g = state.game;
  const room = g.positions[me().suspect].room;
  const n = loadNotes();
  const sel = { suspect: null, weapon: null, room: accuse ? null : room };
  const pick = (type, list, label) => `<h3>${label}</h3><div class="pick-grid">${list.map(c => {
    const m = rowSummary(n, c.id);
    const ic = c.icon || '';
    return `<button class="pick" data-t="${type}" data-id="${c.id}" style="--c:${itemColor(c.id)}"><span class="ic">${ic}</span>${esc(type === 'suspect' ? sn(c.id) : nm(c.id))}${m ? `<span class="nm ${m}">${MARK_TXT[m]}</span>` : ''}</button>`;
  }).join('')}</div>`;
  let h = accuse
    ? `<h2>${t('⚖️ Accusation')}</h2><div class="sub">${t('If you are wrong, you are out of the game (you still show cards). You may name any room.')}</div>`
    : `<h2>${t('🔎 Suggestion')}</h2><div class="sub">${t('Room: <b>{room}</b>. The suspect and weapon you name will be moved here.', { room: esc(nm(room)) })}</div>`;
  h += pick('suspect', SUSPECTS, t('Who?')) + pick('weapon', WEAPONS, t('With what?'));
  if (accuse) h += pick('room', ROOMS, t('Where?'));
  h += `<div class="foot"><button class="btn ghost" id="pkCancel">${t('Cancel')}</button><button class="btn ${accuse ? 'danger' : 'primary'}" id="pkGo" disabled>${accuse ? t('Accuse!') : t('Suggest')}</button></div>`;
  openModal(kind, h);
  const go = $('pkGo');
  $('sheet').querySelectorAll('.pick').forEach(b => b.onclick = () => {
    sel[b.dataset.t] = b.dataset.id;
    $('sheet').querySelectorAll(`.pick[data-t="${b.dataset.t}"]`).forEach(x => x.classList.toggle('sel', x === b));
    go.disabled = !(sel.suspect && sel.weapon && sel.room);
  });
  $('pkCancel').onclick = closeModal;
  go.onclick = () => {
    if (accuse) {
      const txt = triple(sel.suspect, sel.weapon, sel.room);
      if (!confirm(t('Final accusation:\n{txt}\n\nAre you sure?', { txt }))) return;
      send('accuse', sel);
    } else send('suggest', { suspect: sel.suspect, weapon: sel.weapon });
    closeModal();
  };
}

function openShowModal() {
  const g = state.game;
  if (!g.mustShow) return;
  const s = g.suggestion;
  let chosen = g.mustShow.length === 1 ? g.mustShow[0] : null;
  openModal('show', `<h2>${t('🃏 Show a card')}</h2>
    <div class="sub">${t('<b>{by}</b> suggested {txt}.<br>You must secretly show <b>one</b> of these cards:', { by: esc(pName(s.by)), txt: esc([nm(s.suspect), nm(s.weapon), nm(s.room)].join(', ')) })}</div>
    <div class="hand">${g.mustShow.map(c => cardHtml(c, c === chosen ? 'sel' : '')).join('')}</div>
    <div class="foot"><button class="btn primary" id="showGo" ${chosen ? '' : 'disabled'}>${t('Show to {name}', { name: esc(pName(s.by)) })}</button></div>`);
  $('sheet').querySelectorAll('.gcard').forEach(c => c.onclick = () => {
    chosen = c.dataset.card;
    $('sheet').querySelectorAll('.gcard').forEach(x => x.classList.toggle('sel', x === c));
    $('showGo').disabled = false;
  });
  $('showGo').onclick = () => { send('showCard', { card: chosen }); closeModal(); };
}

function onShown(m) {
  vib(100);
  openModal('shown', `<h2>${t('🤫 {name} shows you…', { name: esc(pName(m.by)) })}</h2>
    <div class="sub">${t('Only you can see this. It has been added to your notes.')}</div>
    <div class="hand" style="grid-template-columns:1fr;max-width:200px;margin:0 auto">${cardHtml(m.card, 'big')}</div>
    <div class="foot"><button class="btn primary" id="okShown">${t('Got it')}</button></div>`);
  $('okShown').onclick = closeModal;
  if (activeTab === 'notes') renderNotes(); else $('tab-notes').dataset.ready = '';
}

function onWrong(m) {
  const s = m.solution;
  openModal('wrong', `<h2>${t('❌ Wrong accusation')}</h2>
    <div class="sub">${t('You are out of the game. Keep it secret! You will still show cards when others make suggestions.')}</div>
    <div class="reveal">${cardHtml(s.suspect)}${cardHtml(s.weapon)}${cardHtml(s.room)}</div>
    <div class="foot"><button class="btn primary" id="okWrong">${t('OK')}</button></div>`);
  $('okWrong').onclick = closeModal;
}

function openGameOver() {
  const g = state.game;
  const s = g.solution;
  const w = pById(g.winner);
  openModal('over', `<h2>${w ? t('🏆 {name} wins!', { name: esc(w.name) }) : t('🕯️ The murderer escaped')}</h2>
    <div class="sub">${t('The case file contained:')}</div>
    <div class="reveal">${cardHtml(s.suspect)}${cardHtml(s.weapon)}${cardHtml(s.room)}</div>
    <div class="foot">${isHost() ? `<button class="btn primary" id="goAgain">${t('Play again')}</button><button class="btn" id="goLobby">${t('Lobby')}</button>` : ''}<button class="btn ghost" id="goClose">${t('Close')}</button></div>`);
  $('goClose').onclick = closeModal;
  if (isHost()) { $('goAgain').onclick = () => onAction('again'); $('goLobby').onclick = () => onAction('lobby'); }
}

function openRules() {
  openModal('rules', `<div class="rules">${RULES[getLang()] || RULES.en}
  <div class="foot"><button class="btn primary" id="rulesOk">${t('Got it')}</button></div></div>`);
  $('rulesOk').onclick = closeModal;
}

// ---------------- sound effects (generated, no files) ----------------
let actx = null;
function audio() {
  if (!prefs.sound) return null;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch { return null; }
  return actx;
}
function clack(when, vol = .25) {
  const a = audio(); if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * .05), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1600 + Math.random() * 2000; f.Q.value = 3;
  const gn = a.createGain(); gn.gain.value = vol;
  src.connect(f).connect(gn).connect(a.destination);
  src.start(a.currentTime + when);
}
function tone(freq, when, dur = .25, type = 'triangle', vol = .14) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), gn = a.createGain();
  o.type = type; o.frequency.value = freq;
  const t0 = a.currentTime + when;
  gn.gain.setValueAtTime(0, t0);
  gn.gain.linearRampToValueAtTime(vol, t0 + .02);
  gn.gain.exponentialRampToValueAtTime(.001, t0 + dur);
  o.connect(gn).connect(a.destination);
  o.start(t0); o.stop(t0 + dur + .05);
}
const rattleSound = (dur) => { for (let w = 0; w < dur; w += .05 + Math.random() * .07) clack(w, .08 + Math.random() * .12); };
const landSound = () => { clack(0, .45); clack(.08, .3); };
function fanfare(kind) {
  const seq = {
    card: [[659, 0], [988, .12, .4]],
    none: [[220, 0, .5, 'sawtooth', .06], [208, .3, .5, 'sawtooth', .06], [185, .6, 1, 'sawtooth', .07]],
    wrong: [[392, 0], [311, .16], [233, .32, .6]],
    win: [[523, 0], [659, .12], [784, .24], [1047, .36, .8]],
  }[kind] || [];
  seq.forEach(([f, w, d, ty, v]) => tone(f, w, d, ty, v));
}

// ---------------- dice animation ----------------
// Cube faces: front 1, bottom 2, right 3, left 4, top 5, back 6. FACE_ROT turns the cube so that value faces the viewer.
const FACE_ROT = { 1: [0, 0], 2: [90, 0], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 6: [0, 180] };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieHtml = () => `<div class="die-wrap"><div class="die tumbling">${[1, 2, 3, 4, 5, 6].map(v =>
  `<div class="face f${v}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? 'p' : ''}"></i>`).join('')}</div>`).join('')}</div></div>`;
let diceAnim = null;      // {started, key, landed, local, timers}
let lastRollKey = null;

function startDice(count, caption, local) {
  if (!prefs.dice) return;
  let ov = $('diceOv');
  if (!ov) { ov = document.createElement('div'); ov.id = 'diceOv'; document.body.appendChild(ov); }
  ov.className = 'dice-ov' + (local ? '' : ' passive');
  ov.innerHTML = `<div class="dice-cap">${esc(caption)}</div><div class="dice-row">${Array.from({ length: count }, dieHtml).join('')}</div><div class="dice-total"></div>`;
  ov.onclick = () => { if (diceAnim?.landed) finishDice(); };
  rattleSound(1.1);
  vib([25, 40, 25, 40, 25, 40, 25]);
  diceAnim = { started: Date.now(), key: null, landed: false, local, timers: [] };
  diceAnim.timers.push(setTimeout(() => { if (diceAnim && !diceAnim.key) finishDice(); }, 5000)); // e.g. the server refused the roll
}

function landDice(key, dice) {
  const a = diceAnim;
  a.key = key;
  const wait = Math.max(0, 1150 - (Date.now() - a.started)); // always tumble at least ~1 s
  a.timers.push(setTimeout(() => {
    const ov = $('diceOv');
    ov.querySelectorAll('.die').forEach((d, i) => {
      const [rx, ry] = FACE_ROT[dice[i]];
      d.classList.remove('tumbling');
      void d.offsetWidth;
      d.style.transform = `rotateX(${720 + rx}deg) rotateY(${720 + ry}deg)`;
    });
    a.timers.push(setTimeout(() => {
      landSound();
      vib(70);
      const total = dice.reduce((x, y) => x + y, 0);
      ov.querySelector('.dice-total').innerHTML = dice.length > 1 ? `<span>${dice.join(' + ')} =</span> <b>${total}</b>` : `<b>${total}</b>`;
      ov.classList.add('landed');
      a.landed = true;
      a.timers.push(setTimeout(finishDice, a.local ? 1400 : 1200));
    }, 750));
  }, wait));
}

function finishDice() {
  if (!diceAnim) return;
  diceAnim.timers.forEach(clearTimeout);
  diceAnim = null;
  const ov = $('diceOv');
  if (ov) { ov.classList.add('out'); setTimeout(() => ov.classList.contains('out') && (ov.className = 'dice-ov hidden'), 300); }
  if (state?.game) { renderBoard(); renderActions(); }
}

// ---------------- big alerts ----------------
const splashQ = [];
const afterSplashFns = [];
let splashOn = false;
function splash(kind, title, sub) {
  if (!prefs.alerts) { toast(sub ? `${title} — ${sub}` : title); return; }
  splashQ.push({ kind, title, sub });
  if (!splashOn) nextSplash();
}
function afterSplash(fn) { if (splashOn) afterSplashFns.push(fn); else fn(); }
function confetti() {
  const cols = ['#ffd54a', '#ff5c8a', '#4fc3f7', '#81c784', '#ba68c8', '#ff8a65'];
  return Array.from({ length: 80 }, (_, i) =>
    `<i class="cf" style="left:${Math.random() * 100}%;background:${cols[i % cols.length]};animation-delay:${(Math.random() * 1.4).toFixed(2)}s;animation-duration:${(2.2 + Math.random() * 1.8).toFixed(2)}s"></i>`).join('');
}
function nextSplash() {
  const s = splashQ.shift();
  if (!s) { splashOn = false; afterSplashFns.splice(0).forEach(f => f()); return; }
  splashOn = true;
  const el = document.createElement('div');
  el.className = `splash ${s.kind}`;
  el.innerHTML = `<div class="rays"></div><div class="st">${esc(s.title)}</div>${s.sub ? `<div class="ss">${esc(s.sub)}</div>` : ''}` +
    `<div class="sh">${t('tap to close')}</div>${s.kind === 'win' || s.kind === 'card' ? confetti() : ''}`;
  document.body.appendChild(el);
  fanfare(s.kind);
  vib(s.kind === 'card' ? [60, 40, 120] : [90, 60, 90, 60, 250]);
  let done = false;
  const close = () => {
    if (done) return;
    done = true;
    el.classList.add('out');
    setTimeout(() => { el.remove(); nextSplash(); }, 350);
  };
  el.onclick = close;
  setTimeout(close, s.kind === 'win' ? 4000 : 2800);
}

// Fire dice / alert effects for things that just happened (never for state we load on (re)connect).
const seenEvents = new Set();
let effectsReady = false;
function detectEvents(g, cur) {
  const gid = g.order.join('.') + '|' + state.hand.join('.');
  const events = [];
  const sg = g.suggestion;
  if (sg) {
    const sk = `${gid}:${g.turnNo}:${sg.by}`;
    if (sg.shownBy) events.push([`card:${sk}`, () => splash('card',
      t('🃏 {name} HAS A CARD!', { name: upper(pName(sg.shownBy)) }),
      sg.by === state.you ? t('{a} secretly showed the card to you only!', { a: pName(sg.shownBy) })
        : t('{a} secretly showed a card to {b}.', { a: pName(sg.shownBy), b: pName(sg.by) }))]);
    if (sg.noRefute) events.push([`none:${sk}`, () => splash('none', t('😱 NO ONE COULD REFUTE!'), t('This might be the truth… time to accuse?'))]);
  }
  for (const p of state.players) {
    if (p.eliminated) events.push([`out:${gid}:${p.id}`, () => splash('wrong', t('❌ WRONG ACCUSATION!'), t('{name} is out of the game.', { name: p.name }))]);
  }
  if (state.status === 'over') {
    const w = pById(g.winner);
    events.push([`over:${gid}`, () => w
      ? splash('win', t('🏆 CASE SOLVED!'), t('{name} found the murderer!', { name: w.name }))
      : splash('wrong', t('🕯️ THE MURDERER ESCAPED!'), t('Everyone accused wrongly.'))]);
  }
  const rollKey = g.dice ? `${gid}:${g.turnNo}:${g.current}` : null;

  if (!effectsReady) { // first state after page load: remember, don't replay
    events.forEach(([k]) => seenEvents.add(k));
    lastRollKey = rollKey;
    effectsReady = true;
    return;
  }
  if (rollKey && rollKey !== lastRollKey) {
    lastRollKey = rollKey;
    if (prefs.dice) {
      if (!diceAnim) startDice(g.dice.length, g.current === state.you ? t('Rolling…') : t('{name} is rolling…', { name: cur?.name }), g.current === state.you);
      if (diceAnim) landDice(rollKey, g.dice);
    }
  }
  for (const [k, fire] of events) if (!seenEvents.has(k)) { seenEvents.add(k); fire(); }
}

// ---------------- settings ----------------
const SETTING_ROWS = [
  ['dice', '🎲', 'Dice roll animation', 'Tumbling 3D dice before the result'],
  ['alerts', '🎆', 'Big alerts & confetti', 'Full-screen flashes for shown cards, accusations and wins'],
  ['sound', '🔊', 'Sound effects', 'Dice rattle and alert jingles'],
  ['vibrate', '📳', 'Vibration', 'Buzz on your turn, rolls and alerts'],
];
function openSettings() {
  openModal('settings', `<h2>${t('⚙️ Settings')}</h2>
    <div class="sub">${t('Saved on this device only.')}</div>
    ${SETTING_ROWS.map(([k, ic, title, desc]) => `<div class="set-row" data-pref="${k}"><span style="font-size:24px">${ic}</span>
      <div class="tx"><b>${t(title)}</b><span>${t(desc)}</span></div><div class="switch ${prefs[k] ? 'on' : ''}"></div></div>`).join('')}
    <div class="foot"><button class="btn primary" id="setOk">${t('Close')}</button></div>`);
  $('sheet').querySelectorAll('.set-row').forEach(r => r.onclick = () => {
    const k = r.dataset.pref;
    prefs[k] = !prefs[k];
    savePrefs();
    r.querySelector('.switch').classList.toggle('on', prefs[k]);
    if (k === 'sound' && prefs.sound) clack(0, .3);
    if (k === 'vibrate' && prefs.vibrate) vib(60);
  });
  $('setOk').onclick = closeModal;
}
document.querySelectorAll('.js-settings').forEach(b => b.onclick = openSettings);

// ---------------- toast ----------------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}

// ---------------- language ----------------
const otherLang = () => (getLang() === 'en' ? 'tr' : 'en');
function bindLang(root) {
  root.querySelectorAll('.js-lang').forEach(b => { b.textContent = LANGS[otherLang()]; b.onclick = switchLang; });
}
function switchLang() {
  setLang(otherLang());
  staticSvg = null;
  $('tab-notes').dataset.ready = '';
  if (modalKind === 'rules') openRules(); else if (modalKind === 'settings') openSettings(); else if (modalKind) closeModal();
  if (state) render(); else applyStatic();
}
function applyStatic() {
  const lang = getLang();
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  $('btnZoom').textContent = t($('boardWrap').classList.contains('zoom') ? '🔍 Fit' : '🔍 Zoom');
  document.querySelectorAll('.tabbar button span').forEach(sp => { sp.textContent = t(sp.dataset.label); });
  document.querySelectorAll('.js-settings').forEach(b => { if (b.closest('.home-top')) b.textContent = t('⚙️ Settings'); });
  bindLang(document);
}

// ---------------- boot ----------------
applyStatic();
startSession();
if (!session) show('home');
