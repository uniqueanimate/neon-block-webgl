/* Neon Block — day/night cycle, third-person camera, world spawn */
'use strict';
/* ---------------- day / night ---------------- */
const TOD = [
  { t: 0.00, top: 0x0b1024, bot: 0x1a2440, sun: 0x9fb0e8, sunI: 0.22, hemi: 0.34, fog: 0x1a2440, y: -0.2 },
  { t: 0.20, top: 0x1e2e5a, bot: 0x6e7fa8, sun: 0xe0a890, sunI: 0.9, hemi: 0.7, fog: 0x6e7fa8, y: 0.05 },
  { t: 0.30, top: 0x3a6cb4, bot: 0xa8c9e0, sun: 0xffe0bc, sunI: 2.0, hemi: 0.92, fog: 0xa6c2d8, y: 0.45 },
  { t: 0.50, top: 0x2a5fa8, bot: 0x9fc4dd, sun: 0xfff2dc, sunI: 2.7, hemi: 1.05, fog: 0x9fbcd2, y: 0.95 },
  { t: 0.70, top: 0x46609a, bot: 0xffb278, sun: 0xffb478, sunI: 2.0, hemi: 0.95, fog: 0xd6a88c, y: 0.35 },
  { t: 0.82, top: 0x1c2246, bot: 0x6e4462, sun: 0xc07a80, sunI: 0.8, hemi: 0.55, fog: 0x6a5878, y: 0.04 },
  { t: 1.00, top: 0x0b1024, bot: 0x1a2440, sun: 0x9fb0e8, sunI: 0.22, hemi: 0.34, fog: 0x1a2440, y: -0.2 }
];
const cA = new THREE.Color(), cB = new THREE.Color(), cT = new THREE.Color();
function updateTOD(tod) {
  let a = TOD[0], b = TOD[1];
  for (let i = 0; i < TOD.length - 1; i++) if (tod >= TOD[i].t && tod <= TOD[i + 1].t) { a = TOD[i]; b = TOD[i + 1]; break; }
  const k = (tod - a.t) / Math.max(0.0001, b.t - a.t);
  skyUniforms.top.value.set(a.top).lerp(cT.set(b.top), k);
  skyUniforms.bot.value.set(a.bot).lerp(cT.set(b.bot), k);
  scene.fog.color.set(a.fog).lerp(cT.set(b.fog), k);
  sun.color.set(a.sun).lerp(cT.set(b.sun), k);
  sun.intensity = lerp(a.sunI, b.sunI, k);
  hemi.intensity = lerp(a.hemi, b.hemi, k);
  const elev = lerp(a.y, b.y, k);
  const night = clamp((0.95 - hemi.intensity) / 0.6, 0, 1);
  for (const bd of buildings) if (bd.mat.emissiveMap) bd.mat.emissiveIntensity = night * 1.25;
  for (const pr of lampLights) if (pr.bulbMat) pr.bulbMat.emissiveIntensity = 0.2 + night * 2.2;
  for (const c of cars) if (c.lampMat) c.lampMat.emissiveIntensity = 0.15 + night * 1.6;
  return { elev, night };
}

/* ---------------- camera ---------------- */
const cam = { x: 103, y: 3.9, z: 92, yaw: 0, dist: 7.4, height: 4.0 };
function camClear(x, z) {
  for (const b of buildings) if (Math.abs(x - b.x) < b.w / 2 + 0.5 && Math.abs(z - b.z) < b.d / 2 + 0.5) return false;
  return true;
}
function safeCamTarget(px, pz, yaw, dist) {
  for (let d = dist; d > 2.2; d -= 0.4) {
    const tx = px - Math.sin(yaw) * d, tz = pz - Math.cos(yaw) * d;
    if (camClear(tx, tz)) return { x: tx, z: tz };
  }
  return { x: px - Math.sin(yaw) * 2.2, z: pz - Math.cos(yaw) * 2.2 };
}
function updateCamera(dt) {
  const p = player;
  if (game.driving && game.inCar) {
    const c = game.inCar;
    const bike = c.isBike;
    cam.yaw += angDiff(cam.yaw, c.yaw) * Math.min(1, (bike ? 4.4 : 3.2) * dt);
    const big = c.kind === "truck" ? 4.2 : (c.kind === "auto" ? 1.4 : 0);
    const dist = (bike ? 5.3 : 8.5 + big) + Math.abs(c.speed) * (bike ? 0.11 : 0.16);
    const t = safeCamTarget(c.x, c.z, cam.yaw, dist);
    cam.x = lerp(cam.x, t.x, Math.min(1, (bike ? 9 : 6) * dt));
    cam.z = lerp(cam.z, t.z, Math.min(1, (bike ? 9 : 6) * dt));
    cam.y = lerp(cam.y, bike ? 2.75 : (c.kind === "truck" ? 5.6 : 4.4), Math.min(1, 4 * dt));
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(c.x + Math.sin(c.yaw) * 3, bike ? 1.3 : 1.4, c.z + Math.cos(c.yaw) * 3);
    const spd = Math.abs(c.speed);
    camera.fov = lerp(camera.fov, bike ? 58 + Math.min(18, spd * 0.55) : 60, Math.min(1, 5 * dt));
    camera.updateProjectionMatrix();
    return;
  }
  const aiming = p.aiming;
  if (!aiming && Math.abs(p.vx) + Math.abs(p.vz) > 0.5) cam.yaw += angDiff(cam.yaw, p.yaw) * Math.min(1, 2.2 * dt);
  if (keys.KeyQ) cam.yaw += 2.2 * dt;
  if (keys.KeyE) cam.yaw -= 2.2 * dt;
  const indoor = inMall(p.x, p.z);
  const adist = aiming ? 5.4 : (indoor ? 4.8 : cam.dist);
  const aside = aiming ? 1.35 : 0;
  const t = safeCamTarget(p.x + Math.cos(cam.yaw) * aside, p.z - Math.sin(cam.yaw) * aside, cam.yaw, adist);
  cam.x = lerp(cam.x, t.x, Math.min(1, (aiming ? 12 : 8) * dt));
  cam.z = lerp(cam.z, t.z, Math.min(1, (aiming ? 12 : 8) * dt));
  cam.y = lerp(cam.y, p.y + (aiming ? 2.5 : (indoor ? 2.8 : cam.height)), Math.min(1, 8 * dt));
  camera.position.set(cam.x, cam.y, cam.z);
  const lookY = aiming ? 1.55 : (inMall(p.x, p.z) ? 1.5 : 1.95);
  camera.lookAt(p.x + Math.cos(cam.yaw) * aside * 1.4, lookY, p.z - Math.sin(cam.yaw) * aside * 1.4);
  const moving = Math.hypot(p.vx, p.vz);
  const fovTarget = aiming ? 48 : (moving > 7.4 ? 66 : 60);
  camera.fov = lerp(camera.fov, fovTarget, Math.min(1, 6 * dt));
  camera.updateProjectionMatrix();
}

/* ---------------- world spawn ---------------- */
function spawnWorld() {
  npcs.forEach(disposeCharMesh);
  npcs.length = 0;
  if (player) disposeCharMesh(player);
  if (game.inCar) { game.inCar.driver = null; }
  game.inCar = null; game.driving = false;
  buildCity();
  player = new Fighter(103, 103, "player");
  player.yaw = 0;
  player.inv = {}; player.order = [];
  player.weapon = null; player.armed = false;
  player.inv.pistol = { ammo: WEAPONS.pistol.mag, reserve: WEAPONS.pistol.reserve };
  player.order.push("pistol");
  equipWeapon("pistol");
  player.mesh = createCharMesh(player);
  npcs = [];
  const thugSpots = [[124, 110], [86, 120], [104, 134], [138, 96], [74, 96], [120, 78]];
  for (let i = 0; i < 6; i++) {
    const f = new Fighter(thugSpots[i][0], thugSpots[i][1], "thug");
    f.mesh = createCharMesh(f);
    npcs.push(f);
  }
  for (let i = 0; i < 8; i++) {
    const f = new Fighter(rnd(20, WORLD_MAX - 20), rnd(20, WORLD_MAX - 20), "ped");
    if (solidAt(f.x, f.z, 1.2)) { f.x = ROAD / 2 + rint(0, GRID) * CELL; f.z = ROAD / 2 + rint(0, GRID) * CELL; }
    f.mesh = createCharMesh(f);
    npcs.push(f);
  }
  pickups.push({ x: 103.5, z: 122, kind: "rifle", mesh: null });
  pickups.push({ x: 151.5, z: 103.5, kind: "ammo", mesh: null });
  pickups.push({ x: 55.5, z: 151.5, kind: "ammo", mesh: null });
  pickups.push({ x: 103.5, z: 55.5, kind: "rifle", mesh: null });
  for (const pk of pickups) addPickupMesh(pk);
  game.thugsLeft = 6; game.message = null; game.attackers = 0; game.kills = 0;
  mission.state = "idle"; mission.idx = 0; mission.def = null; mission.timer = 8; mission.done = 0;
  game.money = 0; game.wanted = 0; game.wantedTimer = 0; game.copTimer = 0;
  game.inCar = null; game.driving = false; game.hitmark = 0; game.shootKick = 0; game.shop = null; game.respawnT = 0;
  particles.length = 0; popups.length = 0; tracers.length = 0;
}
function addPickupMesh(pk) {
  const g = new THREE.Group();
  const isAmmo = pk.kind === "ammo";
  const col = isAmmo ? 0x5ec8ff : 0xffc83c;
  const mat = new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.8 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), mat);
  box.castShadow = true;
  box.position.y = 0.8;
  g.add(box);
  const beamMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 6, 10, 1, true), beamMat);
  beam.position.y = 3;
  g.add(beam);
  g.position.set(pk.x, 0, pk.z);
  worldGroup.add(g);
  pk.mesh = g; pk.box = box;
}

