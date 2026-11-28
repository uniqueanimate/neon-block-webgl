/* Neon Block — shopping mall: floors, shops, lift, escalator */
'use strict';
/* ---------------- shopping mall ---------------- */
const MALL = { x: 79.5, z: 127.5, h: 8.5 };
const mallZones = {
  mezz: { x1: MALL.x - 12, x2: MALL.x + 12, z1: MALL.z + 4, z2: MALL.z + 13 },
  hole: { x1: MALL.x + 6, x2: MALL.x + 10, z1: MALL.z + 7, z2: MALL.z + 11 },
  esc:  { x1: MALL.x - 8, x2: MALL.x - 4, z1: MALL.z - 2, z2: MALL.z + 4 }
};
const interactables = [];
let mallRing = null;
const MEZZ_Y = 3.6;

function inRect(x, z, r) { return x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2; }
function inMall(x, z) {
  return x > MALL.x - 14 && x < MALL.x + 14 && z > MALL.z - 14 && z < MALL.z + 14;
}
const MALL_FLOOR = 0.2;
function sidewalkAt(x, z) {
  const half = (BLOCK + 6) / 2;
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const bx = ROAD + i * CELL + BLOCK / 2, bz = ROAD + j * CELL + BLOCK / 2;
      if (Math.abs(x - bx) < half && Math.abs(z - bz) < half) return 0.22;
    }
  }
  return 0;
}
// floor under (x,z) that you can actually reach from curY — no climbing walls
function floorAt(x, z, curY) {
  const cy = curY === undefined ? 0 : curY;
  const cands = [];
  if (!inMall(x, z)) { cands.push(sidewalkAt(x, z)); }
  else {
    if (inRect(x, z, mallZones.hole)) cands.push(0);
    else cands.push(MALL_FLOOR);
    if (inRect(x, z, mallZones.esc)) {
      const p = clamp((z - mallZones.esc.z1) / (mallZones.esc.z2 - mallZones.esc.z1), 0, 1);
      cands.push(MALL_FLOOR + (MEZZ_Y - MALL_FLOOR) * p);
    }
    if (inRect(x, z, mallZones.mezz) && !inRect(x, z, mallZones.hole)) cands.push(MEZZ_Y);
  }
  let best = 0;
  for (const c of cands) if (c <= cy + 0.65 && c > best) best = c;
  return best;
}
function groundAt(x, z, curY) { return floorAt(x, z, curY); }

function buildMall() {
  const cx = MALL.x, cz = MALL.z, H = MALL.h;
  const floorMat = new THREE.MeshLambertMaterial({ color: 0xd8d2c4 });
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xb9bcc8 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x7fd0e8, transparent: true, opacity: 0.35 });
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x8a8f9e });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(28, 0.2, 28), floorMat);
  floor.position.set(cx, 0.1, cz); floor.receiveShadow = true; worldGroup.add(floor);

  // walls (also solid for collision)
  const wall = (x, z, w, d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallMat);
    m.position.set(x, H / 2, z); m.castShadow = true; m.receiveShadow = true;
    worldGroup.add(m);
    buildings.push({ x, z, w, d, h: H, col: 0xb9bcc8, mesh: m, mat: wallMat });
  };
  wall(cx, cz + 14, 28, 1);          // back
  wall(cx - 14, cz, 1, 28);          // left
  wall(cx + 14, cz, 1, 28);          // right
  wall(cx - 9, cz - 14, 10, 1);      // front left
  wall(cx + 9, cz - 14, 10, 1);      // front right
  // glass above the entrance
  const g = new THREE.Mesh(new THREE.BoxGeometry(8, 2.2, 0.3), glassMat);
  g.position.set(cx, 2.6, cz - 14); worldGroup.add(g);

  // ceiling
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(28, 0.3, 28), wallMat);
  ceil.position.set(cx, H, cz); worldGroup.add(ceil);

  // mezzanine slab (with a lift hole)
  const slab = (x1, z1, x2, z2) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, 0.3, z2 - z1), floorMat);
    m.position.set((x1 + x2) / 2, MEZZ_Y - 0.15, (z1 + z2) / 2);
    m.receiveShadow = true; worldGroup.add(m);
  };
  const M = mallZones.mezz, HO = mallZones.hole;
  slab(M.x1, M.z1, HO.x1, M.z2);
  slab(HO.x2, M.z1, M.x2, M.z2);
  slab(HO.x1, M.z1, HO.x2, HO.z1);
  slab(HO.x1, HO.z2, HO.x2, M.z2);
  // railings
  const rail = new THREE.Mesh(new THREE.BoxGeometry(24, 1.0, 0.15), glassMat);
  rail.position.set(cx, MEZZ_Y + 0.5, M.z1); worldGroup.add(rail);

  // escalator ramp
  const esc = mallZones.esc;
  const rampLen = Math.hypot(esc.z2 - esc.z1, MEZZ_Y);
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, rampLen), metalMat);
  ramp.position.set((esc.x1 + esc.x2) / 2, MEZZ_Y / 2, (esc.z1 + esc.z2) / 2);
  ramp.rotation.x = -Math.atan2(MEZZ_Y, esc.z2 - esc.z1);
  worldGroup.add(ramp);
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.5), metalMat);
    step.position.set((esc.x1 + esc.x2) / 2, MEZZ_Y * t + 0.14, esc.z1 + (esc.z2 - esc.z1) * t);
    worldGroup.add(step);
  }

  // ---- lift cabin ----
  const LC = { x: (HO.x1 + HO.x2) / 2, z: (HO.z1 + HO.z2) / 2 };
  const cabinMat = new THREE.MeshLambertMaterial({ color: 0x9aa2b4 });
  const cabW = 3.2, cabH = 4.4;
  // back + sides
  const cb = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, 0.12), cabinMat);
  cb.position.set(LC.x, cabH / 2, LC.z + cabW / 2); cb.castShadow = true; worldGroup.add(cb);
  for (const sx of [-1, 1]) {
    const cs = new THREE.Mesh(new THREE.BoxGeometry(0.12, cabH, cabW), cabinMat);
    cs.position.set(LC.x + sx * cabW / 2, cabH / 2, LC.z); cs.castShadow = true; worldGroup.add(cs);
  }
  // front with a door gap
  for (const sx of [-1, 1]) {
    const cf = new THREE.Mesh(new THREE.BoxGeometry(0.9, cabH, 0.12), cabinMat);
    cf.position.set(LC.x + sx * (cabW / 2 - 0.45), cabH / 2, LC.z - cabW / 2); worldGroup.add(cf);
  }
  // sliding doors
  for (const sx of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, cabH - 0.3, 0.1),
      new THREE.MeshLambertMaterial({ color: 0x6f788c }));
    door.position.set(LC.x + sx * 0.62, (cabH - 0.3) / 2, LC.z - cabW / 2 + 0.02);
    worldGroup.add(door);
  }
  // cabin roof + light
  const cRoof = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.2, 0.16, cabW + 0.2), cabinMat);
  cRoof.position.set(LC.x, cabH, LC.z); worldGroup.add(cRoof);
  const cabLight = new THREE.PointLight(0xffe9c0, 8, 12, 2);
  cabLight.position.set(LC.x, cabH - 0.4, LC.z);
  worldGroup.add(cabLight);
  // button panel with 1 / 2
  const panelMat = new THREE.MeshLambertMaterial({ color: 0x2a2f3c });
  const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.1), panelMat);
  pnl.position.set(LC.x + cabW / 2 - 0.28, 1.5, LC.z - cabW / 2 + 0.12);
  worldGroup.add(pnl);
  for (const [i, by] of [[0, 0.24], [1, -0.24]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.06),
      new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffd166 : 0x8ff0ff }));
    b.position.set(LC.x + cabW / 2 - 0.28, 1.5 + by, LC.z - cabW / 2 + 0.19);
    worldGroup.add(b);
  }
  // floor indicator above the doors
  const ind = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  ind.position.set(LC.x, cabH - 0.35, LC.z - cabW / 2 - 0.02);
  worldGroup.add(ind);
  // cabin floor
  const cFloor = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.14, cabW), cabinMat);
  cFloor.position.set(LC.x, 0.07, LC.z); worldGroup.add(cFloor);

  // shop counters
  const counterMat = new THREE.MeshLambertMaterial({ color: 0x6a4a34 });
  const shops = [
    { x: cx - 10, z: cz - 7, label: "BUY HEALTH  $25", act: "health" },
    { x: cx - 10, z: cz - 2, label: "BUY AMMO  $30", act: "ammo" },
    { x: cx - 10, z: cz + 3, label: "JOB  ·  WORK $60", act: "job" },
    { x: cx + 8, z: cz + 6, label: "BUY RIFLE  $150", act: "rifle", y: MEZZ_Y }
  ];
  for (const sh of shops) {
    const cy0 = sh.y || 0;
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 3.2), counterMat);
    c.position.set(sh.x + 0.6, cy0 + 0.55, sh.z);
    c.castShadow = true; worldGroup.add(c);
    buildings.push({ x: sh.x + 0.6, z: sh.z, w: 1.1, d: 3.2, h: 1.1, col: 0x6a4a34, mesh: c, mat: counterMat });
    // shopkeeper behind the counter
    const staffCol = [0xd94f4f, 0x3f7ad9, 0x3fb06a, 0xd9a23f][rint(0, 3)];
    const staff = new THREE.Mesh(mergeBoxes([
      { w: 0.5, h: 0.72, d: 0.3, x: 0, y: cy0 + 1.36, z: 0, c: staffCol },
      { w: 0.36, h: 0.36, d: 0.36, x: 0, y: cy0 + 1.92, z: 0, c: 0xe8b48c },
      { w: 0.16, h: 0.5, d: 0.16, x: 0.33, y: cy0 + 1.32, z: 0, c: 0xe8b48c },
      { w: 0.16, h: 0.5, d: 0.16, x: -0.33, y: cy0 + 1.32, z: 0, c: 0xe8b48c }
    ]), VERT_MAT);
    staff.position.set(sh.x - 0.35, 0, sh.z);
    staff.rotation.y = Math.PI / 2;
    staff.castShadow = true;
    worldGroup.add(staff);
    // shelf with goods behind the shopkeeper
    const shelf = new THREE.Mesh(mergeBoxes([
      { w: 0.34, h: 2.0, d: 2.6, x: 0, y: cy0 + 1.0, z: 0, c: 0x4a3a2c },
      { w: 0.62, h: 0.08, d: 2.6, x: 0.14, y: cy0 + 0.62, z: 0, c: 0x6a5340 },
      { w: 0.62, h: 0.08, d: 2.6, x: 0.14, y: cy0 + 1.22, z: 0, c: 0x6a5340 },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 0.78, z: 0.9, c: 0xd94f4f },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 0.78, z: 0.45, c: 0x3f7ad9 },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 0.78, z: 0, c: 0x3fb06a },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 0.78, z: -0.45, c: 0xd9a23f },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 0.78, z: -0.9, c: 0xb45ad9 },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 1.38, z: 0.7, c: 0x5ad9c8 },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 1.38, z: 0.25, c: 0xd94f8a },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 1.38, z: -0.2, c: 0x8ad94f },
      { w: 0.26, h: 0.24, d: 0.26, x: 0.2, y: cy0 + 1.38, z: -0.65, c: 0xffd166 }
    ]), VERT_MAT);
    shelf.position.set(sh.x - 2.4, 0, sh.z);
    shelf.rotation.y = Math.PI / 2;
    shelf.castShadow = true;
    worldGroup.add(shelf);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 1.7),
      new THREE.MeshLambertMaterial({ color: sh.act === "job" ? 0x4fbf6a : 0xc9a13a }));
    sign.position.set(sh.x + 1.05, (sh.y || 0) + 2.05, sh.z);
    worldGroup.add(sign);
    interactables.push({ x: sh.x + 1.4, z: sh.z, r: 2.6, label: sh.label, act: sh.act, y: sh.y || 0 });
  }
  // interior lights
  for (const [lx, lz, ly] of [[cx - 6, cz - 7, 7.4], [cx + 6, cz - 7, 7.4], [cx - 6, cz + 6, 7.4], [cx + 6, cz + 6, 7.4]]) {
    const pl = new THREE.PointLight(0xffe9c0, 14, 40, 1.5);
    pl.position.set(lx, ly, lz);
    worldGroup.add(pl);
  }

  // glowing entrance marker
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x5fe6d8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.9, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(cx, 0.12, cz - 15.5);
  worldGroup.add(ring);
  mallRing = ring;

  // lift interactable
  interactables.push({
    x: (HO.x1 + HO.x2) / 2, z: (HO.z1 + HO.z2) / 2 - 2.1, r: 2.6,
    label: "LIFT", act: "lift"
  });
}

function mallContain(f) {
  const cx = MALL.x, cz = MALL.z, IN = 13.0, BAND = 1.6;
  if (Math.abs(f.x - cx) > IN + BAND || Math.abs(f.z - cz) > IN + BAND) return;
  if (Math.abs(f.x - cx) < 3.4 && f.z < cz - 12.6) return;   // doorway
  if (Math.abs(f.x - cx) > IN) f.x = cx + Math.sign(f.x - cx) * IN;
  if (Math.abs(f.z - cz) > IN) f.z = cz + Math.sign(f.z - cz) * IN;
}

