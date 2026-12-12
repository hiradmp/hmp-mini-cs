const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({ ok: true, game: "HMP MINI CS" }));

// Prototype state is in memory. Add a database and Telegram initData validation before production.
const rooms = new Map();
const GUNS = {
  "Glock-18": { price: 200, damage: 22, ammo: 20, accuracy: 80 },
  "USP-S": { price: 200, damage: 28, ammo: 12, accuracy: 90 },
  "Desert Eagle": { price: 700, damage: 52, ammo: 7, accuracy: 70 },
  "MP5-SD": { price: 1250, damage: 22, ammo: 30, accuracy: 85 },
  "P90": { price: 2350, damage: 25, ammo: 50, accuracy: 86 },
  "FAMAS": { price: 2050, damage: 29, ammo: 25, accuracy: 86 },
  "AK-47": { price: 2700, damage: 36, ammo: 30, accuracy: 85 },
  "M4A1-S": { price: 2900, damage: 32, ammo: 20, accuracy: 92 },
  "AWP": { price: 4750, damage: 90, ammo: 5, accuracy: 95 },
  "Nova": { price: 1200, damage: 45, ammo: 8, accuracy: 60 }
};
const EQUIPMENT = {
  "Armor": { price: 650 }, "Helmet": { price: 350 }, "Smoke": { price: 300 },
  "Flash": { price: 200 }, "Molotov": { price: 400 }
};

function publicRoom(room) {
  const players = [...room.players.values()].map((p, index) => ({
    id: p.id, name: p.name, team: p.team, hp: p.hp, money: p.money,
    gun: p.gun, ammo: p.ammo, maxAmmo: p.maxAmmo, armor: p.armor,
    helmet: p.helmet, equipment: p.equipment, ready: p.ready, alive: p.hp > 0,
    // Tactical 3/4-view formation around the two desert bomb sites.
    x: p.team === "CT" ? (index % 2 ? 28 : 19) : (index % 2 ? 81 : 72),
    y: index % 2 === 0 ? 37 : 68
  }));
  return {
    id: room.id, teamSize: room.teamSize || 2, maxPlayers: (room.teamSize || 2) * 2, map: "HMP DESERT ARENA", phase: room.phase, round: room.round, score: room.score,
    activeTeam: room.activeTeam, turnNumber: room.turnNumber, deadline: room.deadline || null,
    players, spectators: [...room.spectators.values()].map(s => ({ id: s.id, name: s.name })),
    log: room.log.slice(-10), lastEvents: room.lastEvents
  };
}
function sendRoom(room) { io.to(room.id).emit("room:update", publicRoom(room)); }
function makeRoom(teamSize = 2) {
  const id = crypto.randomBytes(3).toString("hex").toUpperCase();
  const room = {
    id, teamSize: teamSize === 1 ? 1 : 2, phase: "buy", round: 1, score: { CT: 0, T: 0 }, activeTeam: "CT",
    turnNumber: 0, deadline: null, roundTimer: null, players: new Map(), spectators: new Map(), actions: new Map(),
    lastEvents: [], log: ["اتاق ساخته شد؛ منتظر بازیکنان هستیم."]
  };
  rooms.set(id, room);
  return room;
}
function addPlayer(room, socket, name) {
  if (room.players.size >= (room.teamSize * 2)) return false;
  const player = {
    id: socket.id, name: String(name || "Player").slice(0, 18), team: null,
    hp: 100, money: 800, gun: null, ammo: 0, maxAmmo: 0,
    armor: false, helmet: false, equipment: [], ready: false, aimed: false
  };
  room.players.set(socket.id, player);
  socket.join(room.id); socket.data.roomId = room.id; socket.data.role = "player";
  room.log.push(`${player.name} وارد اتاق شد و در انتظار انتخاب تیم است.`);
  return true;
}
function addSpectator(room, socket, name) {
  if (room.spectators.size >= 20) return false;
  room.spectators.set(socket.id, { id: socket.id, name: String(name || "تماشاگر").slice(0, 18) });
  socket.join(room.id); socket.data.roomId = room.id; socket.data.role = "spectator";
  room.log.push(`${String(name || "تماشاگر").slice(0, 18)} به تماشاگران پیوست.`);
  return true;
}
function startPlanningWindow(room, announcement = true) {
  if (room.roundTimer) clearTimeout(room.roundTimer);
  room.phase = "planning";
  room.deadline = Date.now() + 10000;
  room.actions.clear();
  for (const p of room.players.values()) p.ready = false;
  if (announcement) room.log.push(`راند ${room.round} شروع شد! ۱۰ ثانیه برای خرید و انتخاب حرکت فرصت دارید.`);
  sendRoom(room);
  room.roundTimer = setTimeout(() => resolveRound(room), 10000);
}
function startIfFull(room) {
  if (room.players.size === room.teamSize * 2 && [...room.players.values()].every(p => p.team) && room.phase === "buy") {
    startPlanningWindow(room, true);
  } else sendRoom(room);
}

io.on("connection", socket => {
  socket.emit("hello", { guns: GUNS, equipment: EQUIPMENT });

  socket.on("room:create", ({ name, teamSize } = {}, ack) => {
    if (socket.data.roomId) {
      if (typeof ack === "function") ack({ error: "ابتدا از اتاق فعلی خارج شو." });
      return;
    }
    const size = Number(teamSize) === 1 ? 1 : 2;
    const room = makeRoom(size);
    addPlayer(room, socket, name);
    startIfFull(room);
    if (typeof ack === "function") ack({ ok: true, roomId: room.id, teamSize: size });
  });

  socket.on("queue:join", ({ name } = {}, ack) => {
    let room = [...rooms.values()].find(r => r.players.size < 4 && r.phase !== "finished");
    if (!room) room = makeRoom();
    if (room.players.has(socket.id) || room.spectators.has(socket.id)) {
      if (typeof ack === "function") ack({ error: "تو از قبل داخل یک اتاق هستی." });
      return;
    }
    if (!addPlayer(room, socket, name)) {
      const message = "ظرفیت بازیکنان این اتاق تکمیل است.";
      socket.emit("error:message", message);
      if (typeof ack === "function") ack({ error: message });
      return;
    }
    startIfFull(room);
    if (typeof ack === "function") ack({ ok: true, roomId: room.id });
  });

  socket.on("room:join", ({ roomId, name } = {}, ack) => {
    const room = rooms.get(String(roomId || "").toUpperCase());
    if (!room || room.players.size >= (room.teamSize * 2)) {
      const message = "اتاق پیدا نشد یا ظرفیت بازیکنان آن تکمیل است.";
      socket.emit("error:message", message);
      if (typeof ack === "function") ack({ error: message });
      return;
    }
    if (room.players.has(socket.id) || room.spectators.has(socket.id)) {
      if (typeof ack === "function") ack({ error: "تو از قبل داخل یک اتاق هستی." });
      return;
    }
    addPlayer(room, socket, name); startIfFull(room);
    if (typeof ack === "function") ack({ ok: true, roomId: room.id });
  });

  socket.on("team:select", ({ team } = {}, ack) => {
    const room = rooms.get(socket.data.roomId);
    const player = room?.players.get(socket.id);
    if (!room || !player || socket.data.role !== "player") {
      if (typeof ack === "function") ack({ error: "اتاق بازیکن پیدا نشد." });
      return;
    }
    if (team !== "CT" && team !== "T") {
      if (typeof ack === "function") ack({ error: "تیم انتخابی معتبر نیست." });
      return;
    }
    if (room.phase !== "buy") {
      if (typeof ack === "function") ack({ error: "انتخاب تیم بعد از شروع مسابقه ممکن نیست." });
      return;
    }
    const count = [...room.players.values()].filter(p => p.team === team && p.id !== socket.id).length;
    if (count >= room.teamSize) {
      if (typeof ack === "function") ack({ error: `ظرفیت تیم ${team} تکمیل است؛ تیم دیگر را انتخاب کن.` });
      return;
    }
    player.team = team;
    room.log.push(`${player.name} به تیم ${team} پیوست.`);
    startIfFull(room);
    if (typeof ack === "function") ack({ ok: true, team });
  });

  socket.on("spectate:join", ({ roomId, name } = {}, ack) => {
    const room = rooms.get(String(roomId || "").toUpperCase());
    if (!room) {
      const message = "اتاقی با این کد پیدا نشد.";
      socket.emit("error:message", message);
      if (typeof ack === "function") ack({ error: message });
      return;
    }
    if (room.players.has(socket.id) || room.spectators.has(socket.id)) {
      if (typeof ack === "function") ack({ error: "تو از قبل داخل یک اتاق هستی." });
      return;
    }
    if (!addSpectator(room, socket, name)) {
      const message = "ظرفیت ۲۰ تماشاگر این اتاق تکمیل است.";
      socket.emit("error:message", message);
      if (typeof ack === "function") ack({ error: message });
      return;
    }
    sendRoom(room);
    if (typeof ack === "function") ack({ ok: true, roomId: room.id });
  });

  socket.on("buy", ({ item, kind } = {}) => {
    const room = rooms.get(socket.data.roomId);
    if (!room || room.phase !== "planning" || Date.now() >= room.deadline || socket.data.role !== "player") return;
    const p = room.players.get(socket.id); if (!p || !p.team) return;
    const catalog = kind === "equipment" ? EQUIPMENT : GUNS;
    const entry = catalog[item];
    if (!entry) return socket.emit("error:message", "این وسیله در فروشگاه وجود ندارد.");
    if (kind === "equipment" && ((item === "Armor" && p.armor) || (item === "Helmet" && p.helmet))) return socket.emit("error:message", "این وسیله را قبلاً خریده‌ای.");
    if (kind !== "equipment" && p.gun === item) return socket.emit("error:message", "این اسلحه را همین حالا در اختیار داری.");
    if (p.money < entry.price) return socket.emit("error:message", "پول کافی نداری.");
    p.money -= entry.price;
    if (kind === "equipment") {
      if (item === "Armor") p.armor = true;
      else if (item === "Helmet") p.helmet = true;
      else if (!p.equipment.includes(item)) p.equipment.push(item);
    } else {
      // No default weapon: the selected shop weapon is the weapon shown in the player's hands.
      p.gun = item; p.ammo = entry.ammo; p.maxAmmo = entry.ammo;
      room.lastEvents = [{ type: "equip", playerId: p.id, gun: item }];
      room.log.push(`${p.name} اسلحه ${item} را خرید و تجهیز کرد.`);
    }
    sendRoom(room);
  });

  socket.on("action:submit", ({ action, targetId } = {}, ack) => {
    const room = rooms.get(socket.data.roomId);
    if (!room || room.phase !== "planning" || Date.now() >= room.deadline || socket.data.role !== "player") {
      if (typeof ack === "function") ack({ error: "زمان انتخاب حرکت تمام شده است." });
      return;
    }
    const p = room.players.get(socket.id);
    if (!p || !p.team) return;
    if (p.ready) { if (typeof ack === "function") ack({ error: "حرکتت قبلاً ثبت شده است." }); return; }
    if (! ["shoot", "aim", "guard", "use"].includes(action)) return;
    if (!p.gun && ["shoot", "aim"].includes(action)) { if (typeof ack === "function") ack({ error: "برای این حرکت ابتدا اسلحه بخر." }); return; }
    if (action === "use" && !p.gun && !p.equipment.length) { if (typeof ack === "function") ack({ error: "برای استفاده، ابتدا اسلحه یا تجهیزات بخر." }); return; }
    room.actions.set(socket.id, { action, targetId }); p.ready = true;
    room.log.push(`${p.name} حرکتش را ثبت کرد.`);
    sendRoom(room);
    if (typeof ack === "function") ack({ ok: true });
  });

  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.roomId); if (!room) return;
    const p = room.players.get(socket.id);
    if (p) { room.log.push(`${p.name} از اتاق خارج شد.`); room.players.delete(socket.id); room.actions.delete(socket.id); }
    const s = room.spectators.get(socket.id);
    if (s) { room.log.push(`${s.name} تماشا را ترک کرد.`); room.spectators.delete(socket.id); }
    if (!room.players.size && !room.spectators.size) { if (room.roundTimer) clearTimeout(room.roundTimer); rooms.delete(room.id); } else sendRoom(room);
  });
});

function resolveRound(room) {
  if (!room || room.phase !== "planning") return;
  room.roundTimer = null;
  room.deadline = null;
  const events = [];
  const allPlayers = [...room.players.values()];
  const aliveAtResolution = allPlayers.filter(p => p.hp > 0);
  // Resolve every submitted action from the same start-of-resolution snapshot.
  for (const player of allPlayers) {
    const choice = room.actions.get(player.id);
    if (!choice || !aliveAtResolution.includes(player)) continue; // No choice means this player simply does nothing.
    const enemyTeam = player.team === "CT" ? "T" : "CT";
    if (choice.action === "shoot") {
      const targets = aliveAtResolution.filter(t => t.team === enemyTeam);
      const target = targets.find(t => t.id === choice.targetId) || targets[0];
      if (!target || !player.gun) continue;
      if (player.ammo <= 0) { room.log.push(`${player.name} خشاب خالی دارد.`); events.push({ type: "empty", playerId: player.id }); continue; }
      const gun = GUNS[player.gun]; player.ammo--;
      const damage = Math.max(5, Math.round(gun.damage * (gun.accuracy / 100) * (player.aimed ? 1.25 : 1)));
      player.aimed = false;
      const reduced = target.armor ? Math.round(damage * 0.7) : damage;
      target.hp = Math.max(0, target.hp - reduced);
      room.log.push(`${player.name} با ${player.gun} به ${target.name} آسیب ${reduced} وارد کرد.`);
      events.push({ type: "shoot", playerId: player.id, targetId: target.id, gun: player.gun, damage: reduced });
    } else if (choice.action === "aim") {
      player.aimed = true; room.log.push(`${player.name} برای شلیک بعدی نشانه‌گیری کرد.`); events.push({ type: "aim", playerId: player.id });
    } else if (choice.action === "guard") {
      player.hp = Math.min(100, player.hp + (player.armor ? 12 : 8)); room.log.push(`${player.name} حالت دفاعی گرفت.`); events.push({ type: "guard", playerId: player.id });
    } else if (choice.action === "use") {
      const item = player.equipment.pop();
      if (item) { room.log.push(`${player.name} از ${item} استفاده کرد.`); events.push({ type: "use", playerId: player.id, item }); }
      else if (player.gun && player.ammo < player.maxAmmo) { player.ammo = player.maxAmmo; room.log.push(`${player.name} خشاب ${player.gun} را تعویض کرد.`); events.push({ type: "reload", playerId: player.id, gun: player.gun }); }
      else { room.log.push(`${player.name} وسیله یا خشابی برای استفاده ندارد.`); events.push({ type: "use", playerId: player.id }); }
    }
  }
  room.actions.clear(); room.turnNumber++;
  for (const p of allPlayers) p.ready = false;
  const ctAlive = allPlayers.some(p => p.team === "CT" && p.hp > 0);
  const tAlive = allPlayers.some(p => p.team === "T" && p.hp > 0);
  if (!ctAlive || !tAlive) {
    const winningTeam = ctAlive ? "CT" : "T";
    room.score[winningTeam]++; room.log.push(`تیم ${winningTeam} برنده راند شد.`); room.round++;
    if (room.round > 8) { room.phase = "finished"; room.log.push("مسابقه تمام شد!"); }
    else {
      for (const p of allPlayers) { p.hp = 100; p.money += 800; p.armor = false; p.helmet = false; p.equipment = []; p.ready = false; p.aimed = false; }
      room.log.push(`آماده‌سازی راند ${room.round}؛ پنجره خرید و انتخاب حرکت آغاز می‌شود.`);
      room.lastEvents = events; startPlanningWindow(room, true); return;
    }
  } else {
    room.log.push(`راند ${room.round} تمام شد؛ دور بعدی در حال آماده‌سازی است.`);
  }
  room.lastEvents = events;
  if (room.phase !== "finished") startPlanningWindow(room, true);
  else sendRoom(room);
}

server.listen(PORT, () => console.log(`HMP MINI CS running on ${PORT}`));
