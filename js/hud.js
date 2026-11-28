/* Neon Block — 2D HUD, minimap, map, shop and mission panels */
'use strict';
/* ---------------- render ---------------- */
function render() {
  renderer.info.reset();
  const t = updateTOD(game.tod);
  // sun follows the player for crisp shadows
  const cx = game.driving && game.inCar ? game.inCar.x : player.x;
  const cz = game.driving && game.inCar ? game.inCar.z : player.z;
  const ang = game.tod * TAU - Math.PI / 2;
  sun.position.set(cx + Math.cos(ang) * 45, Math.max(12, t.elev * 70), cz + Math.sin(ang) * 30 - 18);
  sun.target.position.set(cx, 0, cz);
  sun.target.updateMatrixWorld();
  skyMesh.position.set(camera.position.x, 0, camera.position.z);
  const sAng = game.tod * TAU - Math.PI / 2;
  sunSprite.position.set(
    camera.position.x + Math.cos(sAng) * 300,
    Math.max(-40, t.elev * 260),
    camera.position.z + Math.sin(sAng) * 300 - 60
  );
  sunSprite.material.opacity = clamp(t.elev * 2.2, 0, 0.95);
  stars.position.set(camera.position.x, 0, camera.position.z);
  starMat.opacity = clamp((0.85 - hemi.intensity) * 1.6, 0, 0.9);

  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

  // sync entities
  for (const c of cars) {
    if (!c.mesh) continue;
    c.mesh.position.set(c.x, 0, c.z);
    if (c.isBike) {
      c.mesh.rotation.set(-c.wheelie, c.yaw, c.lean);
      if (c.riderMesh) c.riderMesh.visible = !!c.driver;
    } else {
      c.mesh.rotation.y = c.yaw;
      if (c.driverMesh) c.driverMesh.visible = false;
    }
  }
  for (const pk of pickups) {
    if (!pk.mesh) continue;
    pk.box.rotation.y = game.time * 1.1;
    pk.box.position.y = 0.8 + Math.sin(game.time * 2.6 + pk.x) * 0.12;
  }
  if (mallRing) {
    const k = 1 + Math.sin(game.time * 2.2) * 0.06;
    mallRing.scale.set(k, k, 1);
    mallRing.material.opacity = 0.4 + Math.sin(game.time * 2.2) * 0.15;
  }
  const all = npcs.concat(player ? [player] : []);
  for (const f of all) {
    if (!f.mesh) continue;
    const d = Math.hypot(f.x - cam.x, f.z - cam.z);
    f.mesh.visible = d < 120 && !(f.isPlayer && game.driving && game.inCar && game.inCar.isBike);
    if (f.mesh.visible) syncChar(f);
  }

  renderScene();

  // 2D overlay
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, uiCanvas.width, uiCanvas.height);
  ctx.setTransform(uiFit.s * uiFit.dpr, 0, 0, uiFit.s * uiFit.dpr, uiFit.x * uiFit.dpr, uiFit.y * uiFit.dpr);
  ctx.save();
  if (game.shake > 0.3) {
    ctx.translate(rnd(-1, 1) * game.shake, rnd(-1, 1) * game.shake);
    game.shake *= 0.87;
  } else game.shake = 0;
  drawFX();
  ctx.restore();

  // cinematic grade: soft vignette + warm/cool split
  if (!VIGNETTE) {
    VIGNETTE = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.34, W / 2, H * 0.5, H * 1.02);
    VIGNETTE.addColorStop(0, "rgba(0,0,0,0)");
    VIGNETTE.addColorStop(0.62, "rgba(6,10,24,.08)");
    VIGNETTE.addColorStop(1, "rgba(4,6,18,.40)");
    GRADE = ctx.createLinearGradient(0, 0, 0, H);
    GRADE.addColorStop(0, "rgba(255,196,120,.04)");
    GRADE.addColorStop(0.45, "rgba(255,255,255,0)");
    GRADE.addColorStop(1, "rgba(60,110,200,.05)");
  }
  if (window.__novig !== true) { ctx.fillStyle = GRADE; ctx.fillRect(0, 0, W, H); ctx.fillStyle = VIGNETTE; ctx.fillRect(0, 0, W, H); }

  if (game.flash > 0) {
    ctx.globalAlpha = game.flash * 0.6;
    ctx.fillStyle = "#cfefff";
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  drawHUD();
}

/* ---------------- HUD (2D) ---------------- */
let VIGNETTE = null, GRADE = null;
function drawHUD() {
  if (game.state === "title") return;
  const p = player;
  const touchy = window.matchMedia("(max-width:900px), (max-height:520px)").matches;

  // ---------------- layout (never overlaps) ----------------
  const L = touchy ? {
    title: { x: 16, y: 14, w: 200, h: 48 },
    loc:   { x: W / 2 - 150, y: 12, w: 300, h: 52 },
    info:  { x: W - 196, y: 12, w: 180, h: 66 },
    radar: { x: W - 130, y: 88, s: 104 },
    badge: { x: W - 130, y: 200, s: 38 },
    bars:  { x: 16, y: 74 },
    wallet:{ x: 16, y: 150, w: 176, h: 30 },
    chips: { x: W - 16, y: 246 },
    ammo:  { x: W - 16, y: 300 }
  } : {
    title: { x: 26, y: 20, w: 250, h: 58 },
    loc:   { x: W / 2 - 168, y: 18, w: 336, h: 62 },
    info:  { x: W - 232, y: 18, w: 206, h: 76 },
    radar: { x: W - 158, y: H - 330, s: 132 },
    badge: { x: W - 74, y: 108, s: 40 },
    bars:  { x: 30, y: H - 92 },
    wallet:{ x: 28, y: H - 160, w: 190, h: 34 },
    chips: { x: W - 34, y: H - 186 },
    ammo:  { x: W - 34, y: H - 92 }
  };

  const panel = (r, rad) => {
    ctx.fillStyle = "rgba(9,13,22,.8)";
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, rad || 14); ctx.fill();
    ctx.strokeStyle = "rgba(120,160,200,.22)"; ctx.lineWidth = 1.5; ctx.stroke();
  };

  // ---------------- title ----------------
  panel(L.title);
  ctx.textAlign = "left";
  ctx.font = "700 " + (touchy ? 9 : 11) + "px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#7fd0e8";
  ctx.fillText("OPEN CITY  //  01", L.title.x + 16, L.title.y + (touchy ? 17 : 20));
  ctx.font = "900 " + (touchy ? 16 : 22) + "px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#fff";
  ctx.fillText("NEON BLOCK", L.title.x + 16, L.title.y + (touchy ? 38 : 46));

  // ---------------- location ----------------
  const locs = ["HARBOR ST", "MARINA ROW", "5TH AVENUE", "MARKET ST", "OLD TOWN", "THE DOCKS"];
  const lx = clamp(Math.floor(p.x / CELL), 0, locs.length - 1);
  panel(L.loc);
  ctx.textAlign = "center";
  ctx.font = "700 10px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#7fd0e8";
  ctx.fillText(inMall(p.x, p.z) ? "NEON MALL" : locs[lx], W / 2, L.loc.y + 18);
  ctx.font = "900 " + (touchy ? 14 : 19) + "px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#fff";
  ctx.fillText(game.driving ? "On the road" : "Free roam · " + game.thugsLeft + " thugs", W / 2, L.loc.y + (touchy ? 38 : 44));

  // ---------------- info (time / money / stars) ----------------
  panel(L.info);
  const hh = Math.floor(game.tod * 24), mm2 = Math.floor((game.tod * 24 % 1) * 60);
  ctx.textAlign = "right";
  ctx.font = "700 10px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#9fb0c8";
  ctx.fillText((hh < 10 ? "0" : "") + hh + ":" + (mm2 < 10 ? "0" : "") + mm2 + " · CLEAR", L.info.x + L.info.w - 18, L.info.y + 18);
  ctx.font = "900 20px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#8ef29a";
  ctx.fillText("$" + game.money, L.info.x + L.info.w - 18, L.info.y + 42);
  ctx.font = "900 13px 'Trebuchet MS', sans-serif";
  let sx2 = L.info.x + L.info.w - 18;
  for (let i = 4; i >= 0; i--) {
    const on = i < game.wanted;
    ctx.fillStyle = on ? (Math.sin(game.time * 8) > 0 ? "#ff4d6d" : "#ffd166") : "rgba(255,255,255,.16)";
    ctx.fillText("★", sx2, L.info.y + 62);
    sx2 -= 15;
  }

  // ---------------- wallet ----------------
  panel(L.wallet, 11);
  ctx.textAlign = "left";
  ctx.fillStyle = "#8ef29a";
  ctx.beginPath(); ctx.arc(L.wallet.x + 18, L.wallet.y + L.wallet.h / 2, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = "#0d1a12";
  ctx.font = "900 11px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("₹", L.wallet.x + 18, L.wallet.y + L.wallet.h / 2 + 4);
  ctx.textAlign = "left";
  ctx.font = "900 17px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#8ef29a";
  ctx.fillText("WALLET  $" + game.money, L.wallet.x + 34, L.wallet.y + L.wallet.h / 2 + 6);

  // ---------------- health / super ----------------
  const bx2 = L.bars.x, by2 = L.bars.y;
  ctx.textAlign = "left";
  ctx.font = "900 14px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#ffe066";
  ctx.fillText("WEI", bx2, by2 - 6);
  ctx.fillStyle = OUT;
  ctx.beginPath(); ctx.roundRect(bx2, by2 + 2, 300, 22, 8); ctx.fill();
  ctx.fillStyle = "#2a1526";
  ctx.beginPath(); ctx.roundRect(bx2 + 3, by2 + 5, 294, 16, 6); ctx.fill();
  const hpw = 294 * clamp(p.hp / p.maxhp, 0, 1);
  const hg = ctx.createLinearGradient(bx2, 0, bx2 + 300, 0);
  hg.addColorStop(0, "#ff5c7a"); hg.addColorStop(1, "#ff2d55");
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.roundRect(bx2 + 3, by2 + 5, Math.max(2, hpw), 16, 6); ctx.fill();
  ctx.fillStyle = OUT;
  ctx.beginPath(); ctx.roundRect(bx2, by2 + 30, 220, 16, 7); ctx.fill();
  ctx.fillStyle = "#12203a";
  ctx.beginPath(); ctx.roundRect(bx2 + 3, by2 + 33, 214, 10, 5); ctx.fill();
  ctx.fillStyle = p.meter >= 100 ? "#8ff0ff" : "#3aa8f0";
  ctx.beginPath(); ctx.roundRect(bx2 + 3, by2 + 33, Math.max(2, 214 * clamp(p.meter / 100, 0, 1)), 10, 5); ctx.fill();
  ctx.font = "900 10px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = p.meter >= 100 ? "#8ff0ff" : "#7f8db4";
  ctx.fillText(p.meter >= 100 ? "SUPER READY — L" : "SUPER", bx2 + 228, by2 + 43);

  // ---------------- weapon icon (click -> wheel) ----------------
  {
    const iw = 52, ix = L.ammo.x - iw - 8, iy = L.ammo.y - 56;
    const on = wheel.active;
    ctx.fillStyle = on ? "rgba(255,224,102,.92)" : "rgba(10,15,26,.82)";
    ctx.beginPath(); ctx.roundRect(ix, iy, iw, iw, 10); ctx.fill();
    ctx.strokeStyle = on ? "#ffe066" : "rgba(120,160,200,.45)"; ctx.lineWidth = 2; ctx.stroke();
    // little gun glyph
    const gx = ix + 10, gy = iy + 22;
    ctx.fillStyle = on ? "#141a26" : "#cfe0ff";
    ctx.fillRect(gx, gy, 20, 7);
    ctx.fillRect(gx + 20, gy - 4, 12, 6);
    ctx.fillRect(gx + 4, gy + 7, 6, 9);
    ctx.font = "900 8px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(p.weapon ? WEAPONS[p.weapon].name : "FISTS", ix + iw / 2, iy + iw - 6);
    uiRects.weaponIcon = { x: ix, y: iy, w: iw, h: iw };
  }

  // ---------------- radar ----------------
  const mmS = L.radar.s, mmX = L.radar.x, mmY = L.radar.y;
  ctx.fillStyle = "rgba(8,10,20,.78)";
  ctx.beginPath(); ctx.roundRect(mmX, mmY, mmS, mmS, 12); ctx.fill();
  ctx.strokeStyle = "rgba(90,120,180,.55)"; ctx.lineWidth = 2; ctx.stroke();
  const sc = mmS / WORLD_MAX;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(mmX, mmY, mmS, mmS, 12); ctx.clip();
  for (const b of buildings) {
    ctx.fillStyle = "rgba(120,150,205,.45)";
    ctx.fillRect(mmX + (b.x - b.w / 2) * sc, mmY + (b.z - b.d / 2) * sc, Math.max(1, b.w * sc), Math.max(1, b.d * sc));
  }
  for (const pk of pickups) {
    ctx.fillStyle = pk.kind === "ammo" ? "#7fdcff" : "#ffd166";
    ctx.beginPath(); ctx.arc(mmX + pk.x * sc, mmY + pk.z * sc, 2.5, 0, TAU); ctx.fill();
  }
  for (const n of npcs) {
    if (!n.alive) continue;
    if (n.kind === "thug") { ctx.fillStyle = "#ff4d6d"; ctx.beginPath(); ctx.arc(mmX + n.x * sc, mmY + n.z * sc, 2.6, 0, TAU); ctx.fill(); }
    else if (n.kind === "cop") { ctx.fillStyle = "#4da3ff"; ctx.beginPath(); ctx.arc(mmX + n.x * sc, mmY + n.z * sc, 2.6, 0, TAU); ctx.fill(); }
  }
  const pxw = game.driving && game.inCar ? game.inCar.x : p.x;
  const pzw = game.driving && game.inCar ? game.inCar.z : p.z;
  const pyaw = game.driving && game.inCar ? game.inCar.yaw : p.yaw;
  ctx.fillStyle = "#ffe066";
  ctx.beginPath(); ctx.arc(mmX + pxw * sc, mmY + pzw * sc, 4, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#ffe066"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mmX + pxw * sc, mmY + pzw * sc);
  ctx.lineTo(mmX + (pxw + Math.sin(pyaw) * 10) * sc, mmY + (pzw + Math.cos(pyaw) * 10) * sc);
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = "center";
  ctx.font = "700 10px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "rgba(180,210,235,.75)";
  ctx.fillText("N", mmX + mmS / 2, mmY + 13);
  ctx.font = "700 8px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "rgba(160,200,235,.55)";
  ctx.fillText("MAP  ·  M", mmX + mmS / 2, mmY + mmS - 6);
  uiRects.radar = { x: mmX, y: mmY, w: mmS, h: mmS };

  // ---------------- mission badge ----------------
  const bd = L.badge;
  const hasJob = mission.state === "idle" || mission.state === "toast";
  const pulse = hasJob ? 0.55 + Math.sin(game.time * 5) * 0.3 : 0.9;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = hasJob ? "#ffd166" : "rgba(16,22,36,.92)";
  ctx.beginPath(); ctx.roundRect(bd.x, bd.y, bd.s, bd.s, 11); ctx.fill();
  ctx.strokeStyle = "rgba(255,224,102,.8)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = hasJob ? "#141a26" : "#ffd166";
  ctx.font = "900 20px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("!", bd.x + bd.s / 2, bd.y + bd.s / 2 + 7);
  if (hasJob) { ctx.fillStyle = "#ff4d6d"; ctx.beginPath(); ctx.arc(bd.x + bd.s - 6, bd.y + 6, 6, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  uiRects.badge = { x: bd.x, y: bd.y, w: bd.s, h: bd.s };

  // toast beside the badge
  if (mission.state === "toast" && mission.def) {
    const a = clamp(mission.timer / 0.5, 0, 1);
    ctx.globalAlpha = a;
    const tw = 190, th = 46;
    const tx2 = bd.x - tw - 10, ty2 = bd.y + 2;
    ctx.fillStyle = "rgba(12,18,30,.95)";
    ctx.beginPath(); ctx.roundRect(tx2, ty2, tw, th, 10); ctx.fill();
    ctx.strokeStyle = "rgba(255,224,102,.6)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.textAlign = "left";
    ctx.font = "700 9px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("NEW JOB", tx2 + 12, ty2 + 16);
    ctx.font = "900 13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(mission.def.title, tx2 + 12, ty2 + 33);
    ctx.globalAlpha = 1;
  }

  // active mission tracker
  if (mission.state === "active") {
    const d = mission.def;
    const tr = { x: L.title.x, y: L.title.y + L.title.h + 8, w: L.title.w, h: 62 };
    panel(tr);
    ctx.textAlign = "left";
    ctx.font = "700 9px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#7fd0e8";
    ctx.fillText("ACTIVE MISSION", tr.x + 14, tr.y + 16);
    ctx.font = "900 14px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(d.title, tr.x + 14, tr.y + 34);
    const k = clamp(mission.progress / d.need, 0, 1);
    ctx.fillStyle = "rgba(255,255,255,.16)";
    ctx.beginPath(); ctx.roundRect(tr.x + 14, tr.y + 42, tr.w - 28, 7, 4); ctx.fill();
    ctx.fillStyle = "#8ef29a";
    ctx.beginPath(); ctx.roundRect(tr.x + 14, tr.y + 42, Math.max(3, (tr.w - 28) * k), 7, 4); ctx.fill();
    ctx.textAlign = "right";
    ctx.font = "700 10px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#9fb0c8";
    ctx.fillText(Math.round(mission.progress) + "/" + d.need, tr.x + tr.w - 14, tr.y + 34);
  }

  // ---------------- weapon chips + ammo ----------------
  const list = [null].concat(p.order);
  ctx.textAlign = "right";
  for (let i = list.length - 1; i >= 0; i--) {
    const id = list[i];
    const nm = id ? WEAPONS[id].name : "FISTS";
    const on = (p.weapon || null) === id;
    const cw = 62, chh = 20, cx2 = L.chips.x - (list.length - 1 - i) * (cw + 6);
    ctx.fillStyle = on ? "rgba(255,224,102,.95)" : "rgba(10,15,26,.75)";
    ctx.beginPath(); ctx.roundRect(cx2 - cw, L.chips.y, cw, chh, 6); ctx.fill();
    if (!on) { ctx.strokeStyle = "rgba(120,160,200,.3)"; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.fillStyle = on ? "#141a26" : "rgba(200,214,240,.6)";
    ctx.font = "900 10px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(nm, cx2 - cw / 2, L.chips.y + 14);
    ctx.textAlign = "right";
  }
  if (p.weapon && p.armed) {
    const w = WEAPONS[p.weapon];
    ctx.textAlign = "right";
    ctx.font = "900 13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = p.reloadT > 0 ? "#ffd166" : "#c9d6f0";
    ctx.fillText(w.name + (p.reloadT > 0 ? "  ·  RELOADING" : (p.ammo === 0 ? "  ·  R" : "")), L.ammo.x, L.ammo.y - 34);
    ctx.font = "900 34px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 6; ctx.strokeStyle = OUT;
    const at = p.ammo + " / " + p.reserve;
    ctx.strokeText(at, L.ammo.x, L.ammo.y);
    ctx.fillStyle = p.ammo <= 3 ? "#ff6b7f" : "#fff";
    ctx.fillText(at, L.ammo.x, L.ammo.y);
  }

  // ---------------- prompts ----------------
  const promptTxt = game.interactHint || (game.vehHint ? (game.vehHint === "EXIT" ? "F  —  GET OUT" : "F  —  " + game.vehHint) : null);
  if (promptTxt && !game.shop) {
    ctx.textAlign = "center";
    ctx.font = "900 18px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 6; ctx.strokeStyle = OUT;
    const pw2 = ctx.measureText(promptTxt).width;
    const px3 = W / 2, py3 = touchy ? H / 2 + 90 : H - 132;
    ctx.fillStyle = "rgba(10,14,26,.78)";
    ctx.beginPath(); ctx.roundRect(px3 - pw2 / 2 - 18, py3 - 24, pw2 + 36, 36, 11); ctx.fill();
    ctx.strokeStyle = "rgba(255,224,102,.6)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#ffe066";
    ctx.fillText(promptTxt, px3, py3);
  }

  // job progress
  if (game.job) {
    const k = 1 - game.job.t / 3;
    const bw = 260, bx3 = W / 2 - bw / 2, by3 = H / 2 + 60;
    ctx.fillStyle = "rgba(8,12,22,.85)";
    ctx.beginPath(); ctx.roundRect(bx3 - 4, by3 - 4, bw + 8, 26, 8); ctx.fill();
    ctx.fillStyle = "#8ef29a";
    ctx.beginPath(); ctx.roundRect(bx3, by3, bw * k, 18, 6); ctx.fill();
    ctx.textAlign = "center";
    ctx.font = "900 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText("WORKING  " + Math.ceil(game.job.t) + "s", W / 2, by3 - 10);
  }

  // ---------------- shop panel ----------------
  if (game.shop) {
    const items = game.shop.items;
    const pw3 = 470, ph3 = 150 + items.length * 76;
    const sx3 = W / 2 - pw3 / 2, sy3 = H / 2 - ph3 / 2;
    ctx.fillStyle = "rgba(6,9,16,.7)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(12,17,28,.98)";
    ctx.beginPath(); ctx.roundRect(sx3, sy3, pw3, ph3, 18); ctx.fill();
    ctx.strokeStyle = "rgba(255,224,102,.5)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = "center";
    ctx.font = "700 10px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("SHOP", W / 2, sy3 + 26);
    ctx.font = "900 22px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText("BUY SOMETHING", W / 2, sy3 + 54);
    ctx.font = "700 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#8ef29a";
    ctx.fillText("WALLET  $" + game.money, W / 2, sy3 + 76);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ry = sy3 + 96 + i * 76;
      ctx.fillStyle = "rgba(255,255,255,.05)";
      ctx.beginPath(); ctx.roundRect(sx3 + 24, ry, pw3 - 48, 64, 12); ctx.fill();
      ctx.strokeStyle = "rgba(120,160,200,.25)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.textAlign = "left";
      ctx.font = "900 16px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#fff";
      ctx.fillText(it.name, sx3 + 42, ry + 26);
      ctx.font = "700 11px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#9fb0c8";
      ctx.fillText(it.desc, sx3 + 42, ry + 45);
      const can = game.money >= it.price;
      const bw2 = 110, bh2 = 38, bxx = sx3 + pw3 - 48 - bw2, byy = ry + 13;
      ctx.fillStyle = can ? "#8ef29a" : "rgba(255,255,255,.12)";
      ctx.beginPath(); ctx.roundRect(bxx, byy, bw2, bh2, 10); ctx.fill();
      ctx.textAlign = "center";
      ctx.font = "900 14px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = can ? "#141a26" : "rgba(255,255,255,.4)";
      ctx.fillText("$" + it.price, bxx + bw2 / 2, byy + 25);
      it.rect = { x: bxx, y: byy, w: bw2, h: bh2 };
    }
    const cw2 = 130, ch2 = 38, cx3 = W / 2 - cw2 / 2, cy3 = sy3 + ph3 - 56;
    uiRects.shopClose = { x: cx3, y: cy3, w: cw2, h: ch2 };
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.beginPath(); ctx.roundRect(cx3, cy3, cw2, ch2, 10); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#cfe0ff";
    ctx.font = "900 14px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CLOSE", W / 2, cy3 + 25);
  }

  // ---------------- mission list panel ----------------
  if (mission.state === "list" && mission.def) {
    const d = mission.def;
    const pw4 = 470, ph4 = 250, px4 = W / 2 - pw4 / 2, py4 = H / 2 - ph4 / 2 - 20;
    ctx.fillStyle = "rgba(6,9,16,.72)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(12,17,28,.98)";
    ctx.beginPath(); ctx.roundRect(px4, py4, pw4, ph4, 18); ctx.fill();
    ctx.strokeStyle = "rgba(255,224,102,.55)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = "center";
    ctx.font = "700 10px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("AVAILABLE JOB", W / 2, py4 + 30);
    ctx.font = "900 25px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(d.title, W / 2, py4 + 66);
    ctx.font = "700 13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#b8c6de";
    ctx.fillText(d.desc, W / 2, py4 + 94);
    ctx.font = "900 19px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#8ef29a";
    ctx.fillText("REWARD  $" + d.reward, W / 2, py4 + 126);

    const bw3 = 150, bh3 = 46, by4 = py4 + ph4 - 74;
    uiRects.accept = { x: W / 2 - bw3 - 12, y: by4, w: bw3, h: bh3 };
    uiRects.reject = { x: W / 2 + 12, y: by4, w: bw3, h: bh3 };
    ctx.fillStyle = "#8ef29a";
    ctx.beginPath(); ctx.roundRect(uiRects.accept.x, by4, bw3, bh3, 12); ctx.fill();
    ctx.fillStyle = "#141a26";
    ctx.font = "900 15px 'Trebuchet MS', sans-serif";
    ctx.fillText("ACCEPT", W / 2 - bw3 / 2 - 12, by4 + 29);
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.beginPath(); ctx.roundRect(uiRects.reject.x, by4, bw3, bh3, 12); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#cfe0ff";
    ctx.fillText("DECLINE", W / 2 + bw3 / 2 + 12, by4 + 29);
  }

  // ---------------- weapon wheel (GTA style) ----------------
  if (wheel.active) {
    const wl = [null].concat(p.order);
    const n = Math.max(wl.length, 8);
    const cxp2 = W / 2, cyp2 = H / 2, rad = 132;
    ctx.fillStyle = "rgba(6,9,16,.72)"; ctx.fillRect(0, 0, W, H);
    // outer ring
    ctx.strokeStyle = "rgba(120,160,200,.25)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cxp2, cyp2, rad + 42, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cxp2, cyp2, rad - 44, 0, TAU); ctx.stroke();

    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2;
      const x = cxp2 + Math.cos(a) * rad, y = cyp2 + Math.sin(a) * rad;
      const id = wl[i];
      const on = i === (wheel.sel % n) && i < wl.length;
      if (i < wl.length) {
        ctx.fillStyle = on ? "rgba(255,224,102,.95)" : "rgba(16,22,36,.94)";
        ctx.beginPath(); ctx.roundRect(x - 56, y - 26, 112, 52, 12); ctx.fill();
        ctx.strokeStyle = on ? "#ffe066" : "rgba(120,160,200,.35)";
        ctx.lineWidth = on ? 3 : 1.5; ctx.stroke();
        ctx.textAlign = "center";
        ctx.font = "900 13px 'Trebuchet MS', sans-serif";
        ctx.fillStyle = on ? "#101828" : "#cfe0ff";
        ctx.fillText(id ? WEAPONS[id].name : "FISTS", x, y - 3);
        ctx.font = "700 10px 'Trebuchet MS', sans-serif";
        const ammoTxt = id ? (p.inv[id] ? (p.inv[id].ammo + "/" + p.inv[id].reserve) : "--") : "—";
        ctx.fillStyle = on ? "#2a3346" : "rgba(160,190,225,.7)";
        ctx.fillText(ammoTxt, x, y + 13);
      } else {
        ctx.strokeStyle = "rgba(120,160,200,.12)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(x - 56, y - 26, 112, 52, 12); ctx.stroke();
      }
    }
    // centre: selected weapon name + ammo
    const selId = wl[wheel.sel % n];
    ctx.textAlign = "center";
    ctx.font = "900 18px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffe066";
    ctx.fillText(selId ? WEAPONS[selId].name : "FISTS", cxp2, cyp2 - 2);
    ctx.font = "700 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#9fb0c8";
    const selAmmo = selId ? (p.inv[selId] ? (p.inv[selId].ammo + " / " + p.inv[selId].reserve) : "") : "unarmed";
    ctx.fillText(selAmmo, cxp2, cyp2 + 18);
    ctx.font = "700 11px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(190,210,240,.75)";
    ctx.fillText(wheel.open ? "CLICK A SLOT TO EQUIP · ESC TO CLOSE" : "MOVE MOUSE TO SELECT · RELEASE TAB", W / 2, H / 2 + rad + 78);
  }

  // ---------------- full city map ----------------
  if (game.mapOpen) {
    ctx.fillStyle = "rgba(5,8,14,.9)"; ctx.fillRect(0, 0, W, H);
    const ms = Math.min(W, H) - 170;
    const mx0 = W / 2 - ms / 2, my0 = H / 2 - ms / 2 + 8;
    ctx.fillStyle = "rgba(12,18,30,.98)";
    ctx.beginPath(); ctx.roundRect(mx0 - 12, my0 - 12, ms + 24, ms + 24, 16); ctx.fill();
    ctx.strokeStyle = "rgba(120,160,200,.35)"; ctx.lineWidth = 2; ctx.stroke();
    const msc = ms / WORLD_MAX;
    // roads
    ctx.strokeStyle = "rgba(90,110,145,.45)"; ctx.lineWidth = Math.max(3, ROAD * msc);
    for (let i = 0; i <= GRID; i++) {
      const c = (ROAD * 0.5 + i * CELL) * msc;
      ctx.beginPath(); ctx.moveTo(mx0 + c, my0); ctx.lineTo(mx0 + c, my0 + ms); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx0, my0 + c); ctx.lineTo(mx0 + ms, my0 + c); ctx.stroke();
    }
    // blocks
    for (const b of buildings) {
      ctx.fillStyle = "rgba(110,140,195,.5)";
      ctx.fillRect(mx0 + (b.x - b.w / 2) * msc, my0 + (b.z - b.d / 2) * msc, Math.max(1.5, b.w * msc), Math.max(1.5, b.d * msc));
    }
    // mall
    ctx.fillStyle = "rgba(95,230,216,.85)";
    ctx.fillRect(mx0 + (MALL.x - 14) * msc, my0 + (MALL.z - 14) * msc, 28 * msc, 28 * msc);
    ctx.fillStyle = "#0b1220";
    ctx.font = "900 11px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MALL", mx0 + MALL.x * msc, my0 + MALL.z * msc + 4);
    // pickups
    for (const pk of pickups) {
      ctx.fillStyle = pk.kind === "ammo" ? "#7fdcff" : "#ffd166";
      ctx.beginPath(); ctx.arc(mx0 + pk.x * msc, my0 + pk.z * msc, 3, 0, TAU); ctx.fill();
    }
    // cars
    for (const c of cars) {
      ctx.fillStyle = "rgba(230,235,245,.55)";
      ctx.fillRect(mx0 + c.x * msc - 1.5, my0 + c.z * msc - 1.5, 3, 3);
    }
    // npcs
    for (const nn of npcs) {
      if (!nn.alive) continue;
      ctx.fillStyle = nn.kind === "thug" ? "#ff4d6d" : nn.kind === "cop" ? "#4da3ff" : "rgba(200,215,240,.5)";
      ctx.beginPath(); ctx.arc(mx0 + nn.x * msc, my0 + nn.z * msc, 3.4, 0, TAU); ctx.fill();
    }
    // player
    const mpx = game.driving && game.inCar ? game.inCar.x : p.x;
    const mpz = game.driving && game.inCar ? game.inCar.z : p.z;
    const mpyaw = game.driving && game.inCar ? game.inCar.yaw : p.yaw;
    ctx.save();
    ctx.translate(mx0 + mpx * msc, my0 + mpz * msc);
    ctx.rotate(-mpyaw);
    ctx.fillStyle = "#ffe066";
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 4); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "900 24px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText("CITY MAP", W / 2, my0 - 26);
    ctx.font = "700 11px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(190,210,240,.8)";
    const legend = [["#ff4d6d", "THUG"], ["#4da3ff", "COP"], ["#ffd166", "LOOT"], ["#5fe6d8", "MALL"], ["#ffe066", "YOU"]];
    let lxp = W / 2 - 190;
    for (const [col, nm] of legend) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(lxp, my0 + ms + 34, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(210,225,245,.9)";
      ctx.textAlign = "left";
      ctx.fillText(nm, lxp + 10, my0 + ms + 38);
      lxp += 82;
    }
    ctx.textAlign = "center";
    ctx.font = "700 10px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(160,190,225,.7)";
    ctx.fillText("CLICK ANYWHERE OR PRESS M TO CLOSE", W / 2, my0 + ms + 58);
  }

  // ---------------- aiming ----------------
  if (p.aiming && game.state === "play") {
    const cxp = W / 2, cyp = H / 2;
    const sp = 7 + game.shootKick * 15;
    ctx.lineCap = "round";
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cxp + dx * sp, cyp + dy * sp); ctx.lineTo(cxp + dx * (sp + 10), cyp + dy * (sp + 10)); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(cxp + dx * sp, cyp + dy * sp); ctx.lineTo(cxp + dx * (sp + 10), cyp + dy * (sp + 10)); ctx.stroke();
    }
    ctx.fillStyle = "#ff3c5a";
    ctx.beginPath(); ctx.arc(cxp, cyp, 2.6, 0, TAU); ctx.fill();
  }
  if (game.hitmark > 0) {
    ctx.globalAlpha = clamp(game.hitmark / 0.14, 0, 1);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + dx * 7, H / 2 + dy * 7);
      ctx.lineTo(W / 2 + dx * 17, H / 2 + dy * 17);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (game.message && !wheel.active && !game.shop && !game.mapOpen && mission.state !== "list") {
    const a = clamp(game.msgT / 0.4, 0, 1);
    ctx.globalAlpha = a;
    ctx.textAlign = "center";
    ctx.font = "900 44px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 10; ctx.strokeStyle = OUT;
    ctx.strokeText(game.message, W / 2, H / 2 - 90);
    ctx.fillStyle = "#ffe066";
    ctx.fillText(game.message, W / 2, H / 2 - 90);
    ctx.globalAlpha = 1;
  }
  if (p.combo >= 2 && p.comboT > 0) {
    ctx.textAlign = "center";
    ctx.font = "900 34px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 8; ctx.strokeStyle = OUT;
    ctx.strokeText(p.combo + " HIT", W / 2, H / 2 - 150);
    ctx.fillStyle = "#ffe066";
    ctx.fillText(p.combo + " HIT", W / 2, H / 2 - 150);
  }
}


let uiFit = { s: 1, x: 0, y: 0, dpr: 1 };
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  glCanvas.style.width = w + "px"; glCanvas.style.height = h + "px";
  uiCanvas.width = Math.max(2, Math.floor(w * dpr));
  uiCanvas.height = Math.max(2, Math.floor(h * dpr));
  uiCanvas.style.width = w + "px"; uiCanvas.style.height = h + "px";
  const fit = Math.min(w / W, h / H);
  uiFit = { s: fit, x: (w - W * fit) / 2, y: (h - H * fit) / 2, dpr: dpr };
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const capW = Math.min(1600, Math.floor(w * dpr)), capH = Math.min(1000, Math.floor(h * dpr));
  rtScene.setSize(Math.max(2, capW), Math.max(2, capH));
  rtA.setSize(Math.max(2, Math.floor(capW / 4)), Math.max(2, Math.floor(capH / 4)));
  rtB.setSize(Math.max(2, Math.floor(capW / 4)), Math.max(2, Math.floor(capH / 4)));
  blurMat.uniforms.res.value.set(Math.max(2, capW / 4), Math.max(2, capH / 4));
}
window.addEventListener("resize", resize);

let last = 0;
let fpsAcc = 0, fpsN = 0, quality = 2;
function autoQuality(dt) {
  if (quality === 0) return;
  fpsAcc += dt; fpsN++;
  if (fpsN < 70) return;
  const avg = fpsAcc / fpsN;
  fpsAcc = 0; fpsN = 0;
  if (avg > 0.040) {
    quality--;
    if (quality === 1) {
      bloomOn = false;
    } else if (quality === 0) {
      renderer.shadowMap.enabled = false;
      sun.castShadow = false;
    } else if (quality === 0) {
      renderer.setPixelRatio(1);
      scene.fog.far = 150;
    }
  } else if (avg < 0.020 && quality < 2) {
    quality++;
    if (quality === 2) { renderer.shadowMap.enabled = true; sun.castShadow = true; }
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  if (!last) last = now;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.state === "play") autoQuality(dt);
  step(dt);
  render();
  for (const k in pressed) pressed[k] = false;
}

