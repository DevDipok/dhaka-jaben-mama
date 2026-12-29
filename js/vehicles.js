// 3D জিনিসপত্র — সবই Three.js জ্যামিতি দিয়ে বানানো (কোনো ছবি/মডেল ফাইল নেই)।
// ট্রাক, রিকশা, বাস, গুঁড়ির অবরোধ, যাত্রী, সবজির ঝুড়ি, চায়ের দোকান, গাছ, বাড়ি।

import * as THREE from "three";

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...opts }));
  }
  return matCache.get(key);
}

function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function ball(r, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export function makeWheel(r = 0.42, w = 0.3) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, w, 18),
    mat(0x1a1a1a, { roughness: 0.95 })
  );
  tyre.rotation.z = Math.PI / 2;
  tyre.castShadow = true;
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.45, r * 0.45, w + 0.04, 12),
    mat(0xd8d8d8, { metalness: 0.5, roughness: 0.4 })
  );
  hub.rotation.z = Math.PI / 2;
  g.add(tyre, hub);
  return g;
}

// বাংলা লেখার সাইনবোর্ড (ক্যানভাস টেক্সচার)
const signCache = new Map();
export function signTexture(text, { bg = "#b91c1c", fg = "#ffffff", w = 512, h = 192, font = 96 } = {}) {
  const key = `${text}|${bg}|${fg}|${w}x${h}`;
  if (signCache.has(key)) return signCache.get(key);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${font}px "Hind Siliguri", sans-serif`;
  ctx.fillText(text, w / 2, h / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  signCache.set(key, tex);
  return tex;
}

export function makeSign(text, width, height, opts) {
  const tex = signTexture(text, opts);
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.08),
    [
      mat(0x5b4632), mat(0x5b4632), mat(0x5b4632), mat(0x5b4632),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }),
      mat(0x5b4632),
    ]
  );
  m.castShadow = true;
  return m;
}

function speechSprite(text) {
  const tex = signTexture(text, { bg: "#ffffff", fg: "#14532d", w: 512, h: 160, font: 84 });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: false }));
  sp.scale.set(2.6, 0.82, 1);
  return sp;
}

// ---------- খেলোয়াড়ের ট্রাক (ক্যাব + সবজির ঝুড়িসহ খোলা বেড) ----------
export function makePlayerTruck() {
  const g = new THREE.Group();
  const wheels = [];

  // চ্যাসিস ও বেড
  g.add(box(2.2, 0.35, 5.4, 0x374151, 0, 0.75, 0));
  g.add(box(2.3, 0.18, 3.1, 0x92400e, 0, 1.02, 1.05)); // বেডের মেঝে
  // বেডের পাশের বেড়া
  for (const sx of [-1.08, 1.08]) {
    g.add(box(0.1, 0.85, 3.1, 0xb45309, sx, 1.5, 1.05));
    for (let i = 0; i < 4; i++) g.add(box(0.14, 0.95, 0.14, 0x78350f, sx, 1.5, -0.3 + i * 0.9));
  }
  g.add(box(2.3, 0.85, 0.1, 0xb45309, 0, 1.5, 2.58)); // পেছনের দরজা

  // সবজির ঝুড়ি বেডে
  const vegColors = [0x22c55e, 0xf97316, 0x84cc16, 0xef4444, 0xa3e635, 0xfacc15];
  let vi = 0;
  for (const bx of [-0.62, 0.62]) {
    for (const bz of [0.05, 1.05, 2.0]) {
      g.add(cyl(0.52, 0.4, 0.5, 0xa16207, bx, 1.36, bz, 12));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.add(ball(0.19, vegColors[vi++ % vegColors.length], bx + Math.cos(a) * 0.26, 1.68, bz + Math.sin(a) * 0.26));
      }
      g.add(ball(0.22, vegColors[vi++ % vegColors.length], bx, 1.8, bz));
    }
  }

  // ক্যাব (সামনে, -z দিকে মুখ)
  const cab = new THREE.Group();
  cab.add(box(2.15, 1.15, 1.7, 0x16a34a, 0, 1.45, -1.75));
  cab.add(box(2.0, 0.95, 1.45, 0x15803d, 0, 2.45, -1.68));
  // উইন্ডশিল্ড ও জানালা
  const glass = mat(0xbae6fd, { roughness: 0.15, metalness: 0.4 });
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 0.06), glass);
  shield.position.set(0, 2.5, -2.42);
  shield.rotation.x = -0.12;
  cab.add(shield);
  for (const sx of [-1.02, 1.02]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 1.1), glass);
    win.position.set(sx, 2.5, -1.68);
    cab.add(win);
    cab.add(box(0.08, 0.3, 0.45, 0x111827, sx * 1.12, 2.35, -2.3)); // আয়না
  }
  cab.add(box(2.2, 0.22, 0.35, 0xfacc15, 0, 0.95, -2.62)); // বাম্পার
  for (const sx of [-0.78, 0.78]) {
    const lamp = ball(0.17, 0xfef9c3, sx, 1.35, -2.62);
    lamp.material = mat(0xfef9c3, { emissive: 0x999955, emissiveIntensity: 0.7 });
    cab.add(lamp);
  }
  // ক্যাবের ছাদে সাইন
  const roofSign = makeSign("ঢাকা →", 1.7, 0.55, { bg: "#14532d", fg: "#fde047", w: 512, h: 160, font: 92 });
  roofSign.position.set(0, 3.25, -1.68);
  cab.add(roofSign);
  g.add(cab);

  // চাকা
  for (const [wx, wz] of [[-1.05, -1.85], [1.05, -1.85], [-1.05, 1.85], [1.05, 1.85]]) {
    const wheel = makeWheel(0.46, 0.34);
    wheel.position.set(wx, 0.46, wz);
    wheels.push(wheel);
    g.add(wheel);
  }
  return { group: g, wheels };
}

// ---------- রিকশা (হর্নে সরে যায়) ----------
export function makeRickshaw() {
  const g = new THREE.Group();
  const wheels = [];
  const bodyColor = [0xdc2626, 0x2563eb, 0xdb2777, 0x059669][Math.floor(Math.random() * 4)];
  g.add(box(1.15, 0.16, 1.5, bodyColor, 0, 0.72, 0.25)); // বসার জায়গা
  g.add(box(1.15, 0.75, 0.14, bodyColor, 0, 1.12, 0.95)); // পেছনের হেলান
  // হুড (অর্ধ-সিলিন্ডার)
  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 1.2, 14, 1, true, 0, Math.PI),
    mat(0xf59e0b, { side: THREE.DoubleSide })
  );
  hood.rotation.z = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.position.set(0, 1.5, 0.55);
  hood.castShadow = true;
  g.add(hood);
  // চালক
  g.add(cyl(0.21, 0.26, 0.72, 0x0ea5e9, 0, 1.15, -0.55));
  g.add(ball(0.23, 0x8d5524, 0, 1.72, -0.55));
  g.add(cyl(0.3, 0.3, 0.08, 0xfde68a, 0, 1.9, -0.55)); // টুপি
  // হ্যান্ডেল ও সামনের অংশ
  g.add(box(0.08, 0.85, 0.08, 0x374151, 0, 0.85, -0.95));
  g.add(box(0.7, 0.07, 0.07, 0x374151, 0, 1.3, -0.95));
  for (const [wx, wz, r] of [[0, -1.05, 0.36], [-0.62, 0.75, 0.4], [0.62, 0.75, 0.4]]) {
    const wheel = makeWheel(r, 0.09);
    wheel.position.set(wx, r, wz);
    wheels.push(wheel);
    g.add(wheel);
  }
  return { group: g, wheels };
}

// ---------- বাস / অন্য ট্রাক ----------
export function makeBus() {
  const g = new THREE.Group();
  const wheels = [];
  const color = [0x2563eb, 0x16a34a, 0xea580c, 0x7c3aed][Math.floor(Math.random() * 4)];
  g.add(box(2.4, 2.5, 7.2, color, 0, 1.95, 0));
  g.add(box(2.42, 0.7, 7.22, 0xf8fafc, 0, 1.05, 0));
  const glass = mat(0xbae6fd, { roughness: 0.15, metalness: 0.4 });
  for (let i = 0; i < 5; i++) {
    for (const sx of [-1.21, 1.21]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.85, 1.05), glass);
      win.position.set(sx, 2.55, -2.7 + i * 1.35);
      g.add(win);
    }
  }
  const backSign = makeSign("ঢাকা", 1.5, 0.6, { bg: "#111827", fg: "#fde047", w: 384, h: 160, font: 96 });
  backSign.position.set(0, 2.7, 3.64);
  g.add(backSign);
  for (const [wx, wz] of [[-1.1, -2.5], [1.1, -2.5], [-1.1, 2.5], [1.1, 2.5]]) {
    const wheel = makeWheel(0.5, 0.36);
    wheel.position.set(wx, 0.5, wz);
    wheels.push(wheel);
    g.add(wheel);
  }
  return { group: g, wheels };
}

export function makeNpcTruck() {
  const g = new THREE.Group();
  const wheels = [];
  const color = [0xb45309, 0x0f766e, 0x9d174d][Math.floor(Math.random() * 3)];
  g.add(box(2.3, 2.2, 4.4, color, 0, 2.0, 0.9)); // কার্গো বক্স
  g.add(box(2.15, 1.7, 1.7, 0xe5e7eb, 0, 1.55, -2.1)); // ক্যাব
  const glass = mat(0xbae6fd, { roughness: 0.15, metalness: 0.4 });
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.75, 0.06), glass);
  shield.position.set(0, 1.95, -2.96);
  g.add(shield);
  for (const [wx, wz] of [[-1.05, -2.1], [1.05, -2.1], [-1.05, 2.2], [1.05, 2.2]]) {
    const wheel = makeWheel(0.48, 0.36);
    wheel.position.set(wx, 0.48, wz);
    wheels.push(wheel);
    g.add(wheel);
  }
  return { group: g, wheels };
}

// ---------- গাছের গুঁড়ির অবরোধ + "রাস্তা বন্ধ" সাইন ----------
export function makeLogBlockade() {
  const g = new THREE.Group();
  const logGeo = new THREE.CylinderGeometry(0.34, 0.38, 3.4, 12);
  const bark = mat(0x6b4423, { roughness: 1 });
  const cut = mat(0xd6b48c, { roughness: 1 });
  const rows = [
    { y: 0.36, z: 0, rot: 0.04 },
    { y: 0.36, z: 0.75, rot: -0.05 },
    { y: 0.98, z: 0.38, rot: 0.02 },
  ];
  for (const r of rows) {
    const log = new THREE.Mesh(logGeo, [bark, cut, cut]);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = r.rot;
    log.position.set(0, r.y, r.z);
    log.castShadow = true;
    log.receiveShadow = true;
    g.add(log);
    // ডালপালা
    for (let i = 0; i < 3; i++) {
      const branch = cyl(0.05, 0.08, 0.9, 0x4d7c0f, -1.2 + i * 1.2, r.y + 0.35, r.z);
      branch.rotation.z = 0.7 - i * 0.5;
      g.add(branch);
      g.add(ball(0.3, 0x65a30d, -1.45 + i * 1.2, r.y + 0.62, r.z));
    }
  }
  const sign = makeSign("রাস্তা বন্ধ", 2.2, 0.85, { bg: "#b91c1c", fg: "#ffffff" });
  sign.position.set(0, 1.95, 0.35);
  sign.rotation.x = -0.08;
  g.add(sign);
  g.add(box(0.09, 1.1, 0.09, 0x5b4632, -0.8, 1.15, 0.42));
  g.add(box(0.09, 1.1, 0.09, 0x5b4632, 0.8, 1.15, 0.42));
  return { group: g, wheels: [] };
}

// ---------- গর্ত ----------
export function makePothole() {
  const g = new THREE.Group();
  const hole = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 20),
    mat(0x1f2937, { roughness: 1 })
  );
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 0.02;
  hole.receiveShadow = true;
  g.add(hole);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.09, 8, 22),
    mat(0x4b5563, { roughness: 1 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.03;
  rim.scale.y = 1; // টরাস ঘোরানোর পর সমতল
  g.add(rim);
  return { group: g, wheels: [] };
}

// ---------- রাস্তার পাশের যাত্রী ("মামা যাবেন?") ----------
export function makePassenger() {
  const g = new THREE.Group();
  const shirt = [0xef4444, 0x3b82f6, 0xf59e0b, 0xec4899, 0x10b981][Math.floor(Math.random() * 5)];
  g.add(cyl(0.24, 0.3, 0.85, shirt, 0, 1.05, 0)); // শরীর
  g.add(ball(0.26, 0x8d5524, 0, 1.78, 0)); // মাথা
  g.add(cyl(0.34, 0.34, 0.07, 0xfde68a, 0, 1.98, 0)); // টুপি
  for (const sx of [-0.16, 0.16]) g.add(cyl(0.09, 0.1, 0.65, 0x1e3a5f, sx, 0.33, 0)); // পা
  // হাত নাড়ানো (অ্যানিমেশনের জন্য আলাদা গ্রুপ)
  const arm = new THREE.Group();
  arm.position.set(0.3, 1.38, 0);
  const armMesh = cyl(0.07, 0.07, 0.7, shirt, 0, 0.32, 0);
  arm.add(armMesh, ball(0.1, 0x8d5524, 0, 0.72, 0));
  arm.rotation.z = -0.5;
  g.add(arm);
  const otherArm = cyl(0.07, 0.07, 0.65, shirt, -0.34, 1.05, 0);
  otherArm.rotation.z = 0.25;
  g.add(otherArm);
  g.add(box(0.55, 0.7, 0.3, 0x7c2d12, -0.55, 0.35, 0.15)); // ব্যাগ
  const bubble = speechSprite("মামা যাবেন?");
  bubble.position.set(0, 2.85, 0);
  g.add(bubble);
  return { group: g, wheels: [], arm };
}

// ---------- সবজির ঝুড়ি (পিকআপ) ----------
export function makeBasket() {
  const g = new THREE.Group();
  g.add(cyl(0.62, 0.45, 0.6, 0xa16207, 0, 0.32, 0, 14));
  const colors = [0x22c55e, 0xf97316, 0xef4444, 0xa3e635, 0xfacc15, 0x84cc16];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    g.add(ball(0.22, colors[i % colors.length], Math.cos(a) * 0.32, 0.72, Math.sin(a) * 0.32));
  }
  g.add(ball(0.26, 0x22c55e, 0, 0.88, 0));
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.05, 8, 28),
    mat(0xfde047, { emissive: 0xaa8800, emissiveIntensity: 0.6 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);
  return { group: g, wheels: [] };
}

// ---------- চায়ের দোকান (রাস্তার পাশে) ----------
export function makeTeaStall() {
  const g = new THREE.Group();
  g.add(box(2.6, 1.05, 1.1, 0x92400e, 0, 0.55, 0)); // কাউন্টার
  for (const [px, pz] of [[-1.2, -0.5], [1.2, -0.5], [-1.2, 0.5], [1.2, 0.5]]) {
    g.add(box(0.1, 2.5, 0.1, 0x5b4632, px, 1.25, pz));
  }
  const roof = box(3.1, 0.12, 1.9, 0xdc2626, 0, 2.6, 0);
  roof.rotation.z = 0.06;
  g.add(roof);
  const sign = makeSign("চা", 0.95, 0.7, { bg: "#14532d", fg: "#fde047", w: 256, h: 192, font: 120 });
  sign.position.set(0, 2.05, -0.62);
  sign.rotation.y = Math.PI;
  g.add(sign);
  // কেটলি ও কাপ
  g.add(ball(0.3, 0xd1d5db, -0.7, 1.3, 0));
  for (let i = 0; i < 3; i++) g.add(cyl(0.09, 0.07, 0.14, 0xffffff, 0.25 + i * 0.35, 1.15, -0.25));
  // বেঞ্চ
  g.add(box(2.2, 0.12, 0.45, 0xb45309, 0, 0.5, -1.15));
  return { group: g, wheels: [] };
}

// ---------- গাছ ----------
export function makeTree() {
  const g = new THREE.Group();
  const h = 1.6 + Math.random() * 1.2;
  g.add(cyl(0.16, 0.24, h, 0x6b4423, 0, h / 2, 0));
  const greens = [0x2f7d32, 0x43a047, 0x1b5e20, 0x558b2f];
  const c = greens[Math.floor(Math.random() * greens.length)];
  g.add(ball(1.15 + Math.random() * 0.5, c, 0, h + 1.0, 0));
  g.add(ball(0.8, c, 0.7, h + 0.55, 0.3));
  g.add(ball(0.75, c, -0.65, h + 0.6, -0.25));
  return g;
}

// ---------- বাড়ি/দোকান ----------
export function makeBuilding() {
  const g = new THREE.Group();
  const colors = [0xfde68a, 0xfca5a5, 0xa7f3d0, 0xbfdbfe, 0xfbcfe8, 0xe7e5e4];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const w = 4 + Math.random() * 3;
  const h = 4 + Math.random() * 6;
  const d = 4 + Math.random() * 2;
  g.add(box(w, h, d, color, 0, h / 2, 0));
  g.add(box(w + 0.4, 0.35, d + 0.4, 0x78716c, 0, h + 0.17, 0));
  const glass = mat(0x93c5fd, { roughness: 0.2, metalness: 0.3 });
  const floors = Math.max(1, Math.floor(h / 2.2));
  const cols = Math.max(2, Math.floor(w / 1.6));
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 0.06), glass);
      win.position.set(-w / 2 + (i + 0.5) * (w / cols), 1.5 + f * 2.2, d / 2 + 0.03);
      g.add(win);
    }
  }
  return g;
}

// ---------- রাস্তার পাশের সাইনপোস্ট ----------
export function makeRoadSign(text) {
  const g = new THREE.Group();
  g.add(cyl(0.07, 0.07, 3.1, 0x9ca3af, 0, 1.55, 0));
  const sign = makeSign(text, 2.5, 0.95, { bg: "#14532d", fg: "#ffffff" });
  sign.position.set(0, 3.1, 0);
  g.add(sign);
  return g;
}
