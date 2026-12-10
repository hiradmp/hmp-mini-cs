# HMP MINI CS

Turn-based 2v2 tactical game prototype with room codes, shop, spectator mode, and four turn actions.

## Visual update
- Added four approved CT/T character sprite assets based on the HMP MINI CS character concept.
- Added separate transparent weapon artwork for all 14 shop entries.
- Shop cards now show the matching weapon artwork.
- The in-arena player sprite now uses the matching CT/T character variant, and the selected shop weapon is rendered as the player's held weapon overlay.
- Preserved the existing room, economy, turn-based combat, spectator, and shop logic.

## Run
`npm install`
`npm start`

The current server stores rooms in memory; use a persistent store before production.
