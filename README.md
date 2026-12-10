# HMP MINI CS — prototype 0.2

A Telegram Mini App-ready, turn-based 2v2 tactical game prototype.

## Included in this update
- Preserved the turn-based 2v2 structure and the four commands: shoot, aim, guard, use equipment.
- Added a top-down 2D arena with CT and T characters facing each other, health bars, player names, cover crates and barrels.
- Removed default pistols: every player starts with $800 and no gun. The weapon selected in the shop is the weapon shown in that player's hand; buying another weapon replaces it.
- Added magazine ammo, reload through the existing Use command when the magazine is not full, plus equip, shooting, aiming, guard, use and reload visual/audio effects.
- Added spectator joining by room code, up to 20 spectators per room, live room updates and player-follow selection. Spectators cannot buy or submit actions.
- Fixed action submission so the first turn can move the room from buy phase into play, and restricted shooting/aiming until a gun is purchased.
- Preserved room codes, matchmaking, team assignment, shop catalog, money, armor and equipment.

## Prototype limitations
- Room state is held in server memory and is lost when the server restarts.
- Telegram `initData` is not yet validated on the server.
- No database, persistent accounts, reconnect handling, anti-cheat, payment integration or production-grade security.
- Combat remains simplified and turn-based; the arena is a 2D tactical presentation, not free movement.
- Sounds are synthesized in the browser with Web Audio; a browser may require a user interaction before sound starts.

## Run locally
Requires Node.js 18+.

```bash
npm install
npm start
```

Open `http://localhost:3000`.
