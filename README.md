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

**Permanent option: Netlify (free).** See [Deploy to Netlify](#deploy-to-netlify) below.

## Deploy to Netlify
The game runs fully on Netlify: the page is a static site, game actions go to a Netlify Function (`/api/action`), and rooms are saved in Netlify Blobs. Phones check for updates about once a second.

1. Push this folder to a GitHub (or GitLab/Bitbucket) repository.
2. On [app.netlify.com](https://app.netlify.com): **Add new site → Import an existing project**, then pick the repo.
3. Leave the settings as they are. `netlify.toml` already sets build command `npm run build`, publish directory `dist`, and the function.
4. Click **Deploy**. Share `https://<your-site>.netlify.app`. Invite links look like `https://<your-site>.netlify.app/ABCDE`.

Without Git, you can use the CLI instead: `npm i -g netlify-cli`, then `netlify login`, then `netlify deploy --prod` from this folder.

Every poll is one function call, so a long game with 6 phones makes tens of thousands of calls. That fits Netlify's free tier for casual play, but check your usage page if you play a lot.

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
server/api.js     request handler (load room → apply action → save), shared by both hosts
server/index.js   local server: static files + /api/action with in-memory rooms
netlify/          Netlify Function wrapping server/api.js with Netlify Blobs storage
scripts/build.mjs copies public/ + shared/ into dist/ for Netlify
public/           mobile web client (no build step)
test/             engine tests
```

Note: with `npm start`, rooms live in memory, so restarting ends games in progress. On Netlify, rooms are stored in Netlify Blobs.
