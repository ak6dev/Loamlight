// Walking, climbing, swimming, gliding on a leaf wing, and free flight.
(function (LL) {
  "use strict";
  const HALF = 0.55, TALL = 3.5, EYE = 3.15;
  const SOLID = LL.SOLID, W = LL.M.water;

  // columns of warm air that carry a glider upwards: x, z, radius, bottom, top
  LL.UPDRAFTS = [
    [LL.PL.kettle.x, LL.PL.kettle.z, 13, 96, 260], [LL.PL.greatwick.x + 58, LL.PL.greatwick.z, 9, 90, 330],
    [LL.PL.highwick.x - 26, LL.PL.highwick.z + 66, 11, 64, 250], [LL.PL.reach.x + 4, LL.PL.reach.z + 40, 9, 64, 200], [-60, 36, 9, 60, 210],
    [LL.PL.blushwood.x - 60, LL.PL.blushwood.z + 60, 9, 84, 190], [-560, -110, 9, 66, 210], [-60, -960, 10, 100, 330],
  ];

  class Player {
    constructor(world) {
      this.world = world;
      this.pos = [LL.PL.perch.x + 2, 129, LL.PL.perch.z];
      this.vel = [0, 0, 0];
      this.yaw = 0;
      this.pitch = -0.06;
      this.ground = false;
      this.water = false;
      this.head = false; // eyes under water
      this.fly = false;
      this.glide = false;
      this.speed = 0;
      this.step = 0; // smooths the view over small steps
      this.bob = 0;
      this.roll = 0;
      this.lastSpace = -1;
      this.airTime = 0;
      this.events = []; // things other systems react to: steps, landings, splashes
      this.walked = 0;
      this.dip = 0;
    }
    eye() {
      const b = this.fly || this.glide ? 0 : Math.sin(this.bob * 2) * 0.05 * Math.min(1, this.speed / 9);
      return [this.pos[0], this.pos[1] + EYE + this.step + b - this.dip, this.pos[2]];
    }
    look() {
      const c = Math.cos(this.pitch);
      return [Math.cos(this.yaw) * c, Math.sin(this.pitch), Math.sin(this.yaw) * c];
    }
    hits(x, y, z) {
      const w = this.world;
      for (let Y = Math.floor(y); Y <= Math.floor(y + TALL - 0.001); Y++)
        for (let Z = Math.floor(z - HALF); Z <= Math.floor(z + HALF - 0.001); Z++)
          for (let X = Math.floor(x - HALF); X <= Math.floor(x + HALF - 0.001); X++) {
            const m = w.get(X, Y, Z);
            if (m < 0 || SOLID[m]) return true;
          }
      return false;
    }
    // is the ground under the player loaded yet?
    ready() { return !!this.world.chunkAt(this.pos[0], this.pos[2]); }

    update(dt, inp, t) {
      this.events.length = 0;
      this.yaw += inp.dx;
      this.pitch = LL.clamp(this.pitch - inp.dy, -1.54, 1.54);
      if (!this.ready()) return;
      const p = this.pos, v = this.vel, w = this.world;
      const wasWet = this.water, feet = w.get(p[0], p[1] + 0.4, p[2]), waist = w.get(p[0], p[1] + 1.9, p[2]);
      this.water = waist === W || (feet === W && !this.ground && v[1] < 0);
      const e = this.eye();
      this.head = w.get(e[0], e[1], e[2]) === W && e[1] < Math.floor(e[1]) + (w.get(e[0], e[1] + 1, e[2]) === W ? 1 : 0.8);
      if (this.water && !wasWet && v[1] < -7) this.events.push({ k: "splash", v: -v[1] });

      if (inp.pressed.has("Space")) {
        if (this.canFly && t - this.lastSpace < 0.3) { this.fly = !this.fly; this.glide = false; v[1] = 0; }
        else if (!this.fly && !this.ground && !this.water && this.airTime > 0.12) { this.glide = !this.glide; this.events.push({ k: "wing", on: this.glide }); }
        this.lastSpace = t;
      }
      if (inp.pressed.has("KeyF") && this.canFly) { this.fly = !this.fly; this.glide = false; }

      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      let wx = c * inp.z - s * inp.x, wz = s * inp.z + c * inp.x;
      const drag = (k) => 1 - Math.exp(-k * dt);
      let turn = 0;
      if (this.fly) {
        const sp = inp.run ? 74 : 26, k = drag(7);
        v[0] += (wx * sp - v[0]) * k;
        v[2] += (wz * sp - v[2]) * k;
        v[1] += (((inp.up ? 1 : 0) - (inp.down ? 1 : 0)) * sp * 0.7 - v[1]) * k;
      } else if (this.glide) {
        // trade height for speed; pull up to spend it again
        let sp = Math.hypot(v[0], v[1], v[2]);
        const d = this.look();
        sp += (-d[1] * 30 - (sp - 15) * 0.34 - Math.max(0, sp - 38) * 0.5) * dt;
        sp = LL.clamp(sp, 6, 58);
        const warm = LL.UPDRAFTS.some((u) => Math.hypot(p[0] - u[0], p[2] - u[1]) < u[2] && p[1] > u[3] - 4 && p[1] < u[4]);
        const lift = warm ? 1 : LL.ss(7, 14, sp), k = drag(2.6);
        turn = LL.clamp(inp.dx * 9, -0.6, 0.6) + inp.x * 0.35;
        this.yaw += inp.x * dt * 0.9;
        v[0] += (d[0] * sp - v[0]) * k;
        v[2] += (d[2] * sp - v[2]) * k;
        v[1] += (d[1] * sp * 0.92 - 2.6 - (1 - lift) * 13 - v[1]) * k;
        if (warm) v[1] += (22 - v[1]) * drag(3.2);
        if (this.ground || this.water) { this.glide = false; this.events.push({ k: "wing", on: false }); }
      } else if (this.water) {
        const sp = inp.run ? 10 : 6.6, k = drag(4), dive = Math.sin(this.pitch) * inp.z;
        v[0] += (wx * sp - v[0]) * k;
        v[2] += (wz * sp - v[2]) * k;
        let up = (inp.up ? 7.5 : 0) + (inp.down ? -7 : 0) + (this.head || dive < 0 ? dive * sp : 0);
        if (!this.head && !inp.up && up === 0) up = Math.sin(t * 1.6) * 0.5; // float
        else if (up === 0) up = 0.7;
        v[1] += (up - v[1]) * drag(3.4);
        if (inp.up && !this.head && w.get(p[0], p[1] + 2.4, p[2]) !== W) v[1] = Math.max(v[1], 9.5); // climb out
      } else {
        const sp = inp.down ? 4 : inp.run ? 15 : 9, k = drag(this.ground ? 13 : 2.6);
        v[0] += (wx * sp - v[0]) * k;
        v[2] += (wz * sp - v[2]) * k;
        v[1] -= 36 * dt;
        if (v[1] < -70) v[1] = -70;
        if (inp.up && this.ground) { v[1] = 14.2; this.ground = false; this.events.push({ k: "jump" }); }
      }

      const fell = v[1];
      this.move(dt, inp);
      if (this.ground && fell < -13) { this.events.push({ k: "land", v: -fell }); this.dip = Math.min(0.9, -fell * 0.022); }
      this.airTime = this.ground ? 0 : this.airTime + dt;
      this.speed = Math.hypot(v[0], v[2]);
      this.step *= Math.exp(-12 * dt);
      this.dip *= Math.exp(-9 * dt);
      this.roll += (turn - this.roll) * drag(4);
      if (this.ground && this.speed > 1) {
        this.bob += this.speed * dt * 0.36;
        this.walked += this.speed * dt;
        if (this.walked > 4.6) { this.walked = 0; this.events.push({ k: "step", m: w.get(p[0], p[1] - 0.5, p[2]) }); }
      }
      if (p[1] < -20) { p[1] = LL.heightAt(p[0], p[2]) + 4; v[1] = 0; }
    }
    move(dt, inp) {
      const p = this.pos, v = this.vel, n = Math.max(1, Math.ceil((Math.hypot(v[0], v[1], v[2]) * dt) / 0.45)), h = dt / n;
      let ground = false;
      for (let i = 0; i < n; i++) {
        // up and down
        let y = p[1] + v[1] * h;
        if (this.hits(p[0], y, p[2])) {
          if (v[1] <= 0) { ground = true; y = Math.floor(y) + 1; if (y - p[1] > 1.01 || this.hits(p[0], y, p[2])) y = p[1]; } else y = p[1];
          v[1] = 0;
        }
        p[1] = y;
        // sideways, one direction at a time, stepping up a single block when possible
        for (const a of [0, 2]) {
          const d = v[a] * h;
          if (!d) continue;
          const q = [p[0], p[1], p[2]];
          q[a] += d;
          if (!this.hits(q[0], q[1], q[2])) {
            // careful walking never leaves an edge
            if (inp.down && this.ground && !this.water && !this.fly && !this.hits(q[0], q[1] - 1.1, q[2])) { v[a] = 0; continue; }
            p[a] = q[a];
          } else if ((this.ground || ground || this.water) && !this.fly) {
            const up = Math.floor(p[1] + 1.001);
            if (up - p[1] <= 1.01 && !this.hits(q[0], up, q[2]) && !this.hits(p[0], up, p[2])) {
              this.step -= up - p[1];
              p[1] = up;
              p[a] = q[a];
            } else v[a] *= 0.2;
          } else v[a] *= this.glide ? 0.4 : 0.2;
        }
        // stay glued to the ground when walking down small steps
        if (this.ground && !ground && v[1] <= 0 && v[1] > -3 && !this.fly && !this.water && !this.glide && this.hits(p[0], p[1] - 1.05, p[2]) && !this.hits(p[0], Math.ceil(p[1] - 1), p[2])) {
          const to = Math.ceil(p[1] - 1);
          this.step += p[1] - to;
          p[1] = to;
          v[1] = 0;
          ground = true;
        }
      }
      this.ground = ground || (Math.abs(v[1]) < 0.01 && this.hits(p[0], p[1] - 0.06, p[2]));
      if (this.fly && this.ground && inp.down) this.fly = false;
      // never stay stuck inside something that was just built
      if (this.hits(p[0], p[1], p[2])) for (let k = 1; k < 8; k++) if (!this.hits(p[0], p[1] + k * 0.5, p[2])) { p[1] += k * 0.5; break; }
    }
    // put the player somewhere safe
    place(x, y, z, yaw, pitch) {
      this.pos = [x, y, z];
      this.vel = [0, 0, 0];
      if (yaw !== undefined) this.yaw = yaw;
      if (pitch !== undefined) this.pitch = pitch;
      this.glide = false;
      this.step = 0;
      this.airTime = 0;
    }
  }
  LL.Player = Player;
})(window.LL);
