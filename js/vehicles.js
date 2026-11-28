/* Neon Block — Car class, vehicle meshes, GLB loader */
'use strict';
/* ---------------- cars ---------------- */
const CAR_COLORS = [0xd64454, 0x3a76d6, 0xf2c44a, 0x48be84, 0xdcdce4, 0x7e5cc8, 0xf0823c];
class Car {
  constructor(x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw;
    this.speed = 0; this.driver = null; this.parked = false;
    this.col = CAR_COLORS[rint(0, CAR_COLORS.length - 1)];
    this.mesh = null;
    this.auto = false;
    this.isBike = false;
    this.lean = 0;
    this.wheelie = 0;
  }
  update(dt, inp) {
    if (this.isBike && this.driver) {
      const acc = inp.up ? 26 : (inp.down ? -16 : 0);
      this.speed += acc * dt;
      this.speed *= (1 - 0.75 * dt);
      this.speed = clamp(this.speed, -7, 34);
      const steer = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
      const k = clamp(Math.abs(this.speed) / 9, 0, 1);
      this.yaw += steer * 2.35 * k * dt * (this.speed >= 0 ? 1 : -1);
      this.lean = lerp(this.lean, steer * k * 0.55, Math.min(1, 8 * dt));
      this.wheelie = lerp(this.wheelie, (inp.up && this.speed < 14) ? 0.30 : 0, Math.min(1, 6 * dt));
      const nx = this.x + Math.sin(this.yaw) * this.speed * dt;
      const nz = this.z + Math.cos(this.yaw) * this.speed * dt;
      const test = { x: nx, z: nz };
      if (resolveCollision(test, 1.0)) {
        this.speed *= -0.2; this.x = test.x; this.z = test.z;
        if (Math.abs(this.speed) > 6) { game.shake = Math.max(game.shake, 7); sfx("car"); }
      } else { this.x = nx; this.z = nz; }
      this.x = clamp(this.x, 1, WORLD_MAX - 1);
      this.z = clamp(this.z, 1, WORLD_MAX - 1);
      return;
    }
    if (this.auto && !this.driver) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const px = this.x, pz = this.z;
      this.x += fx * this.speed * dt;
      this.z += fz * this.speed * dt;
      if (solidAt(this.x, this.z, 1.6)) { this.x = px; this.z = pz; this.speed = 0.4; return; }
      if (Math.abs(fx) > 0.5) {
        if (this.x < 2) this.x = WORLD_MAX - 2;
        else if (this.x > WORLD_MAX - 2) this.x = 2;
      } else {
        if (this.z < 2) this.z = WORLD_MAX - 2;
        else if (this.z > WORLD_MAX - 2) this.z = 2;
      }
      return;
    }
    if (this.driver) {
      const acc = inp.up ? 26 : (inp.down ? -20 : 0);
      this.speed += acc * dt;
      this.speed *= (1 - 1.1 * dt);
      if (Math.abs(this.speed) < 0.05) this.speed = 0;
      this.speed = clamp(this.speed, -10, 30);
      const st = clamp(Math.abs(this.speed) / 6, 0, 1);
      this.yaw += ((inp.left ? 1 : 0) - (inp.right ? 1 : 0)) * 1.9 * st * dt * (this.speed >= 0 ? 1 : -1);
    } else {
      this.speed *= (1 - 3 * dt);
      if (Math.abs(this.speed) < 0.05) this.speed = 0;
    }
    const nx = this.x + Math.sin(this.yaw) * this.speed * dt;
    const nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    const test = { x: nx, z: nz };
    if (resolveCollision(test, 1.4)) {
      this.speed *= -0.25; this.x = test.x; this.z = test.z;
      if (Math.abs(this.speed) > 6) { game.shake = Math.max(game.shake, 6); sfx("car"); }
    } else { this.x = nx; this.z = nz; }
    this.x = clamp(this.x, 1, WORLD_MAX - 1);
    this.z = clamp(this.z, 1, WORLD_MAX - 1);
  }
}
function addAutoMesh(c) {
  const g = new THREE.Group();
  const yellow = new THREE.MeshLambertMaterial({ color: 0xf2c81e });
  const green = new THREE.MeshLambertMaterial({ color: 0x1f7a3c });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1a1c26 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 2.1), yellow);
  body.position.y = 0.85; body.castShadow = true; g.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 2.15), green);
  roof.position.y = 1.62; roof.castShadow = true; g.add(roof);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 0.12), dark);
  back.position.set(0, 1.15, -1.02); g.add(back);
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.16, 10);
  for (const [wx, wz] of [[0, 0.95], [0.62, -0.7], [-0.62, -0.7]]) {
    const w = new THREE.Mesh(wheelGeo, dark);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }
  g.position.set(c.x, 0, c.z); g.rotation.y = c.yaw;
  worldGroup.add(g);
  c.mesh = g;
}

function addTruckMesh(c) {
  const g = new THREE.Group();
  const cabCol = [0xd8452f, 0x2f7ad8, 0x2fae6a, 0xd8a12f][rint(0, 3)];
  const cabMat = new THREE.MeshLambertMaterial({ color: cabCol });
  const boxMat = new THREE.MeshLambertMaterial({ color: 0xdfe3ea });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1a1c26 });
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 1.9), cabMat);
  cab.position.set(0, 1.35, 2.1); cab.castShadow = true; g.add(cab);
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.4, 5.0), boxMat);
  cargo.position.set(0, 1.7, -1.3); cargo.castShadow = true; g.add(cargo);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.35, 5.02), new THREE.MeshLambertMaterial({ color: 0xd8452f }));
  stripe.position.set(0, 1.0, -1.3); g.add(stripe);
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.3, 12);
  for (const [wx, wz] of [[1.02, 2.0], [-1.02, 2.0], [1.02, -1.2], [-1.02, -1.2], [1.02, -2.6], [-1.02, -2.6]]) {
    const w = new THREE.Mesh(wheelGeo, dark);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.46, wz);
    g.add(w);
  }
  g.position.set(c.x, 0, c.z); g.rotation.y = c.yaw;
  worldGroup.add(g);
  c.mesh = g;
}

function addBikeMesh(b) {
  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  const dark = new THREE.MeshLambertMaterial({ color: 0x14161f });
  const chrome = new THREE.MeshLambertMaterial({ color: 0xb9c0cc });
  const body = new THREE.MeshLambertMaterial({ color: b.col });
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.14, 14);
  for (const wz of [0.82, -0.82]) {
    const w = new THREE.Mesh(wheelGeo, dark);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, 0.4, wz);
    w.castShadow = true;
    g.add(w);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 10), chrome);
    rim.rotation.z = Math.PI / 2; rim.position.set(0, 0.4, wz);
    g.add(rim);
  }
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.95), body);
  tank.position.set(0, 0.82, 0.12); tank.castShadow = true; g.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.62), dark);
  seat.position.set(0, 0.95, -0.42); g.add(seat);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 6), chrome);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.08, 0.5); g.add(bar);
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.1), chrome);
  fork.position.set(0, 0.72, 0.7); fork.rotation.x = 0.25; g.add(fork);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), lightMat);
  light.position.set(0, 1.02, 0.72); g.add(light);

  // rider (hidden until someone rides)
  const rider = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.72, 8), new THREE.MeshLambertMaterial({ color: b.riderCol || 0xff5b3d }));
  rBody.position.set(0, 1.38, -0.18); rBody.rotation.x = 0.22; rBody.castShadow = true;
  rider.add(rBody);
  const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf0bb8c }));
  rHead.position.set(0, 1.86, -0.05); rHead.castShadow = true;
  rider.add(rHead);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), new THREE.MeshLambertMaterial({ color: 0x22283c }));
  helm.position.set(0, 1.9, -0.05); helm.scale.set(1, 0.85, 1);
  rider.add(helm);
  const armMat = new THREE.MeshLambertMaterial({ color: b.riderCol || 0xff5b3d });
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.66, 6), armMat);
    arm.position.set(sx * 0.24, 1.42, 0.24);
    arm.rotation.set(1.05, 0, sx * 0.16);
    rider.add(arm);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.72, 6), new THREE.MeshLambertMaterial({ color: 0x2b3350 }));
    leg.position.set(sx * 0.22, 0.78, -0.16);
    leg.rotation.set(-0.5, 0, sx * 0.1);
    rider.add(leg);
  }
  rider.visible = false;
  g.add(rider);
  g.position.set(b.x, 0, b.z);
  g.rotation.set(0, b.yaw, 0);
  worldGroup.add(g);
  b.mesh = g;
  b.riderMesh = rider;
}


/* ---------------- merged-geometry vehicle bodies ---------------- */
const VERT_MAT = markShared(new THREE.MeshLambertMaterial({ vertexColors: true }));
const GLASS_MAT = markShared(new THREE.MeshLambertMaterial({
  vertexColors: true, transparent: true, opacity: 0.52,
  depthWrite: false, side: THREE.DoubleSide
}));

function mergeBoxes(boxes) {
  const pos = [], nor = [], col = [];
  for (const b of boxes) {
    const g = new THREE.BoxGeometry(b.w, b.h, b.d);
    const p = g.attributes.position, n = g.attributes.normal;
    const c = new THREE.Color(b.c);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + b.x, p.getY(i) + b.y, p.getZ(i) + b.z);
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return geo;
}
function mergeWheels(rad, wide, xs, zs, col) {
  const pos = [], nor = [], cols = [];
  const c = new THREE.Color(col);
  for (const wx of xs) for (const wz of zs) {
    const g = new THREE.CylinderGeometry(rad, rad, wide, 14);
    g.rotateZ(Math.PI / 2);
    g.translate(wx, rad, wz);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      cols.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  return geo;
}

const CAR_GEO_CACHE = {};
function carGeometry(col) {
  if (CAR_GEO_CACHE[col]) return CAR_GEO_CACHE[col];
  const body = col, dark = 0x22252e, glass = 0x33445e, chrome = 0xc2c8d4;
  const geo = mergeBoxes([
    { w: 1.86, h: 0.46, d: 4.20, x: 0, y: 0.54, z: 0, c: body },
    { w: 1.80, h: 0.30, d: 1.35, x: 0, y: 0.88, z: 1.35, c: body },
    { w: 1.78, h: 0.28, d: 1.05, x: 0, y: 0.88, z: -1.55, c: body },
    { w: 1.74, h: 0.52, d: 1.95, x: 0, y: 1.00, z: -0.05, c: body },
    { w: 1.66, h: 0.46, d: 1.80, x: 0, y: 1.32, z: -0.05, c: glass },
    { w: 1.70, h: 0.10, d: 1.55, x: 0, y: 1.56, z: -0.05, c: body },
    { w: 1.90, h: 0.20, d: 0.30, x: 0, y: 0.44, z: 2.10, c: dark },
    { w: 1.90, h: 0.20, d: 0.30, x: 0, y: 0.44, z: -2.10, c: dark },
    { w: 0.34, h: 0.16, d: 0.08, x: 0.62, y: 0.82, z: 2.12, c: 0xfff6d0 },
    { w: 0.34, h: 0.16, d: 0.08, x: -0.62, y: 0.82, z: 2.12, c: 0xfff6d0 },
    { w: 0.30, h: 0.14, d: 0.08, x: 0.64, y: 0.80, z: -2.12, c: 0xff3b30 },
    { w: 0.30, h: 0.14, d: 0.08, x: -0.64, y: 0.80, z: -2.12, c: 0xff3b30 }
  ]);
  geo.userData.wheels = mergeWheels(0.37, 0.30, [0.88, -0.88], [1.35, -1.35], 0x15171f);
  CAR_GEO_CACHE[col] = geo;
  return geo;
}


/* ---------------- GLB model loader (geometry only) ---------------- */
const CAR_MODELS = {};   // name -> { geo, wheels, h }
const MODEL_COLOURS = { sedan: 0xc0392b, taxi: 0xe0a80c, police: 0x2b3a5e, race: 0xe8622a };
const GLASS_COLOUR = 0x9fc4e0;

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function readAcc(json, bin, idx) {
  const a = json.accessors[idx];
  const bv = json.bufferViews[a.bufferView];
  const start = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const cs = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
  const nc = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const stride = bv.byteStride || cs * nc;
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const out = new Float32Array(a.count * nc);
  for (let i = 0; i < a.count; i++) {
    for (let c = 0; c < nc; c++) {
      const p = start + i * stride + c * cs;
      let v = 0;
      if (a.componentType === 5126) v = dv.getFloat32(p, true);
      else if (a.componentType === 5123) v = dv.getUint16(p, true);
      else if (a.componentType === 5125) v = dv.getUint32(p, true);
      else if (a.componentType === 5121) v = dv.getUint8(p);
      else if (a.componentType === 5122) v = dv.getInt16(p, true);
      out[i * nc + c] = v;
    }
  }
  return { data: out, nc: nc, count: a.count };
}
function loadCarModel(name, data) {
  if (CAR_MODELS[name]) return CAR_MODELS[name];
  const bytes = typeof data === "string" ? b64ToBytes(data) : data;
  const dv = new DataView(bytes.buffer);
  let off = 12, json = null, bin = null;
  while (off < bytes.length) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    const start = off + 8;
    if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(bytes.subarray(start, start + len)));
    else if (type === 0x004E4942) bin = bytes.subarray(start, start + len);
    off = start + len;
  }
  if (!json || !bin) return null;

  const baseCol = new THREE.Color(MODEL_COLOURS[name] || 0x999999);
  const glassCol = new THREE.Color(GLASS_COLOUR);
  const pos = [], nor = [], col = [], idxs = [], glassIdxs = [];
  const isGlassVert = [];
  let vcount = 0;
  let minY = 1e9, maxY = -1e9;

  // first pass: bounds
  for (const n of json.nodes) {
    const prim = json.meshes[n.mesh].primitives[0];
    const p = readAcc(json, bin, prim.attributes.POSITION);
    const t = n.translation || [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      const y = p.data[i * 3 + 1] + t[1];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const h = maxY - minY;

  for (const n of json.nodes) {
    const prim = json.meshes[n.mesh].primitives[0];
    const P = readAcc(json, bin, prim.attributes.POSITION);
    const N = readAcc(json, bin, prim.attributes.NORMAL);
    const I = readAcc(json, bin, prim.indices);
    const t = n.translation || [0, 0, 0];
    const isWheel = /wheel/i.test(n.name || "");
    const start = vcount;
    for (let i = 0; i < P.count; i++) {
      const x = P.data[i * 3] + t[0], y = P.data[i * 3 + 1] + t[1], z = P.data[i * 3 + 2] + t[2];
      pos.push(x, y, z);
      const nx = N.data[i * 3], ny = N.data[i * 3 + 1], nz = N.data[i * 3 + 2];
      nor.push(nx, ny, nz);
      // cheap "glass" band: side/front vertical surfaces in the cabin height range
      const rel = (y - minY) / Math.max(0.01, h);
      const vertical = Math.abs(ny) < 0.55;
      const glass = !isWheel && h > 0.95 && vertical && rel > 0.52 && rel < 0.80 && Math.abs(ny) < 0.42;
      const c = glass ? glassCol : baseCol;
      col.push(c.r, c.g, c.b);
      isGlassVert.push(glass);
    }
    for (let i = 0; i < I.count; i += 3) {
      const a = I.data[i], b2 = I.data[i + 1], c2 = I.data[i + 2];
      const allGlass = isGlassVert[start + a] && isGlassVert[start + b2] && isGlassVert[start + c2];
      const tgt = allGlass ? glassIdxs : idxs;
      tgt.push(start + a, start + b2, start + c2);
    }
    vcount += P.count;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idxs);
  geo.computeBoundingBox();
  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute("position", geo.attributes.position);
  glassGeo.setAttribute("normal", geo.attributes.normal);
  glassGeo.setAttribute("color", geo.attributes.color);
  glassGeo.setIndex(glassIdxs);
  const bb = geo.boundingBox;
  // scale to ~3.6 m long, drop to the ground
  const len = bb.max.z - bb.min.z;
  const s = 4.6 / Math.max(0.1, len);
  geo.scale(s, s, s);
  geo.translate(0, -bb.min.y * s, 0);
  glassGeo.scale(s, s, s);
  glassGeo.translate(0, -bb.min.y * s, 0);
  geo.computeBoundingBox();

  const model = { geo: geo, glassGeo: glassGeo, height: h * s, len: len * s };
  CAR_MODELS[name] = model;
  return model;
}
const CAR_MODEL_NAMES = ["sedan", "police", "race", "taxi"];
async function loadAllModels() {
  await Promise.all(CAR_MODEL_NAMES.map(async (name) => {
    try {
      const res = await fetch("assets/models/" + name + ".glb", { cache: "force-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      loadCarModel(name, new Uint8Array(await res.arrayBuffer()));
    } catch (err) {
      console.warn("[models] " + name + ".glb could not be loaded - using fallback body", err);
    }
  }));
}

function addCarMesh(c) {
  const g = new THREE.Group();
  const model = c.model && CAR_MODELS[c.model];
  if (model) {
    const m = new THREE.Mesh(model.geo, VERT_MAT);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    if (model.glassGeo && model.glassGeo.index && model.glassGeo.index.count > 0) {
      const gl = new THREE.Mesh(model.glassGeo, GLASS_MAT);
      gl.renderOrder = 2;
      g.add(gl);
    }
    g.position.set(c.x, 0, c.z);
    g.rotation.y = c.yaw;
    worldGroup.add(g);
    c.mesh = g;
    return;
  }
  const geo = carGeometry(c.col);
  const body = new THREE.Mesh(geo, VERT_MAT);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  const wheels = new THREE.Mesh(geo.userData.wheels, VERT_MAT);
  wheels.castShadow = true;
  g.add(wheels);
  const drv = new THREE.Mesh(mergeBoxes([
    { w: 0.46, h: 0.44, d: 0.32, x: 0, y: 1.18, z: 0.1, c: 0x2a3350 },
    { w: 0.34, h: 0.34, d: 0.34, x: 0, y: 1.56, z: 0.1, c: 0xd9a877 }
  ]), VERT_MAT);
  drv.visible = false;
  g.add(drv);
  g.position.set(c.x, 0, c.z);
  g.rotation.y = c.yaw;
  worldGroup.add(g);
  c.mesh = g; c.driverMesh = drv;
}

