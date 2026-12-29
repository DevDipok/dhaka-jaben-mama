// 3D দুনিয়া: রাস্তা, আকাশ, কুয়াশা, আলো-ছায়া, পাশের গাছ/বাড়ি, ক্যামেরা।
// খেলোয়াড়ের ট্রাক জায়গায় থাকে, দুনিয়া তার দিকে এগিয়ে আসে।

import * as THREE from "three";
import { makePlayerTruck, makeTree, makeBuilding, makeRoadSign, mat } from "./vehicles.js";

const ROAD_LENGTH = 430;
const SCENERY_SPAN = 400; // পাশের জিনিস কত দূর পর্যন্ত ছড়ানো

function roadTexture() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");
  // অ্যাসফল্ট
  ctx.fillStyle = "#33393f";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.14)";
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  // কাঁধ (শোল্ডার)
  ctx.fillStyle = "#8a7a5c";
  ctx.fillRect(0, 0, 34, 512);
  ctx.fillRect(512 - 34, 0, 34, 512);
  // ধারের সাদা লাইন
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(40, 0, 9, 512);
  ctx.fillRect(512 - 49, 0, 9, 512);
  // লেন ভাগের ড্যাশ (তিন লেন → দুই ড্যাশ লাইন)
  ctx.fillStyle = "#fde047";
  for (const x of [512 / 3, (512 / 3) * 2]) {
    ctx.fillRect(x - 6, 30, 12, 170);
    ctx.fillRect(x - 6, 310, 12, 170);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 30);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa8d4f0);
    this.scene.fog = new THREE.Fog(0xbcd9ee, 55, 235);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 500);
    this.camera.position.set(0, 6.4, 11.5);

    // আলো
    const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x4a7c4f, 0.95);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
    sun.position.set(28, 46, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -34;
    sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 44;
    sun.shadow.camera.bottom = -44;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.scene.add(sun.target);
    sun.target.position.set(0, 0, -18);

    // রাস্তা
    this.roadTex = roadTexture();
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(13.4, ROAD_LENGTH),
      new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.95 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.z = -ROAD_LENGTH / 2 + 25;
    road.receiveShadow = true;
    this.scene.add(road);

    // দুই পাশের মাঠ
    for (const side of [-1, 1]) {
      const field = new THREE.Mesh(
        new THREE.PlaneGeometry(90, ROAD_LENGTH),
        mat(side < 0 ? 0x4e9a3d : 0x57a83e, { roughness: 1 })
      );
      field.rotation.x = -Math.PI / 2;
      field.position.set(side * (6.7 + 45), -0.03, -ROAD_LENGTH / 2 + 25);
      field.receiveShadow = true;
      this.scene.add(field);
    }

    // খেলোয়াড়ের ট্রাক
    const truck = makePlayerTruck();
    this.player = truck.group;
    this.playerWheels = truck.wheels;
    this.scene.add(this.player);
    this.playerX = 0;
    this.shake = 0;

    // পাশের দৃশ্য (গাছ, বাড়ি, সাইন) — রিসাইকেল হয়
    this.scenery = [];
    this.buildScenery();

    // মেঘ
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      const cloud = new THREE.Group();
      const cm = mat(0xffffff, { roughness: 1 });
      for (let j = 0; j < 4; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.4 + Math.random() * 2.2, 12, 10), cm);
        puff.position.set(j * 3 - 4.5, Math.random() * 0.8, Math.random() * 2 - 1);
        puff.scale.y = 0.55;
        cloud.add(puff);
      }
      cloud.position.set((Math.random() - 0.5) * 130, 30 + Math.random() * 16, -Math.random() * 260);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }

    // দূরে ঢাকার আকাশরেখা (কুয়াশায় আবছা)
    const skyline = new THREE.Group();
    for (let i = 0; i < 26; i++) {
      const h = 9 + Math.random() * 24;
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(5 + Math.random() * 6, h, 5),
        mat(0x8fb3cc, { roughness: 1 })
      );
      b.position.set(-95 + i * 7.6 + Math.random() * 3, h / 2, -212 - Math.random() * 18);
      skyline.add(b);
    }
    this.scene.add(skyline);

    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  buildScenery() {
    const signTexts = ["ঢাকা ১২০", "ঢাকা →", "সাবধানে চালান", "ঢাকা ৬০", "হর্ন দিন", "ঢাকা ২০"];
    let signIdx = 0;
    for (let z = 14; z > -SCENERY_SPAN; z -= 13) {
      for (const side of [-1, 1]) {
        const roll = Math.random();
        let obj;
        let x;
        if (roll < 0.52) {
          obj = makeTree();
          x = side * (8.6 + Math.random() * 4.5);
          const s = 0.9 + Math.random() * 0.9;
          obj.scale.setScalar(s);
        } else if (roll < 0.8) {
          obj = makeBuilding();
          x = side * (13.5 + Math.random() * 5);
          obj.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        } else if (roll < 0.88) {
          obj = makeRoadSign(signTexts[signIdx++ % signTexts.length]);
          x = side * 7.6;
          obj.rotation.y = side < 0 ? 0.25 : -0.25;
        } else {
          continue;
        }
        obj.position.set(x, 0, z - Math.random() * 6);
        this.scene.add(obj);
        this.scenery.push(obj);
      }
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // মোবাইলে (খাড়া পর্দা) একটু বেশি দেখা যাক
    this.camera.fov = this.camera.aspect < 0.8 ? 74 : 62;
    this.camera.updateProjectionMatrix();
  }

  addShake(amount) {
    this.shake = Math.min(1, this.shake + amount);
  }

  // dt সেকেন্ড, worldSpeed = দুনিয়া কত দ্রুত এগোচ্ছে (একক/সেকেন্ড)
  update(dt, worldSpeed, targetLaneX, elapsed) {
    // রাস্তার টেক্সচার স্ক্রল
    this.roadTex.offset.y += (worldSpeed * dt) / (ROAD_LENGTH / 30);

    // পাশের দৃশ্য এগিয়ে আসে, পেছনে গেলে সামনে ফেরত
    for (const obj of this.scenery) {
      obj.position.z += worldSpeed * dt;
      if (obj.position.z > 22) obj.position.z -= SCENERY_SPAN;
    }
    for (const cloud of this.clouds) {
      cloud.position.z += worldSpeed * dt * 0.25;
      cloud.position.x += dt * 0.7;
      if (cloud.position.z > 30) cloud.position.z = -280;
      if (cloud.position.x > 85) cloud.position.x = -85;
    }

    // ট্রাক লেন বদলায় — মসৃণভাবে, হালকা হেলানসহ
    const prevX = this.playerX;
    const k = 1 - Math.exp(-dt * 5.2);
    this.playerX += (targetLaneX - this.playerX) * k;
    const laneVel = dt > 0 ? (this.playerX - prevX) / dt : 0;
    this.player.position.x = this.playerX;
    this.player.position.y = Math.abs(Math.sin(elapsed * 14)) * 0.03 * Math.min(1, worldSpeed / 18);
    this.player.rotation.z = THREE.MathUtils.clamp(-laneVel * 0.045, -0.14, 0.14);
    this.player.rotation.y = THREE.MathUtils.clamp(-laneVel * 0.06, -0.22, 0.22);
    for (const wheel of this.playerWheels) {
      wheel.rotation.x -= (worldSpeed * dt) / 0.46;
    }

    // ক্যামেরা ট্রাকের পেছনে, ধাক্কায় কাঁপে
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const shX = (Math.random() - 0.5) * this.shake * 0.55;
    const shY = (Math.random() - 0.5) * this.shake * 0.4;
    const camX = this.playerX * 0.55 + shX;
    this.camera.position.x += (camX - this.camera.position.x) * Math.min(1, dt * 6);
    this.camera.position.y = 6.4 + shY;
    this.camera.position.z = 11.5;
    this.camera.lookAt(this.playerX * 0.85, 1.4, -14);

    this.renderer.render(this.scene, this.camera);
  }
}
