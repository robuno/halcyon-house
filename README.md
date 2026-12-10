# Halcyon House

An online murder-mystery deduction board game for phones. It plays in any mobile browser, with nothing to install.
The full rules and design are in [GAME_DESIGN.md](GAME_DESIGN.md).
Research notes on the classic game this genre comes from are in [cluedo_data/README.md](cluedo_data/README.md).

## Languages

The game is available in English and Turkish (Türkçe). It picks Turkish automatically if the browser language is Turkish, and every player can switch with the language button (home screen, lobby, or the Cards tab). The choice is per device, so players in the same room can use different languages. Translations live in [shared/i18n.js](shared/i18n.js).

## Run it

```bash
npm install
npm start
```

The server prints its addresses:

```
This device:   http://localhost:3000
Same Wi-Fi:    http://192.168.x.x:3000
```

## Playing together

### Everyone on the same Wi-Fi
1. Run `npm start` on a laptop.
2. Everyone opens the **Same Wi-Fi** address on their phone.
3. One player taps **Create a room** and shares the 5-letter code or the invite link. Everyone else joins.

If phones can't connect, allow Node through the laptop's firewall (macOS: System Settings → Network → Firewall).

### Players on different networks
**Quick option (free, no account):** while the server is running, open a second terminal and run:
```bash
npm run tunnel
```
This prints a public `https://….trycloudflare.com` link. Share it, and anyone on any network can play.
The link only works while your laptop and both terminals are running.

**Permanent option:** deploy the folder to any Node host, such as Render, Railway or Fly.io.
- Build command: `npm install`
- Start command: `npm start`
- The server reads the `PORT` environment variable. WebSockets are served at `/ws` on the same host.

## Features
- Invite-code rooms for 2–6 players, with share links (`https://host/ABCDE`)
- Automatic shuffling and dealing, and a sealed case file
- 21×21 board with doors and secret passages; reachable squares are highlighted after each roll
- Suggestions that move tokens, clockwise refutation, private card showing
- Accusations with elimination; eliminated players still show cards
- 3D dice roll animation with sound; everyone sees the roll
- Big glowing alerts when someone shows a card, nobody can refute, or an accusation is made (confetti on a win)
- Color-coded cards: each suspect, weapon and room has its own color
- Detective notebook with large boxes and a pen bar (✗ / ✓ / ? / erase) with auto-filled own cards and shown cards, plus free-text notes
- Game log and chat
- Reconnect after the phone locks or the network drops (the seat is kept)
- Host settings: deal mode, one or two dice, auto-show, turn timer
- Host controls: kick players, skip an offline player, auto-show for an offline refuter

## Tests
```bash
npm test
```

## Project layout
```
shared/board.js   board, cards, movement (used by server and browser)
server/game.js    authoritative rules engine
server/index.js   HTTP static server + WebSocket rooms
public/           mobile web client (no build step)
test/             engine tests
```

Note: rooms live in server memory. Restarting the server ends any games in progress.
