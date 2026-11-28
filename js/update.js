/* Neon Block — player, NPC and police simulation, main step() */
'use strict';
/* ---------------- update ---------------- */
function inputState() {
  const active = game.state === "play";
  const sy = stick.active ? stick.y : 0, sx = stick.active ? stick.x : 0;
  return {
    up: active && (keys.KeyW || keys.ArrowUp || touchK.up || sy < -0.28),
    down: active && (keys.KeyS || keys.ArrowDown || touchK.down || sy > 0.28),
    left: active && (keys.KeyA || keys.ArrowLeft || touchK.left || sx < -0.28),
    right: active && (keys.KeyD || keys.ArrowRight || touchK.right || sx > 0.28),
    sprint: active && (keys.ShiftLeft || keys.ShiftRight),
    punch: active && (keys.KeyJ || touchK.punch),
    kick: active && (keys.KeyK || touchK.kick),
    block: active && (keys.KeyB || touchK.block),
    super: active && (keys.KeyL || touchK.super),
    dodge: active && (keys.Space || touchK.dodge || pressed.Space),
    aim: active && (mouseAim || touchAim),
    fire: active && (mouseFire || keys.KeyJ || touchK.fire),
    reload: active && (keys.KeyR || pressed.KeyR)
  };
}
function nearestOf(f, kinds, maxDist) {
  let best = null, bd = maxDist;
  for (const n of npcs) {
    if (!n.alive || kinds.indexOf(n.kind) < 0) continue;
    const d = Math.hypot(n.x - f.x, n.z - f.z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function updatePlayer(dt, inp) {
  const p = player;
  if (p.state === "ko") return;
  p.t += dt; p.anim += dt;
  if (p.hitFlash > 0) p.hitFlash -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.comboT > 0) { p.comboT -= dt; if (p.comboT <= 0) p.combo = 0; }
  if (p.state === "attack") {
    const a = p.atk, d = a.def;
    a.t += dt;
    if (a.t >= d.startup && a.t <= d.startup + d.active) {
      for (const n of npcs) {
        if (a.hit.has(n)) continue;
        if (tryHit(p, n, d)) { a.hit.add(n); applyHit(p, n, d); }
      }
    }
    if (a.t >= d.startup + d.active + d.recover) { p.state = "idle"; p.atk = null; }
    return;
  }
  if (p.state === "hit") { p.stun -= dt; if (p.stun <= 0) p.state = "idle"; return; }
  if (p.state === "dodge") { if (p.t >= 0.34) p.state = "idle"; return; }

  p.aiming = !!(inp.aim && p.weapon && p.armed && !game.driving);
  const target = p.aiming ? null : nearestOf(p, ["thug", "cop"], 5.5);
  let mvx = 0, mvz = 0;
  if (inp.up) mvz += 1;
  if (inp.down) mvz -= 1;
  if (inp.left) mvx -= 1;
  if (inp.right) mvx += 1;
  if (stick.active) { mvx = stick.x; mvz = -stick.y; }
  const rawMag = Math.hypot(mvx, mvz);
  const mag = Math.min(1, rawMag);
  if (rawMag > 0.14) {
    const cs = Math.cos(cam.yaw), sn = Math.sin(cam.yaw);
    // camera forward = (sin,cos); camera RIGHT = (-cos, sin)   [verified by projecting +X on screen]
    const wx = (-mvx * cs + mvz * sn) / rawMag, wz = (mvx * sn + mvz * cs) / rawMag;
    const sprinting = inp.sprint || stick.mag > 0.88;
    const spd = (p.aiming ? 3.4 : (sprinting ? 9.0 : 6.2)) * (stick.active ? Math.max(0.35, mag) : 1);
    p.vx = wx * spd; p.vz = wz * spd;
    const prevPh = p.walkPhase;
    p.walkPhase += Math.hypot(p.vx, p.vz) * dt * 2.0;
    if (Math.floor(prevPh / Math.PI) !== Math.floor(p.walkPhase / Math.PI)) burst(p.x, 0.14, p.z, 3, "#d8d2c4", 1.6, 0.32);
    if (p.state !== "block") p.state = (inp.sprint || stick.mag > 0.88) ? "run" : "walk";
    // ALWAYS face where you are running — no magnet lock-on while moving
    p.yaw = Math.atan2(wx, wz);
  } else {
    p.vx *= Math.max(0, 1 - 12 * dt);
    p.vz *= Math.max(0, 1 - 12 * dt);
    if (p.state === "walk" || p.state === "run") p.state = "idle";
    // standing still: turn to face a nearby thug (combat stance only)
    if (target) {
      const want = Math.atan2(target.x - p.x, target.z - p.z);
      p.yaw += angDiff(p.yaw, want) * Math.min(1, 5 * dt);
    }
  }
  p.blocking = inp.block && !p.aiming;
  if (p.blocking) p.state = "block";
  else if (p.state === "block") p.state = "idle";

  p.fireT = Math.max(0, p.fireT - dt);
  if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 5);
  if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) finishReload(p); }
  if (p.aiming) {
    p.yaw = cam.yaw;
    p.state = (Math.abs(p.vx) + Math.abs(p.vz) > 1.2) ? "walk" : "idle";
  }
  if (inp.reload) startReload(p);
  if (inp.fire && p.aiming && !p.blocking) tryFire(p);

  if (inp.dodge) {
    p.state = "dodge"; p.t = 0; p.invuln = 0.26;
    const d = Math.hypot(p.vx, p.vz) || 1;
    p.vx = (p.vx / d) * 11 || Math.sin(p.yaw) * 11;
    p.vz = (p.vz / d) * 11 || Math.cos(p.yaw) * 11;
    sfx("dodge");
  }
  if (!p.blocking && inp.punch) p.startAttack("punch");
  else if (!p.blocking && inp.kick) p.startAttack("kick");
  else if (inp.super && p.meter >= 100) p.startAttack("super");
}

function updateNPC(n, dt) {
  if (n.state === "ko") { n.koT += dt; return; }
  n.t += dt; n.anim += dt;
  if (n.hitFlash > 0) n.hitFlash -= dt;
  if (n.invuln > 0) n.invuln -= dt;
  if (n.state === "attack") {
    const a = n.atk, d = a.def;
    a.t += dt;
    if (a.t >= d.startup && a.t <= d.startup + d.active) {
      if (!a.hit.has(player) && player.alive && tryHit(n, player, d)) { a.hit.add(player); applyHit(n, player, d); }
    }
    if (a.t >= d.startup + d.active + d.recover) { n.state = "idle"; n.atk = null; }
    return;
  }
  if (n.state === "hit") { n.stun -= dt; if (n.stun <= 0) n.state = "idle"; return; }

  if (n.kind === "ped") {
    const dp = Math.hypot(player.x - n.x, player.z - n.z);
    if (dp < 5 && (game.wanted > 0 || player.state === "attack")) {
      const aw = Math.atan2(n.x - player.x, n.z - player.z);
      n.vx = Math.sin(aw) * 5.2; n.vz = Math.cos(aw) * 5.2;
      n.yaw = aw; n.state = "run"; n.walkPhase += 5.2 * dt * 2.0;
      return;
    }
    n.wanderT = (n.wanderT || 0) - dt;
    if (n.wanderT <= 0) { n.wanderT = rnd(1.5, 4); n.wanderA = rnd(0, TAU); }
    n.vx = Math.sin(n.wanderA) * 1.9;
    n.vz = Math.cos(n.wanderA) * 1.9;
    n.yaw = n.wanderA;
    n.state = "walk"; n.walkPhase += 1.9 * dt * 2.0;
    return;
  }
  const dx = player.x - n.x, dz = player.z - n.z;
  const dist = Math.hypot(dx, dz);
  n.cool -= dt; n.think -= dt;

  // thugs mind their own business until you get in their face or hit them
  if (n.kind === "thug" && !n.aggro) {
    {
      n.wanderT = (n.wanderT || 0) - dt;
      if (n.wanderT <= 0) { n.wanderT = rnd(2.5, 5.5); n.wanderA = rnd(0, TAU); }
      n.vx = Math.sin(n.wanderA) * 1.3;
      n.vz = Math.cos(n.wanderA) * 1.3;
      n.yaw += angDiff(n.yaw, n.wanderA) * Math.min(1, 4 * dt);
      n.state = "walk"; n.walkPhase += 1.3 * dt * 2.0;
      return;
    }
  }

  const aggro = n.kind === "cop" ? 90 : 26;
  if (dist > aggro || player.state === "ko") { n.vx *= 0.9; n.vz *= 0.9; n.state = "idle"; return; }
  const want = Math.atan2(dx, dz);
  n.yaw += angDiff(n.yaw, want) * Math.min(1, 8 * dt);
  if (n.kind === "cop" && dist > 5.5 && dist < 26 && n.cool <= 0 && !losBlocked(n.x, n.z, player.x, player.z)) {
    n.cool = rnd(1.5, 2.5);
    copFire(n);
    n.vx *= 0.5; n.vz *= 0.5; n.state = "idle";
    return;
  }
  if (dist > 1.9) {
    const spd = n.kind === "cop" ? 5.2 : 3.6;
    n.vx = Math.sin(want) * spd; n.vz = Math.cos(want) * spd;
    n.state = "walk"; n.walkPhase += spd * dt * 2.0;
    if (n.think <= 0) { n.think = rnd(0.8, 1.8); n.strafe = rnd(-1, 1); }
    if (n.strafe) { n.vx += Math.cos(want) * n.strafe * 1.6; n.vz += -Math.sin(want) * n.strafe * 1.6; }
  } else {
    n.vx *= Math.max(0, 1 - 10 * dt);
    n.vz *= Math.max(0, 1 - 10 * dt);
    n.state = "idle";
    if (n.cool <= 0 && (game.attackers || 0) < 2) {
      n.cool = rnd(1.0, 1.9);
      game.attackers = (game.attackers || 0) + 1;
      n.startAttack(Math.random() < 0.62 ? "punch" : "kick");
      n.vx -= Math.sin(want) * 2.6; n.vz -= Math.cos(want) * 2.6;
      setTimeout(() => { game.attackers = Math.max(0, (game.attackers || 1) - 1); }, 700);
    }
  }
}
function copFire(n) {
  const ang = Math.atan2(player.x - n.x, player.z - n.z) + rnd(-0.06, 0.06);
  const ox = n.x + Math.sin(ang) * 0.6, oz = n.z + Math.cos(ang) * 0.6;
  const hit = Math.random() < 0.6;
  const ex = hit ? player.x : ox + Math.sin(ang) * 32;
  const ez = hit ? player.z : oz + Math.cos(ang) * 32;
  tracers.push({ x1: ox, y1: 1.4, z1: oz, x2: ex, y2: hit ? 1.2 : 1.4, z2: ez, life: 0.08, max: 0.08, col: "#9fd8ff" });
  sfx("pistol");
  burst(ox, 1.4, oz, 4, "#cfe8ff", 3, 0.15);
  if (hit) applyHit(n, player, { dmg: 8, kb: 1.2, stun: 0.2, meter: 5, shake: 4, cone: 9, reach: 99, name: "gun" });
}
function updatePolice(dt) {
  if (game.wanted > 0) {
    game.copTimer -= dt;
    const cops = npcs.filter(n => n.kind === "cop" && n.alive).length;
    if (game.copTimer <= 0 && cops < game.wanted * 2) {
      game.copTimer = 1.6;
      for (let tries = 0; tries < 8; tries++) {
        const a = rnd(0, TAU), r = rnd(18, 30);
        const cx = clamp(player.x + Math.cos(a) * r, 6, WORLD_MAX - 6);
        const cz = clamp(player.z + Math.sin(a) * r, 6, WORLD_MAX - 6);
        if (!solidAt(cx, cz, 1.4)) {
          const cop = new Fighter(cx, cz, "cop");
          cop.aggro = true;
          cop.mesh = createCharMesh(cop);
          npcs.push(cop);
          sfx("siren");
          break;
        }
      }
    }
  } else {
    game.wantedTimer += dt;
    if (game.wantedTimer > 20) {
      game.wantedTimer = 0;
      for (let i = npcs.length - 1; i >= 0; i--) if (npcs[i].kind === "cop") { disposeCharMesh(npcs[i]); npcs.splice(i, 1); }
    }
  }
}

/* ---------------- step ---------------- */
function step(dt) {
  game.time += dt;
  game.tod = (game.tod + dt / 210) % 1;
  if (game.msgT > 0) game.msgT -= dt;
  if (game.msgT <= 0) game.message = null;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 2);
  if (game.hitmark > 0) game.hitmark -= dt;
  if (game.shootKick > 0) game.shootKick = Math.max(0, game.shootKick - dt * 7);

  if (game.state !== "play") { updateVehiclePrompt(); updateFX(dt); return; }
  if (game.hitstop > 0) { game.hitstop -= dt; updateFX(dt); return; }

  const inp = inputState();
  if (game.driving && game.inCar) {
    game.inCar.update(dt, inp);
    player.x = game.inCar.x; player.z = game.inCar.z;
    player.yaw = game.inCar.yaw;
    player.seated = true;
    player.y = game.inCar.isBike ? 0.0 : -0.55;
    if (Math.abs(game.inCar.speed) > 7) {
      for (const n of npcs) {
        if (!n.alive) continue;
        const d = Math.hypot(n.x - game.inCar.x, n.z - game.inCar.z);
        if (d < 2.2) {
          n.hp -= 40; n.state = "hit"; n.stun = 0.6;
          const dl = d || 1;
          n.vx = (n.x - game.inCar.x) / dl * 9;
          n.vz = (n.z - game.inCar.z) / dl * 9;
          burst(n.x, 1.2, n.z, 14, "#ffe066", 7, 0.6);
          game.shake = 8; sfx("hit");
          if (n.kind === "ped") crime(2);
          if (n.hp <= 0) knockOut(n, player);
          game.inCar.speed *= 0.82;
        }
      }
    }
  } else {
    player.seated = false;
    updatePlayer(dt, inp);
  }
  for (const n of npcs) updateNPC(n, dt);
  for (const c of cars) if (c !== game.inCar) c.update(dt, inp);
  updatePolice(dt);

  for (let i = pickups.length - 1; i >= 0; i--) {
    const pk = pickups[i];
    if (Math.hypot(pk.x - player.x, pk.z - player.z) < 2.0) {
      if (pk.kind === "ammo") {
        if (player.weapon) player.reserve += 40; else giveWeapon("pistol");
        game.message = "+40 AMMO"; game.msgT = 1.0;
      } else {
        giveWeapon(pk.kind);
        game.message = WEAPONS[pk.kind].name + " ACQUIRED"; game.msgT = 1.2;
      }
      if (pk.mesh) { worldGroup.remove(pk.mesh); }
      pickups.splice(i, 1);
      sfx("cash");
    }
  }

  const bodies = npcs.concat([player]);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (!a.alive || !b.alive) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const R = 0.95;
      if (d > 0.001 && d < R) {
        const nx = dx / d, nz = dz / d;
        const overlap = R - d;
        // the player has far more "mass": NPCs get pushed out of the way, not the other way round
        const mA = a.isPlayer ? 7 : 1, mB = b.isPlayer ? 7 : 1;
        const tot = mA + mB;
        a.x -= nx * overlap * (mB / tot); a.z -= nz * overlap * (mB / tot);
        b.x += nx * overlap * (mA / tot); b.z += nz * overlap * (mA / tot);
      }
    }
  }
  for (const f of bodies) {
    f.x += f.vx * dt; f.z += f.vz * dt;
    if (!f.isPlayer) f.y = lerp(f.y, groundAt(f.x, f.z, f.y), Math.min(1, 12 * dt));
    if (f.state !== "dodge") { f.vx *= Math.max(0, 1 - 7 * dt); f.vz *= Math.max(0, 1 - 7 * dt); }
    resolveCollision(f);
    mallContain(f);
  }
  // job shift
  if (game.job) {
    const j = game.job;
    const d = Math.hypot(j.x - player.x, j.z - player.z);
    if (d > 3.2) { game.job = null; say("SHIFT CANCELLED"); }
    else {
      j.t -= dt;
      if (j.t <= 0) {
        game.money += 60;
        game.job = null;
        sfx("cash");
        popup(player.x, 2.4, player.z, "+$60", "#8ef29a", 1.3);
        say("SHIFT DONE  +$60");
      }
    }
  }

  // floor height (sidewalk / mall mezzanine / escalator)
  const fy = groundAt(player.x, player.z, player.y);
  if (!game.driving) player.y = lerp(player.y, fy, Math.min(1, 12 * dt));
  else player.y = game.inCar && game.inCar.isBike ? 0.0 : -0.55;

  // weapon wheel
  if (wheel.open && !wheel.held) wheel.active = true;
  if (wheel.held) {
    wheel.t += dt;
    if (wheel.t > 0.16) wheel.active = true;
    if (wheel.active) {
      const list = [null].concat(player.order);
      const n = list.length;
      const dx = wheel.mx - W / 2, dy = wheel.my - H / 2;
      if (Math.hypot(dx, dy) > 30) {
        let a = Math.atan2(dy, dx) + Math.PI / 2;
        if (a < 0) a += TAU;
        wheel.sel = Math.round(a / (TAU / n)) % n;
      }
    }
  }

  if (game.respawnT > 0) {
    game.respawnT -= dt;
    if (game.respawnT <= 0) {
      let i = 0;
      for (const n of npcs) {
        if (n.kind !== "thug") continue;
        const sx = rnd(20, WORLD_MAX - 20), sz = rnd(20, WORLD_MAX - 20);
        n.x = solidAt(sx, sz, 1.2) ? ROAD / 2 + rint(0, GRID) * CELL : sx;
        n.z = solidAt(sx, sz, 1.2) ? ROAD / 2 + rint(0, GRID) * CELL : sz;
        n.hp = n.maxhp; n.state = "idle"; n.aggro = false; n.vx = n.vz = 0;
        i++;
      }
      game.thugsLeft = i || 6;
      game.message = "NEW CREW IN TOWN"; game.msgT = 1.8;
    }
  }

  missionTick(dt);
  separateCars();
  updateDeliveries(dt);
  updateCamera(dt);
  updateFX(dt);
  updateVehiclePrompt();
}

