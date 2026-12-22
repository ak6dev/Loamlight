// Every sound and every note is made here as the game runs. No recordings.
(function (LL) {
  "use strict";
  const { M, STYLE, MAT } = LL;
  const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // each place has its own scale and slow chords (semitones above the root)
  const MOOD = {
    perch: { root: 50, scale: [0, 2, 4, 7, 9, 11, 14, 16], chords: [[0, 7, 16, 21], [-5, 2, 11, 16], [-3, 4, 12, 19], [-7, 4, 9, 16]], pace: 1 },
    tarnwick: { root: 55, scale: [0, 2, 4, 7, 9, 12, 14, 16], chords: [[0, 7, 14, 16], [5, 9, 12, 16], [-3, 4, 7, 14], [-5, 2, 7, 11]], pace: 1.25 },
    blushwood: { root: 57, scale: [0, 2, 4, 7, 9, 11, 14, 19], chords: [[0, 7, 11, 16], [-4, 3, 8, 15], [5, 12, 16, 19], [-5, 2, 9, 14]], pace: 1.05 },
    underglow: { root: 52, scale: [0, 2, 3, 7, 9, 10, 14, 15], chords: [[0, 7, 14, 15], [-2, 5, 10, 14], [-4, 3, 8, 15]], pace: 0.62 },
    highwick: { root: 47, scale: [0, 2, 3, 7, 8, 10, 12, 15], chords: [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]], pace: 0.85 },
    rimewall: { root: 54, scale: [0, 2, 5, 7, 9, 12, 14, 17], chords: [[0, 7, 14, 17], [-5, 2, 9, 14], [-7, 0, 5, 12]], pace: 0.7 },
    kettle: { root: 48, scale: [0, 2, 4, 5, 7, 10, 12, 14], chords: [[0, 7, 10, 16], [5, 9, 12, 17], [-2, 5, 10, 14]], pace: 0.9 },
    greatwick: { root: 50, scale: [0, 2, 3, 5, 7, 10, 12, 14], chords: [[0, 7, 12, 15], [-2, 5, 10, 17], [-4, 3, 7, 12], [-5, 2, 7, 10]], pace: 0.72 },
  };

  class Sound {
    constructor() {
      this.on = false;
      this.vol = { music: 0.6, world: 0.8 };
      this.lit = 0;
      this.mood = "perch";
      this.next = 0;
      this.beat = 0;
      this.chord = 0;
      this.note = 3;
      this.rest = 0;
    }
    // browsers only allow sound after a click
    start() {
      if (this.on) { if (this.c.state === "suspended") this.c.resume(); return; }
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      try { this.c = new C(); } catch (e) { return; }
      const c = this.c;
      this.on = true;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 3;
      this.out = c.createGain();
      this.out.connect(comp);
      comp.connect(c.destination);
      this.music = c.createGain();
      this.world = c.createGain();
      this.music.connect(this.out);
      this.world.connect(this.out);
      this.setVol();
      // a large soft room
      const len = c.sampleRate * 3.6, ir = c.createBuffer(2, len, c.sampleRate);
      for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < len; i++) { const t = i / len; l += ((Math.random() * 2 - 1) - l) * (0.55 - 0.45 * t); d[i] = l * Math.pow(1 - t, 2.6) * 1.7; } }
      this.room = c.createConvolver();
      this.room.buffer = ir;
      const wet = c.createGain();
      wet.gain.value = 0.55;
      this.room.connect(wet);
      wet.connect(this.out);
      this.sendM = c.createGain(); this.sendM.gain.value = 0.7; this.music.connect(this.sendM); this.sendM.connect(this.room);
      this.sendW = c.createGain(); this.sendW.gain.value = 0.12; this.world.connect(this.sendW); this.sendW.connect(this.room);
      const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = n;
      const bed = (type, f, q) => {
        const s = c.createBufferSource(), a = c.createBiquadFilter(), g = c.createGain();
        s.buffer = n; s.loop = true; a.type = type; a.frequency.value = f; a.Q.value = q; g.gain.value = 0;
        s.connect(a); a.connect(g); g.connect(this.world); s.start(0, Math.random() * 2);
        return { a, g };
      };
      this.wind = bed("bandpass", 380, 0.6);
      this.air = bed("bandpass", 900, 0.9);
      this.sea = bed("lowpass", 520, 0.3);
      this.fall = bed("bandpass", 1300, 0.35);
      this.drone = c.createOscillator();
      this.droneG = c.createGain();
      this.drone.type = "sine";
      this.drone.frequency.value = 58;
      this.droneG.gain.value = 0;
      this.drone.connect(this.droneG); this.droneG.connect(this.world); this.drone.start();
      this.next = c.currentTime + 1.5;
      this.call = c.currentTime + 3;
    }
    setVol() { if (this.on) { this.music.gain.value = this.vol.music * 1.7; this.world.gain.value = this.vol.world * 1.7; } }
    quiet(q) { if (this.on) this.out.gain.setTargetAtTime(q ? 0.25 : 1, this.c.currentTime, 0.3); }

    // ---- building blocks
    puff(f, q, len, vol, type, when, slide) {
      if (!this.on) return;
      const c = this.c, t = when || c.currentTime, s = c.createBufferSource(), a = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise;
      a.type = type || "bandpass"; a.frequency.setValueAtTime(f, t); a.Q.value = q;
      if (slide) a.frequency.exponentialRampToValueAtTime(slide, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.connect(a); a.connect(g); g.connect(this.world); s.start(t, Math.random() * 1.8); s.stop(t + len + 0.05);
    }
    tone(f, len, vol, type, when, to, slide, attack) {
      if (!this.on) return;
      const c = this.c, t = when || c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine"; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (attack || 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(to || this.world); o.start(t); o.stop(t + len + 0.05);
    }
    bell(n, when, vol, to) { const f = mtof(n); this.tone(f, 2.6, vol, "sine", when, to); this.tone(f * 2.76, 0.9, vol * 0.25, "sine", when, to); this.tone(f * 5.4, 0.35, vol * 0.1, "sine", when, to); }

    // ---- what things are made of
    family(m) {
      const s = MAT[m] ? MAT[m].style : 0, q = STYLE;
      if ([q.plank, q.bark, q.thatch].includes(s)) return "wood";
      if ([q.turf, q.moss, q.leaf, q.cloth].includes(s)) return "soft";
      if ([q.sand, q.soil, q.snow].includes(s)) return "loose";
      if ([q.crystal, q.lamp, q.window].includes(s)) return "glass";
      if ([q.copper, q.brass].includes(s)) return "metal";
      return "stone";
    }
    step(m) {
      const r = 0.85 + Math.random() * 0.3, f = this.family(m);
      if (f === "wood") { this.tone(150 * r, 0.09, 0.10, "sine", 0, null, 90); this.puff(700 * r, 1.2, 0.06, 0.05); }
      else if (f === "soft") this.puff(520 * r, 0.7, 0.13, 0.055, "lowpass");
      else if (f === "loose") this.puff(1500 * r, 0.6, 0.12, 0.05);
      else if (f === "metal") { this.tone(420 * r, 0.12, 0.03, "triangle"); this.puff(1800, 2, 0.05, 0.04); }
      else this.puff(1250 * r, 1.5, 0.06, 0.075);
    }
    hit(m) {
      const r = 0.85 + Math.random() * 0.3, f = this.family(m);
      if (f === "wood") { this.tone(190 * r, 0.16, 0.26, "triangle", 0, null, 80); this.puff(900 * r, 1, 0.1, 0.14); }
      else if (f === "soft") { this.puff(1400 * r, 0.6, 0.16, 0.12, "bandpass", 0, 500); }
      else if (f === "loose") this.puff(900 * r, 0.6, 0.2, 0.16, "bandpass", 0, 350);
      else if (f === "glass") { for (let i = 0; i < 4; i++) this.tone(1500 + Math.random() * 2600, 0.3, 0.05, "sine", this.on && this.c.currentTime + i * 0.025); this.puff(4200, 2, 0.12, 0.06); }
      else { this.tone(120 * r, 0.12, 0.2, "sine", 0, null, 60); this.puff(1700 * r, 0.9, 0.14, 0.2, "bandpass", 0, 600); }
    }
    set(m) {
      const f = this.family(m), r = 0.92 + Math.random() * 0.16;
      if (f === "glass") { this.bell(79 + Math.floor(Math.random() * 3) * 2, 0, 0.05); return; }
      this.tone((f === "wood" ? 240 : f === "stone" ? 170 : 130) * r, 0.1, 0.2, "triangle", 0, null, 90);
      this.puff((f === "stone" ? 1500 : 800) * r, 1, 0.07, 0.1);
    }
    tick() { this.tone(880, 0.05, 0.03, "sine"); }
    learn() { if (!this.on) return; const t = this.c.currentTime; [76, 81, 88].forEach((n, i) => this.bell(n, t + i * 0.09, 0.05)); }
    glim(n) { if (!this.on) return; const t = this.c.currentTime; [69, 76, 81, 85, 88].slice(0, 2 + n).forEach((k, i) => this.bell(k, t + i * 0.11, 0.09)); }
    kindle() { if (!this.on) return; const t = this.c.currentTime; for (let i = 0; i < 14; i++) this.bell(57 + [0, 4, 7, 12, 16, 19, 24][i % 7] + (i > 6 ? 12 : 0), t + i * 0.16, 0.03 + i * 0.003); this.puff(300, 0.6, 2.4, 0.1, "bandpass", 0, 2600); }
    woken(big) {
      if (!this.on) return;
      const t = this.c.currentTime;
      for (const n of big ? [38, 45, 50, 57, 62, 66, 69, 74, 78, 81] : [50, 57, 62, 66, 69, 74]) { this.tone(mtof(n), big ? 9 : 6, 0.055, "triangle", t, null, 0, 0.7); this.tone(mtof(n) * 1.004, big ? 9 : 6, 0.04, "sine", t, null, 0, 1.2); }
      this.bell(86, t + 0.2, 0.08); this.bell(93, t + 0.55, 0.06);
      this.lit++;
    }
    arrive() { if (!this.on) return; const t = this.c.currentTime, m = MOOD[this.mood] || MOOD.perch; this.bell(m.root + 24, t, 0.05); this.bell(m.root + 31, t + 0.28, 0.045); }
    fell() { this.puff(900, 0.5, 0.7, 0.2, "bandpass", 0, 240); this.tone(90, 0.4, 0.25, "sine", this.on && this.c.currentTime + 0.35, null, 45); }
    plant() { this.puff(500, 0.8, 0.18, 0.12, "lowpass"); if (this.on) [64, 69, 73].forEach((n, i) => this.bell(n, this.c.currentTime + 0.1 + i * 0.12, 0.04)); }
    pet(small) { if (!this.on) return; const t = this.c.currentTime; if (small) [0, 0.09, 0.2].forEach((d, i) => this.tone(900 + i * 220, 0.1, 0.05, "sine", t + d, null, 1500 + i * 200)); else { this.tone(98, 1.6, 0.12, "triangle", t, null, 110, 0.25); this.tone(147, 1.4, 0.05, "sine", t + 0.1, null, 164, 0.3); } }
    splash(v) { this.puff(1100, 0.4, 0.5, Math.min(0.3, v * 0.012), "bandpass", 0, 400); }
    wing(on) { this.puff(on ? 500 : 900, 0.6, 0.35, 0.16, "bandpass", 0, on ? 1300 : 300); }
    land(v) { this.tone(80, 0.18, Math.min(0.35, v * 0.012), "sine", 0, null, 45); this.puff(400, 0.7, 0.16, 0.14, "lowpass"); }

    // ---- the air, and slow music. s: { wind, wet, fall, cave, night, under, place, party }
    update(s) {
      if (!this.on) return;
      const c = this.c, t = c.currentTime, g = (n, v) => n.gain.setTargetAtTime(v, t, 0.5);
      const gust = 0.6 + 0.4 * Math.sin(t * 0.23) * Math.sin(t * 0.11 + 2);
      g(this.wind.g, (s.under ? 0.01 : 0.045 + 0.05 * s.high) * gust * (1 - s.cave * 0.85));
      this.wind.a.frequency.setTargetAtTime(280 + 260 * gust + 300 * s.high, t, 0.8);
      g(this.air.g, Math.min(0.22, s.rush * 0.0062));
      this.air.a.frequency.setTargetAtTime(500 + s.rush * 28, t, 0.2);
      g(this.sea.g, s.under ? 0.13 : 0.075 * s.wet * (0.7 + 0.3 * Math.sin(t * 0.7)));
      this.sea.a.frequency.setTargetAtTime(s.under ? 170 : 520, t, 0.3);
      g(this.fall.g, 0.13 * s.fall);
      g(this.droneG, 0.05 * s.cave);
      this.sendW.gain.setTargetAtTime(0.12 + 0.5 * s.cave, t, 0.6);
      if (t > this.call) {
        this.call = t + 1.5 + Math.random() * 6;
        if (s.cave > 0.5) { this.tone(900 + Math.random() * 900, 0.13, 0.05, "sine", t, null, 500); }
        else if (!s.under && s.night > 0.6) { const f = 2300 + Math.random() * 500; for (let i = 0; i < 5; i++) this.tone(f, 0.045, 0.009, "sine", t + i * 0.075); this.call = t + 0.7 + Math.random() * 2.4; }
        else if (!s.under && s.high < 0.8) {
          const f = 1500 + Math.random() * 1600, k = 2 + Math.floor(Math.random() * 4), v = 0.012 + Math.random() * 0.012;
          for (let i = 0; i < k; i++) this.tone(f * (1 + 0.12 * Math.sin(i * 2.1)), 0.12, v, "sine", t + i * (0.13 + Math.random() * 0.07), null, f * (1.25 - 0.5 * Math.random()));
        }
      }
      this.play(s);
    }
    play(s) {
      const c = this.c;
      if (s.place && MOOD[s.place] && s.place !== this.mood && this.beat % 16 === 0) { this.mood = s.place; this.chord = 0; }
      while (this.next < c.currentTime + 0.5) {
        const m = MOOD[this.mood] || MOOD.perch, len = 0.44 / m.pace, t = this.next, b = this.beat++;
        this.next += len;
        // about a minute and a half of music, then some peace
        const part = b % 256;
        if (part > 184) continue;
        const ch = m.chords[this.chord % m.chords.length];
        if (part % 16 === 0) {
          this.chord++;
          const now = m.chords[this.chord % m.chords.length];
          now.forEach((n, i) => { this.pad(mtof(m.root + n), t + i * 0.12, len * 19, 0.028 - i * 0.003); });
          this.tone(mtof(m.root + now[0] - 12), len * 14, 0.075, "sine", t, this.music, 0, 0.3);
        }
        if (part < 8) continue;
        const strong = part % 4 === 0;
        if (this.rest > 0) { this.rest--; continue; }
        if (Math.random() < (strong ? 0.72 : 0.3)) {
          this.note = LL.clamp(this.note + Math.round((Math.random() - 0.5) * 4.4), 0, m.scale.length - 1);
          const n = m.root + 24 + m.scale[this.note];
          this.pluck(mtof(n), t + Math.random() * 0.025, 0.085 * (strong ? 1 : 0.72));
          if (this.lit > 2 && Math.random() < 0.3) this.pluck(mtof(m.root + 12 + ch[1 + (b % 3)]), t + len * 0.5, 0.045);
          if (Math.random() < 0.14) this.rest = 3 + Math.floor(Math.random() * 5);
        }
        if (this.lit > 0 && part % 2 === 1 && Math.random() < 0.05 * Math.min(6, this.lit)) this.bell(m.root + 36 + m.scale[Math.floor(Math.random() * 5)], t, 0.014, this.music);
        if (s.party && part % 8 === 4) this.pluck(mtof(m.root + ch[0]), t, 0.08);
      }
    }
    // a felt-hammer note
    pluck(f, t, v) {
      const c = this.c, g = c.createGain(), l = c.createBiquadFilter();
      l.type = "lowpass"; l.frequency.setValueAtTime(Math.min(5200, f * 5), t); l.frequency.exponentialRampToValueAtTime(Math.max(260, f * 1.1), t + 1.5);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(v * 0.3, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      for (const [k, a, ty] of [[1, 1, "triangle"], [2.001, 0.28, "sine"], [0.5, 0.22, "sine"]]) { const o = c.createOscillator(), h = c.createGain(); o.type = ty; o.frequency.value = f * k; h.gain.value = a; o.connect(h); h.connect(l); o.start(t); o.stop(t + 3.3); }
      l.connect(g); g.connect(this.music);
    }
    pad(f, t, len, v) {
      const c = this.c, g = c.createGain(), l = c.createBiquadFilter();
      l.type = "lowpass"; l.frequency.setValueAtTime(260, t); l.frequency.linearRampToValueAtTime(780, t + len * 0.5); l.frequency.linearRampToValueAtTime(240, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + len * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + len);
      for (const d of [-5, 4]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = d; o.connect(l); o.start(t); o.stop(t + len + 0.1); }
      l.connect(g); g.connect(this.music);
    }
  }
  LL.Sound = Sound;
})(window.LL);
