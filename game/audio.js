"use strict";
/* Lantern Drift — tiny synthesized ship sounds, no audio files. */
window.LD = window.LD || {};

LD.audio = {
  ctx: null,
  muted: false,

  ensureAudio() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  },

  tone(freq, seconds, type, gain, slideTo) {
    if (this.muted) return;
    const ctx = this.ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    amp.gain.setValueAtTime(gain || 0.05, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  },

  scanPing() { this.tone(880, 0.35, "sine", 0.045, 1320); },
  discoveryChime() {
    this.tone(660, 0.4, "triangle", 0.06);
    setTimeout(() => this.tone(990, 0.55, "triangle", 0.055), 120);
  },
  sampleBlip() { this.tone(520, 0.18, "square", 0.025, 760); },
  hullThud() { this.tone(90, 0.3, "sawtooth", 0.07, 45); },
  dockClunk() { this.tone(180, 0.25, "triangle", 0.07, 90); },
  tradeCoin() { this.tone(1180, 0.16, "sine", 0.04, 1560); },
  alarmBuzz() { this.tone(240, 0.22, "square", 0.035, 210); }
};
