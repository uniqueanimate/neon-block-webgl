/* Neon Block — melee, firearms, knockouts */
'use strict';
/* ---------------- combat ---------------- */
function losBlocked(x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const d = Math.hypot(dx, dz);
  const steps = Math.min(40, Math.ceil(d / 1.3));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (solidAt(x1 + dx * t, z1 + dz * t, 0.1)) return true;
  }
  return false;
}
function rayEnd(x, z, ang, maxD) {
  const sx = Math.sin(ang), cz = Math.cos(ang);
  for (let d = 1.2; d < maxD; d += 1.2) if (solidAt(x + sx * d, z + cz * d, 0.05)) return d;
  return maxD;
}
function startReload(f) {
  if (!f.weapon || f.reloadT > 0) return;
  const w = WEAPONS[f.weapon];
  if (f.ammo >= w.mag || f.reserve <= 0) return;
  f.reloadT = 1.05; sfx("ui");
}
function finishReload(f) {
  const w = WEAPONS[f.weapon];
  const take = Math.min(w.mag - f.ammo, f.reserve);
  f.ammo += take; f.reserve -= take; f.reloadT = 0;
}
function fireGun(f, w) {
  f.fireT = w.rate; f.ammo--; f.recoil = 1;
  game.shake = Math.max(game.shake, w.kick);
  game.shootKick = 1;
  sfx(w.id === "rifle" ? "rifle" : "pistol");
  let baseAng = f.yaw;
  if (f.isPlayer && f.aiming) baseAng = Math.atan2(camera.position.x + Math.sin(cam.yaw) * 40 - f.x, camera.position.z + Math.cos(cam.yaw) * 40 - f.z);
  const ang = baseAng + (Math.random() - 0.5) * w.spread;
  const ox = f.x + Math.sin(ang) * 0.75, oz = f.z + Math.cos(ang) * 0.75;
  const oy = 1.42;
  burst(f.x + Math.sin(ang) * 1.0, oy, f.z + Math.cos(ang) * 1.0, 5, "#fff0b8", 4, 0.16);
  const pellets = w.pellets || 1;
  for (let pi = 0; pi < pellets; pi++) {
  const angP = pellets > 1 ? ang + (Math.random() - 0.5) * w.spread * 3 : ang;
  let best = null, bestScore = 1e9;
  for (const n of npcs) {
    if (!n.alive) continue;
    const dx = n.x - ox, dz = n.z - oz;
    const d = Math.hypot(dx, dz);
    if (d > 75) continue;
    const a = Math.abs(angDiff(angP, Math.atan2(dx, dz)));
    if (a > 0.075 + 0.85 / Math.max(3, d)) continue;
    if (losBlocked(ox, oz, n.x, n.z)) continue;
    const sc = a * 6 + d * 0.01;
    if (sc < bestScore) { bestScore = sc; best = n; }
  }
  let ex, ez, ey;
  if (best) {
    ex = best.x; ez = best.z; ey = 1.2;
    applyHit(f, best, { dmg: w.dmg, kb: 3.0, stun: 0.3, meter: 6, shake: 0, cone: 9, reach: 99, name: "gun" });
    burst(best.x, 1.3, best.z, 8, "#ff8a5c", 5, 0.4);
    game.hitmark = 0.14;
    if (best.kind === "ped" || best.kind === "cop") crime(1);
  } else {
    const d = rayEnd(ox, oz, ang, 70);
    ex = ox + Math.sin(ang) * d; ez = oz + Math.cos(ang) * d; ey = oy;
    burst(ex, ey, ez, 5, "#cfd6e8", 3, 0.3);
  }
  tracers.push({ x1: ox, y1: oy, z1: oz, x2: ex, y2: ey, z2: ez, life: 0.07, max: 0.07, col: w.col });
  }
}
function tryFire(f) {
  if (f.fireT > 0 || f.reloadT > 0 || !f.weapon || !f.armed) return;
  const w = WEAPONS[f.weapon];
  if (f.ammo <= 0) { startReload(f); return; }
  fireGun(f, w);
}
function crime(n) {
  if (game.wanted < 5) game.wanted = Math.min(5, game.wanted + n);
  game.wantedTimer = 0;
}
function tryHit(att, def, d) {
  const dx = def.x - att.x, dz = def.z - att.z;
  const dist = Math.hypot(dx, dz);
  if (dist > d.reach + 0.5) return false;
  if (Math.abs(angDiff(att.yaw, Math.atan2(dx, dz))) > d.cone) return false;
  if (def.invuln > 0 || !def.alive) return false;
  return true;
}
function applyHit(att, def, d) {
  const blocked = def.blocking && def.alive;
  const dmg = d.dmg * (blocked ? 0.16 : 1);
  def.hp = Math.max(0, def.hp - dmg);
  def.hitFlash = 0.16;
  att.meter = Math.min(100, att.meter + d.meter * (blocked ? 0.4 : 1));
  def.meter = Math.min(100, def.meter + d.meter * 0.5);
  const mx = (att.x + def.x) / 2, mz = (att.z + def.z) / 2;
  if (blocked) {
    sfx("block");
    def.vx += Math.sign(def.x - att.x) * d.kb * 0.4;
    def.vz += Math.sign(def.z - att.z) * d.kb * 0.4;
    burst(mx, 1.3, mz, 7, "#9fd8ff", 3, 0.4);
    popup(def.x, 2.1, def.z, "BLOCK", "#9fd8ff", 0.55);
    game.hitstop = 0.03; game.shake = Math.max(game.shake, 2);
  } else {
    sfx(d.dmg > 15 ? "hit" : (att.atk && att.atk.name === "kick" ? "kick" : "punch"));
    def.state = "hit"; def.stun = def.isPlayer ? d.stun * 0.6 : d.stun;
    def.blocking = false; def.atk = null;
    if (def.isPlayer) def.invuln = 0.45;
    const dl = Math.hypot(def.x - att.x, def.z - att.z) || 1;
    def.vx = (def.x - att.x) / dl * d.kb;
    def.vz = (def.z - att.z) / dl * d.kb;
    game.hitstop = d.dmg > 15 ? 0.1 : 0.05;
    game.shake = Math.max(game.shake, d.shake);
    burst(mx, 1.35, mz, d.dmg > 15 ? 20 : 10, "#ffe066", 6, 0.5);
    popup(def.x, 2.2, def.z, "-" + Math.round(dmg), d.dmg > 15 ? "#ffe066" : "#fff", 0.75);
    if (att.isPlayer) {
      att.combo++; att.comboT = 1.2;
      if (def.kind === "thug") {
        def.aggro = true;
        for (const o of npcs) if (o.kind === "thug" && Math.hypot(o.x - def.x, o.z - def.z) < 18) o.aggro = true;
      }
    }
    if (att.isPlayer && def.kind === "ped" && def.alive) crime(1);
    if (def.hp <= 0) knockOut(def, att);
  }
}
function knockOut(f, by) {
  f.state = "ko"; f.koT = 0; f.hp = 0;
  sfx("ko");
  burst(f.x, 1.2, f.z, 22, "#ffe066", 8, 1.0);
  game.shake = 12;
  if (f.kind === "thug") {
    game.thugsLeft--; game.money += 75; game.kills = (game.kills || 0) + 1; sfx("cash");
    popup(f.x, 2.4, f.z, "+$75", "#8ef29a", 1.1);
    game.message = game.thugsLeft > 0 ? "DOWN!" : "BLOCK CLEARED";
    game.msgT = 1.6;
    if (game.thugsLeft <= 0) { game.respawnT = 7; }
  } else if (f.kind === "cop") {
    game.money += 40; sfx("cash");
    popup(f.x, 2.4, f.z, "+$40", "#8ef29a", 1.0);
  } else if (f.kind === "ped") {
    crime(2);
  } else if (f.isPlayer) {
    game.message = "KNOCKED OUT"; game.msgT = 2;
    setTimeout(() => endGame(false), 900);
  }
}
function endGame(won) {
  if (game.state !== "play") return;
  game.state = "over";
  document.getElementById("endTitle").textContent = won ? "Block cleared" : "You got dropped";
  document.getElementById("endTitle").style.color = won ? "#ffe066" : "#ff6b7f";
  document.getElementById("endSub").textContent = won
    ? "Six thugs down in " + Math.round(game.time) + "s — you banked $" + game.money
    : "Six thugs is a lot. Block (B), dodge (Space), or steal a car and ram them.";
  document.getElementById("endScreen").classList.remove("hidden");
  if (won) sfx("win");
}


