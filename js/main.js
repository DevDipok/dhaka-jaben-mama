// ঢাকা যাবেন মামা? — মূল গেম লুপ: অবস্থা, ইনপুট, বাধা তৈরি, ধাক্কা, ইভেন্ট।
// 3D দুনিয়া scene.js-এ, জিনিসপত্র vehicles.js-এ, লেখা/সংখ্যা config.js-এ।

import * as THREE from "three";
import { LANES, TUNING, EVENTS, EVENT_AT_KM, GRADE_LINES } from "./config.js";
import { World } from "./scene.js";
import {
  makeRickshaw, makeBus, makeNpcTruck, makeLogBlockade,
  makePothole, makePassenger, makeBasket, makeTeaStall,
} from "./vehicles.js";
import { UI, bnNum, bnMoney, bnClock } from "./ui.js";
import { GameAudio } from "./audio.js";
import {
  submitScore, recordLocalScore,
  getSavedPlayerName, savePlayerName, cleanPlayerName,
} from "./leaderboard.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const ui = new UI();
const audio = new GameAudio();
let world = null;

const G = {
  state: "menu", // menu | playing | paused | event | finished
  lane: 1,
  speedKmh: 0,
  money: TUNING.startMoney,
  happy: 100,
  fresh: 100,
  distanceKm: TUNING.totalKm,
  totalKm: TUNING.totalKm,
  clockMinutes: TUNING.startClockMinutes,
  elapsed: 0,
  eventIdx: 0,
  nextEventAt: EVENT_AT_KM[0],
};

const keys = { boost: false, brake: false };
let obstacles = []; // {group, wheels, arm, type, lane, x, z, ownSpeed, hit, wobble}
let spawnCountdown = 30;
let hudTimer = 0;

// ---------- বাধা/জিনিস তৈরি ----------
function addObstacle(kind, lane, opts = {}) {
  const makers = {
    blockade: makeLogBlockade,
    rickshaw: makeRickshaw,
    bus: makeBus,
    truck: makeNpcTruck,
    pothole: makePothole,
    passenger: makePassenger,
    basket: makeBasket,
    tea: makeTeaStall,
  };
  const made = makers[kind]();
  const x = opts.x !== undefined ? opts.x : LANES[lane];
  made.group.position.set(x, 0, TUNING.spawnZ + (opts.zOffset || 0));
  if (opts.rotY) made.group.rotation.y = opts.rotY;
  world.scene.add(made.group);
  obstacles.push({
    group: made.group,
    wheels: made.wheels || [],
    arm: made.arm || null,
    type: kind,
    lane,
    x,
    targetX: x,
    z: made.group.position.z,
    ownSpeed: { rickshaw: 7, bus: 15, truck: 17 }[kind] || 0,
    hit: false,
    collected: false,
    wobble: Math.random() * Math.PI * 2,
  });
}

function spawnPattern() {
  const roll = Math.random();
  const freeLane = Math.floor(Math.random() * 3);
  if (roll < 0.30) {
    // অবরোধ: ১–২ লেন বন্ধ, অন্তত এক লেন খোলা
    const blocked = [0, 1, 2].filter((l) => l !== freeLane);
    addObstacle("blockade", blocked[0]);
    if (Math.random() < 0.72) addObstacle("blockade", blocked[1]);
    if (Math.random() < 0.4) ui.toast(pick([
      "রাস্তায় গুঁড়ি ফেলা — পাশ কাটান!",
      "আবার অবরোধ! কোন লেন খোলা?",
      "সামনে জ্যাম! একটা লেনই খোলা",
    ]));
  } else if (roll < 0.52) {
    addObstacle("rickshaw", Math.floor(Math.random() * 3));
    if (Math.random() < 0.35) addObstacle("rickshaw", Math.floor(Math.random() * 3), { zOffset: -14 });
  } else if (roll < 0.70) {
    addObstacle(Math.random() < 0.55 ? "bus" : "truck", Math.floor(Math.random() * 3));
  } else if (roll < 0.82) {
    addObstacle("pothole", Math.floor(Math.random() * 3));
    if (Math.random() < 0.5) addObstacle("pothole", Math.floor(Math.random() * 3), { zOffset: -10 });
  } else if (roll < 0.93) {
    // রাস্তার পাশে যাত্রী — ওই পাশের লেনে গেলেই উঠবেন
    const side = Math.random() < 0.5 ? -1 : 1;
    addObstacle("passenger", side < 0 ? 0 : 2, { x: side * 6.1, rotY: side < 0 ? 0.5 : -0.5 });
  } else {
    addObstacle("basket", Math.floor(Math.random() * 3));
  }
  // মাঝে মাঝে পাশে চায়ের দোকান (সাজসজ্জা)
  if (Math.random() < 0.16) {
    const side = Math.random() < 0.5 ? -1 : 1;
    addObstacle("tea", side < 0 ? 0 : 2, { x: side * 9.4, rotY: side < 0 ? Math.PI / 2 : -Math.PI / 2, zOffset: -26 });
  }
}

function clearObstacles() {
  for (const ob of obstacles) world.scene.remove(ob.group);
  obstacles = [];
}

// ---------- ধাক্কা ও পিকআপ ----------
function applyHit(ob) {
  ob.hit = true;
  const crash = (money, happy, speedCut, msg) => {
    G.money = Math.max(0, G.money - money);
    G.happy = clamp(G.happy - happy, 0, 100);
    G.speedKmh = Math.max(18, G.speedKmh - speedCut);
    world.addShake(0.85);
    audio.thud();
    ui.toast(msg, true);
    ui.updateHud(G);
  };
  switch (ob.type) {
    case "blockade":
      crash(180, 12, 42, "অবরোধে ধাক্কা! যাত্রীরা চিৎকার করলেন");
      ob.targetX = ob.x + (ob.x <= world.playerX ? -1.6 : 1.6);
      ob.group.rotation.z = 0.16;
      break;
    case "bus":
    case "truck":
      crash(220, 14, 46, "গাড়িতে ধাক্কা! যাত্রী: “মামা, দেখে চালান!”");
      break;
    case "rickshaw":
      crash(120, 9, 30, "রিকশায় ধাক্কা! হর্ন দিলেই সরে যেত…");
      ob.targetX = ob.x < 0 ? -6.4 : 6.4;
      ob.group.rotation.z = 0.3;
      break;
    case "pothole":
      G.happy = clamp(G.happy - 5, 0, 100);
      G.fresh = clamp(G.fresh - 3, 0, 100);
      G.speedKmh = Math.max(24, G.speedKmh - 14);
      world.addShake(0.55);
      audio.bump();
      ui.toast("ঝাঁকুনি! যাত্রী: “মামা, কোমর গেল!”", true);
      ui.updateHud(G);
      break;
    default:
      break;
  }
}

function applyPickup(ob) {
  ob.collected = true;
  world.scene.remove(ob.group);
  if (ob.type === "passenger") {
    G.money += 300;
    G.happy = clamp(G.happy + 4, 0, 100);
    ui.toast("নতুন যাত্রী উঠলেন! ভাড়া +৳৩০০");
  } else if (ob.type === "basket") {
    G.money += 200;
    G.fresh = clamp(G.fresh + 10, 0, 100);
    ui.toast("তাজা সবজির ঝুড়ি পেলেন! +৳২০০");
  }
  audio.pickup();
  ui.updateHud(G);
}

function honk() {
  if (G.state !== "playing") return;
  audio.unlock();
  audio.horn();
  let moved = false;
  for (const ob of obstacles) {
    if (ob.type === "rickshaw" && !ob.hit && ob.z > -42 && ob.z < 2) {
      ob.targetX = ob.x <= 0 ? -6.3 : 6.3;
      moved = true;
    }
  }
  if (moved) ui.toast("প্যাঁপো! রিকশা হর্ন শুনে সরে গেল!");
}

// ---------- ইভেন্ট (ভাড়া-ঝগড়া) ----------
function maybeEvent() {
  if (G.eventIdx >= EVENTS.length) return;
  if (G.distanceKm > G.nextEventAt) return;
  const ev = EVENTS[G.eventIdx];
  G.eventIdx += 1;
  G.nextEventAt = EVENT_AT_KM[G.eventIdx] ?? -1;
  G.state = "event";
  audio.setEngineSpeed(0);
  ui.showEvent(ev, (choice) => {
    let outcome = choice;
    if (choice.gamble) {
      outcome = Math.random() < choice.gamble.chance ? choice.gamble.success : choice.gamble.fail;
    }
    const fx = outcome.effects || {};
    if (fx.money) G.money = Math.max(0, G.money + fx.money);
    if (fx.happy) G.happy = clamp(G.happy + fx.happy, 0, 100);
    if (fx.fresh) G.fresh = clamp(G.fresh + fx.fresh, 0, 100);
    if (fx.speed) G.speedKmh = clamp(G.speedKmh + fx.speed, 0, TUNING.maxKmh);
    G.state = "playing";
    ui.toast(outcome.msg);
    audio.ding();
    ui.updateHud(G);
  });
}

// ---------- গেম শুরু/শেষ ----------
function resetGame() {
  G.lane = 1;
  G.speedKmh = 0;
  G.money = TUNING.startMoney;
  G.happy = 100;
  G.fresh = 100;
  G.distanceKm = TUNING.totalKm;
  G.clockMinutes = TUNING.startClockMinutes;
  G.elapsed = 0;
  G.eventIdx = 0;
  G.nextEventAt = EVENT_AT_KM[0];
  spawnCountdown = 42;
  clearObstacles();
  ui.updateHud(G);
}

function startGame() {
  audio.unlock();
  resetGame();
  G.state = "playing";
  ui.show("startScreen", false);
  ui.show("resultScreen", false);
  ui.show("pauseScreen", false);
  ui.showGameChrome(true);
  audio.startEngine();
  ui.toast("রওনা দিলেন! ঢাকা ১২০ কিমি — দেখা যাক কতক্ষণ লাগে");
}

function finishGame() {
  G.state = "finished";
  G.distanceKm = 0;
  clearObstacles();
  audio.stopEngine();
  audio.ding();
  // শেষে সবজি বিক্রির টাকা: তাজা থাকলে বেশি দাম
  const vegSale = Math.round(G.fresh * 9);
  G.money += vegSale;
  const score = G.money + Math.round(G.happy * 10) + Math.round(G.fresh * 10);
  const gradeInfo = GRADE_LINES.find((g) => score >= g.min) || GRADE_LINES[GRADE_LINES.length - 1];
  G.finalScore = score;
  G.gradeInfo = gradeInfo;
  G.vegSale = vegSale;
  // নিজের সেরা স্কোর এই ব্রাউজারেই সেভ — অনলাইন সেভ হোক বা না হোক
  const localInfo = recordLocalScore(score);
  scoreSaveState = "idle";
  const nameInput = document.getElementById("playerName");
  nameInput.value = getSavedPlayerName();
  const saveBtn = document.getElementById("saveScoreBtn");
  saveBtn.disabled = false;
  saveBtn.textContent = "স্কোর সেভ করুন";
  ui.updateHud(G);
  ui.showGameChrome(false);
  ui.showResult(G, gradeInfo, score, localInfo);
  ui.refreshLeaderboards();
}

// ---------- সেরা স্কোরে সেভ ----------
let scoreSaveState = "idle"; // idle | saving | saved
async function saveScoreOnline() {
  if (scoreSaveState !== "idle" || G.state !== "finished") return;
  const nameInput = document.getElementById("playerName");
  const saveBtn = document.getElementById("saveScoreBtn");
  const name = cleanPlayerName(nameInput.value);
  if (!name) {
    ui.toast("আগে আপনার নামটা লিখুন মামা!", true);
    nameInput.focus();
    return;
  }
  nameInput.value = name;
  savePlayerName(name);
  scoreSaveState = "saving";
  saveBtn.disabled = true;
  saveBtn.textContent = "পাঠানো হচ্ছে…";
  const result = await submitScore({
    playerName: name,
    score: G.finalScore,
    grade: G.gradeInfo.grade,
  });
  if (result.ok) {
    scoreSaveState = "saved";
    saveBtn.textContent = "✅ সেভ হয়েছে";
    ui.toast("🏆 স্কোর সেভ হয়েছে! সেরা স্কোরের তালিকায় নাম উঠল");
    ui.refreshLeaderboards();
  } else {
    scoreSaveState = "idle";
    saveBtn.disabled = false;
    saveBtn.textContent = "আবার চেষ্টা করুন";
    ui.toast("অনলাইনে সেভ করা গেল না — নিজের রেকর্ড এই ব্রাউজারেই সেভ আছে", true);
  }
}

function togglePause(force) {
  if (G.state === "playing" || force === true) {
    if (G.state !== "playing" && force !== true) return;
    G.state = "paused";
    ui.show("pauseScreen", true);
    audio.setEngineSpeed(0);
  } else if (G.state === "paused") {
    G.state = "playing";
    ui.show("pauseScreen", false);
  }
}

// ---------- ইনপুট ----------
function moveLane(dir) {
  if (G.state !== "playing") return;
  G.lane = clamp(G.lane + dir, 0, 2);
}

window.addEventListener("keydown", (e) => {
  // নাম লেখার ঘরে টাইপ করলে গেমের কন্ট্রোল চলবে না
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const k = e.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
  if (k === "arrowleft" || k === "a") moveLane(-1);
  else if (k === "arrowright" || k === "d") moveLane(1);
  else if (k === "arrowup" || k === "w") keys.boost = true;
  else if (k === "arrowdown" || k === "s") keys.brake = true;
  else if (k === "h") honk();
  else if (k === "p" || k === "escape") togglePause();
  else if (k === "enter" && (G.state === "menu" || G.state === "finished")) startGame();
});
window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "arrowup" || k === "w") keys.boost = false;
  if (k === "arrowdown" || k === "s") keys.brake = false;
});

function bindHold(id, on, off) {
  const el = document.getElementById(id);
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); on(); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) {
    el.addEventListener(ev, () => off && off());
  }
}
bindHold("btnLeft", () => moveLane(-1));
bindHold("btnRight", () => moveLane(1));
bindHold("btnHorn", () => honk());
bindHold("btnBoost", () => { keys.boost = true; }, () => { keys.boost = false; });
bindHold("btnBrake", () => { keys.brake = true; }, () => { keys.brake = false; });

// আঙুল টেনে লেন বদল
let touchStartX = null;
const canvas = document.getElementById("gameCanvas");
canvas.addEventListener("pointerdown", (e) => { touchStartX = e.clientX; });
canvas.addEventListener("pointerup", (e) => {
  if (touchStartX === null) return;
  const dx = e.clientX - touchStartX;
  if (Math.abs(dx) > 42) moveLane(dx > 0 ? 1 : -1);
  touchStartX = null;
});

document.getElementById("startBtn").addEventListener("click", startGame);
document.getElementById("againBtn").addEventListener("click", startGame);
document.getElementById("resumeBtn").addEventListener("click", () => togglePause());
document.getElementById("pauseBtn").addEventListener("click", () => togglePause());
document.getElementById("soundBtn").addEventListener("click", (e) => {
  audio.unlock();
  const on = !audio.enabled;
  audio.setEnabled(on);
  e.currentTarget.textContent = on ? "🔊" : "🔇";
  if (on && G.state === "playing") audio.startEngine();
});
document.getElementById("saveScoreBtn").addEventListener("click", saveScoreOnline);
document.getElementById("playerName").addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveScoreOnline();
});
document.getElementById("copyBtn").addEventListener("click", async () => {
  const text = `ঢাকা যাবেন মামা? 🚚 গ্রেড ${G.gradeInfo.grade} · স্কোর ${bnNum(G.finalScore)} · পকেটে ${bnMoney(G.money)} · যাত্রী খুশি ${bnNum(G.happy)}% · সবজি তাজা ${bnNum(G.fresh)}% · পৌঁছেছি ${bnClock(G.clockMinutes)}`;
  const ok = await ui.copyScore(text);
  ui.toast(ok ? "স্কোর কপি হয়েছে! বন্ধুদের পাঠিয়ে দিন" : "কপি করা গেল না, স্ক্রিনশট নিন মামা", !ok);
});

// ---------- মূল লুপ ----------
const clock = new THREE.Clock();

function step() {
  requestAnimationFrame(step);
  const dt = Math.min(clock.getDelta(), 0.05);
  G.elapsed += dt;

  let worldSpeed = 0;

  if (G.state === "playing") {
    // গতি
    const target = keys.brake ? TUNING.brakeKmh : keys.boost ? TUNING.maxKmh : TUNING.cruiseKmh;
    const accel = keys.brake ? 55 : 26;
    G.speedKmh += clamp(target - G.speedKmh, -accel * dt, accel * dt);
    worldSpeed = G.speedKmh * 0.32;

    // দূরত্ব, ঘড়ি, সবজি, খুশি
    G.distanceKm -= G.speedKmh * TUNING.kmPerSecondAt1Kmh * dt;
    G.clockMinutes += TUNING.clockMinutesPerSecond * dt * (0.55 + G.speedKmh / TUNING.cruiseKmh * 0.45);
    G.fresh = clamp(G.fresh - TUNING.freshDecayPerSecond * dt * (G.speedKmh < 35 ? 1.7 : 1), 0, 100);
    G.happy = clamp(G.happy - TUNING.happyDecayPerSecond * dt, 0, 100);

    // নতুন বাধা
    spawnCountdown -= worldSpeed * dt;
    if (spawnCountdown <= 0 && G.distanceKm > 2) {
      spawnPattern();
      spawnCountdown = rand(TUNING.spawnEveryUnits[0], TUNING.spawnEveryUnits[1]);
    }

    // বাধা নড়াচড়া ও ধাক্কা পরীক্ষা
    const playerX = world.playerX;
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const ob = obstacles[i];
      ob.z += (worldSpeed - ob.ownSpeed) * dt;
      ob.group.position.z = ob.z;
      if (ob.targetX !== ob.x) {
        ob.x += (ob.targetX - ob.x) * Math.min(1, dt * 3.2);
        ob.group.position.x = ob.x;
      }
      for (const wheel of ob.wheels) wheel.rotation.x -= ((worldSpeed - ob.ownSpeed) * dt) / 0.45;
      if (ob.arm) ob.arm.rotation.z = -0.5 + Math.sin(G.elapsed * 7 + ob.wobble) * 0.55;
      if (ob.type === "basket") ob.group.rotation.y += dt * 1.6;

      const nearPlayer = ob.z > -1.5 && ob.z < 1.5;
      if (nearPlayer && !ob.hit && !ob.collected) {
        if (ob.type === "passenger") {
          if (G.lane === ob.lane) applyPickup(ob);
        } else if (ob.type === "basket") {
          if (Math.abs(ob.x - playerX) < 1.7) applyPickup(ob);
        } else if (ob.type !== "tea") {
          const halfWidth = ob.type === "bus" || ob.type === "truck" ? 2.05 : ob.type === "pothole" ? 1.25 : 1.75;
          if (Math.abs(ob.x - playerX) < halfWidth) applyHit(ob);
        }
      }
      if (ob.z > TUNING.removeZ || ob.collected) {
        world.scene.remove(ob.group);
        obstacles.splice(i, 1);
      }
    }

    audio.setEngineSpeed(G.speedKmh);

    hudTimer -= dt;
    if (hudTimer <= 0) {
      ui.updateHud(G);
      hudTimer = 0.12;
    }

    if (G.distanceKm <= 0) finishGame();
    else maybeEvent();
  } else if (G.state === "menu" || G.state === "finished") {
    // শুরুর স্ক্রিনের পেছনে ধীরে রাস্তা চলুক
    worldSpeed = 7;
    G.speedKmh = 0;
  }

  world.update(dt, worldSpeed, LANES[G.lane], G.elapsed);
}

// ফন্ট লোড হলে সাইনবোর্ডে বাংলা ঠিকমতো আসবে — তারপর দুনিয়া বানাই
async function init() {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('700 96px "Hind Siliguri"'),
        document.fonts.load('600 40px "Hind Siliguri"'),
      ]),
      new Promise((r) => setTimeout(r, 1800)),
    ]);
  } catch { /* ফন্ট না এলেও গেম চলবে */ }
  world = new World(canvas);
  ui.updateHud(G);
  ui.refreshLeaderboards(); // শুরুর স্ক্রিনে সেরা স্কোর (না এলে গেম আটকাবে না)
  step();
}
init();
