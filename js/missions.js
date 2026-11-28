/* Neon Block — mission definitions and tracking */
'use strict';
/* ---------------- missions (GTA style) ---------------- */
const MISSION_DEFS = [
  { id: "clear",   title: "CLEAR THE BLOCK", desc: "Take down 6 street thugs",      reward: 500, type: "kill",  need: 6 },
  { id: "earn",    title: "GET PAID",        desc: "Earn $250 any way you can",     reward: 350, type: "money", need: 250 },
  { id: "deliver", title: "DELIVERY RUN",    desc: "Reach the mall entrance",       reward: 250, type: "reach", x: 79.5, z: 111.0, r: 5 }
];
const mission = { state: "idle", idx: 0, def: null, progress: 0, timer: 2.5, base: 0, done: 0 };
const uiRects = {};

function missionOffer() {
  const def = MISSION_DEFS[mission.idx % MISSION_DEFS.length];
  mission.def = def;
  mission.state = "toast";
  mission.timer = 4.0;
  mission.progress = 0;
  mission.base = game.money;
  sfx("ui");
}
function missionOpen() {
  if (mission.state === "toast" || mission.state === "idle") {
    if (!mission.def) mission.def = MISSION_DEFS[mission.idx % MISSION_DEFS.length];
    mission.state = "list";
    mission.timer = 0;
    sfx("ui");
  }
}
function missionAccept() {
  if (mission.state !== "list") return;
  mission.state = "active";
  mission.progress = 0;
  mission.base = game.money;
  game.message = "MISSION STARTED"; game.msgT = 1.4;
  sfx("cash");
}
function missionReject() {
  if (mission.state !== "list") return;
  mission.idx++;
  mission.def = MISSION_DEFS[mission.idx % MISSION_DEFS.length];
  mission.state = "toast";
  mission.timer = 4.0;
  game.message = "NEXT JOB AVAILABLE"; game.msgT = 1.2;
  sfx("ui");
}
function missionTick(dt) {
  if (mission.state === "idle") {
    mission.timer -= dt;
    if (mission.timer <= 0) missionOffer();
  } else if (mission.state === "toast") {
    mission.timer -= dt;
    if (mission.timer <= 0) mission.state = "idle";     // toast fades on its own
  } else if (mission.state === "active") {
    const d = mission.def;
    if (d.type === "kill") mission.progress = Math.min(d.need, game.kills || 0);
    else if (d.type === "money") mission.progress = Math.min(d.need, game.money - mission.base);
    else if (d.type === "reach") {
      const dist = Math.hypot(player.x - d.x, player.z - d.z);
      mission.progress = dist < d.r ? d.need : 0;
    }
    if (mission.progress >= d.need) {
      mission.state = "done";
      mission.done++;
      game.money += d.reward;
      sfx("win");
      game.message = "MISSION PASSED  +$" + d.reward;
      game.msgT = 2.4;
      mission.idx++;
      setTimeout(() => { if (mission.state === "done") { mission.state = "idle"; mission.timer = 18; } }, 2600);
    }
  } else if (mission.state === "done") {
    /* waiting for the timer above */
  }
}

