/* Neon Block — keyboard/touch input, weapon switching, interaction */
'use strict';
/* ---------------- input ---------------- */
const keys = Object.create(null);
const pressed = Object.create(null);
const stick = { active: false, x: 0, y: 0, id: null, mag: 0 };
(function initStick() {
  const el = document.getElementById("stick"), knob = document.getElementById("knob");
  if (!el) return;
  const move = (e) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const max = r.width / 2 - 8;
    const d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    knob.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
    stick.x = dx / max; stick.y = dy / max;
    stick.mag = Math.min(1, Math.hypot(stick.x, stick.y));
    knob.classList.toggle("on", stick.mag > 0.85);
  };
  const end = (e) => {
    if (e && e.pointerId !== stick.id) return;
    stick.active = false; stick.x = 0; stick.y = 0; stick.mag = 0; stick.id = null;
    knob.style.transform = "translate(-50%,-50%)";
    knob.classList.remove("on");
  };
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault(); initAudio();
    stick.active = true; stick.id = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    move(e);
  });
  el.addEventListener("pointermove", (e) => {
    if (!stick.active || e.pointerId !== stick.id) return;
    e.preventDefault(); move(e);
  });
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("pointerleave", end);
})();
let mouseAim = false, mouseFire = false, touchAim = false;
const wheel = { held: false, t: 0, active: false, sel: 0, mx: 640, my: 360, open: false };
const touchK = { up: false, down: false, left: false, right: false, punch: false, kick: false, block: false, super: false, dodge: false, use: false, fire: false };
window.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("mousedown", (e) => {
  if (e.button === 2) mouseAim = true;
  if (e.button === 0) mouseFire = true;
  initAudio();
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 2) mouseAim = false;
  if (e.button === 0) mouseFire = false;
});
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.code === "Tab") {
    e.preventDefault();
    if (!keys.Tab) { wheel.held = true; wheel.t = 0; wheel.active = false; }
    keys.Tab = true;
    return;
  }
  if (e.code === "KeyG" && !keys.KeyG && player) { cycleWeapon(1); return; }
  if (e.code === "Enter" && mission.state === "list") { missionAccept(); return; }
  if (e.code === "Escape" && mission.state === "list") { missionReject(); return; }
  if (e.code === "KeyB" && !keys.KeyB) {
    bloomOn = !bloomOn;
    game.message = bloomOn ? "BLOOM ON" : "BLOOM OFF";
    game.msgT = 1.2;
    return;
  }
  if (e.code === "KeyM" && !keys.KeyM) { game.mapOpen = !game.mapOpen; sfx("ui"); return; }
  if (e.code === "Escape" && game.mapOpen) { game.mapOpen = false; return; }
  if (e.code === "Escape" && wheel.open) { wheel.open = false; wheel.active = false; return; }
  if (e.code === "KeyF" && !keys.KeyF) {
    const it = nearestInteract();
    if (it) doInteract(it);
    else if (!inMall(player.x, player.z)) toggleCar();
  }
  if (e.code === "KeyG" && !keys.KeyG && player && player.weapon) {
    player.armed = !player.armed;
    if (!player.armed) player.aiming = false;
    sfx("ui");
  }
  keys[e.code] = true;
  pressed[e.code] = true;
  initAudio();
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
  if (e.code === "Tab") {
    if (wheel.active) {
      const list = [null].concat(player.order);
      equipWeapon(list[wheel.sel % list.length]);
    } else {
      cycleWeapon(1);
    }
    wheel.held = false; wheel.active = false;
  }
});
window.addEventListener("wheel", (e) => {
  if (game.state === "play") cycleWeapon(e.deltaY > 0 ? 1 : -1);
}, { passive: true });
window.addEventListener("pointermove", (e) => { wheel.mx = e.clientX; wheel.my = e.clientY; });
window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

document.querySelectorAll(".tbtn,.act,.mbtn").forEach((el) => {
  const k = el.dataset.k;
  const on = (e) => {
    e.preventDefault(); initAudio();
    if (k === "use") {
      const it = nearestInteract();
      if (it) doInteract(it);
      else if (!inMall(player.x, player.z)) toggleCar();
      return;
    }
    if (k === "aim") { touchAim = !touchAim; return; }
    touchK[k] = true;
  };
  const off = (e) => { e.preventDefault(); touchK[k] = false; };
  el.addEventListener("pointerdown", on);
  el.addEventListener("pointerup", off);
  el.addEventListener("pointercancel", off);
  el.addEventListener("pointerleave", off);
});

let dragId = null, dragX = 0;
glCanvas.addEventListener("webglcontextlost", (ev) => { ev.preventDefault(); bloomOn = false; });
window.addEventListener("error", (ev) => {
  const d = document.getElementById("errbar");
  if (d) { d.style.display = "block"; d.textContent = "ERROR: " + (ev.message || "unknown"); }
});
glCanvas.addEventListener("pointerdown", (e) => {
  const r = glCanvas.getBoundingClientRect();
  const mx = (e.clientX - r.left - uiFit.x) / uiFit.s;
  const my = (e.clientY - r.top - uiFit.y) / uiFit.s;
  if (mission.state === "list") {
    if (inBox(mx, my, uiRects.accept)) { missionAccept(); return; }
    if (inBox(mx, my, uiRects.reject)) { missionReject(); return; }
  }
  if (inBox(mx, my, uiRects.badge)) { missionOpen(); return; }
  if (inBox(mx, my, uiRects.radar)) { game.mapOpen = !game.mapOpen; sfx("ui"); return; }
  if (inBox(mx, my, uiRects.weaponIcon)) { wheel.open = true; wheel.active = true; sfx("ui"); return; }
  if (wheel.active) {
    const ddx = mx - W / 2, ddy = my - H / 2;
    const dist = Math.hypot(ddx, ddy);
    if (dist > 40 && dist < 220) {
      const lst = [null].concat(player.order);
      let a = Math.atan2(ddy, ddx) + Math.PI / 2;
      if (a < 0) a += TAU;
      const idx = Math.round(a / (TAU / lst.length)) % lst.length;
      equipWeapon(lst[idx]);
      wheel.active = false; wheel.open = false; wheel.held = false;
      return;
    }
    wheel.active = false; wheel.open = false; wheel.held = false;
    return;
  }
  if (game.mapOpen) { game.mapOpen = false; return; }
  if (game.shop) {
    for (const it of game.shop.items) {
      if (it.rect && inBox(mx, my, it.rect)) { buyItem(it); return; }
    }
    if (inBox(mx, my, uiRects.shopClose)) { game.shop = null; sfx("ui"); return; }
  }
  dragId = e.pointerId; dragX = e.clientX;
});
function inBox(x, y, b) { return b && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h; }
window.addEventListener("pointermove", (e) => {
  if (player && player.aiming && !game.driving) { cam.yaw -= (e.movementX || 0) * 0.0026; return; }
  if (dragId !== e.pointerId) return;
  const dx = e.clientX - dragX; dragX = e.clientX;
  if (Math.abs(dx) > 0.5) {
    cam.yaw -= dx * 0.006;
    if (player && !game.driving) player.yaw -= dx * 0.006;
  }
});
window.addEventListener("pointerup", () => { dragId = null; });
window.addEventListener("pointercancel", () => { dragId = null; });

function equipWeapon(id) {
  const p = player;
  if (p.weapon && p.inv[p.weapon]) p.inv[p.weapon] = { ammo: p.ammo, reserve: p.reserve };
  p.weapon = id || null;
  p.armed = !!id;
  p.reloadT = 0; p.fireT = 0;
  if (id) {
    if (!p.inv[id]) p.inv[id] = { ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve };
    p.ammo = p.inv[id].ammo; p.reserve = p.inv[id].reserve;
  } else { p.ammo = 0; p.reserve = 0; }
  sfx("ui");
}
function giveWeapon(id) {
  if (!player.inv[id]) { player.inv[id] = { ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve }; player.order.push(id); }
  equipWeapon(id);
}
function cycleWeapon(dir) {
  const list = [null].concat(player.order);
  let i = list.indexOf(player.weapon || null);
  if (i < 0) i = 0;
  i = (i + dir + list.length) % list.length;
  equipWeapon(list[i]);
}

function nearestInteract() {
  let best = null, bd = 1e9;
  for (const it of interactables) {
    const d = Math.hypot(it.x - player.x, it.z - player.z);
    if (d < it.r && Math.abs((it.y || 0) - player.y) < 1.6 && d < bd) { bd = d; best = it; }
  }
  return best;
}

function doInteract(it) {
  if (!it) return;
  if (it.act === "health" || it.act === "ammo" || it.act === "rifle") {
    openShop(it);
  } else if (it.act === "job") {
    if (game.job) return;
    game.job = { t: 3.0, x: it.x, z: it.z };
    say("WORKING...");
  } else if (it.act === "lift") {
    const HO = mallZones.hole;
    if (player.y < 1) {
      player.x = (HO.x1 + HO.x2) / 2; player.z = mallZones.mezz.z1 + 2; player.y = MEZZ_Y;
      say("FLOOR 2");
    } else {
      player.x = (HO.x1 + HO.x2) / 2; player.z = HO.z2 - 1; player.y = 0;
      say("FLOOR 1");
    }
    sfx("ui"); game.shake = 3;
  }
}
function say(t) { game.message = t; game.msgT = 1.4; }

function enterRadius(c) {
  if (c.isBike) return 3.4;
  if (c.kind === "truck") return 7.0;
  if (c.kind === "auto") return 4.8;
  return 4.6;
}
function separateCars() {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const ra = a.isBike ? 1.0 : (a.kind === "truck" ? 2.8 : 1.9);
      const rb = b.isBike ? 1.0 : (b.kind === "truck" ? 2.8 : 1.9);
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const R = (ra + rb) * 0.92;
      if (d > 0.001 && d < R) {
        const push = (R - d) / 2, nx = dx / d, nz = dz / d;
        if (!a.driver) { a.x -= nx * push; a.z -= nz * push; }
        if (!b.driver) { b.x += nx * push; b.z += nz * push; }
        if (a.auto && !a.driver) a.speed *= 0.55;
        if (b.auto && !b.driver) b.speed *= 0.55;
      }
    }
  }
}

function nearestVehicle() {
  let best = null, bd = 1e9;
  for (const c of cars) {
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    const r = enterRadius(c);
    if (d < r && d < bd) { bd = d; best = c; }
  }
  return best;
}
let lastVehState = null;
function updateVehiclePrompt() {
  const btn = document.querySelector('.mbtn[data-k="use"]');
  let label = null, sub = null;
  if (game.state === "play") {
    if (game.driving) label = "EXIT";
    else {
      const it = nearestInteract();
      const v = inMall(player.x, player.z) ? null : nearestVehicle();
      if (it) { label = it.label; sub = "F  ·  " + it.label; }
      else if (v) { label = v.isBike ? "RIDE BIKE" : "DRIVE CAR"; }
    }
  }
  game.interactHint = sub;
  if (btn) {
    btn.style.display = label ? "flex" : "none";
    if (label === "EXIT") btn.textContent = "GET OUT";
    else if (label) btn.textContent = "CAR";
  }
  const key = label || "";
  if (key !== lastVehState) { lastVehState = key; }
  game.vehHint = label;
}

function toggleCar() {
  if (game.state !== "play") return;
  if (game.driving) {
    const c = game.inCar;
    c.driver = null; game.driving = false; game.inCar = null;
    player.x = c.x - Math.sin(c.yaw) * 2.4;
    player.z = c.z - Math.cos(c.yaw) * 2.4;
    player.vx = player.vz = 0;
    resolveCollision(player, 0.6);
    player.state = "idle";
    sfx("ui");
    return;
  }
  let best = null, bd = 1e9;
  for (const c of cars) {
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (d < enterRadius(c) && d < bd) { bd = d; best = c; }
  }
  if (best) {
    game.driving = true; game.inCar = best;
    best.driver = player; best.parked = false; best.auto = false;
    player.vx = player.vz = 0; player.state = "idle";
    sfx("car");
    game.message = "ENGINE ON"; game.msgT = 1.0;
  }
}

