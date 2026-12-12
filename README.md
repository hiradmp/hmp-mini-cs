# HMP MINI CS — Stage 4: Approved full-map artwork

This update uses the approved full HMP DESERT ARENA illustration as the actual static arena background (`public/assets/hmp-desert-arena-full.png`). The old CSS-drawn scenery is hidden to avoid duplicate walls, sites, bases, and floor details. Player sprites, weapon sprites, hit/shot effects, names, and health overlays remain separate interactive layers above the map.

The existing server, room/join, shop, money, turn-based 2v2 combat, and spectator logic are retained. The arena uses the artwork's 16:9-ish aspect ratio and remains static; only player/effect overlays animate.

Deploy by replacing the project files on GitHub with the contents of this ZIP, preserving folder structure, then deploy the latest commit on Render.


## Character loadout sprites
The four character sheets have been split into 40 transparent PNG poses (10 weapons per character). The in-game operator sprite now changes to the matching baked-in character+weapon pose. The shop contains the selected 10 weapons: AK-47, M4A1-S, AWP, Desert Eagle, Glock-18, USP-S, MP5-SD, P90, FAMAS, Nova.


## Default character appearance
Players without a purchased/equipped gun use the four separate default character sprites in `public/assets/characters/`. Once a gun is equipped, the matching character+weapon pose is loaded from `public/assets/characters/loadouts/`.


## Character weapon loadouts update

Added 40 character-with-weapon PNG sprites under `public/assets/characters/loadouts/` (4 character skins × 10 weapons). The existing `app.js` maps weapon names to these filenames and shows the matching unarmed character image when a player has no gun. Weapon order in source sheets: AK-47, M4A1-S, AWP, Desert Eagle, Glock-18, USP-S, MP5-SD, FAMAS, P90, Nova. Background near-black pixels were made transparent and panel borders were excluded.

## انتخاب تیم (نسخهٔ جدید)
- بازیکن پس از ساخت اتاق یا ورود با کد، ابتدا صفحهٔ انتخاب CT یا T را می‌بیند.
- هر تیم حداکثر دو جایگاه دارد؛ سرور ظرفیت تیم را بررسی می‌کند.
- تماشاگر مستقیماً وارد صفحهٔ تماشا می‌شود و صفحهٔ انتخاب تیم را نمی‌بیند.
- رویداد Socket.IO برای انتخاب تیم: `team:select`.
