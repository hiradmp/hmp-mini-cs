# HMP MINI CS — prototype 0.1

A simple Telegram Mini App-ready, turn-based 2v2 prototype.

## What is included
- Mobile-first web interface
- Telegram Web App script integration
- Four-player room matchmaking and room-code joining
- CT / T team assignment
- Gun and equipment shop using the agreed draft stats
- Team-turn submission: both teammates submit choices, then the server resolves them together
- Basic score, health, money and match log

## Important prototype limitations
- This is a development prototype, not a finished competitive game.
- It stores rooms in server memory; restarting the server clears matches.
- It does not yet authenticate Telegram `initData` on the server.
- It does not yet include persistent accounts, rankings, anti-cheat, payments, reconnect handling, full weapon-specific behavior, animations, or polished map art.
- The current combat math is intentionally simple. The accuracy value is used as a basic damage multiplier; it is not a true hit-probability simulation.

## Run locally for development
Requires Node.js 18+.

```bash
npm install
npm start
```

Open `http://localhost:3000` in a browser to test the interface. This local step is for development only; players will later use the hosted HTTPS Mini App inside Telegram.

## Publish as a Telegram Mini App
1. Deploy this Node project to a hosting service that supports Node.js and WebSockets.
2. Set the public app URL to the deployed HTTPS address.
3. Create a Telegram bot with `@BotFather`.
4. Configure the bot's Mini App / web app URL in BotFather.
5. Add a launch button or menu button to the bot.
6. For production, validate Telegram `initData` on the server and add a persistent database before inviting real players.

Official Telegram documentation:
https://core.telegram.org/bots/webapps
