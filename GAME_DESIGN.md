# Halcyon House — Online Murder-Mystery Deduction Game

A browser-based, mobile-first, multiplayer deduction board game. It follows the classic
"whodunit" mechanics: a hidden solution of **who / with what / where**, dice movement around a
mansion, suggestions that other players must refute in turn, and a single make-or-break accusation.

> Theme, names, characters, board layout and art are original to this project. The mechanics are
> the well-known deduction-game rules.

---

## 1. Story

Lord Ambrose Halcyon was found dead after his midnight gala. Six guests remain in the house.
One of them did it, with one of six objects, in one of nine rooms. Be the first to work out all three.

## 2. Components

### Suspects (6), with token colors and turn order
| # | Suspect | Color |
|---|---------|-------|
| 1 | Baroness Ingrid Vale | crimson |
| 2 | Captain Rhys Holloway | navy |
| 3 | Madame Celeste Duval | gold |
| 4 | Dr. Felix Okoro | teal |
| 5 | Professor Hugo Lindqvist | forest green |
| 6 | Miss Juniper Hart | rose pink |

### Weapons (6)
Poisoned Teacup · Letter Opener · Fireplace Poker · Silk Scarf · Crossbow · Marble Bust

### Rooms (9)
Greenhouse · Gallery · Music Room · Observatory · Courtyard · Chapel · Trophy Room · Wine Cellar · Tea Salon

That gives 21 cards in total.

### Board
- 21 × 21 square grid. Rooms sit in a 3 × 3 arrangement with the **Courtyard** in the center,
  and corridors run between them.
- Each room has 2–4 **doors**. A door is a corridor square from which one step enters the room.
- **Secret passages** link opposite corners: **Greenhouse ↔ Tea Salon** and **Music Room ↔ Trophy Room**.
- There are 6 **start squares** on the outer edge, one per suspect.
- Weapon tokens start one per room, in random rooms.

### Game modes (host picks in the lobby)
| Mode | Suspects | Weapons | Rooms |
|------|----------|---------|-------|
| **Halcyon House** (default) | the six above | the six above | the nine above |
| **Classic Manor** | Lady Evelyn Ashworth, Major Thomas Blackwood, Signora Lucia Moretti, Mr. Arthur Penrose, Miss Iris Calloway, Sir Edmund Fairfax | Rope · Dagger · Wrench · Revolver · Candlestick · Lead Pipe | Library · Ballroom · Kitchen · Study · Hall (center) · Dining Room · Conservatory · Billiard Room · Lounge |

Both modes use the same board geometry. Classic Manor passages: **Library ↔ Lounge** and **Kitchen ↔ Conservatory**.
Modes are defined in `MODE_DATA` in `shared/board.js`.

## 3. Setup (done automatically by the server)
1. Shuffle each category. Draw one suspect, one weapon and one room into the **case file**
   (the sealed envelope). Nobody sees it.
2. Shuffle the remaining 18 cards together and deal them one at a time, clockwise.
   - **Classic deal (default):** deal every card, so some players may hold one more than others.
   - **Even deal (option):** deal only as many as divide evenly; the leftovers are shown face up to everyone.
3. All 6 suspect tokens go on their start squares, including suspects nobody plays.
   Unplayed suspects can still be summoned into rooms by suggestions.
4. Turn order follows the suspect table above: the lowest-numbered suspect in play goes first,
   then clockwise.

## 4. Turn structure
On your turn, do one of the following:

1. **Roll and move**: roll two dice (2–12) and move up to that many squares.
   - Moves are orthogonal only, never diagonal.
   - You can't pass through or land on a square that another token occupies.
   - Entering a room ends your movement, even with steps left (you don't need an exact roll).
   - You can't leave a room and re-enter the same room on the same turn.
   - Rooms can hold any number of tokens.
2. **Take a secret passage** if you start your turn in a corner room that has one. This counts as your move; no roll.
3. **Stay and suggest**: only if another player's suggestion moved your token into a room since your last turn.

### Suggestion
- Only allowed right after you **enter a room** this turn (by dice, secret passage, or the "stay" rule above).
- You name **one suspect + one weapon**. The room is always the room you're standing in.
- The named suspect's token and the named weapon token are moved into that room.
  If the suspect belongs to a player, that player gets the "summoned" flag (see "Stay and suggest").
- **Refuting:** starting with the player to your left and going clockwise, each player checks their hand:
  - The first player holding **one or more** of the three named cards **must** show exactly one of them,
    **privately, to you only**. If they hold several, they choose which one.
  - Everyone else only sees *"X showed a card to Y"*.
  - Once one player has shown a card, refuting stops.
  - If nobody can refute, everyone sees *"No one could refute"*.
- You get **at most one suggestion per turn**.

### Accusation
- Allowed **once per game**, at any point during your own turn.
- You name a suspect, a weapon and a room (any room; you don't have to be in it). The server checks the case file.
  - **Correct:** you win, the case file is revealed, and the game ends.
  - **Wrong:** only you see the real solution. You're **out**. You still refute other players' suggestions
    with your cards, and your token stays on the board (it can still be summoned), but you take no more turns.
- If every player except one has been eliminated, the last remaining player wins.
- If everyone is eliminated, the murderer escapes and the case file is shown to all.

### End of turn
You can end your turn after moving, after a suggestion, or straight away if you can't move.

## 5. Room settings (host chooses in the lobby)
| Setting | Default | Options |
|---------|---------|---------|
| Players | 2–6 | 3–6 is the classic count; 2 is allowed |
| Deal mode | Classic (deal all) | Even deal, with leftovers shown face up |
| Dice | 2 dice | 1 die (shorter moves, longer game) |
| Show refuting card choice | Player chooses | Auto-show when only one card matches |
| Turn timer | Off | 60 / 90 / 120 s (when it runs out, the turn ends automatically) |

## 6. Online and mobile features
- **Rooms:** the host creates a room and gets a 5-letter **invite code** plus a share link.
  Other players join with the code and pick a suspect.
- **Reconnect:** each device gets a secret player token stored in `localStorage`.
  If a phone locks or drops off Wi-Fi, reopening the page puts the player back in their seat
  with their cards and notes.
- **Detective notebook:** a grid with one row for each of the 21 cards and one column for each player.
  Tap a cell to cycle `blank → ✗ → ✓ → ? → blank`. Your own cards are pre-marked.
  There's also a free-text notes field. Notes are saved on the device.
- **My cards** panel, plus a private **"cards shown to me"** history.
- **Game log** for everyone: rolls, moves, suggestions, who showed whom, accusations.
- **Host controls:** start the game, skip a disconnected player's turn, auto-pick a card for a
  disconnected refuter, kick a player in the lobby.
- **Board:** the whole board fits the phone width. Reachable squares are highlighted after a roll,
  and reachable rooms also appear as large buttons for easy tapping. A zoom toggle is available.

## 7. Implementation plan

### Architecture
```
 Phone browser (HTML/CSS/JS, no build step)
        │  WebSocket (JSON messages)
        ▼
 Node.js server (http + ws)
   ├─ serves /public and /shared as static files
   ├─ RoomManager: code → Room
   └─ Game engine (authoritative, pure logic in server/game.js)
```
- The **server is authoritative**: it shuffles, deals, rolls the dice, validates every move,
  and runs refutation. Clients only receive **their own view** of the state.
  Other players' hands and the case file are never sent, so there's no way to peek.
- `shared/board.js` defines the board (rooms, doors, passages, start squares) and is used
  by both the server and the browser.

### Networking: same network vs. different networks
- **Same Wi-Fi:** run `npm start` on a laptop. Players open `http://<laptop-LAN-IP>:3000`.
  The server prints the LAN URL at startup.
- **Different networks:** either
  1. deploy to any Node host (Render, Railway, Fly.io; `npm start`, honors the `PORT` env variable), or
  2. run locally and expose it with a free tunnel: `npx cloudflared tunnel --url http://localhost:3000`,
     then share the printed `https://…trycloudflare.com` link.
  WebSockets work over both because the client connects to `wss://` on the same host.

### Message protocol (client → server)
`create {name}` · `join {code,name}` · `resume {code,token}` · `pickSuspect {suspect}` · `settings {…}` ·
`start` · `roll` · `move {target}` · `passage` · `stay` · `suggest {suspect,weapon}` ·
`showCard {card}` · `accuse {suspect,weapon,room}` · `endTurn` · `chat {text}` · `hostSkip` · `hostAutoShow` · `kick {playerId}` · `leave`

Server → client: `joined {code, token, playerId}` · `state {personalized view}` · `private {event}` · `error {message}`

### State machine of a turn
```
start ──roll──▶ moving ──move(room)──▶ inRoom ──suggest──▶ refuting ──show/none──▶ afterSuggest
  │                 └──move(corridor)──▶ afterMove
  ├──passage──▶ inRoom
  └──stay (summoned)──▶ inRoom
any phase of own turn ──accuse──▶ (win | eliminated → next turn)
afterMove / inRoom / afterSuggest ──endTurn──▶ next player's start
```

### Milestones
1. ✅ Design doc (this file)
2. ✅ Board definition and movement engine (BFS with blockers, doors, passages)
3. ✅ Game engine: setup, deal, turns, suggestion/refutation, accusation, elimination, win
4. ✅ WebSocket server: rooms, invite codes, reconnect tokens, personalized state, host controls
5. ✅ Mobile UI: lobby, board (SVG), action bar, pickers, notebook, cards, log
6. ✅ Engine tests (`npm test`): deal sizes, refutation order, movement rules, accusation outcomes
7. ✅ README with run and deploy instructions

### Possible later additions
- Sound and animations, chat emojis
- Spectator mode
- Bot players for solo practice
- Persisting rooms to disk so they survive a server restart
