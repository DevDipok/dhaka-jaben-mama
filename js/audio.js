// WebAudio দিয়ে ছোট ছোট সাউন্ড এফেক্ট — কোনো অডিও ফাইল লাগে না।

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.engineOsc = null;
    this.engineGain = null;
  }

  // ব্রাউজারের নিয়ম: ব্যবহারকারীর ক্লিকের পরেই অডিও শুরু করা যায়
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) this.stopEngine();
  }

  tone(freq, dur, { type = "sine", gain = 0.15, slideTo = null, delay = 0 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  horn() {
    // প্যাঁপো! দুই সুরের হর্ন
    this.tone(392, 0.28, { type: "square", gain: 0.08 });
    this.tone(494, 0.28, { type: "square", gain: 0.08 });
    this.tone(392, 0.22, { type: "square", gain: 0.08, delay: 0.34 });
    this.tone(494, 0.22, { type: "square", gain: 0.08, delay: 0.34 });
  }

  ding() {
    this.tone(880, 0.18, { gain: 0.12 });
    this.tone(1318, 0.28, { gain: 0.1, delay: 0.1 });
  }

  pickup() {
    this.tone(660, 0.12, { gain: 0.12 });
    this.tone(990, 0.2, { gain: 0.12, delay: 0.09 });
  }

  thud() {
    this.tone(90, 0.35, { type: "sine", gain: 0.35, slideTo: 45 });
    this.tone(160, 0.18, { type: "triangle", gain: 0.18, slideTo: 70 });
  }

  bump() {
    this.tone(140, 0.16, { type: "sine", gain: 0.22, slideTo: 80 });
  }

  startEngine() {
    if (!this.enabled || !this.ctx || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engineOsc.start();
  }

  setEngineSpeed(kmh) {
    if (!this.engineOsc || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(50 + kmh * 0.9, t, 0.15);
    this.engineGain.gain.setTargetAtTime(kmh > 2 ? 0.035 : 0.0, t, 0.2);
  }

  stopEngine() {
    if (this.engineOsc) {
      try { this.engineOsc.stop(); } catch { /* already stopped */ }
      this.engineOsc = null;
      this.engineGain = null;
    }
  }
}
