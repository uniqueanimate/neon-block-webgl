/* Neon Block — fighters, block characters, poses, particles */
'use strict';
/* ---------------- entities ---------------- */
const SHIRTS = ["#ff5b3d", "#3aa8f0", "#9ade5b", "#c9a7ff", "#ffd166", "#ff6b9d", "#5ec8e8"];
const ATK = {
  punch: { startup: 0.09, active: 0.08, recover: 0.16, dmg: 6, reach: 2.0, cone: 1.0, kb: 1.6, stun: 0.22, meter: 8, shake: 3 },
  kick:  { startup: 0.19, active: 0.11, recover: 0.30, dmg: 12, reach: 2.5, cone: 0.9, kb: 4.2, stun: 0.34, meter: 12, shake: 7 },
  super: { startup: 0.26, active: 0.26, recover: 0.40, dmg: 26, reach: 3.6, cone: 3.2, kb: 7.5, stun: 0.7, meter: 0, shake: 16 }
};

class Fighter {
  constructor(x, z, kind) {
    this.x = x; this.z = z; this.y = 0;
    this.vx = 0; this.vz = 0;
    this.yaw = rnd(0, TAU);
    this.kind = kind;
    this.isPlayer = kind === "player";
    this.maxhp = kind === "player" ? 130 : kind === "cop" ? 70 : kind === "ped" ? 30 : 58;
    this.hp = this.maxhp;
    this.meter = 0;
    this.state = "idle";
    this.t = 0; this.anim = Math.random() * 9;
    this.walkPhase = 0;
    this.atk = null; this.stun = 0; this.blocking = false;
    this.hitFlash = 0; this.invuln = 0;
    this.combo = 0; this.comboT = 0;
    this.think = rnd(0, 0.6); this.cool = rnd(0.5, 1.6);
    this.shirt = kind === "player" ? "#ff5b3d"
      : kind === "cop" ? "#2f4d9e"
      : kind === "ped" ? SHIRTS[rint(0, SHIRTS.length - 1)]
      : ["#7a3cff", "#ff3d7f", "#2b2b3d", "#c93cff", "#ff8a3c", "#3cff9e"][rint(0, 5)];
    this.pants = kind === "cop" ? "#1d2438" : "#2b3350";
    this.skin = ["#f0bb8c", "#d99b6c", "#a86f45", "#8a5535"][rint(0, 3)];
    this.hair = ["#221830", "#3a1a1a", "#1a1a2a", "#5a3a1a"][rint(0, 3)];
    this.weapon = null; this.ammo = 0; this.reserve = 0; this.armed = false;
    this.seated = false;
    this.inv = {}; this.order = [];
    this.fireT = 0; this.reloadT = 0; this.aiming = false; this.recoil = 0;
    this.mesh = null;
  }
  get alive() { return this.state !== "ko"; }
  startAttack(name) {
    if (this.state === "attack" || this.state === "hit" || this.state === "ko" || this.state === "dodge") return false;
    const d = ATK[name];
    if (name === "super") {
      if (this.meter < 100) return false;
      this.meter = 0; game.flash = 0.45; sfx("super");
      burst(this.x, 1.2, this.z, 26, "#8ff0ff", 7, 1.0);
    } else sfx("whoosh");
    this.state = "attack";
    this.atk = { def: d, t: 0, hit: new Set(), name };
    this.blocking = false;
    return true;
  }
}

let player = null;
let npcs = [];

/* ---------------- character meshes ---------------- */
const GEO_CYL = markShared(new THREE.CylinderGeometry(1, 1, 1, 10));
const GEO_SPH = markShared(new THREE.SphereGeometry(1, 12, 10));
const GEO_BOX = markShared(new THREE.BoxGeometry(1, 1, 1));
const UPV = new THREE.Vector3(0, 1, 0);
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pd = new THREE.Vector3();

function placeBone(mesh, ax, ay, az, bx, by, bz, rad) {
  _pa.set(ax, ay, az); _pb.set(bx, by, bz);
  _pd.subVectors(_pb, _pa);
  const len = _pd.length() || 0.001;
  mesh.position.copy(_pa).add(_pb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UPV, _pd.normalize());
  mesh.scale.set(rad, len, rad);
  mesh.visible = true;
}

const FACE_TEX_CACHE = {};
function makeFaceTex(skin, hair) {
  const key = skin + "|" + hair;
  if (FACE_TEX_CACHE[key]) return FACE_TEX_CACHE[key];
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const x = c.getContext("2d");
  x.fillStyle = skin; x.fillRect(0, 0, 32, 32);
  // hair fringe
  x.fillStyle = hair; x.fillRect(0, 0, 32, 9);
  // eyes
  x.fillStyle = "#ffffff"; x.fillRect(6, 13, 7, 6); x.fillRect(19, 13, 7, 6);
  x.fillStyle = "#2b2340"; x.fillRect(9, 14, 3, 4); x.fillRect(22, 14, 3, 4);
  // brows + mouth
  x.fillStyle = hair; x.fillRect(6, 11, 7, 2); x.fillRect(19, 11, 7, 2);
  x.fillStyle = "#8a5a52"; x.fillRect(13, 23, 6, 2);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearFilter;
  FACE_TEX_CACHE[key] = t;
  return t;
}
function makeHairTex(hair) {
  const key = "hair|" + hair;
  if (FACE_TEX_CACHE[key]) return FACE_TEX_CACHE[key];
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const x = c.getContext("2d");
  x.fillStyle = hair; x.fillRect(0, 0, 32, 32);
  x.fillStyle = "rgba(255,255,255,.07)";
  for (let i = 0; i < 32; i += 4) x.fillRect(i, 0, 2, 32);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  FACE_TEX_CACHE[key] = t;
  return t;
}

function createCharMesh(f) {
  const g = new THREE.Group();
  const mk = (c) => new THREE.MeshLambertMaterial({ color: c });
  const mShirt = mk(f.shirt), mPants = mk(f.pants), mSkin = mk(f.skin), mShoe = mk(0x22242e);
  const B = {};
  const add = (n, geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); B[n] = m; return m; };
  add("torso", GEO_BOX, mShirt);
  add("armUL", GEO_BOX, mShirt); add("armUR", GEO_BOX, mShirt);
  add("armFL", GEO_BOX, mSkin); add("armFR", GEO_BOX, mSkin);
  add("thighL", GEO_BOX, mPants); add("thighR", GEO_BOX, mPants);
  add("shinL", GEO_BOX, mPants); add("shinR", GEO_BOX, mPants);
  add("footL", GEO_BOX, mShoe); add("footR", GEO_BOX, mShoe);
  // minecraft-style head: 6 materials, face on +z
  const hairTex = makeHairTex(f.hair);
  const faceTex = makeFaceTex(f.skin, f.hair);
  const sideMat = new THREE.MeshLambertMaterial({ map: hairTex });
  const topMat = new THREE.MeshLambertMaterial({ map: hairTex });
  const faceMat = new THREE.MeshLambertMaterial({ map: faceTex });
  const skinMat = new THREE.MeshLambertMaterial({ color: f.skin });
  const headMats = [sideMat, sideMat, topMat, skinMat, faceMat, sideMat];
  const head = new THREE.Mesh(GEO_BOX, headMats);
  head.castShadow = true;
  g.add(head);
  B.head = head;
  const gun = add("gun", GEO_BOX, mk(0x30343f));
  gun.visible = false;
  const blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.06;
  blob.renderOrder = 1;
  g.add(blob);
  B.blob = blob;
  g.userData.B = B;
  scene.add(g);
  return g;
}

function disposeCharMesh(f) {
  if (!f.mesh) return;
  scene.remove(f.mesh);
  f.mesh.traverse(o => {
    if (!o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) m.dispose();
  });
  f.mesh = null;
}

/* ---------------- gait ---------------- */
function footTarget(phase, cfg) {
  let u = (phase / TAU) % 1;
  if (u < 0) u += 1;
  if (u < cfg.duty) {
    const k = u / cfg.duty;
    return { x: lerp(cfg.stride / 2, -cfg.stride / 2, k), lift: 0 };
  }
  const k = (u - cfg.duty) / (1 - cfg.duty);
  const sm = k * k * (3 - 2 * k);
  return { x: lerp(-cfg.stride / 2, cfg.stride / 2, sm), lift: cfg.lift * Math.sin(Math.PI * k) };
}
function ik2(hx, hy, fx, fy, L1, L2, sign) {
  const dx = fx - hx, dy = fy - hy;
  let d = Math.hypot(dx, dy);
  d = clamp(d, Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.01);
  const base = Math.atan2(dy, dx);
  const ca = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const ang = base + sign * Math.acos(ca);
  return { x: hx + Math.cos(ang) * L1, y: hy + Math.sin(ang) * L1 };
}

/* ---------------- poses (model space: +x fwd, +y DOWN) ---------------- */
function poseFor(f) {
  const p = {
    lean: 0.05, hipY: -82, torsoLen: 82, headR: 27,
    armF: [0.34, 0.62], armB: [-0.4, 0.55],
    legF: [0.2, -0.08], legB: [-0.22, 0.12],
    hipX: 0, bob: 0, headTilt: 0, mouth: 0
  };
  const t = f.anim;
  if (f.seated) {
    p.hipY = -78; p.lean = 0.18;
    p.legF = [1.35, -1.45]; p.legB = [1.15, -1.35];
    p.armF = [1.15, 0.55]; p.armB = [1.05, 0.6];
    p.bob = 0;
    return p;
  }
  if (f.aiming && f.weapon && (f.state === "idle" || f.state === "walk" || f.state === "run")) {
    p.armF = [1.52, 0.10]; p.armB = [1.30, 0.42]; p.lean = 0.10;
    if (f.state !== "idle") {
      const s2 = Math.sin(f.walkPhase);
      p.legF = [0.45 * s2, -0.22]; p.legB = [-0.45 * s2, -0.22];
    }
    return p;
  }
  switch (f.state) {
    case "idle": {
      const s = Math.sin(t * 3.6);
      p.bob = s * 3;
      p.armF = [0.34 + s * 0.06, 0.62];
      p.armB = [-0.4 + s * 0.06, 0.55];
      break;
    }
    case "walk": case "run": {
      const run = f.state === "run";
      const cfg = run ? { stride: 62, lift: 21, duty: 0.42 } : { stride: 45, lift: 12, duty: 0.62 };
      const ph = f.walkPhase;
      const tF = footTarget(ph, cfg), tB = footTarget(ph + Math.PI, cfg);
      const L1 = 41, L2 = 41, maxR = L1 + L2 - 3;
      const rF = Math.sqrt(Math.max(16, maxR * maxR - tF.x * tF.x)) - tF.lift;
      const rB = Math.sqrt(Math.max(16, maxR * maxR - tB.x * tB.x)) - tB.lift;
      const hy = -Math.min(rF, rB);
      p.hipY = hy; p.bob = 0;
      p.legFPts = [ik2(0, hy, tF.x, -tF.lift, L1, L2, -1), { x: tF.x, y: -tF.lift }];
      p.legBPts = [ik2(0, hy, tB.x, -tB.lift, L1, L2, -1), { x: tB.x, y: -tB.lift }];
      const af = -tF.x / (cfg.stride / 2), ab = -tB.x / (cfg.stride / 2);
      const amp = run ? 0.95 : 0.6;
      p.armF = [0.3 + amp * af, 0.5 + (run ? 0.5 : 0.22) * Math.max(0, af)];
      p.armB = [0.3 + amp * ab, 0.5 + (run ? 0.5 : 0.22) * Math.max(0, ab)];
      p.lean = run ? 0.26 : 0.1;
      break;
    }
    case "block": {
      p.armF = [1.0, 1.5]; p.armB = [0.72, 1.32];
      p.lean = -0.1; p.legF = [0.3, -0.14]; p.legB = [-0.3, 0.16]; p.hipY = -76;
      break;
    }
    case "hit": {
      const k = clamp(f.stun / 0.35, 0, 1);
      p.lean = -0.36 * k; p.armF = [1.15, 0.35]; p.armB = [-1.15, 0.25];
      p.headTilt = -0.34 * k;
      break;
    }
    case "dodge": {
      p.legF = [1.1, -1.5]; p.legB = [0.6, -1.4];
      p.armF = [1.6, 1.2]; p.armB = [-1.4, 1.1]; p.hipY = -62;
      break;
    }
    case "attack": {
      const a = f.atk, d = a.def, k = a.t;
      let ext;
      if (k < d.startup) ext = -0.45 * (k / Math.max(0.001, d.startup));
      else if (k < d.startup + d.active) ext = 1;
      else ext = Math.max(0, 1 - (k - d.startup - d.active) / Math.max(0.001, d.recover));
      const e = Math.max(0, ext);
      if (a.name === "punch") {
        p.armF = [lerp(0.5, 1.6, ext), lerp(0.5, 0.02, e)];
        p.armB = [lerp(-0.3, -0.75, e), 0.75];
        p.lean = 0.05 + 0.22 * e; p.hipX = 7 * e;
      } else if (a.name === "kick") {
        p.legF = [lerp(0.2, 1.55, e), -0.1];
        p.legB = [-0.3, 0.06];
        p.lean = 0.05 - 0.34 * e;
        p.armF = [0.95, 0.65]; p.armB = [-0.95, 0.5];
        p.hipY = -82 + 10 * e;
      } else {
        p.armF = [lerp(0.5, 1.62, e), lerp(0.5, 0.0, e)];
        p.armB = [lerp(-0.3, 1.35, e), lerp(0.45, 0.1, e)];
        p.lean = 0.05 + 0.3 * e; p.hipX = 10 * e;
        p.legF = [0.34 + 0.2 * e, -0.08]; p.legB = [-0.4, 0.18];
      }
      break;
    }
    case "ko": {
      p.lean = -0.3; p.armF = [1.3, 0.2]; p.armB = [-1.4, 0.2];
      p.legF = [0.5, -0.2]; p.legB = [-0.5, -0.1];
      p.headTilt = -0.4;
      break;
    }
  }
  return p;
}

/* ---------------- character render ---------------- */
const _j = [];
for (let i = 0; i < 24; i++) _j.push({ x: 0, y: 0, z: 0 });

function placeBox(mesh, ax, ay, az, bx, by, bz, w, d) {
  _pa.set(ax, ay, az); _pb.set(bx, by, bz);
  _pd.subVectors(_pb, _pa);
  const len = _pd.length() || 0.001;
  mesh.position.copy(_pa).add(_pb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UPV, _pd.normalize());
  mesh.scale.set(w, len, d);
  mesh.visible = true;
}

function syncChar(f) {
  if (!f.mesh) return;
  const B = f.mesh.userData.B;
  const p = poseFor(f);
  const s = MS, cy = Math.cos(f.yaw), sy = Math.sin(f.yaw);
  const jn = (ox, oy, a1, l1, l2, a2) => {
    const j1x = ox + Math.sin(a1) * l1, j1y = oy + Math.cos(a1) * l1;
    const j2x = j1x + Math.sin(a1 + a2) * l2, j2y = j1y + Math.cos(a1 + a2) * l2;
    return [{ x: j1x, y: j1y }, { x: j2x, y: j2y }];
  };
  const hipX = p.hipX, hipY = p.hipY - p.bob;
  const chestX = hipX + Math.sin(p.lean) * p.torsoLen;
  const chestY = hipY - Math.cos(p.lean) * p.torsoLen;
  const headX = chestX + Math.sin(p.lean * 1.3) * (p.headR + 2);
  const headY = chestY - Math.cos(p.lean * 1.3) * (p.headR + 2) + p.bob * 0.3;
  const shX = chestX + Math.sin(p.lean) * 12, shY = chestY + Math.cos(p.lean) * 12;
  const armA = jn(shX, shY, p.armF[0], 41, 40, p.armF[1]);
  const armB2 = jn(shX, shY, p.armB[0], 41, 40, p.armB[1]);
  const legA = p.legFPts || jn(hipX, hipY, p.legF[0], 41, 41, p.legF[1]);
  const legB2 = p.legBPts || jn(hipX, hipY, p.legB[0], 41, 41, p.legB[1]);

  const put = (idx, lx, ly, lz) => {
    const o = _j[idx];
    o.x = f.x + (lx * sy + lz * cy) * s;
    o.y = f.y + (-ly) * s;
    o.z = f.z + (lx * cy - lz * sy) * s;
    return o;
  };
  const LA = 37, LL = 14;   // arm / leg lateral offset (model px)
  const hipC = put(0, hipX, hipY, 0);
  const chestC = put(1, chestX, chestY, 0);
  const headC = put(2, headX, headY, 0);
  const shFL = put(3, shX + 8, shY, LA), shFR = put(4, shX - 8, shY, -LA);
  const hipFL = put(5, hipX + 8, hipY, LL), hipFR = put(6, hipX - 8, hipY, -LL);
  const aF0 = put(7, armA[0].x, armA[0].y, LA), aF1 = put(8, armA[1].x, armA[1].y, LA);
  const aB0 = put(9, armB2[0].x, armB2[0].y, -LA), aB1 = put(10, armB2[1].x, armB2[1].y, -LA);
  const lF0 = put(11, legA[0].x, legA[0].y, LL), lF1 = put(12, legA[1].x, legA[1].y, LL);
  const lB0 = put(13, legB2[0].x, legB2[0].y, -LL), lB1 = put(14, legB2[1].x, legB2[1].y, -LL);

  const ko = f.state === "ko";
  f.mesh.position.set(0, 0, 0);
  f.mesh.rotation.set(0, 0, 0);

  // torso block (hip -> chest)
  placeBox(B.torso, hipC.x, hipC.y, hipC.z, chestC.x, chestC.y, chestC.z, 0.52, 0.28);

  // head block: sits on the chest, faces the character's forward
  const hs = p.headR * s * 2;              // full cube size
  B.head.position.set(headC.x, headC.y, headC.z);
  B.head.scale.set(hs, hs, hs);
  B.head.rotation.set(0, f.yaw, ko ? -1.2 : 0);
  B.head.visible = true;

  // arms
  placeBox(B.armUL, shFL.x, shFL.y, shFL.z, aF0.x, aF0.y, aF0.z, 0.24, 0.24);
  placeBox(B.armFL, aF0.x, aF0.y, aF0.z, aF1.x, aF1.y, aF1.z, 0.22, 0.22);
  placeBox(B.armUR, shFR.x, shFR.y, shFR.z, aB0.x, aB0.y, aB0.z, 0.24, 0.24);
  placeBox(B.armFR, aB0.x, aB0.y, aB0.z, aB1.x, aB1.y, aB1.z, 0.22, 0.22);

  // legs
  placeBox(B.thighL, hipFL.x, hipFL.y, hipFL.z, lF0.x, lF0.y, lF0.z, 0.26, 0.26);
  placeBox(B.shinL, lF0.x, lF0.y, lF0.z, lF1.x, lF1.y, lF1.z, 0.24, 0.24);
  placeBox(B.thighR, hipFR.x, hipFR.y, hipFR.z, lB0.x, lB0.y, lB0.z, 0.26, 0.26);
  placeBox(B.shinR, lB0.x, lB0.y, lB0.z, lB1.x, lB1.y, lB1.z, 0.24, 0.24);

  // feet: small blocks pointing forward
  const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
  placeBox(B.footL, lF1.x, Math.max(0.07, lF1.y), lF1.z, lF1.x + fx * 0.24, Math.max(0.06, lF1.y), lF1.z + fz * 0.24, 0.24, 0.22);
  placeBox(B.footR, lB1.x, Math.max(0.07, lB1.y), lB1.z, lB1.x + fx * 0.24, Math.max(0.06, lB1.y), lB1.z + fz * 0.24, 0.24, 0.22);

  B.blob.position.set(f.x, 0.06, f.z);
  B.blob.visible = !ko;

  const showGun = f.weapon && f.armed;
  B.gun.visible = !!showGun;
  if (showGun) {
    placeBox(B.gun, aF1.x, aF1.y, aF1.z, aF1.x + fx * 0.42, aF1.y + 0.02, aF1.z + fz * 0.42, 0.08, 0.11);
  }
  const dist = Math.hypot(f.x - cam.x, f.z - cam.z);
  const shadowOn = f.isPlayer || dist < 9;
  for (const k in B) B[k].castShadow = shadowOn;
  if (f.hitFlash > 0) {
    if (!B.torso.material.emissive) B.torso.material.emissive = new THREE.Color();
    B.torso.material.emissive.setRGB(f.hitFlash * 3, f.hitFlash * 3, f.hitFlash * 3);
  } else if (B.torso.material.emissive) {
    B.torso.material.emissive.setRGB(0, 0, 0);
  }
}

/* ---------------- screen projection for fx ---------------- */
const _pv = new THREE.Vector3();
function project(x, y, z) {
  _pv.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const depth = -_pv.z;
  if (depth < 0.3) return null;
  _pv.applyMatrix4(camera.projectionMatrix);
  return { x: (_pv.x * 0.5 + 0.5) * W, y: (-_pv.y * 0.5 + 0.5) * H, z: depth };
}

/* ---------------- particles ---------------- */
const particles = [], popups = [];
function burst(x, y, z, n, col, spd, life) {
  const p = project(x, y, z);
  if (!p) return;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), s2 = rnd(spd * 8, spd * 42) * (30 / Math.max(6, p.z));
    particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * s2, vy: Math.sin(a) * s2 - 40,
      life: rnd(life * 0.5, life), max: life, r: rnd(2, 6), col, g: 520 });
  }
}
function popup(x, y, z, text, col, life) {
  const p = project(x, y, z);
  if (!p) return;
  popups.push({ x: p.x, y: p.y, text, col, life, max: life });
}
function updateFX(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt; p.y -= 55 * dt;
    if (p.life <= 0) popups.splice(i, 1);
  }
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) tracers.splice(i, 1);
  }
}
function drawFX() {
  for (const p of particles) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.4 + a * 0.6), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "center";
  for (const p of popups) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = "900 32px 'Trebuchet MS', sans-serif";
    ctx.lineJoin = "round"; ctx.lineWidth = 7;
    ctx.strokeStyle = OUT; ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  for (const tr of tracers) {
    const a = project(tr.x1, tr.y1, tr.z1), b2 = project(tr.x2, tr.y2, tr.z2);
    if (!a || !b2) continue;
    ctx.globalAlpha = clamp(tr.life / tr.max, 0, 1);
    ctx.strokeStyle = tr.col; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

