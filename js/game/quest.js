// The thread through the world: find shy little lights, wake the cold beacons,
// and at last the Great Wick itself.
(function (LL) {
  "use strict";
  const { M, PL } = LL;
  const T = PL.tarnwick, TAU = Math.PI * 2;
  const on = (a, r) => [T.x + Math.cos(a) * r, T.z + Math.sin(a) * r];
  // x, z and a height to start looking for the floor from
  const SPOTS = {
    reach: [[299.5, 19.5, 70], [278, -13, 94], [204, 34, 90]],
    tarnwick: [[...on(4.5, 41), 70], [...on(2.0, 90), 80], [...on(4.72, 110), 90]],
    highwick: [[354, -544, 156], [264, -586, 152], [323, -612.5, 110]],
    blushwood: [[-277, 413, 100], [-316, 452, 100], [-402, 505, 104]],
    underglow: [[330, 420.5, 86], [401, 409, 66], [447, 402, 64]],
    rimewall: [[-84, -1032, 150], [-145, -1050, 150], [-30, -1130, 190]],
    kettle: [[752, 730, 120], [822, 702, 110], [690, 692, 160]],
  };
  const ORDER = ["reach", "tarnwick", "blushwood", "highwick", "underglow", "rimewall", "kettle", "greatwick"];

  class Quest {
    constructor(game) {
      this.g = game;
      this.lit = new Set();
      this.got = new Set();
      this.seen = new Set();
      this.glims = [];
      for (const k in SPOTS) SPOTS[k].forEach((s, i) => this.glims.push({ id: k + i, of: k, x: s[0], z: s[1], y0: s[2], y: null, ph: this.glims.length * 1.3, gone: 0 }));
      this.beacons = {};
      for (const b of LL.kit.beacons) this.beacons[b.id] = b;
      this.fire = null;
      this.flare = {};
      this.party = 0;
      this.sky = [];
      this.last = { id: null, t: -99 };
      this.lights = [];
    }
    count(id) { return this.glims.filter((g) => g.of === id && this.got.has(g.id)).length; }
    get woken() { return ORDER.filter((k) => k !== "greatwick" && this.lit.has(k)).length; }
    // the place the player is standing in, if any
    here() {
      const p = this.g.player.pos;
      let best = null, bd = 1;
      for (const k in PL) { const d = Math.hypot(PL[k].x - p[0], PL[k].z - p[2]) / PL[k].r; if (d < bd) { bd = d; best = k; } }
      return best;
    }
    goal() {
      const h = this.here();
      if (this.lit.has("greatwick")) return "Every light is awake. The world is yours.";
      if (h === "greatwick" || this.woken === 7) return this.woken === 7 ? "Climb the Great Wick and wake it" : `The Great Wick waits: ${this.woken} of 7 beacons awake`;
      if (h && this.beacons[h]) {
        if (this.lit.has(h)) return `${PL[h].name} is awake`;
        const n = this.count(h);
        return n < 3 ? `${PL[h].name}: ${n} of 3 glims` : `${PL[h].name}: bring the glims to the beacon`;
      }
      return this.woken ? `${this.woken} of 7 beacons awake` : "Find the first beacon, out in the valley";
    }
    update(dt, t) {
      const g = this.g, p = g.player.pos, w = g.world;
      this.lights.length = 0;
      const here = this.here();
      if (here && (here !== this.last.id || t - this.last.t > 240)) {
        if (here !== this.last.id) { g.ui.card(PL[here].name, !this.beacons[here] ? "" : this.lit.has(here) ? "Its beacon burns" : here === "greatwick" ? "Unlit for longer than anyone can say" : "Its beacon is cold"); g.audio.arrive(); }
        this.last = { id: here, t };
        if (!this.seen.has(here)) { this.seen.add(here); g.save.soon(); }
      } else if (here) this.last.t = t;
      else if (t - this.last.t > 25) this.last.id = null;

      for (const q of this.glims) {
        if (this.got.has(q.id)) { q.gone = Math.min(1, q.gone + dt * 1.6); continue; }
        const d = Math.hypot(q.x - p[0], q.z - p[2]);
        if (d > 90) continue;
        if (q.y === null) {
          if (!w.chunkAt(q.x, q.z)) continue;
          let y = q.y0, i = 0;
          while (i++ < 40 && LL.SOLID[Math.max(0, w.get(q.x, y, q.z))]) y++;
          i = 0;
          while (i++ < 90 && y > 2 && !LL.SOLID[Math.max(0, w.get(q.x, y - 1, q.z))] && w.get(q.x, y - 1, q.z) !== M.water) y--;
          q.y = Math.floor(y) + 2.3;
        }
        const D = Math.hypot(q.x - p[0], q.y - p[1] - 1.8, q.z - p[2]);
        if (D < 3.1) {
          this.got.add(q.id);
          const n = this.count(q.of);
          g.audio.glim(n);
          g.ui.toast(n < 3 ? `A glim of ${PL[q.of].name}, ${3 - n} more nearby` : "That is all three. Find the beacon.");
          g.save.soon();
        }
        this.lights.push({ x: q.x, y: q.y, z: q.z, r: 15, c: [1.5, 1.12, 0.55] });
      }

      // a beacon taking light
      if (this.fire) {
        const f = this.fire, b = f.b;
        f.t += dt;
        const k = Math.min(1, f.t / 2.4);
        this.lights.push({ x: b.x, y: b.y + 2.5, z: b.z, r: 12 + 40 * k, c: [5 * k, 3.6 * k, 1.8 * k] });
        if (f.t > 2.4) { this.fire = null; this.wake(b.id); }
      }
      for (const k in this.flare) this.flare[k] = Math.max(0, this.flare[k] - dt * 0.28);
      if (this.lit.has("greatwick")) this.party = Math.min(1, this.party + dt * 0.14);
    }
    // the use button, near a beacon
    touch() {
      if (this.fire) return true;
      const p = this.g.player.pos;
      for (const id of ORDER) {
        const b = this.beacons[id];
        if (!b || Math.hypot(b.x - p[0], b.z - p[2]) > b.r + 2 || Math.abs(b.y - p[1]) > 9) continue;
        if (this.lit.has(id)) return false;
        const need = id === "greatwick" ? 7 - this.woken : 3 - this.count(id);
        if (need > 0) {
          this.g.ui.toast(id === "greatwick" ? `Stone cold. ${need} beacon${need > 1 ? "s" : ""} still asleep.` : `Cold glass. It wants ${need} more glim${need > 1 ? "s" : ""}.`);
          return true;
        }
        this.fire = { b, t: 0 };
        this.g.audio.kindle();
        return true;
      }
      return false;
    }
    near() {
      const p = this.g.player.pos;
      for (const id of ORDER) {
        const b = this.beacons[id];
        if (b && !this.lit.has(id) && Math.hypot(b.x - p[0], b.z - p[2]) < b.r + 2 && Math.abs(b.y - p[1]) < 9) return id === "greatwick" ? this.woken === 7 : this.count(id) >= 3;
      }
      return false;
    }
    wake(id) {
      const g = this.g, b = this.beacons[id], list = [];
      for (let y = -4; y <= 9; y++) for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) {
        const X = Math.floor(b.x) + x, Y = Math.floor(b.y) + y, Z = Math.floor(b.z) + z;
        if (g.world.get(X, Y, Z) === M.cold) list.push(X, Y, Z, M.beacon);
      }
      // a flame as tall as a house, standing in the stone petals
      if (id === "greatwick") for (let y = 0; y < 54; y++) {
        const k = (y + 0.5) / 54, r = 8.6 * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.62)), 1.15), cx = 1.6 * Math.sin(k * 4.2), cz = 1.3 * Math.sin(k * 3.1 + 1);
        for (let z = -11; z <= 11; z++) for (let x = -11; x <= 11; x++) {
          const d = Math.hypot(x - cx, z - cz);
          if (d < r) list.push(Math.floor(b.x) + x, Math.floor(b.y) + 6 + y, Math.floor(b.z) + z, d < r * 0.62 ? M.beacon : (x * 7 + y * 3 + z * 5) % 4 ? M.lantern : M.ember);
        }
      }
      if (list.length) g.world.set(list);
      this.lit.add(id);
      this.flare[id] = 1;
      g.lampsChanged = true;
      g.audio.woken(id === "greatwick");
      g.ui.card(id === "greatwick" ? "The Great Wick is lit" : PL[id].name + " is awake", id === "greatwick" ? "Look up" : this.woken < 7 ? `${7 - this.woken} beacons still sleep` : "Only the Great Wick is left, far in the west");
      g.save.write();
    }
    beams(t) {
      const out = [];
      for (const id of this.lit) { const b = this.beacons[id]; if (b) out.push({ x: b.x, y: b.y + 4, z: b.z, k: (id === "greatwick" ? 1.5 : 0.75) + 3 * (this.flare[id] || 0) + 0.06 * Math.sin(t * 1.7 + b.x) }); }
      return out;
    }
    // lanterns let go into the night once everything is lit
    skyHalos(t, cam) {
      const out = [];
      if (this.party <= 0 || this.g.day.night < 0.2) return out;
      if (!this.sky.length) {
        const r = LL.rng(31);
        for (let i = 0; i < 170; i++) {
          const c = i < 110 ? PL.greatwick : T, a = r() * TAU, d = 14 + r() * (i < 110 ? 190 : 110);
          this.sky.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, o: r(), s: 0.004 + r() * 0.003, w: r() * TAU, c: [[1, 0.7, 0.34], [1, 0.52, 0.34], [1, 0.84, 0.56]][i % 3] });
        }
      }
      for (const s of this.sky) {
        const k = (t * s.s + s.o) % 1, f = Math.min(1, k * 12, (1 - k) * 5) * this.party * this.g.day.night;
        out.push(s.x + Math.sin(t * 0.13 + s.w) * 14 + k * 90, 92 + k * 330, s.z + Math.cos(t * 0.11 + s.w) * 14 + k * 60, 0.8 + 0.7 * f, s.c[0] * f, s.c[1] * f, s.c[2] * f);
      }
      return out;
    }
    draw(q, t, cam) {
      q.light = [1, 0, 0, 0];
      for (const g of this.glims) {
        if (g.y === null || g.gone >= 1 || Math.hypot(g.x - cam[0], g.z - cam[2]) > 95) continue;
        const k = g.gone, s = (1 - k) * (0.9 + 0.1 * Math.sin(t * 3 + g.ph)), y = g.y + Math.sin(t * 1.4 + g.ph) * 0.35 + k * 3;
        q.push().move(g.x, y, g.z).turn(1, t * 0.9 + g.ph + k * 9).turn(0, 0.6).size(s);
        q.box(0, 0, 0, 0.42, 0.42, 0.42, [1, 0.93, 0.74], 1);
        for (let i = 0; i < 4; i++) q.push().turn(1, t * 1.6 + i * 1.571).move(0.72, Math.sin(t * 2 + i) * 0.22, 0).turn(2, t * 2).box(0, 0, 0, 0.15, 0.15, 0.15, [1, 0.74, 0.38], 0.95).pop();
        q.pop();
      }
      if (this.fire) {
        const f = this.fire, b = f.b, k = Math.min(1, f.t / 2.4);
        for (let i = 0; i < 42; i++) {
          const a = i * 0.77 + t * (2 + k * 5), r = (1 - k) * 7 * (0.4 + ((i * 7) % 10) / 14) + 0.7, h = ((i * 0.37 + t * 0.9) % 1) * 6;
          q.push().move(b.x + Math.cos(a) * r, b.y + h, b.z + Math.sin(a) * r).turn(1, a).turn(0, a).box(0, 0, 0, 0.2, 0.2, 0.2, [1, 0.78, 0.42], 1).pop();
        }
      }
      // embers over the Great Wick's flame
      if (this.lit.has("greatwick")) {
        const b = this.beacons.greatwick;
        if (Math.hypot(b.x - cam[0], b.z - cam[2]) < 420) for (let i = 0; i < 60; i++) {
          const k = (t * 0.16 + i * 0.618) % 1, a = i * 2.4 + t * 0.5, r = 1.5 + k * 9, s = (1 - k) * 0.9 + 0.12;
          q.push().move(b.x + Math.cos(a) * r, b.y + 30 + k * 60, b.z + Math.sin(a) * r).turn(1, a * 3).turn(0, t + i).box(0, 0, 0, s, s, s, [1, 0.62 + 0.2 * (1 - k), 0.25], 1).pop();
        }
      }
    }
    state() { return { lit: [...this.lit], got: [...this.got], seen: [...this.seen] }; }
    load(s) { this.lit = new Set(s.lit || []); this.got = new Set(s.got || []); this.seen = new Set(s.seen || []); for (const g of this.glims) if (this.got.has(g.id)) g.gone = 1; if (this.lit.has("greatwick")) this.party = 1; }
  }
  Quest.ORDER = ORDER;
  LL.Quest = Quest;
})(window.LL);
