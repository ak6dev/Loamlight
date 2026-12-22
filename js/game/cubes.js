// A pen for drawing moving things out of small boxes, with a stack of transforms.
(function (LL) {
  "use strict";
  const MAX = 4200;
  class Cubes {
    constructor() {
      this.a = new Float32Array(MAX * 20);
      this.n = 0;
      this.stack = [];
      this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
      this.cam = [0, 0, 0];
      this.light = [1, 0, 0, 0];
    }
    begin(cam) { this.n = 0; this.cam = cam; this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.stack.length = 0; this.light = [1, 0, 0, 0]; }
    push() { this.stack.push(this.m.slice()); return this; }
    pop() { this.m = this.stack.pop(); return this; }
    move(x, y, z) {
      const m = this.m;
      m[3] += m[0] * x + m[1] * y + m[2] * z;
      m[7] += m[4] * x + m[5] * y + m[6] * z;
      m[11] += m[8] * x + m[9] * y + m[10] * z;
      return this;
    }
    // turn about an axis: 0 x, 1 y, 2 z
    turn(axis, a) {
      const c = Math.cos(a), s = Math.sin(a), m = this.m, i = (axis + 1) % 3, j = (axis + 2) % 3;
      for (let r = 0; r < 12; r += 4) {
        const p = m[r + i], q = m[r + j];
        m[r + i] = p * c + q * s;
        m[r + j] = q * c - p * s;
      }
      return this;
    }
    size(k) { const m = this.m; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) m[i] *= k; return this; }
    // face a compass direction: 0 looks along +x
    face(yaw) { return this.turn(1, -yaw); }
    box(x, y, z, sx, sy, sz, c, glow) {
      if (this.n >= MAX) return this;
      const m = this.m, a = this.a, o = this.n++ * 20, l = this.light;
      for (let r = 0; r < 3; r++) {
        const k = r * 4;
        a[o + k] = m[k] * sx; a[o + k + 1] = m[k + 1] * sy; a[o + k + 2] = m[k + 2] * sz;
        a[o + k + 3] = m[k] * x + m[k + 1] * y + m[k + 2] * z + m[k + 3] - this.cam[r];
      }
      a[o + 12] = c[0]; a[o + 13] = c[1]; a[o + 14] = c[2]; a[o + 15] = glow || 0;
      a[o + 16] = l[0]; a[o + 17] = l[1]; a[o + 18] = l[2]; a[o + 19] = l[3];
      return this;
    }
    // a thin rod between two points
    rod(ax, ay, az, bx, by, bz, w, c, glow) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1;
      return this.push().move((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2).turn(1, Math.atan2(-dz, dx)).turn(2, Math.asin(dy / L)).box(0, 0, 0, L, w, w, c, glow).pop();
    }
  }
  LL.Cubes = Cubes;

  // light reaching a moving thing: sky from above, plus the nearest lamps
  LL.lightAt = function (world, lamps, x, y, z) {
    let sky = 1;
    const g = LL.heightAt(x, z);
    if (y < g - 4) sky = 0.12;
    else for (let i = 3; i < 26; i += 2) if (LL.OPAQUE[Math.max(0, world.get(x, y + i, z))]) { sky = 0.55; break; }
    let r = 0, gg = 0, b = 0;
    for (const l of lamps) {
      const dx = l[0] - x, dy = l[1] - y - 1, dz = l[2] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > 14) continue;
      const k = 1 - d / 15, teal = l[6] > l[4];
      r = Math.max(r, teal ? k - 0.67 : k);
      gg = Math.max(gg, teal ? k : k - 0.33);
      b = Math.max(b, teal ? k - 0.13 : k - 0.73);
    }
    return [sky, Math.max(0, r), Math.max(0, gg), Math.max(0, b)];
  };
})(window.LL);
