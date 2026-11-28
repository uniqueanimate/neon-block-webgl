/* Neon Block — ground, road markings, city blocks, buildings, props */
'use strict';
/* ---------------- ground + roads ---------------- */
const groundMat = markShared(new THREE.MeshLambertMaterial({ map: markShared(ASPHALT), color: 0xb8bcc6 }));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const walkMat = markShared(new THREE.MeshLambertMaterial({ color: 0xa9adb8 }));
const markMat = markShared(new THREE.MeshLambertMaterial({ color: 0xe8e6dc }));

const QUAD_BATCH = [];
function addQuad(w, d, x, z, y, mat) {
  QUAD_BATCH.push({ w, d, x, z, y });
}
function flushQuads(mat) {
  if (!QUAD_BATCH.length) return;
  const pos = [], uv = [];
  for (const q of QUAD_BATCH) {
    const hw = q.w / 2, hd = q.d / 2;
    const x1 = q.x - hw, x2 = q.x + hw, z1 = q.z - hd, z2 = q.z + hd, y = q.y;
    pos.push(x1, y, z1, x2, y, z2, x2, y, z1, x1, y, z1, x1, y, z2, x2, y, z2);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  worldGroup.add(m);
  QUAD_BATCH.length = 0;
}

/* ---------------- world build ---------------- */
const worldGroup = new THREE.Group();
scene.add(worldGroup);
let lampLights = [];

function clearWorld() {
  worldGroup.traverse((o) => {
    if (o.geometry && !SHARED_RES.has(o.geometry)) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (SHARED_RES.has(m)) continue;
        if (m.map && !SHARED_RES.has(m.map)) m.map.dispose();
        if (m.emissiveMap && !SHARED_RES.has(m.emissiveMap)) m.emissiveMap.dispose();
        m.dispose();
      }
    }
  });
  while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
  lampLights = [];
}

function buildCity() {
  buildings.length = 0; props.length = 0; cars.length = 0; pickups.length = 0;
  clearWorld();

  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const bx = ROAD + i * CELL, bz = ROAD + j * CELL;
      // sidewalk slab
      const sw = new THREE.Mesh(new THREE.BoxGeometry(BLOCK + 6, 0.22, BLOCK + 6), walkMat);
      sw.position.set(bx + BLOCK / 2, 0.11, bz + BLOCK / 2);
      sw.receiveShadow = true;
      worldGroup.add(sw);

      const col = BCOL[rint(0, BCOL.length - 1)];
      const n = Math.random() < 0.4 ? 2 : 1;
      if (i === 1 && j === 2) { /* mall block: no buildings here */ }
      else if (n === 1) {
        addBuilding(bx + BLOCK / 2, bz + BLOCK / 2, BLOCK - rnd(3, 6), BLOCK - rnd(3, 6), rnd(9, 20), col);
      } else if (Math.random() < 0.5) {
        addBuilding(bx + BLOCK / 2, bz + BLOCK * 0.26, BLOCK - 5, BLOCK * 0.44, rnd(8, 16), col);
        addBuilding(bx + BLOCK / 2, bz + BLOCK * 0.75, BLOCK - 7, BLOCK * 0.42, rnd(9, 20), BCOL[rint(0, BCOL.length - 1)]);
      } else {
        addBuilding(bx + BLOCK * 0.26, bz + BLOCK / 2, BLOCK * 0.44, BLOCK - 5, rnd(8, 16), col);
        addBuilding(bx + BLOCK * 0.75, bz + BLOCK / 2, BLOCK * 0.42, BLOCK - 7, rnd(9, 20), BCOL[rint(0, BCOL.length - 1)]);
      }
      for (let k = 0; k < 2; k++) {
        const side = rint(0, 3);
        let px = bx + rnd(4, BLOCK - 4), pz = bz + rnd(4, BLOCK - 4);
        if (side === 0) pz = bz - 2.4; else if (side === 1) pz = bz + BLOCK + 2.4;
        else if (side === 2) px = bx - 2.4; else px = bx + BLOCK + 2.4;
        props.push({ type: Math.random() < 0.55 ? "tree" : "lamp", x: px, z: pz });
      }
    }
  }
  // perimeter skyline
  for (const pdef of [{ ax: "x", f: -14 }, { ax: "x", f: WORLD_MAX + 14 }, { ax: "z", f: -14 }, { ax: "z", f: WORLD_MAX + 14 }]) {
    for (let t = -10; t < WORLD_MAX + 10; t += 34) {
      const h = rnd(16, 30), col = BCOL[rint(0, BCOL.length - 1)];
      if (pdef.ax === "x") addBuilding(t + 17, pdef.f, 34, 26, h, col, true);
      else addBuilding(pdef.f, t + 17, 26, 34, h, col, true);
    }
  }
  // road markings (skip intersections)
  const nearCross = (v) => {
    for (let j = 0; j <= GRID; j++) if (Math.abs(v - (ROAD / 2 + j * CELL)) < 9) return true;
    return false;
  };
  for (let i = 0; i <= GRID; i++) {
    const c = ROAD / 2 + i * CELL;
    for (let t = 4; t < WORLD_MAX; t += 13) {
      if (!nearCross(t + 2.5)) addQuad(0.52, 4.4, c, t + 2.5, 0.05, markMat);
      if (!nearCross(t + 2.5)) addQuad(4.4, 0.52, t + 2.5, c, 0.05, markMat);
    }
  }
  flushQuads(markMat);
  interactables.length = 0;
  buildMall();
  for (const pr of props) addProp(pr);
  for (let i = 0; i < 10; i++) {
    const lane = rint(0, GRID), along = rnd(24, WORLD_MAX - 24), vertical = Math.random() < 0.5;
    const off = ROAD * 0.5 - 2.6;
    const lc = ROAD * 0.5 + lane * CELL;
    const c = new Car(vertical ? lc + off : along, vertical ? along : lc + off, vertical ? 0 : Math.PI / 2);
    c.model = ["sedan", "taxi", "race", "police"][rint(0, 3)];
    if (solidAt(c.x, c.z, 1.4)) continue;
    c.parked = true;
    cars.push(c);
    addCarMesh(c);
  }
  // bikes parked near the player spawn
  for (const [bx, bz, byaw, col] of [[99.5, 107, 0.4, 0xd0342c], [107, 99, -0.5, 0x2f6fd0], [120, 116, 1.2, 0x2fae6a]]) {
    const b = new Car(bx, bz, byaw);
    b.isBike = true;
    b.col = col;
    b.riderCol = col;
    b.parked = true;
    cars.push(b);
    addBikeMesh(b);
  }
  // moving traffic (Indian mix: cars, autos, trucks)
  for (let i = 0; i < 9; i++) {
    const lane = rint(0, GRID), vertical = Math.random() < 0.5;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const along = rnd(10, WORLD_MAX - 10);
    const off = (ROAD * 0.5 - 2.6) * (Math.random() < 0.5 ? 1 : -1);
    const lc = ROAD * 0.5 + lane * CELL;
    const c = new Car(vertical ? lc + off : along,
                      vertical ? along : lc + off,
                      vertical ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2));
    c.auto = true;
    c.speed = rnd(6, 11);
    const r = Math.random();
    c.kind = r < 0.34 ? "auto" : (r < 0.55 ? "truck" : "car");
    if (c.kind === "car") c.model = ["sedan", "taxi", "race", "police"][rint(0, 3)];
    cars.push(c);
    if (c.kind === "auto") addAutoMesh(c);
    else if (c.kind === "truck") addTruckMesh(c);
    else addCarMesh(c);
  }
}

const PERIM_MAT = markShared(new THREE.MeshLambertMaterial({ color: 0x8a94b0 }));
function addBuilding(x, z, w, d, h, col, simple) {
  let mat;
  if (simple) {
    mat = PERIM_MAT;
  } else {
    const texIdx = rint(0, 2);
    mat = new THREE.MeshLambertMaterial({
      color: col,
      map: WALL_TEX[texIdx].clone(),
      emissive: new THREE.Color(0xffd27a),
      emissiveMap: WALL_LIT[texIdx].clone(),
      emissiveIntensity: 0
    });
    mat.map.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 5)));
    mat.emissiveMap.repeat.copy(mat.map.repeat);
    mat.map.needsUpdate = true;
    mat.emissiveMap.needsUpdate = true;
  }

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = !simple;
  mesh.receiveShadow = true;
  worldGroup.add(mesh);

  // roof cap
  if (!simple) {
    const acMat = new THREE.MeshLambertMaterial({ color: 0x8e94a4 });
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 1.7), acMat);
    ac.position.set(x + rnd(-w * 0.22, w * 0.22), h + 0.75, z + rnd(-d * 0.22, d * 0.22));
    worldGroup.add(ac);
    if (h > 14) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5), acMat);
      ant.position.set(x + rnd(-w * 0.3, w * 0.3), h + 2.4, z + rnd(-d * 0.3, d * 0.3));
      worldGroup.add(ant);
    }
    // neon sign on a street-facing wall
    if (Math.random() < 0.55) {
      const sm = SIGN_MATS[rint(0, SIGN_MATS.length - 1)];
      const side = rint(0, 3);
      const sw = Math.min(w * 0.7, 7), sh = sw * 0.375;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), sm);
      const yy = rnd(3.5, Math.min(h - 2, 9));
      if (side === 0) { sign.position.set(x, yy, z - d / 2 - 0.06); sign.rotation.y = Math.PI; }
      else if (side === 1) { sign.position.set(x, yy, z + d / 2 + 0.06); }
      else if (side === 2) { sign.position.set(x - w / 2 - 0.06, yy, z); sign.rotation.y = -Math.PI / 2; }
      else { sign.position.set(x + w / 2 + 0.06, yy, z); sign.rotation.y = Math.PI / 2; }
      worldGroup.add(sign);
    }
    const roofMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(col).multiplyScalar(0.62) });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5), roofMat);
    roof.position.set(x, h + 0.2, z);
    roof.castShadow = true;
    worldGroup.add(roof);
  }

  buildings.push({ x, z, w, d, h, col, mesh, mat });
}

function addProp(pr) {
  if (pr.type === "tree") {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.2, 6),
      new THREE.MeshLambertMaterial({ color: 0x5a4630 }));
    trunk.position.y = 1.1; trunk.castShadow = true;
    g.add(trunk);
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x3f8a4e });
    for (const [r, y, o] of [[1.5, 3.1, 0], [1.05, 3.9, 0.4], [0.95, 2.7, -0.4]]) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leafMat);
      s.position.set(o * 0.5, y, o);
      s.castShadow = true;
      g.add(s);
    }
    g.position.set(pr.x, 0.2, pr.z);
    worldGroup.add(g);
  } else {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 6),
      new THREE.MeshLambertMaterial({ color: 0x3a4054 }));
    pole.position.y = 2.6; pole.castShadow = true;
    g.add(pole);
    const bulbMat = new THREE.MeshLambertMaterial({ color: 0xfff0c0, emissive: 0xffd27a, emissiveIntensity: 0.2 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
    bulb.position.y = 5.2;
    g.add(bulb);
    g.position.set(pr.x, 0.2, pr.z);
    worldGroup.add(g);
    pr.bulbMat = bulbMat;
    lampLights.push(pr);
  }
}

