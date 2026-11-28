/* Neon Block — solid queries and body push-out */
'use strict';
/* ---------------- collision ---------------- */
function solidAt(x, z, r) {
  for (const b of buildings) {
    if (Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r) return true;
  }
  return false;
}
function resolveCollision(e, rad) {
  const r = rad || 0.55;
  let hit = false;
  if (!(e.isPlayer && game.driving)) {
    for (const c of cars) {
      if (c === game.inCar) continue;
      const dx = e.x - c.x, dz = e.z - c.z;
      const d = Math.hypot(dx, dz);
      const rr = (c.isBike ? 0.85 : (c.kind === "truck" ? 2.6 : 1.7)) + r;
      if (d < rr && d > 0.0001) {
        e.x = c.x + (dx / d) * rr;
        e.z = c.z + (dz / d) * rr;
        hit = true;
      }
    }
  }
  for (const b of buildings) {
    const hw = b.w / 2 + r, hd = b.d / 2 + r;
    const dx = e.x - b.x, dz = e.z - b.z;
    if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
      const ox = hw - Math.abs(dx), oz = hd - Math.abs(dz);
      if (ox < oz) e.x = b.x + Math.sign(dx || 1) * hw;
      else e.z = b.z + Math.sign(dz || 1) * hd;
      hit = true;
    }
  }
  e.x = clamp(e.x, 1, WORLD_MAX - 1);
  e.z = clamp(e.z, 1, WORLD_MAX - 1);
  return hit;
}

