const tg = window.Telegram?.WebApp;
tg?.ready(); tg?.expand();
const $ = id => document.getElementById(id);
let socket = null;
let me = null, roomState = null, catalogs = { guns: {}, equipment: {} }, lastEventKey = "", watchId = "";
let joinInProgress = false;
function toast(message) {
  const box = $("toast");
  if (!box) { window.alert(message); return; }
  box.textContent = message; box.style.display = "block";
  clearTimeout(toast.timer); toast.timer = setTimeout(() => box.style.display = "none", 4000);
}
function emitJoin(eventName, payload) {
  if (joinInProgress) return toast("درخواست ورود در حال بررسی است؛ کمی صبر کن.");
  if (!socket) return toast("ارتباط بازی بارگذاری نشده؛ صفحه را تازه‌سازی کن.");
  joinInProgress = true;
  const buttons = [$("quickJoin"), $("joinRoom"), $("watchRoom")].filter(Boolean);
  buttons.forEach(b => b.disabled = true);
  let finished = false;
  let waitTimer = null;
  const finish = () => { if (finished) return; finished = true; if (waitTimer) clearTimeout(waitTimer); joinInProgress = false; buttons.forEach(b => b.disabled = false); };
  const send = () => {
    if (finished || !socket.connected) return;
    socket.timeout(10000).emit(eventName, payload, (err, response) => {
      if (err) { finish(); toast("پاسخی از سرور نگرفتیم. وضعیت سرویس Render را بررسی کن."); return; }
      if (response?.error) { finish(); toast(response.error); return; }
      if (response?.ok) toast(`وارد اتاق ${response.roomId} شدی.`);
      // On success, room:update switches the screen. Keep a short fallback in case that event is delayed.
      setTimeout(() => { if (!roomState) finish(); }, 1200);
    });
  };
  if (socket.connected) send();
  else {
    toast("داریم به سرور وصل می‌شویم؛ ورود به‌محض اتصال انجام می‌شود...");
    const onConnect = () => { socket.off("connect", onConnect); send(); };
    socket.on("connect", onConnect);
    waitTimer = setTimeout(() => { socket.off("connect", onConnect); finish(); toast("اتصال به سرور برقرار نشد. صفحه را تازه‌سازی کن."); }, 15000);
  }
}
try {
  if (typeof window.io !== "function") throw new Error("Socket.IO client script did not load");
  socket = window.io({ transports: ["websocket", "polling"], reconnection: true, timeout: 10000 });
  socket.on("connect", () => toast("اتصال برقرار شد؛ می‌توانی وارد بازی شوی."));
  socket.on("connect_error", () => toast("اتصال به سرور برقرار نشد. سرویس Render یا اینترنت را بررسی کن."));
  socket.on("disconnect", () => toast("اتصال قطع شد؛ در حال تلاش برای اتصال دوباره..."));
} catch (error) {
  console.error(error);
  window.addEventListener("load", () => toast("فایل ارتباط بازی بارگذاری نشده است. صفحه را تازه‌سازی کن یا سرویس Render را بررسی کن."));
}
function getName() { return $("playerName").value.trim() || tg?.initDataUnsafe?.user?.first_name || "Player"; }
$("quickJoin").type = "button";
$("createRoom").type = "button";
$("joinRoom").type = "button";
$("watchRoom").type = "button";
$("quickJoin").addEventListener("click", () => emitJoin("queue:join", { name: getName() }));
$("createRoom").addEventListener("click", () => emitJoin("room:create", { name: getName(), teamSize: Number($("roomMode").value) }));
$("joinRoom").addEventListener("click", () => { const roomId = $("roomCode").value.trim().toUpperCase(); if (!roomId) return toast("اول کد اتاق را وارد کن."); emitJoin("room:join", { name: getName(), roomId }); });
$("watchRoom").addEventListener("click", () => { const roomId = $("roomCode").value.trim().toUpperCase(); if (!roomId) return toast("اول کد اتاق را وارد کن."); emitJoin("spectate:join", { name: getName(), roomId }); });
$("copyRoom").onclick = async () => { try { await navigator.clipboard.writeText(roomState?.id || ""); toast("کد اتاق کپی شد."); } catch { toast(`کد اتاق: ${roomState?.id || ""}`); } };
$("watchTarget").onchange = e => { watchId = e.target.value; renderMap(); };
function chooseTeam(team) {
  if (!socket?.connected) return toast("ارتباط با سرور برقرار نیست.");
  $("chooseCT").disabled = true; $("chooseT").disabled = true;
  socket.timeout(8000).emit("team:select", { team }, (err, response) => {
    $("chooseCT").disabled = false; $("chooseT").disabled = false;
    if (err) return toast("پاسخی از سرور دریافت نشد؛ دوباره تلاش کن.");
    if (response?.error) return toast(response.error);
    toast(`تیم ${team} انتخاب شد!`);
  });
}
$("chooseCT").addEventListener("click", () => chooseTeam("CT"));
$("chooseT").addEventListener("click", () => chooseTeam("T"));

if (socket) {
  socket.on("hello", data => { catalogs = data; renderShop(); });
  socket.on("error:message", message => { joinInProgress = false; [$("quickJoin"), $("joinRoom"), $("watchRoom")].filter(Boolean).forEach(b => b.disabled = false); toast(message); });
  socket.on("room:update", state => {
    roomState = state;
    me = state.players.find(p => p.id === socket.id) || null;
    $("home").classList.add("hidden");
    joinInProgress = false;
    if (me && !me.team) {
      $("game").classList.add("hidden"); $("teamSelect").classList.remove("hidden");
      return;
    }
    $("teamSelect").classList.add("hidden"); $("game").classList.remove("hidden");
    renderRoom(); playNewEvents(state);
  });
}
function renderShop() {
  const groups = [
    ["پیستول‌ها", ["Glock-18", "USP-S", "Desert Eagle"], "🔫"],
    ["مسلسل‌های سبک", ["MP5-SD", "P90"], "⚡"],
    ["تفنگ‌های تهاجمی", ["FAMAS", "AK-47", "M4A1-S"], "🎯"],
    ["اسنایپرها", ["AWP"], "🎯"],
    ["شاتگان‌ها", ["Nova"], "💥"]
  ];
  const renderItems = names => names.filter(n => catalogs.guns[n]).map(n => {
    const g = catalogs.guns[n]; const slug = weaponAsset(n);
    return `<button class="shopitem" data-buy="gun" data-name="${n}"><img class="shop-weapon" src="/assets/weapons/${slug}.${["aug","p90"].includes(slug) ? "svg" : "png"}" alt=""><span><strong>${n}</strong><small>${g?.price || 0}$ · آسیب ${g?.damage || 0}</small></span></button>`;
  }).join("");
  let html = groups.map(([title, names, icon], index) => {
    const count = names.filter(n => catalogs.guns[n]).length;
    return `<section class="shopgroup"><button class="shop-category" type="button" data-category="${index}" aria-expanded="false"><span>${icon} ${title}</span><small>${count} اسلحه <b>＋</b></small></button><div class="shopgrid category-items hidden" data-items="${index}">${renderItems(names)}</div></section>`;
  }).join("");
  const equipment = Object.entries(catalogs.equipment);
  html += `<section class="shopgroup"><button class="shop-category equipment-category" type="button" data-category="equipment" aria-expanded="false"><span>🛡️ تجهیزات</span><small>${equipment.length} مورد <b>＋</b></small></button><div class="shopgrid category-items hidden" data-items="equipment">${equipment.map(([n, g]) => `<button class="shopitem" data-buy="equipment" data-name="${n}"><strong>${n}</strong><small>${g.price}$</small></button>`).join("")}</div></section>`;
  $("shop").innerHTML = html;
  $("shop").querySelectorAll("[data-category]").forEach(button => button.onclick = () => {
    const key = button.dataset.category;
    const panel = $("shop").querySelector(`[data-items="${key}"]`);
    const opening = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !opening);
    button.setAttribute("aria-expanded", String(opening));
    const indicator = button.querySelector("small b"); if (indicator) indicator.textContent = opening ? "－" : "＋";
  });
  $("shop").querySelectorAll("[data-buy]").forEach(btn => btn.onclick = () => socket.emit("buy", { kind: btn.dataset.buy, item: btn.dataset.name }));
}
function renderRoom() {
  $("roomLabel").textContent = roomState.id;
  const mapName = document.getElementById("mapName"); if (mapName) mapName.textContent = roomState.map || "HMP DESERT ARENA";
  $("ctScore").textContent = roomState.score.CT; $("tScore").textContent = roomState.score.T;
  $("roundLabel").textContent = `راند ${Math.min(roomState.round, 8)} از ۸`;
  $("phaseLabel").textContent = roomState.phase === "finished" ? "مسابقه تمام شد" : roomState.phase === "planning" ? "خرید و انتخاب حرکت" : roomState.phase === "buy" ? "در انتظار بازیکنان" : "مرحله نبرد";
  $("spectatorCount").textContent = `${roomState.spectators.length} / 20`;
  const isSpectator = !me;
  $("roleLabel").textContent = isSpectator ? "تماشاگر" : `بازیکن ${me.team}`;
  $("spectatorTools").classList.toggle("hidden", !isSpectator);
  $("buyPanel").classList.toggle("hidden", isSpectator);
  const oldWatch = watchId;
  $("watchTarget").innerHTML = roomState.players.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (${p.team})</option>`).join("") || `<option value="">بازیکنی نیست</option>`;
  if (roomState.players.some(p => p.id === oldWatch)) $("watchTarget").value = oldWatch;
  else { watchId = roomState.players[0]?.id || ""; $("watchTarget").value = watchId; }
  $("players").innerHTML = roomState.players.map(p => `<div class="player ${p.team === "T" ? "t" : ""}"><b>${p.team}</b> · ${escapeHtml(p.name)}<small>سلامتی: ${p.hp} · پول: ${p.money}$</small><small>اسلحه: ${p.gun || "خریداری نشده"}${p.gun ? ` · مهمات: ${p.ammo}/${p.maxAmmo}` : ""}</small><small>${p.armor ? "زره دارد" : "بدون زره"}${p.ready ? " · آماده ✓" : ""}</small></div>`).join("");
  const enemies = roomState.players.filter(p => me && p.team !== me.team && p.hp > 0);
  $("target").innerHTML = enemies.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (${p.hp} HP)</option>`).join("") || `<option value="">هنوز حریفی نیست</option>`;
  if (me) {
    $("myStats").textContent = `تیم: ${me.team} | سلامتی: ${me.hp} | پول: ${me.money}$ | اسلحه: ${me.gun || "نداری؛ از فروشگاه بخر"} | مهمات: ${me.ammo}/${me.maxAmmo} | زره: ${me.armor ? "دارد" : "ندارد"}`;
    $("myMoney").textContent = `${me.money}$`;
  }
  const planning = roomState.phase === "planning";
  const secondsLeft = roomState.deadline ? Math.max(0, Math.ceil((roomState.deadline - Date.now()) / 1000)) : 0;
  $("turnBadge").textContent = planning ? `${secondsLeft} ثانیه` : roomState.phase === "finished" ? "پایان مسابقه" : "در انتظار بازیکنان";
  $("roundCountdown").textContent = planning ? `⏱ ${secondsLeft} ثانیه تا اجرای حرکت‌ها | خرید و انتخاب حرکت آزاد است` : roomState.phase === "finished" ? "مسابقه به پایان رسید." : "منتظر پر شدن ظرفیت اتاق و انتخاب تیم‌ها...";
  $("turnText").textContent = isSpectator ? "در حال تماشای زنده مسابقه؛ امکان دخالت در بازی نداری." : roomState.phase === "finished" ? "مسابقه پایان یافت." : !planning ? "با پر شدن اتاق، زمان ۱۰ ثانیه‌ای آغاز می‌شود." : me?.ready ? "حرکتت ثبت شد؛ تا پایان زمان می‌توانی خرید کنی، اما حرکتت ثبت شده است." : "در این ۱۰ ثانیه می‌توانی خرید کنی و یک حرکت انتخاب کنی. انتخاب نکردن یعنی این راند کاری انجام نمی‌دهی.";
  document.querySelectorAll("[data-action]").forEach(b => {
    b.disabled = isSpectator || !planning || !!me?.ready || secondsLeft <= 0;
    b.onclick = () => socket.emit("action:submit", { action: b.dataset.action, targetId: $("target").value }, response => { if (response?.error) toast(response.error); });
  });
  $("shop").querySelectorAll("[data-buy]").forEach(b => { b.disabled = isSpectator || !planning || secondsLeft <= 0; });
  $("log").innerHTML = roomState.log.map(line => `<div>• ${escapeHtml(line)}</div>`).join("");
  renderMap();
}
function weaponAsset(name) {
  const map = {"Glock-18":"glock-18", "USP-S":"usp-s", "Desert Eagle":"desert-eagle", "MP5-SD":"mp5-sd", "P90":"p90", "FAMAS":"famas", "AK-47":"ak-47", "M4A1-S":"m4a1-s", "AWP":"awp", "Nova":"nova"};
  return map[name] || "glock-18";
}
function renderMap() {
  if (!roomState) return;
  const visible = roomState.players || [];
  const teamSlots = { CT: 0, T: 0 };
  const safeTeam = team => team === "T" ? "T" : "CT";
  const assetExists = name => name || "";
  $("playersOnMap").innerHTML = visible.map(p => {
    const team = safeTeam(p.team);
    const slot = teamSlots[team]++;
    const selected = !me && watchId === p.id;
    const cls = `soldier ${team === "T" ? "t" : "ct"}${selected ? " watched" : ""}`;
    // Keep each player's skin stable across room:update events; do not let a roster refresh swap it.
    const stableSlot = [...String(p.id || p.name || "player")].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 2;
    const character = team === "CT"
      ? (stableSlot ? "ct-mask" : "ct-helmet")
      : (stableSlot ? "t-headband" : "t-scarf");
    const slug = p.gun ? weaponAsset(p.gun) : "";
    const characterPose = p.gun
      ? `/assets/characters/loadouts/${character}-${slug}.png`
      : `/assets/characters/${character}.png`;
    const gun = p.gun ? `<span class="gun-label">${escapeHtml(p.gun)}</span>` : `<span class="gun-label">بدون اسلحه</span>`;
    // Fixed mirrored spawn lanes: both teams stand directly opposite one another.
    // Slot positions are paired vertically so every CT has a clear opposing T lane.
    const laneY = slot % 2 === 0 ? 39 : 65;
    const laneX = team === "CT" ? 21 : 79;
    const direction = team === "T" ? " t-facing" : " ct-facing";
    return `<div class="${cls}${direction}" data-player="${escapeHtml(p.id)}" style="left:${laneX}%;top:${laneY}%"><span class="soldier-name">${escapeHtml(p.name)}</span><div class="health"><i style="width:${Math.max(0, Math.min(100, Number(p.hp) || 0))}%"></i></div><img class="character-sprite" src="${characterPose}" alt="${team} soldier with ${escapeHtml(p.gun || "AK-47")}" onerror="this.onerror=null;this.src='/assets/characters/${character}.png'"><div class="character-fallback hidden ${team.toLowerCase()}"><i></i><b></b></div>${gun}</div>`;
  }).join("");
  if (!me && watchId) {
    const watched = $("playersOnMap").querySelector(`[data-player="${CSS.escape(watchId)}"]`);
    if (watched) { watched.classList.add("watched"); watched.style.filter = "drop-shadow(0 0 7px #fff) drop-shadow(0 0 9px #57c8ff)"; }
  }
  if (!me) $("playersOnMap").querySelectorAll("[data-player]").forEach(el => el.addEventListener("click", () => { watchId = el.dataset.player; $("watchTarget").value = watchId; renderMap(); }));
}
function playNewEvents(state) {
  const key = `${state.turnNumber}:${JSON.stringify(state.lastEvents || [])}`;
  if (key === lastEventKey) return; lastEventKey = key;
  (state.lastEvents || []).forEach(ev => {
    const el = $("playersOnMap").querySelector(`[data-player="${ev.playerId}"]`);
    if (!el) return;
    if (ev.type === "shoot") {
      el.classList.add("action-shoot"); const weapon = el.querySelector(".weapon");
      if (weapon) { const flash = document.createElement("i"); flash.className = "muzzle"; el.appendChild(flash); setTimeout(() => flash.remove(), 300); }
      const target = $("playersOnMap").querySelector(`[data-player="${ev.targetId}"]`);
      if (target) { const a = el.getBoundingClientRect(), b = target.getBoundingClientRect(), arena = $("arena").getBoundingClientRect();
        const x1 = a.left + a.width / 2 - arena.left, y1 = a.top + a.height / 2 - arena.top;
        const x2 = b.left + b.width / 2 - arena.left, y2 = b.top + b.height / 2 - arena.top;
        const line = document.createElement("i"); line.className = "bullet-line"; line.style.left = `${x1}px`; line.style.top = `${y1}px`; line.style.width = `${Math.hypot(x2-x1,y2-y1)}px`; line.style.transform = `rotate(${Math.atan2(y2-y1,x2-x1)}rad)`; $("effects").appendChild(line); setTimeout(() => line.remove(), 350);
      }
      sound("shot", ev.gun);
    } else if (ev.type === "aim") { el.classList.add("action-aim"); sound("aim"); }
    else if (ev.type === "guard") { el.classList.add("action-guard"); sound("guard"); }
    else if (ev.type === "use") { el.classList.add("action-use"); sound("use"); }
    else if (ev.type === "reload") { el.classList.add("action-reload"); sound("reload"); }
    else if (ev.type === "equip") { el.classList.add("action-equip"); sound("equip"); }
    else if (ev.type === "empty") { toast("خشاب خالی است."); sound("empty"); }
    setTimeout(() => el.classList.remove("action-shoot", "action-aim", "action-guard", "action-use", "action-equip", "action-reload"), 850);
  });
}
let audioContext;
function sound(type, gun = "") {
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === "suspended") audioContext.resume();
    const osc = audioContext.createOscillator(), gain = audioContext.createGain();
    const now = audioContext.currentTime;
    const base = type === "shot" ? (gun === "AWP" ? 95 : gun === "Desert Eagle" ? 145 : 190) : type === "aim" ? 560 : type === "guard" ? 230 : type === "equip" ? 420 : type === "reload" ? 300 : type === "empty" ? 120 : 320;
    osc.type = type === "shot" ? "sawtooth" : "triangle"; osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(45, base * .55), now + (type === "shot" ? .12 : .08));
    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(type === "shot" ? .13 : .055, now + .008); gain.gain.exponentialRampToValueAtTime(.0001, now + (type === "shot" ? .16 : .1));
    osc.connect(gain); gain.connect(audioContext.destination); osc.start(now); osc.stop(now + .18);
  } catch (_) { /* Audio is optional; the game remains playable if blocked by the browser. */ }
}
function escapeHtml(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// Graceful fallback if a custom sprite is unavailable on a host.
document.addEventListener("error", e => { if (e.target?.tagName === "IMG" && /\/assets\//.test(e.target.src)) { e.target.classList.add("asset-missing"); } }, true);

setInterval(() => { if (roomState?.phase === "planning") renderRoom(); }, 250);
