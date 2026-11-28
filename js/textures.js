/* Neon Block — procedural canvas textures, neon signs, asphalt */
'use strict';
/* ---------------- textures ---------------- */
function makeAsphalt() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#3e4149"; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    const g = 46 + Math.random() * 40;
    x.fillStyle = "rgba(" + (g | 0) + "," + (g | 0) + "," + ((g + 8) | 0) + ",.55)";
    x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(90, 90);
  t.anisotropy = 4;
  return t;
}
function makeWallTex(lit) {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const x = c.getContext("2d");
  // base: white walls for the colour map, pure black for the emissive map
  x.fillStyle = lit ? "#000000" : "#ffffff";
  x.fillRect(0, 0, 64, 128);
  for (let r = 0; r < 8; r++) {
    for (let k = 0; k < 3; k++) {
      const wx = 8 + k * 20, wy = 9 + r * 15;
      if (lit) {
        if (Math.random() < 0.42) {
          const warm = Math.random() < 0.82;
          x.fillStyle = warm
            ? "rgb(" + (255) + "," + (176 + Math.random() * 40 | 0) + "," + (96 + Math.random() * 40 | 0) + ")"
            : "rgb(" + (140 + Math.random() * 40 | 0) + "," + (220 + Math.random() * 35 | 0) + ",255)";
          x.fillRect(wx, wy, 8, 7);
        }
      } else {
        x.fillStyle = "rgba(30,36,52,.9)";
        x.fillRect(wx, wy, 8, 7);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function makeBlobTex() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, "rgba(0,0,0,.62)");
  g.addColorStop(0.55, "rgba(0,0,0,.30)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const BLOB_MAT = markShared(new THREE.MeshBasicMaterial({ map: makeBlobTex(), transparent: true, depthWrite: false, opacity: 0.55 }));
const BLOB_GEO = markShared(new THREE.PlaneGeometry(1.25, 1.25));
const SIGN_WORDS = [["CHAI", "#ff9a3d"], ["PAAN", "#4dff9e"], ["DHABA", "#ffd24d"],
  ["MITHAAI", "#ff4d8d"], ["SABZI", "#7dff4d"], ["MEDICAL", "#4de1ff"], ["HOTEL", "#b06bff"],
  ["REPAIR", "#ff7a3d"], ["TYRE", "#ff3d6e"], ["NEON", "#3dd6ff"], ["चाय", "#ff9a3d"], ["पान", "#4dff9e"]];
function makeSignTex(word, col) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 96;
  const x = c.getContext("2d");
  x.clearRect(0, 0, 256, 96);
  x.font = "900 54px 'Trebuchet MS', sans-serif";
  x.textAlign = "center"; x.textBaseline = "middle";
  x.shadowColor = col; x.shadowBlur = 26;
  x.fillStyle = col;
  x.fillText(word, 128, 50);
  x.shadowBlur = 10; x.fillStyle = "#ffffff";
  x.globalAlpha = 0.85; x.fillText(word, 128, 50);
  const t = new THREE.CanvasTexture(c);
  return t;
}
const SIGN_MATS = SIGN_WORDS.map(w => markShared(new THREE.MeshBasicMaterial({
  map: makeSignTex(w[0], w[1]), transparent: true, depthWrite: false, side: THREE.DoubleSide
})));
const WALL_TEX = [makeWallTex(false), makeWallTex(false), makeWallTex(false)];
const WALL_LIT = [makeWallTex(true), makeWallTex(true), makeWallTex(true)];
const ASPHALT = makeAsphalt();

