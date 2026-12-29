// HUD, টিকার, টোস্ট, স্ক্রিন (শুরু/বিরতি/ইভেন্ট/রেজাল্ট) — সব DOM কাজ এখানে।

import { TICKER_LINES } from "./config.js";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function bnNum(n) {
  return String(Math.round(n)).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}
export function bnMoney(n) {
  return "৳" + bnNum(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
export function bnClock(totalMinutes) {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = Math.floor(totalMinutes % 60);
  const period = h24 < 5 ? "রাত" : h24 < 12 ? "সকাল" : h24 < 16 ? "দুপুর" : h24 < 19 ? "বিকেল" : "রাত";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${period} ${bnNum(h12)}:${String(m).padStart(2, "0").replace(/\d/g, (d) => BN_DIGITS[Number(d)])}`;
}

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.hud = $("hud");
    this.touch = $("touchControls");
    this.toastEl = $("toast");
    this.toastTimer = null;

    // টিকার: লাইনগুলো দুইবার বসানো, যাতে স্ক্রল লুপ মসৃণ হয়
    const track = $("tickerTrack");
    const html = TICKER_LINES.map((line) => `<span>🔴 ${line}</span>`).join("");
    track.innerHTML = html + html;
  }

  showGameChrome(show) {
    this.hud.hidden = !show;
    this.touch.hidden = !show;
  }

  updateHud(g) {
    $("hudMoney").textContent = bnMoney(g.money);
    $("hudClock").textContent = bnClock(g.clockMinutes);
    $("hudSpeed").textContent = `${bnNum(g.speedKmh)} কিমি/ঘণ্টা`;
    $("hudHappy").textContent = `${bnNum(g.happy)}%`;
    $("hudFresh").textContent = `${bnNum(g.fresh)}%`;
    $("hudDistance").textContent = `ঢাকা আর ${bnNum(Math.max(0, g.distanceKm))} কিমি`;
    const done = 1 - Math.max(0, g.distanceKm) / g.totalKm;
    $("progressFill").style.width = `${Math.min(100, done * 100)}%`;
  }

  toast(msg, bad = false) {
    this.toastEl.textContent = msg;
    this.toastEl.className = bad ? "toast bad" : "toast";
    this.toastEl.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastEl.hidden = true; }, 3200);
  }

  show(id, show = true) {
    $(id).hidden = !show;
  }

  showEvent(ev, onChoice) {
    $("eventWho").textContent = ev.who;
    $("eventTitle").textContent = ev.title;
    $("eventBody").textContent = ev.body;
    const box = $("eventChoices");
    box.innerHTML = "";
    ev.choices.forEach((choice) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = "";
      btn.append(document.createTextNode(choice.text));
      const small = document.createElement("small");
      small.textContent = choice.sub;
      btn.append(small);
      btn.addEventListener("click", () => {
        this.show("eventScreen", false);
        onChoice(choice);
      }, { once: true });
      box.append(btn);
    });
    this.show("eventScreen", true);
  }

  showResult(g, gradeInfo, score) {
    $("resultGrade").textContent = gradeInfo.grade;
    $("resultTitle").textContent = gradeInfo.title;
    $("resultLine").textContent = gradeInfo.line;
    $("resultMoney").textContent = bnMoney(g.money);
    $("resultClock").textContent = bnClock(g.clockMinutes);
    $("resultHappy").textContent = `${bnNum(g.happy)}%`;
    $("resultFresh").textContent = `${bnNum(g.fresh)}%`;
    $("resultScore").textContent = bnNum(score);
    this.show("resultScreen", true);
  }

  async copyScore(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
      return ok;
    }
  }
}
