/* Neon Block — constants, helpers, audio, shared game state */
'use strict';







/* vehicle models are fetched from assets/models/*.glb at boot (see loadAllModels) */
















"use strict";
/* =====================================================================
   NEON BLOCK 3D (WebGL / three.js) — open city street brawler
   Self-contained: three.js is inlined above this script.
   ===================================================================== */

const W = 1280, H = 720;
const glCanvas = document.getElementById("gl");
const uiCanvas = document.getElementById("ui");
const ctx = uiCanvas.getContext("2d");
const OUT = "#0e0a18";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const rgb = (c, a) => a === undefined ? "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")"
  : "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")";

/* ---------------- audio ---------------- */
let AC = null, MAS = null;
function initAudio() {
  if (AC) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    AC = new C(); MAS = AC.createGain(); MAS.gain.value = 0.28; MAS.connect(AC.destination);
  } catch (e) { AC = null; }
}
function tone(f, d, type, vol, to) {
  if (!AC) return;
  const t0 = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type || "sine";
  o.frequency.setValueAtTime(f, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(24, to), t0 + d);
  g.gain.setValueAtTime(vol || 0.2, t0);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + d);
  o.connect(g); g.connect(MAS); o.start(t0); o.stop(t0 + d + 0.03);
}
function noise(d, vol, freq, q) {
  if (!AC) return;
  const len = Math.max(1, Math.floor(AC.sampleRate * d));
  const buf = AC.createBuffer(1, len, AC.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
  const s = AC.createBufferSource(); s.buffer = buf;
  const bp = AC.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = q || 1;
  const g = AC.createGain(); g.gain.value = vol;
  s.connect(bp); bp.connect(g); g.connect(MAS); s.start();
}
const SFX = {
  punch() { noise(0.07, 0.36, 620, 0.9); tone(170, 0.09, "square", 0.12, 80); },
  kick() { noise(0.1, 0.45, 320, 0.8); tone(95, 0.14, "sine", 0.26, 48); },
  hit() { noise(0.11, 0.42, 800, 1.1); tone(240, 0.1, "square", 0.12, 110); },
  block() { tone(820, 0.07, "square", 0.14, 1020); noise(0.05, 0.18, 2800, 2); },
  whoosh() { noise(0.14, 0.1, 1200, 0.7); },
  dodge() { noise(0.18, 0.14, 700, 0.6); tone(420, 0.14, "sine", 0.07, 700); },
  super() { tone(160, 0.5, "sawtooth", 0.18, 980); noise(0.4, 0.18, 720, 0.6); },
  ko() { tone(300, 0.7, "sawtooth", 0.2, 60); noise(0.35, 0.24, 260, 0.5); },
  ui() { tone(660, 0.07, "square", 0.13, 880); },
  car() { tone(90, 0.25, "sawtooth", 0.09, 140); },
  horn() { tone(392, 0.28, "square", 0.14); tone(523, 0.28, "square", 0.1); },
  cash() { tone(880, 0.08, "square", 0.12); setTimeout(() => tone(1320, 0.1, "square", 0.1), 70); },
  siren() { tone(720, 0.35, "square", 0.1, 540); },
  pistol() { noise(0.09, 0.42, 900, 1.2); tone(220, 0.09, "square", 0.16, 90); },
  rifle() { noise(0.06, 0.36, 1500, 1.4); tone(300, 0.06, "square", 0.12, 130); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, "square", 0.15), i * 110)); }
};
const sfx = (n) => { if (SFX[n]) SFX[n](); };

/* ---------------- world data ---------------- */
const ROAD = 15, BLOCK = 33, CELL = ROAD + BLOCK, GRID = 5;
const WORLD_MAX = ROAD + GRID * CELL;
const MS = 0.0092;               // model px -> metres
const buildings = [], props = [], cars = [], pickups = [], tracers = [];
const BCOL = [0x6b748e, 0x77708a, 0x606c86, 0x7d736a, 0x687a78, 0x7d6875, 0x616b88, 0x747490, 0x5c6888, 0x7a6e66];

const WEAPONS = {
  pistol: { id: "pistol", name: "PISTOL", dmg: 24, rate: 0.26, spread: 0.012, mag: 12, reserve: 60, kick: 2.4, col: "#ffe9a8" },
  rifle:  { id: "rifle",  name: "RIFLE",  dmg: 13, rate: 0.095, spread: 0.030, mag: 30, reserve: 120, kick: 1.5, col: "#ffd27a" },
  smg:    { id: "smg",    name: "SMG",    dmg: 9,  rate: 0.075, spread: 0.045, mag: 40, reserve: 200, kick: 1.1, col: "#9fe8ff" },
  shotgun:{ id: "shotgun",name: "SHOTGUN",dmg: 34, rate: 0.62,  spread: 0.075, mag: 8,  reserve: 48,  kick: 4.5, col: "#ffb066", pellets: 6 },
  sniper: { id: "sniper", name: "SNIPER", dmg: 70, rate: 1.05,  spread: 0.004, mag: 5,  reserve: 25,  kick: 6.0, col: "#b0e0ff", scope: true }
};

const game = {
  state: "title", time: 0, hitstop: 0, shake: 0, flash: 0,
  thugsLeft: 6, message: null, msgT: 0, attackers: 0,
  tod: 0.34, money: 0, wanted: 0, wantedTimer: 0, copTimer: 0,
  inCar: null, driving: false, hitmark: 0, shootKick: 0, mapOpen: false
};

