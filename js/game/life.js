// Everyone who lives here: Loambacks, Pips, Skims, fish and the Wickfolk.
(function (LL) {
  "use strict";
  const { lerp, clamp, PL } = LL;
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

  // the people of Tarnwick, each with a flame for a thought
  const FOLK = [
    { name: "Osk", robe: [0.24, 0.5, 0.5], say: ["The Reach went dark first. We could see it from the pass.", "Seven beacons in all. Then the Great Wick, if it still remembers how.", "A leaf wing carries you further than you would think. Jump, then jump again."] },
    { name: "Merrin", robe: [0.8, 0.4, 0.33], say: ["I string a new lantern for every guest. That one is yours.", "Break a thing once and your hands remember its pattern.", "The willow was here before the water was."] },
    { name: "Tam Hollow", robe: [0.85, 0.63, 0.3], say: ["Glims come in threes. Shy little lights. Walk up to them slowly.", "Bring three to a cold beacon and hold out your hand.", "Plant a seed, then stand back a bit."] },
    { name: "Ysolde", robe: [0.42, 0.42, 0.66], say: ["At Highwick they used to count the stars aloud.", "The brass rings still turn when nobody is looking.", "Warm air rises by the crag. The Skims know where."] },
    { name: "Pell", robe: [0.55, 0.62, 0.36], say: ["Loambacks do not mind being patted. They hum.", "I mended the mill wheel twice. The third time it mended itself.", "Follow the lamp posts. They were set by people with sore feet."] },
    { name: "Little Nib", robe: [0.9, 0.86, 0.76], say: ["There is a cave where the ceiling has fruit made of light!", "I counted nine Pips today. One was a mushroom.", "When the Great Wick burns, the sky goes green. Gran said."] },
    { name: "Hesper", robe: [0.62, 0.33, 0.42], say: ["Noon is the hour for the Underglow. The sun looks in.", "Evening is the hour for everything else.", "Rimewall keeps a bed made for whoever is cold."] },
  ];

  class Life {
    constructor(game) {
      this.g = game;
      this.land = [];
      this.fish = [];
      this.folk = FOLK.map((f, i) => ({ f, a: (i / FOLK.length) * TAU + 0.9, to: (i / FOLK.length) * TAU + 0.9, r: 61, wait: i, phase: i * 1.7, step: 0, talk: 0, line: 0, x: 0, z: 0, yaw: 0, near: false }));
      this.flocks = [
        { c: [230, 128, 0], R: 105, n: 9, sp: 0.075 }, { c: [PL.tarnwick.x, 112, PL.tarnwick.z], R: 74, n: 6, sp: 0.085 },
        { c: [PL.highwick.x, 196, PL.highwick.z + 20], R: 62, n: 7, sp: 0.1 }, { c: [-1120, 120, 200], R: 130, n: 8, sp: 0.06 }, { c: [-120, 236, -1090], R: 150, n: 6, sp: 0.05 },
      ].map((f, k) => Object.assign(f, { birds: Array.from({ length: f.n }, (_, i) => ({ o: i * 0.17 + rnd(-0.04, 0.04), h: rnd(-7, 7), w: rnd(-9, 9), ph: rnd(0, 6) })), k }));
      this.timer = 0;
      this.t = 0;
      this.said = null;
    }
    ground(x, z, near) {
      const w = this.g.world;
      let y = near === undefined ? Math.round(LL.heightAt(x, z)) + 3 : Math.floor(near) + 3;
      for (let i = 0; i < 12; i++, y--) { const m = w.get(x, y - 1, z); if (m < 0) return null; if (LL.SOLID[m]) return y; if (m === 1) return null; }
      return null;
    }
    spawn() {
      const p = this.g.player.pos;
      this.land = this.land.filter((c) => Math.hypot(c.x - p[0], c.z - p[2]) < 150);
      if (this.land.length > 13) return;
      const a = rnd(0, TAU), d = rnd(38, 92), x = p[0] + Math.cos(a) * d, z = p[2] + Math.sin(a) * d, T = LL.terrain(x, z);
      if (T.h < 67 || T.path > 0 || T.wall || T.snow > 0.3) return;
      const forest = T.forest, blush = T.blush, amber = T.amber, dry = T.dry, y = this.ground(x, z);
      if (y === null || Math.abs(y - T.h) > 2) return;
      if (Math.random() < 0.4 && forest < 0.7) {
        if (this.land.filter((c) => c.kind === 0).length < 4) this.land.push(this.make(0, x, y, z, blush > 0.4 ? [0.92, 0.6, 0.62] : dry > 0.3 ? [0.72, 0.55, 0.32] : [0.42, 0.58, 0.3]));
      } else {
        const c = blush > 0.4 ? [1, 0.85, 0.84] : amber > 0.5 ? [0.9, 0.62, 0.3] : [[0.93, 0.86, 0.72], [0.62, 0.5, 0.4], [0.55, 0.62, 0.66]][Math.floor(rnd(0, 3))];
        for (let i = 0; i < 3; i++) { const X = x + rnd(-4, 4), Z = z + rnd(-4, 4), Y = this.ground(X, Z, y); if (Y !== null) this.land.push(this.make(1, X, Y, Z, shade(c, rnd(0.88, 1.08)))); }
      }
    }
    make(kind, x, y, z, c) { return { kind, x, y, z, c, yaw: rnd(0, TAU), want: rnd(0, TAU), wait: rnd(0, 3), step: 0, s: kind ? rnd(0.75, 1.05) : rnd(0.8, 1.2), ph: rnd(0, 9), happy: 0, vy: y, hop: 0 }; }

    walkers(dt, t) {
      const g = this.g, p = g.player.pos, lamp = g.lantern;
      for (const c of this.land) {
        const d = Math.hypot(c.x - p[0], c.z - p[2]);
        c.happy = Math.max(0, c.happy - dt);
        c.wait -= dt;
        let sp = c.kind ? 5.2 : 1.25;
        if (c.kind === 1 && lamp && g.day.night > 0.3 && d < 34 && d > 5) { c.want = Math.atan2(p[2] - c.z, p[0] - c.x); c.wait = 1; } // Pips love a lantern
        else if (c.kind === 1 && d < 7 && g.player.speed > 11) { c.want = Math.atan2(c.z - p[2], c.x - p[0]); c.wait = 1; sp = 8; }
        else if (c.wait < 0) { c.rest = Math.random() < (c.kind ? 0.45 : 0.5); c.want = c.yaw + rnd(-1.5, 1.5); c.wait = rnd(1.5, c.kind ? 4 : 8); }
        if (c.kind === 0 && d < 6.5) c.rest = true;
        const go = !(c.rest && c.wait > 0) || (c.kind === 1 && lamp && g.day.night > 0.3 && d > 5 && d < 34);
        let da = Math.atan2(Math.sin(c.want - c.yaw), Math.cos(c.want - c.yaw));
        if (go) {
          c.yaw += clamp(da, -2.6 * dt, 2.6 * dt);
          const k = c.kind ? Math.max(0, Math.sin(c.step * 6)) : 1, nx = c.x + Math.cos(c.yaw) * sp * k * dt * 1.4, nz = c.z + Math.sin(c.yaw) * sp * k * dt * 1.4;
          const y = this.ground(nx + Math.cos(c.yaw) * 0.6, nz + Math.sin(c.yaw) * 0.6, c.y);
          if (y === null || Math.abs(y - c.y) > (c.kind ? 2 : 1)) { c.want = c.yaw + rnd(1.6, 3.4); c.wait = 1.2; }
          else { c.x = nx; c.z = nz; c.y = this.ground(nx, nz, c.y) || y; }
          c.step += dt;
        } else c.step = c.kind ? 0 : c.step;
        c.vy += (c.y - c.vy) * Math.min(1, dt * 9);
        c.go = go;
      }
    }
    folkWalk(dt, t) {
      const C = PL.tarnwick, p = this.g.player.pos, far = Math.hypot(p[0] - C.x, p[2] - C.z) > 260;
      this.said = null;
      if (far) return;
      for (const f of this.folk) {
        const d = Math.hypot(f.x - p[0], f.z - p[2]);
        f.near = d < 9 && Math.abs(p[1] - 66) < 7;
        if (f.near) {
          f.go = false;
          const a = Math.atan2(p[2] - f.z, p[0] - f.x);
          f.yaw += clamp(Math.atan2(Math.sin(a - f.yaw), Math.cos(a - f.yaw)), -4 * dt, 4 * dt);
          f.talk += dt;
          if (f.talk > 7) { f.talk = 0; f.line = (f.line + 1) % f.f.say.length; }
          if (!this.said || d < this.said.d) this.said = { d, who: f.f.name, text: f.f.say[f.line], at: [f.x, 70.6, f.z] };
        } else {
          if (f.talk) { f.talk = 0; f.line = (f.line + 1) % f.f.say.length; }
          f.wait -= dt;
          const da = f.to - f.a;
          f.go = f.wait < 0 && Math.abs(da) > 0.01;
          if (f.go) {
            f.a += Math.sign(da) * Math.min(Math.abs(da), (2.6 * dt) / f.r);
            const w = f.a + (Math.sign(da) * Math.PI) / 2;
            f.yaw += clamp(Math.atan2(Math.sin(w - f.yaw), Math.cos(w - f.yaw)), -3 * dt, 3 * dt);
            f.step += dt;
          } else if (f.wait < 0) { f.wait = rnd(3, 11); f.to = f.a + rnd(-1.3, 1.3); f.r = rnd(59.5, 63); }
        }
        const r = (f.rr = f.rr === undefined ? f.r : f.rr + (f.r - f.rr) * dt * 0.5);
        f.x = C.x + Math.cos(f.a) * r;
        f.z = C.z + Math.sin(f.a) * r;
      }
    }

    update(dt, t) {
      this.t = t;
      this.timer -= dt;
      if (this.timer < 0) { this.timer = 0.5; this.spawn(); }
      this.walkers(dt, t);
      this.folkWalk(dt, t);
    }
    // right click on someone friendly
    touch(eye, dir) {
      for (const c of this.land) {
        const v = [c.x - eye[0], c.y + (c.kind ? 0.6 : 1.6) - eye[1], c.z - eye[2]], d = LL.dot3(v, dir);
        if (d < 0 || d > 9) continue;
        if (Math.hypot(v[0] - dir[0] * d, v[1] - dir[1] * d, v[2] - dir[2] * d) < (c.kind ? 1 : 2.4)) { c.happy = 3; this.g.audio.pet(c.kind); return true; }
      }
      return false;
    }

    // ---------------------------------------------------------------- drawing
    draw(q, t, dt, cam) {
      const g = this.g, L = (x, y, z) => LL.lightAt(g.world, g.nearLamps, x, y, z);
      for (const c of this.land) {
        const d = Math.hypot(c.x - cam[0], c.z - cam[2]);
        if (d > 130) continue;
        if (!c.lit || Math.random() < 0.04) c.lit = L(c.x, c.y, c.z);
        q.light = c.lit;
        q.push().move(c.x, c.vy, c.z).face(c.yaw).size(c.s);
        if (c.kind) this.pip(q, c, t);
        else this.loamback(q, c, t);
        q.pop();
      }
      if (Math.hypot(cam[0] - PL.tarnwick.x, cam[2] - PL.tarnwick.z) < 260) {
        for (const f of this.folk) { q.light = L(f.x, 66, f.z); q.push().move(f.x, 66, f.z).face(f.yaw); this.wick(q, f, t); q.pop(); }
        this.shoal(q, t, PL.tarnwick.x, PL.tarnwick.z, 57.5, 34, 22, 3);
      }
      if (Math.hypot(cam[0] - 268, cam[2]) < 150) this.shoal(q, t, 292, 26, 58, 16, 16, 4);
      q.light = [1, 0, 0, 0];
      for (const f of this.flocks) if (g.day.night < 0.6 && Math.hypot(f.c[0] - cam[0], f.c[2] - cam[2]) < 620) this.skims(q, f, t);
      for (const w of LL.kit.wheels) if (Math.hypot(w.x - cam[0], w.z - cam[2]) < 260) this.wheel(q, w, t);
    }
    loamback(q, c, t) {
      const w = c.go ? Math.sin(c.step * 3.4) : 0, br = Math.sin(t * 1.3 + c.ph) * 0.04, skin = [0.7, 0.6, 0.47], sh = c.c, dk = shade(sh, 0.8), rim = [0.6, 0.5, 0.36];
      const nod = c.happy > 0 ? Math.sin(t * 7) * 0.14 : Math.sin(t * 0.7 + c.ph) * 0.07;
      for (const [x, z, s] of [[1.25, 1.1, 1], [-1.25, -1.1, 1], [1.25, -1.1, -1], [-1.25, 1.1, -1]]) {
        q.push().move(x, 0.95, z).turn(2, w * s * 0.42).box(0, -0.45, 0, 0.85, 1.0, 0.75, shade(skin, 0.85)).box(0.05, -0.86, 0, 0.98, 0.2, 0.85, shade(skin, 0.7)).pop();
      }
      q.push().move(0, br, 0);
      q.box(0, 1.15, 0, 3.4, 0.7, 2.5, shade(skin, 0.95));
      q.box(0, 1.56, 0, 4.0, 0.34, 3.2, rim).box(0, 1.92, 0, 3.7, 0.5, 2.9, dk).box(0, 2.34, 0, 3.1, 0.5, 2.4, sh).box(-0.05, 2.7, 0, 2.3, 0.4, 1.8, shade(sh, 1.12)).box(-0.1, 2.96, 0, 1.4, 0.26, 1.1, shade(sh, 1.2));
      // plates round the shell, and moss creeping over them
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + 0.2, x = Math.cos(a) * 1.78, z = Math.sin(a) * 1.4;
        q.box(clamp(x * 1.25, -1.86, 1.86), 1.94 + (i % 3) * 0.05, clamp(z * 1.3, -1.46, 1.46), 0.5, 0.36, 0.5, i % 3 ? shade(rim, 1.12) : shade(sh, 1.25));
        q.box(Math.cos(a * 1.9 + c.ph) * 1.3, 2.62, Math.sin(a * 1.9 + c.ph) * 1.0, 0.42 - (i % 3) * 0.08, 0.2, 0.4, shade(sh, 1.05 + (i % 4) * 0.09));
      }
      // a garden on its back
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + c.ph, r = 0.5 + (i % 4) * 0.36, y = 2.72 + (r < 0.9 ? 0.42 : 0.05), h = 0.22 + (i % 3) * 0.1, sw = Math.sin(t * 1.4 + i) * 0.03;
        q.box(Math.cos(a) * r, y + h / 2, Math.sin(a) * r * 0.8, 0.05, h, 0.05, [0.32, 0.5, 0.22]);
        q.box(Math.cos(a) * r + sw, y + h, Math.sin(a) * r * 0.8, 0.17, 0.1, 0.17, [[0.98, 0.9, 0.8], [0.95, 0.45, 0.38], [0.98, 0.76, 0.34], [0.68, 0.56, 0.92]][i & 3]);
      }
      q.push().move(-0.3, 3.1, 0).turn(2, 0.1 + Math.sin(t * 0.9 + c.ph) * 0.05).box(0, 0.55, 0, 0.14, 1.1, 0.14, [0.45, 0.33, 0.24]);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = i < 6 ? 0.34 : 0.14, y = i < 6 ? 1.25 + (i % 3) * 0.17 : 1.72, s = 0.52 - (i % 4) * 0.06;
        q.push().move(Math.cos(a) * r, y, Math.sin(a) * r).turn(1, a).turn(0, 0.5 + i).box(0, 0, 0, s, s, s, [[0.48, 0.64, 0.3], [0.58, 0.73, 0.36], [0.42, 0.57, 0.28]][i % 3]).pop();
      }
      q.pop();
      q.push().move(1.75, 1.35, 0).turn(2, 0.12 + nod);
      q.box(0.35, 0, 0, 0.9, 0.7, 0.8, skin).box(0.95, 0.12, 0, 0.95, 0.85, 1.0, shade(skin, 1.08)).box(1.3, -0.12, 0, 0.45, 0.4, 0.8, shade(skin, 1.16));
      const bl = c.happy > 0 || Math.sin(t * 0.8 + c.ph * 3) > 0.985 ? 0.04 : 0.2;
      for (const s of [-1, 1]) {
        q.box(1.08, 0.27, s * 0.505, 0.19, bl, 0.05, [0.1, 0.08, 0.09]);
        if (bl > 0.1) q.box(1.12, 0.33, s * 0.53, 0.06, 0.06, 0.03, [1, 1, 1], 0.12);
        q.box(1.2, 0.05, s * 0.505, 0.2, 0.1, 0.03, [0.93, 0.6, 0.5]);
      }
      q.box(1.53, -0.14, 0, 0.03, 0.04, 0.42, [0.4, 0.28, 0.24]).pop();
      q.box(-1.95, 1.15, 0, 0.6, 0.24, 0.3, skin).pop();
    }
    pip(q, c, t) {
      const h = c.go ? Math.max(0, Math.sin(c.step * 6)) : 0, sq = c.go ? 1 + (h - 0.4) * 0.16 : 1 + Math.sin(t * 2.4 + c.ph) * 0.02, col = c.c, lo = shade(col, 0.8);
      const jump = h * 0.85 + (c.happy > 0 ? Math.abs(Math.sin(t * 8)) * 0.5 : 0);
      q.push().move(0, jump, 0);
      for (const s of [-1, 1]) q.box(0.1, 0.09, s * 0.24, 0.36, 0.18, 0.22, lo);
      q.box(0, 0.62 * sq, 0, 0.95, 0.88 * sq, 0.92, col).box(0, 0.62 * sq, 0, 0.8, 1.06 * sq, 0.78, shade(col, 1.05)).box(0.05, 0.5 * sq, 0, 0.98, 0.5, 0.7, shade(col, 1.12));
      const bl = Math.sin(t * 1.1 + c.ph * 5) > 0.98 || c.happy > 0 ? 0.03 : 0.17;
      for (const s of [-1, 1]) {
        q.box(0.5, 0.74 * sq, s * 0.21, 0.05, bl, 0.12, [0.09, 0.07, 0.09]);
        // ears like two folded leaves
        q.push().move(-0.08, 1.12 * sq, s * 0.24).turn(0, s * (0.34 + h * 0.4 + Math.sin(t * 1.7 + c.ph) * 0.06)).turn(2, 0.22 + h * 0.5);
        q.box(0, 0.32, 0, 0.12, 0.66, 0.26, [0.45, 0.64, 0.31]).box(0, 0.68, 0, 0.1, 0.3, 0.16, [0.58, 0.76, 0.38]).pop();
      }
      q.box(0.54, 0.6 * sq, 0, 0.06, 0.07, 0.1, [0.85, 0.45, 0.4]).box(-0.5, 0.45, 0, 0.24, 0.24, 0.24, shade(col, 1.2)).pop();
    }
    wick(q, f, t) {
      const w = f.go ? Math.sin(f.step * 7) : 0, br = Math.sin(t * 1.5 + f.phase) * 0.025, c = f.f.robe, small = f.f.name === "Little Nib" ? 0.68 : 1, skin = [0.97, 0.9, 0.78];
      q.size(small);
      for (const s of [-1, 1]) q.box(0.05 + w * s * 0.22, 0.12, s * 0.24, 0.42, 0.24, 0.26, [0.32, 0.23, 0.18]);
      q.push().move(0, 0.1 + Math.abs(w) * 0.05 + br, 0);
      q.box(0, 0.55, 0, 1.12, 0.75, 1.2, shade(c, 0.82)).box(0, 1.15, 0, 0.98, 0.6, 1.04, c).box(0, 1.62, 0, 0.84, 0.44, 0.9, shade(c, 1.1)).box(0.46, 1.1, 0, 0.08, 1.2, 0.18, shade(c, 1.35));
      for (const s of [-1, 1]) q.push().move(0, 1.62, s * 0.52).turn(2, w * s * 0.6 + (f.near && s > 0 ? 0.9 + Math.sin(t * 5) * 0.2 : 0.06)).box(0.02, -0.36, 0, 0.28, 0.8, 0.26, shade(c, 0.94)).box(0.02, -0.8, 0, 0.2, 0.18, 0.2, skin).pop();
      // a head of pale wax with a living flame
      q.push().move(0, 1.86, 0).turn(2, Math.sin(t * 0.8 + f.phase) * 0.04);
      q.box(0, 0.36, 0, 0.8, 0.72, 0.8, skin).box(0, 0.76, 0, 0.62, 0.16, 0.62, shade(skin, 1.05)).box(-0.3, 0.52, 0.28, 0.2, 0.5, 0.18, shade(skin, 0.95));
      const bl = Math.sin(t * 0.9 + f.phase * 4) > 0.985 ? 0.03 : 0.16;
      for (const s of [-1, 1]) q.box(0.41, 0.38, s * 0.19, 0.04, bl, 0.1, [0.16, 0.1, 0.09]).box(0.405, 0.24, s * 0.3, 0.03, 0.07, 0.12, [0.95, 0.6, 0.48]);
      const fl = 1 + Math.sin(t * 9 + f.phase * 7) * 0.09 + Math.sin(t * 23 + f.phase) * 0.05;
      q.box(0, 0.92, 0, 0.07, 0.2, 0.07, [0.2, 0.14, 0.12]);
      q.push().move(0, 1.02, 0).turn(2, Math.sin(t * 5 + f.phase) * 0.1 - w * 0.08).box(0, 0.12 * fl, 0, 0.3, 0.34 * fl, 0.3, [1, 0.62, 0.22], 0.8).box(0, 0.32 * fl, 0, 0.18, 0.34 * fl, 0.18, [1, 0.84, 0.5], 0.95).pop();
      q.pop().pop();
    }
    skims(q, f, t) {
      for (const b of f.birds) {
        const a = t * f.sp + b.o, R = f.R + Math.sin(t * 0.13 + b.ph) * 12 + b.w, w2 = Math.sin(a * 2 + f.k) * f.R * 0.28;
        const x = f.c[0] + Math.cos(a) * R + w2, z = f.c[2] + Math.sin(a) * R * 0.72, y = f.c[1] + b.h + Math.sin(t * 0.4 + b.ph) * 5;
        const a2 = a + 0.02, x2 = f.c[0] + Math.cos(a2) * R + Math.sin(a2 * 2 + f.k) * f.R * 0.28, z2 = f.c[2] + Math.sin(a2) * R * 0.72;
        const gl = Math.sin(t * 0.5 + b.ph) > 0.25, fl = gl ? 0.22 : Math.sin(t * 7 + b.ph) * 0.62 + 0.1, W = [0.97, 0.95, 0.9], C = [0.9, 0.45, 0.36];
        q.push().move(x, y, z).face(Math.atan2(z2 - z, x2 - x)).turn(0, 0.28).size(1.5);
        q.box(0, 0, 0, 1.3, 0.24, 0.28, W).box(0.78, 0.09, 0, 0.42, 0.18, 0.2, W).box(1.08, 0.08, 0, 0.24, 0.07, 0.08, C).box(-0.86, 0.02, 0, 0.6, 0.06, 0.34, C);
        for (const s of [-1, 1]) {
          q.push().move(0.1, 0.06, s * 0.12).turn(0, -s * fl).box(0, 0, s * 0.5, 0.72, 0.06, 1.0, W);
          q.move(-0.08, 0, s * 1.0).turn(0, s * fl * 0.9).box(0, 0, s * 0.45, 0.5, 0.05, 0.9, W).box(-0.12, 0, s * 0.98, 0.26, 0.05, 0.3, C).pop();
        }
        q.pop();
      }
    }
    shoal(q, t, cx, cz, y0, R, n, seed) {
      q.light = [0.7, 0, 0, 0];
      const cs = [[0.95, 0.55, 0.28], [0.95, 0.9, 0.8], [0.85, 0.34, 0.3], [0.35, 0.55, 0.62]];
      for (let i = 0; i < n; i++) {
        const k = Math.floor(i / 5), sp = 0.13 + (k % 3) * 0.05, a = t * sp * (k & 1 ? -1 : 1) + k * 1.7 + (i % 5) * 0.09 + seed, r = R * (0.42 + 0.5 * Math.abs(Math.sin(k * 2.3 + seed))) + (i % 5) * 1.1;
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = y0 + Math.sin(k * 3 + t * 0.3) * 1.6 + (i % 3) * 0.5;
        if (LL.SOLID[Math.max(0, this.g.world.get(x, y, z))]) continue;
        const wag = Math.sin(t * 8 + i) * 0.4, c = cs[(k + seed) & 3];
        q.push().move(x, y, z).face(a + (k & 1 ? -1 : 1) * Math.PI * 0.5).turn(1, -wag * 0.25);
        q.box(0.1, 0, 0, 0.75, 0.3, 0.2, c).box(0.08, 0.02, 0, 0.5, 0.42, 0.13, shade(c, 0.9)).push().move(-0.3, 0, 0).turn(1, wag).box(-0.2, 0, 0, 0.34, 0.3, 0.05, shade(c, 1.1)).pop().pop();
      }
    }
    wheel(q, w, t) {
      const wood = [0.45, 0.32, 0.22], R = w.r;
      q.light = LL.lightAt(this.g.world, this.g.nearLamps, w.x, w.y + 2, w.z);
      q.push().move(w.x, w.y, w.z).turn(1, 0.4).turn(2, t * 0.32);
      for (const s of [-1.1, 1.1]) for (let i = 0; i < 12; i++) q.push().turn(2, (i / 12) * TAU).box(R * 0.94, 0, s, 0.4, R * 0.51, 0.3, wood).pop();
      for (let i = 0; i < 12; i++) q.push().turn(2, (i / 12) * TAU).box(R * 0.96, 0, 0, 1.0, 0.16, 2.4, shade(wood, 1.2)).pop();
      for (let i = 0; i < 6; i++) q.push().turn(2, (i / 6) * TAU).box(R * 0.46, 0, -1.1, R * 0.94, 0.3, 0.22, wood).box(R * 0.46, 0, 1.1, R * 0.94, 0.3, 0.22, wood).pop();
      q.box(0, 0, 0, 0.9, 0.9, 3.4, shade(wood, 0.8)).pop();
    }
  }
  LL.Life = Life;
})(window.LL);
