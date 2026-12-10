const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({ ok: true, game: "HMP MINI CS" }));

// Prototype state lives in memory. A production release should add a database
// and validate Telegram initData on the server before trusting user identity.
const rooms = new Map();
const waiting = [];

const GUNS = {
  "Glock-18": { price: 200, damage: 22, ammo: 20, accuracy: 80 },
  "USP-S": { price: 200, damage: 28, ammo: 12, accuracy: 90 },
  "Desert Eagle": { price: 700, damage: 52, ammo: 7, accuracy: 70 },
  "MAC-10": { price: 1050, damage: 18, ammo: 30, accuracy: 75 },
  "MP5": { price: 1250, damage: 22, ammo: 30, accuracy: 85 },
  "UMP-45": { price: 1200, damage: 26, ammo: 25, accuracy: 80 },
  "Galil AR": { price: 1800, damage: 27, ammo: 35, accuracy: 82 },
  "FAMAS": { price: 2050, damage: 29, ammo: 25, accuracy: 86 },
  "AK-47": { price: 2700, damage: 36, ammo: 30, accuracy: 85 },
  "M4A1-S": { price: 2900, damage: 32, ammo: 20, accuracy: 92 },
  "SSG 08": { price: 3000, damage: 55, ammo: 10, accuracy: 90 },
  "AWP": { price: 4750, damage: 90, ammo: 5, accuracy: 95 },
  "Nova": { price: 1200, damage: 45, ammo: 8, accuracy: 60 },
  "XM1014": { price: 2000, damage: 50, ammo: 7, accuracy: 65 }
};
const EQUIPMENT = {
  "Armor": { price: 650 },
  "Helmet": { price: 350 },
  "Smoke": { price: 300 },
  "Flash": { price: 200 },
  "Molotov": { price: 400 }
};

function publicRoom(room) {
  return {
    id: room.id,
    phase: room.phase,
    round: room.round,
    score: room.score,
    activeTeam: room.activeTeam,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, team: p.team, hp: p.hp, money: p.money,
      gun: p.gun, armor: p.armor, ready: p.ready, alive: p.hp > 0
    })),
    log: room.log.slice(-8)
  };
}
function sendRoom(room) { io.to(room.id).emit("room:update", publicRoom(room)); }
function makeRoom() {
  const id = crypto.randomBytes(3).toString("hex").toUpperCase();
  const room = {
    id, phase: "buy", round: 1, score: { CT: 0, T: 0 },
    activeTeam: "CT", players: new Map(), actions: new Map(), log: ["اتاق ساخته شد؛ منتظر بازیکنان هستیم."]
  };
  rooms.set(id, room);
  return room;
}
function assignTeam(room) {
  const ctCount = [...room.players.values()].filter(p => p.team === "CT").length;
  return ctCount < 2 ? "CT" : "T";
}
function addPlayer(room, socket, name) {
  const team = assignTeam(room);
  const player = {
    id: socket.id, name: String(name || "Player").slice(0, 18), team,
    hp: 100, money: 800, gun: team === "CT" ? "USP-S" : "Glock-18",
    armor: false, helmet: false, equipment: [], ready: false
  };
  room.players.set(socket.id, player);
  socket.join(room.id);
  socket.data.roomId = room.id;
  room.log.push(`${player.name} به تیم ${team} پیوست.`);
  return player;
}
function startIfFull(room) {
  if (room.players.size === 4) {
    room.phase = "buy";
    room.log.push("چهار بازیکن حاضرند؛ مرحله خرید شروع شد.");
  }
  sendRoom(room);
}

io.on("connection", socket => {
  socket.emit("hello", { guns: GUNS, equipment: EQUIPMENT });

  socket.on("queue:join", ({ name } = {}) => {
    // Drop stale sockets from queue.
    while (waiting.length && !io.sockets.sockets.has(waiting[0])) waiting.shift();
    let room = [...rooms.values()].find(r => r.players.size < 4 && r.phase !== "playing");
    if (!room) room = makeRoom();
    if (room.players.has(socket.id)) return;
    addPlayer(room, socket, name);
    startIfFull(room);
  });

  socket.on("room:join", ({ roomId, name } = {}) => {
    const room = rooms.get(String(roomId || "").toUpperCase());
    if (!room || room.players.size >= 4) return socket.emit("error:message", "اتاق پیدا نشد یا ظرفیت آن تکمیل است.");
    addPlayer(room, socket, name);
    startIfFull(room);
  });

  socket.on("buy", ({ item, kind } = {}) => {
    const room = rooms.get(socket.data.roomId);
    if (!room || room.phase !== "buy") return;
    const p = room.players.get(socket.id);
    if (!p) return;
    const catalog = kind === "equipment" ? EQUIPMENT : GUNS;
    const entry = catalog[item];
    if (!entry) return socket.emit("error:message", "این وسیله در فروشگاه وجود ندارد.");
    if (p.money < entry.price) return socket.emit("error:message", "پول کافی نداری.");
    p.money -= entry.price;
    if (kind === "equipment") {
      if (item === "Armor") p.armor = true;
      else if (item === "Helmet") p.helmet = true;
      else p.equipment.push(item);
    } else {
      p.gun = item;
    }
    sendRoom(room);
  });

  socket.on("action:submit", ({ action, targetId } = {}) => {
    const room = rooms.get(socket.data.roomId);
    if (!room || room.phase !== "buy") return;
    const p = room.players.get(socket.id);
    if (!p || p.team !== room.activeTeam) return socket.emit("error:message", "الان نوبت تیم شما نیست.");
    if (!["shoot", "aim", "guard", "use"].includes(action)) return;
    room.actions.set(socket.id, { action, targetId });
    p.ready = true;
    room.log.push(`${p.name} تصمیمش را ثبت کرد.`);
    const active = [...room.players.values()].filter(x => x.team === room.activeTeam);
    if (active.every(x => room.actions.has(x.id))) resolveTeamTurn(room);
    else sendRoom(room);
  });

  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.roomId);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (p) room.log.push(`${p.name} از اتاق خارج شد.`);
    room.players.delete(socket.id);
    room.actions.delete(socket.id);
    if (!room.players.size) rooms.delete(room.id);
    else sendRoom(room);
  });
});

function resolveTeamTurn(room) {
  const actingTeam = room.activeTeam;
  const enemyTeam = actingTeam === "CT" ? "T" : "CT";
  const actions = [...room.players.values()]
    .filter(p => p.team === actingTeam)
    .map(p => ({ player: p, choice: room.actions.get(p.id) }));

  // Resolve both teammates' choices together. This is a simplified,
  // non-graphic, turn-based prototype resolution system.
  for (const { player, choice } of actions) {
    if (!choice) continue;
    if (choice.action === "shoot") {
      const targets = [...room.players.values()].filter(t => t.team === enemyTeam && t.hp > 0);
      const target = targets.find(t => t.id === choice.targetId) || targets[0];
      if (!target) continue;
      const gun = GUNS[player.gun] || GUNS["Glock-18"];
      const damage = Math.max(5, Math.round(gun.damage * (gun.accuracy / 100)));
      const reduced = target.armor ? Math.round(damage * 0.7) : damage;
      target.hp = Math.max(0, target.hp - reduced);
      room.log.push(`${player.name} به ${target.name} آسیب ${reduced} وارد کرد.`);
    } else if (choice.action === "aim") {
      room.log.push(`${player.name} برای نوبت بعد نشانه‌گیری کرد.`);
    } else if (choice.action === "guard") {
      player.hp = Math.min(100, player.hp + 8);
      room.log.push(`${player.name} حالت دفاعی گرفت.`);
    } else if (choice.action === "use") {
      room.log.push(`${player.name} از ابزار انتخاب‌شده استفاده کرد.`);
    }
  }
  room.actions.clear();
  for (const p of room.players.values()) p.ready = false;
  const ctAlive = [...room.players.values()].some(p => p.team === "CT" && p.hp > 0);
  const tAlive = [...room.players.values()].some(p => p.team === "T" && p.hp > 0);
  if (!ctAlive || !tAlive) {
    const winner = ctAlive ? "CT" : "T";
    room.score[winner]++;
    room.log.push(`تیم ${winner} برنده راند شد.`);
    room.round++;
    if (room.round > 8) {
      room.phase = "finished";
      room.log.push("مسابقه تمام شد!");
    } else {
      for (const p of room.players.values()) {
        p.hp = 100; p.money += 800; p.armor = false; p.helmet = false; p.equipment = [];
      }
      room.activeTeam = "CT";
      room.phase = "buy";
      room.log.push("راند جدید شروع شد.");
    }
  } else {
    room.activeTeam = enemyTeam;
    room.log.push(`نوبت تیم ${enemyTeam} است.`);
  }
  sendRoom(room);
}

server.listen(PORT, () => console.log(`HMP MINI CS running on ${PORT}`));
