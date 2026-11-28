/* Neon Block — game loop, start flow, terms gate, debug hooks */
'use strict';
/* ---------------- UI ---------------- */
function startGame() {
  initAudio(); sfx("ui");
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    }
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {});
  } catch (err) {}
  spawnWorld();
  game.state = "play";
  game.time = 0;
  document.getElementById("startScreen").classList.add("hidden");
  document.getElementById("endScreen").classList.add("hidden");
  game.message = "TAKE THE BLOCK"; game.msgT = 1.6;
  cam.yaw = player.yaw;
  cam.x = player.x - Math.sin(cam.yaw) * cam.dist;
  cam.z = player.z - Math.cos(cam.yaw) * cam.dist;
  camera.position.set(cam.x, cam.y, cam.z);
}
/* ---------------- terms of use gate ---------------- */
(function tosGate() {
  const tos = document.getElementById("tosScreen");
  const start = document.getElementById("startScreen");
  const chk = document.getElementById("tosCheck");
  const agree = document.getElementById("tosAgree");
  const decline = document.getElementById("tosDecline");
  if (!tos || !start) return;
  start.style.display = "none";
  chk.addEventListener("change", () => { agree.disabled = !chk.checked; });
  agree.addEventListener("click", () => {
    if (!chk.checked) return;
    try { localStorage.setItem("nb_tos_v1", "1"); } catch (e) {}
    tos.style.display = "none";
    start.style.display = "flex";
  });
  decline.addEventListener("click", () => {
    tos.innerHTML = '<div class="tosbox" style="text-align:center;padding:34px 26px">' +
      '<h2>Play declined</h2><p class="sub">Terms not accepted</p>' +
      '<p style="font-size:13px;color:#b9c6de;line-height:1.7">You cannot play without accepting the Terms of Use.<br>You can close this tab now.</p></div>';
  });
})();
document.getElementById("btnStart").onclick = startGame;
document.getElementById("btnAgain").onclick = startGame;

if (("ontouchstart" in window) || navigator.maxTouchPoints > 0) document.body.classList.add("touch");
resize();
/* boot: load vehicle models first, then build the world */
loadAllModels().then(() => {
  spawnWorld();
  requestAnimationFrame(loop);
});
window.__stickSet = (x, y) => { stick.active = (x !== 0 || y !== 0); stick.x = x; stick.y = y; stick.mag = Math.min(1, Math.hypot(x, y)); };
window.__bloomOff = () => { bloomOn = false; };
window.__selfTest = selfTest;
window.__shadowOff = () => { renderer.shadowMap.enabled = false; sun.castShadow = false; };
window.__game = {
  game, cam, buildings, cars, pickups, camera, renderer, scene,
  get player() { return player; },
  get npcs() { return npcs; },
  toggleCar
};

