/* Neon Block — shop items and purchase flow */
'use strict';
/* ---------------- shops ---------------- */
const SHOP_ITEMS = {
  health: [
    { name: "MEDKIT", desc: "Restore 60 HP", price: 25, act: "hp" },
    { name: "ARMOUR", desc: "+40 max health", price: 60, act: "armour" }
  ],
  ammo: [
    { name: "PISTOL AMMO", desc: "+60 rounds", price: 30, act: "ammo" },
    { name: "RIFLE AMMO", desc: "+90 rounds", price: 45, act: "ammo2" }
  ],
  rifle: [
    { name: "RIFLE", desc: "30 rounds · accurate", price: 150, act: "rifle" },
    { name: "SMG", desc: "40 rounds · fast fire", price: 250, act: "smg" }
  ]
};
const deliveries = [];
function openShop(it) {
  if (!SHOP_ITEMS[it.act]) return;
  game.shop = { shop: it, items: SHOP_ITEMS[it.act].map(o => Object.assign({}, o)) };
  sfx("ui");
}
function buyItem(item) {
  if (!game.shop) return;
  if (game.money < item.price) { game.message = "NOT ENOUGH MONEY"; game.msgT = 1.2; sfx("ui"); return; }
  game.money -= item.price;
  const a = item.act;
  if (a === "hp") player.hp = Math.min(player.maxhp, player.hp + 60);
  else if (a === "armour") { player.maxhp += 40; player.hp += 40; }
  else if (a === "ammo") { if (!player.weapon) giveWeapon("pistol"); player.reserve += 60; }
  else if (a === "ammo2") { if (!player.inv.rifle) giveWeapon("rifle"); player.reserve += 90; }
  else if (a === "rifle") giveWeapon("rifle");
  else if (a === "smg") giveWeapon("smg");
  sfx("cash");
  game.message = "BOUGHT " + item.name; game.msgT = 1.2;
  spawnDelivery(game.shop.shop);
}
function spawnDelivery(shop) {
  const geo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffd166 });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(shop.x + 0.2, (shop.y || 0) + 1.35, shop.z);
  worldGroup.add(m);
  deliveries.push({
    mesh: m, t: 0,
    x0: m.position.x, y0: m.position.y, z0: m.position.z,
    sx: shop.x + 0.4, sz: shop.z
  });
}
function updateDeliveries(dt) {
  for (let i = deliveries.length - 1; i >= 0; i--) {
    const d = deliveries[i];
    d.t += dt;
    const k = clamp(d.t / 0.85, 0, 1);
    const e = k * k * (3 - 2 * k);
    // staff arm lifts then the parcel floats to the player
    const tx = player.x, ty = player.y + 1.15, tz = player.z;
    d.mesh.position.set(
      lerp(d.x0, tx, e),
      d.y0 + Math.sin(k * Math.PI) * 0.7 + (ty - d.y0) * e,
      lerp(d.z0, tz, e)
    );
    d.mesh.rotation.y += dt * 6;
    if (k >= 1) {
      burst(player.x, player.y + 1.1, player.z, 8, "#ffe066", 3, 0.5);
      worldGroup.remove(d.mesh);
      d.mesh.geometry.dispose();
      deliveries.splice(i, 1);
    }
  }
}

