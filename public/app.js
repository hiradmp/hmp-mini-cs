const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();
const socket = io();
let me = null, roomState = null, catalogs = { guns: {}, equipment: {} };

const $ = id => document.getElementById(id);
function toast(message) {
  $("toast").textContent = message;
  $("toast").style.display = "block";
  setTimeout(() => $("toast").style.display = "none", 2600);
}
function getName() {
  return $("playerName").value.trim() ||
    tg?.initDataUnsafe?.user?.first_name ||
    "Player";
}
$("quickJoin").onclick = () => socket.emit("queue:join", { name: getName() });
$("joinRoom").onclick = () => socket.emit("room:join", { name: getName(), roomId: $("roomCode").value.trim() });

socket.on("hello", data => {
  catalogs = data;
  renderShop();
});
socket.on("error:message", toast);
socket.on("room:update", state => {
  roomState = state;
  me = state.players.find(p => p.id === socket.id) || me;
  $("home").classList.add("hidden");
  $("game").classList.remove("hidden");
  renderRoom();
});

function renderShop() {
  const groups = [
    ["کلت‌ها", ["Glock-18","USP-S","Desert Eagle"]],
    ["مسلسل‌های سبک", ["MAC-10","MP5","UMP-45"]],
    ["تفنگ‌های تهاجمی", ["Galil AR","FAMAS","AK-47","M4A1-S"]],
    ["اسنایپرها", ["SSG 08","AWP"]],
    ["شاتگان‌ها", ["Nova","XM1014"]]
  ];
  let html = groups.map(([title, names]) => `<div class="shopgroup"><h3>${title}</h3><div class="shopgrid">${names.map(n => {
    const g = catalogs.guns[n]; return `<button class="shopitem" data-buy="gun" data-name="${n}"><strong>${n}</strong><small>${g?.price || 0}$ · دمیج ${g?.damage || 0}</small></button>`;
  }).join("")}</div></div>`).join("");
  html += `<div class="shopgroup"><h3>تجهیزات</h3><div class="shopgrid">${Object.entries(catalogs.equipment).map(([n,g]) => `<button class="shopitem" data-buy="equipment" data-name="${n}"><strong>${n}</strong><small>${g.price}$</small></button>`).join("")}</div></div>`;
  $("shop").innerHTML = html;
  $("shop").querySelectorAll("[data-buy]").forEach(btn => btn.onclick = () =>
    socket.emit("buy", { kind: btn.dataset.buy, item: btn.dataset.name }));
}
function renderRoom() {
  $("roomLabel").textContent = roomState.id;
  $("ctScore").textContent = roomState.score.CT;
  $("tScore").textContent = roomState.score.T;
  $("roundLabel").textContent = `راند ${Math.min(roomState.round,8)} از ۸`;
  $("phaseLabel").textContent = roomState.phase === "finished" ? "مسابقه تمام شد" : "مرحله خرید و انتخاب";
  $("players").innerHTML = roomState.players.map(p => `<div class="player ${p.team === "T" ? "t" : ""}">
    <span class="team">${p.team}</span> · ${escapeHtml(p.name)}
    <small>سلامتی: ${p.hp} · پول: ${p.money}$</small>
    <small>${p.gun} ${p.ready ? "· آماده ✓" : ""}</small>
  </div>`).join("");
  const enemies = roomState.players.filter(p => me && p.team !== me.team && p.hp > 0);
  $("target").innerHTML = enemies.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (${p.hp} HP)</option>`).join("") || `<option value="">هنوز حریفی نیست</option>`;
  const mine = roomState.players.find(p => p.id === socket.id);
  if (mine) {
    me = mine;
    $("myStats").textContent = `تیم: ${mine.team} | سلامتی: ${mine.hp} | پول: ${mine.money}$ | تفنگ: ${mine.gun} | زره: ${mine.armor ? "دارد" : "ندارد"}`;
  }
  const isMyTurn = me && roomState.activeTeam === me.team && roomState.phase !== "finished";
  $("turnText").textContent = roomState.phase === "finished" ? "مسابقه پایان یافت." :
    `نوبت تیم ${roomState.activeTeam} است. ${isMyTurn ? "انتخابت را ثبت کن." : "منتظر تیم مقابل بمان."}`;
  document.querySelectorAll("[data-action]").forEach(b => {
    b.disabled = !isMyTurn || !!mine?.ready;
    b.onclick = () => socket.emit("action:submit", { action: b.dataset.action, targetId: $("target").value });
  });
  $("log").innerHTML = roomState.log.map(line => `<div>• ${escapeHtml(line)}</div>`).join("");
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
