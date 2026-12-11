# HMP MINI CS

A browser/Telegram mini-app tactical turn-based 2v2 prototype.

## Run
- Node.js 18+
- `npm install`
- `npm start`
- Open the service URL. Health check: `/health`.

## Current build
- Room codes, quick matchmaking, 4-player rooms and up to 20 spectators.
- Turn-based CT/T 2v2 combat, shop, money, armor/equipment and no default weapon.
- Four illustrated CT/T operator sprites.
- Fourteen shop weapons: Glock-18, USP-S, Desert Eagle, MAC-10, MP5-SD, P90, Galil AR, FAMAS, AK-47, M4A1-S, AUG, SSG 08, AWP and Nova.
- HMP DESERT ARENA visual map pass, player-follow spectator selection, shot/reload/equip effects and synthesized sound effects.

## Notes
This prototype keeps room state in memory; rooms reset when the server restarts. Add persistent storage and Telegram initData validation before production use.
