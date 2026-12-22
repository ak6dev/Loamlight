// A small construction kit. Buildings are lists of simple shapes, so the same
// list can be drawn finely up close and coarsely far away.
function LL_KIT(LL) {
  "use strict";
  const { M, rnd } = LL;
  const BOX = 0, ELL = 1, CAP = 2, CYL = 3, FN = 4;

  class Kit {
    constructor() {
      this.ops = [];
      this.props = [];
      this.trees = [];
      this.lamps = [];
      this.beacons = [];
      this.smoke = [];
      this.wheels = [];
      this.o = [0, 0, 0, 0];
    }
    // work in local coordinates: +z is "front", turn is 0..3 quarter turns
    at(x, y, z, turn, fn) {
      const old = this.o;
      const p = this.w(x, z);
      this.o = [p[0], old[1] + y, p[1], (old[3] + turn) & 3];
      fn(this);
      this.o = old;
      return this;
    }
    w(x, z) {
      const o = this.o;
      switch (o[3]) {
        case 0: return [o[0] + x, o[2] + z];
        case 1: return [o[0] - z, o[2] + x];
        case 2: return [o[0] - x, o[2] - z];
        default: return [o[0] + z, o[2] - x];
      }
    }
    push(k, x0, y0, z0, x1, y1, z1, m, extra) {
      const op = { k, x0, y0, z0, x1, y1, z1, m, far: 9, only: 0 };
      if (extra) Object.assign(op, extra);
      this.ops.push(op);
      return op;
    }
    box(x0, y0, z0, x1, y1, z1, m, extra) {
      const a = this.w(x0, z0), b = this.w(x1, z1), y = this.o[1];
      return this.push(BOX, Math.min(a[0], b[0]), y0 + y, Math.min(a[1], b[1]),
        Math.max(a[0], b[0]), y1 + y, Math.max(a[1], b[1]), m, extra);
    }
    ell(cx, cy, cz, rx, ry, rz, m, extra) {
      const c = this.w(cx, cz), y = cy + this.o[1];
      if (this.o[3] & 1) { const t = rx; rx = rz; rz = t; }
      return this.push(ELL, c[0] - rx, y - ry, c[1] - rz, c[0] + rx, y + ry, c[1] + rz, m,
        Object.assign({ cx: c[0], cy: y, cz: c[1], rx, ry, rz, e: 0, half: 0 }, extra));
    }
    cap(ax, ay, az, bx, by, bz, ra, rb, m, extra) {
      const a = this.w(ax, az), b = this.w(bx, bz), y = this.o[1], r = Math.max(ra, rb);
      return this.push(CAP, Math.min(a[0], b[0]) - r, Math.min(ay, by) + y - r, Math.min(a[1], b[1]) - r,
        Math.max(a[0], b[0]) + r, Math.max(ay, by) + y + r, Math.max(a[1], b[1]) + r, m,
        Object.assign({ a: [a[0], ay + y, a[1]], b: [b[0], by + y, b[1]], ra, rb }, extra));
    }
    // upright cylinder or cone; t > 0 makes it hollow with walls t thick
    cyl(cx, cz, y0, y1, r0, r1, m, t, extra) {
      const c = this.w(cx, cz), y = this.o[1], r = Math.max(r0, r1);
      return this.push(CYL, c[0] - r, y0 + y, c[1] - r, c[0] + r, y1 + y, c[1] + r, m,
        Object.assign({ cx: c[0], cz: c[1], r0, r1, t: t || 0 }, extra));
    }
    // free form: f(x, y, z, current) in local coordinates returns a block or -1
    fn(x0, y0, z0, x1, y1, z1, f, extra) {
      const a = this.w(x0, z0), b = this.w(x1, z1), o = this.o.slice();
      const g = (X, Y, Z, cur) => {
        const dx = X - o[0], dz = Z - o[2];
        switch (o[3]) {
          case 0: return f(dx, Y - o[1], dz, cur);
          case 1: return f(dz, Y - o[1], -dx, cur);
          case 2: return f(-dx, Y - o[1], -dz, cur);
          default: return f(-dz, Y - o[1], dx, cur);
        }
      };
      return this.push(FN, Math.min(a[0], b[0]), y0 + o[1], Math.min(a[1], b[1]),
        Math.max(a[0], b[0]), y1 + o[1], Math.max(a[1], b[1]), 0, Object.assign({ f: g }, extra));
    }
    // ---- fine models that do not sit on the block grid
    pbox(x0, y0, z0, x1, y1, z1, c, e, sway) {
      const a = this.w(x0, z0), b = this.w(x1, z1), y = this.o[1];
      this.props.push({ t: 0, x0: Math.min(a[0], b[0]), y0: y0 + y, z0: Math.min(a[1], b[1]),
        x1: Math.max(a[0], b[0]), y1: y1 + y, z1: Math.max(a[1], b[1]), c, e: e || 0, s: sway || 0 });
    }
    beamp(ax, ay, az, bx, by, bz, w, c, e, sway) {
      const a = this.w(ax, az), b = this.w(bx, bz), y = this.o[1];
      this.props.push({ t: 1, a: [a[0], ay + y, a[1]], b: [b[0], by + y, b[1]], w, c, e: e || 0, s: sway || 0 });
    }
    ghost(x0, y0, z0, x1, y1, z1) {
      this.box(x0, y0, z0, x1, y1, z1, M.ghost, { only: 1, far: 0 });
    }
    // a hanging paper lantern that really lights its surroundings
    lamp(x, y, z, size, c, swing) {
      const p = this.w(x, z), Y = y + this.o[1];
      const col = c || [1, 0.66, 0.3];
      this.props.push({ t: 2, x: p[0], y: Y, z: p[1], r: size || 0.7, c: col, s: swing === undefined ? 1 : swing });
      const teal = col[2] > col[0];
      this.push(BOX, Math.floor(p[0]), Math.floor(Y - 0.4), Math.floor(p[1]), Math.floor(p[0]) + 1, Math.floor(Y - 0.4) + 1,
        Math.floor(p[1]) + 1, teal ? M.airteal : M.airwarm, { only: 1, far: 1 });
      this.lamps.push([p[0], Y - 0.3, p[1], (size || 0.7) * 1.7, col[0], col[1], col[2]]);
    }
    // rope between two points with n lanterns strung along it
    rope(ax, ay, az, bx, by, bz, sag, n, size, colours) {
      const seg = 14;
      let px = ax, py = ay, pz = az;
      for (let i = 1; i <= seg; i++) {
        const t = i / seg, d = 4 * t * (1 - t) * sag;
        const x = ax + (bx - ax) * t, y = ay + (by - ay) * t - d, z = az + (bz - az) * t;
        this.beamp(px, py, pz, x, y, z, 0.09, [0.2, 0.15, 0.12], 0, 0.25);
        px = x; py = y; pz = z;
      }
      for (let i = 0; i < (n || 0); i++) {
        const t = (i + 0.5) / n, d = 4 * t * (1 - t) * sag;
        const c = colours ? colours[i % colours.length] : null;
        this.lamp(ax + (bx - ax) * t, ay + (by - ay) * t - d - 0.35, az + (bz - az) * t, size || 0.55, c, 1);
      }
    }
    // lamp post with a curled arm
    post(x, y, z, h, turn, c) {
      const wood = [0.24, 0.17, 0.13];
      this.at(x, y, z, turn || 0, (k) => {
        k.beamp(0, -0.5, 0, 0, h, 0, 0.42, wood);
        k.beamp(0, h - 0.2, 0, 0, h + 0.9, 0.9, 0.26, wood);
        k.beamp(0, h + 0.9, 0.9, 0, h + 0.9, 1.9, 0.24, wood);
        k.beamp(0, h + 0.9, 1.8, 0, h + 0.3, 1.8, 0.07, [0.15, 0.12, 0.1]);
        k.lamp(0, h - 0.1, 1.8, 0.8, c, 1);
        k.ghost(-0.5, 0, -0.5, 0.5, h, 0.5);
      });
    }
    // low fence of posts and rope along a line
    rail(ax, az, bx, bz, y, gap) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / (gap || 4)));
      const wood = [0.34, 0.25, 0.18];
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        this.beamp(x, y - 0.4, z, x, y + 2.1, z, 0.34, wood);
        if (i < n) {
          const u = (i + 1) / n, X = ax + (bx - ax) * u, Z = az + (bz - az) * u;
          const mx = (x + X) / 2, mz = (z + Z) / 2;
          this.beamp(x, y + 1.9, z, mx, y + 1.45, mz, 0.12, [0.62, 0.5, 0.34]);
          this.beamp(mx, y + 1.45, mz, X, y + 1.9, Z, 0.12, [0.62, 0.5, 0.34]);
        }
      }
    }
    tree(x, y, z, kind, s, turn, tint) {
      const p = this.w(x, z);
      this.trees.push({ x: p[0], y: y + this.o[1], z: p[1], kind, s: s || 1, turn: turn || 0,
        tint: tint === undefined ? 0.5 : tint, key: "p" + this.trees.length });
    }
    beacon(id, x, y, z, r) {
      const p = this.w(x, z);
      this.beacons.push({ id, x: p[0], y: y + this.o[1], z: p[1], r: r || 5 });
    }
    chimneySmoke(x, y, z) {
      const p = this.w(x, z);
      this.smoke.push([p[0], y + this.o[1], p[1]]);
    }
  }
  LL.Kit = Kit;

  // Writes one shape into a block grid. s is the size of a grid cell in blocks.
  // Index order is y first: i = y + H * (x + W * z).
  LL.raster = function (op, V, W, H, X0, Z0, s, lod) {
    if (lod > op.far) return;
    const x1w = X0 + W * s, z1w = Z0 + W * s;
    if (op.x1 <= X0 || op.z1 <= Z0 || op.x0 >= x1w || op.z0 >= z1w) return;
    const only = op.only;
    if (op.k === BOX) {
      const m = op.m, min = s * 0.45;
      let a0 = Math.round((op.x0 - X0) / s), a1 = Math.round((op.x1 - X0) / s);
      let b0 = Math.round(op.y0 / s), b1 = Math.round(op.y1 / s);
      let c0 = Math.round((op.z0 - Z0) / s), c1 = Math.round((op.z1 - Z0) / s);
      if (a1 <= a0) { if (m === 0 || op.x1 - op.x0 < min) return; a1 = a0 + 1; }
      if (b1 <= b0) { if (m === 0 || op.y1 - op.y0 < min) return; b1 = b0 + 1; }
      if (c1 <= c0) { if (m === 0 || op.z1 - op.z0 < min) return; c1 = c0 + 1; }
      a0 = Math.max(0, a0); b0 = Math.max(1, b0); c0 = Math.max(0, c0);
      a1 = Math.min(W, a1); b1 = Math.min(H - 1, b1); c1 = Math.min(W, c1);
      if (b1 <= b0) return;
      for (let z = c0; z < c1; z++) {
        for (let x = a0; x < a1; x++) {
          const i = H * (x + W * z);
          if (only === 0) V.fill(m, i + b0, i + b1);
          else for (let y = b0; y < b1; y++) {
            const v = V[i + y];
            if (only === 1 ? v === 0 : v !== 0 && v !== 1) V[i + y] = m;
          }
        }
      }
      return;
    }
    const a0 = Math.max(0, Math.floor((op.x0 - X0) / s)), a1 = Math.min(W, Math.ceil((op.x1 - X0) / s));
    const b0 = Math.max(1, Math.floor(op.y0 / s)), b1 = Math.min(H - 1, Math.ceil(op.y1 / s));
    const c0 = Math.max(0, Math.floor((op.z0 - Z0) / s)), c1 = Math.min(W, Math.ceil((op.z1 - Z0) / s));
    const small = Math.max(op.x1 - op.x0, op.y1 - op.y0, op.z1 - op.z0) < s * 0.7;
    if (small) return;
    const m = op.m;
    const put = (i, v) => {
      const cur = V[i];
      if (only === 0 || (only === 1 ? cur === 0 : cur !== 0 && cur !== 1)) V[i] = v;
    };
    if (op.k === FN) {
      const f = op.f;
      for (let z = c0; z < c1; z++) for (let x = a0; x < a1; x++) {
        const i = H * (x + W * z), wx = X0 + (x + 0.5) * s, wz = Z0 + (z + 0.5) * s;
        for (let y = b0; y < b1; y++) {
          const v = f(wx, (y + 0.5) * s, wz, V[i + y]);
          if (v >= 0) put(i + y, v);
        }
      }
    } else if (op.k === ELL) {
      const e = op.e;
      for (let z = c0; z < c1; z++) for (let x = a0; x < a1; x++) {
        const dx = (X0 + (x + 0.5) * s - op.cx) / op.rx, dz = (Z0 + (z + 0.5) * s - op.cz) / op.rz;
        const d = dx * dx + dz * dz;
        if (d > 1.05) continue;
        const i = H * (x + W * z);
        for (let y = b0; y < b1; y++) {
          const Y = (y + 0.5) * s - op.cy;
          if (op.half && Y < 0) continue;
          const dy = Y / op.ry;
          let D = d + dy * dy;
          if (e) D += (rnd(x + X0, y, z + Z0) - 0.4) * e;
          if (D <= 1) {
            if (op.t) {
              const q = (d * op.rx * op.rx) / ((op.rx - op.t) * (op.rx - op.t)) + (Y / (op.ry - op.t)) * (Y / (op.ry - op.t));
              if (q < 1) { if (op.clear) V[i + y] = 0; continue; }
            }
            put(i + y, m);
          }
        }
      }
    } else if (op.k === CAP) {
      const A = op.a, B = op.b, ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      const L2 = ux * ux + uy * uy + uz * uz || 1, pad = s > 1 ? s * 0.25 : 0;
      for (let z = c0; z < c1; z++) for (let x = a0; x < a1; x++) {
        const i = H * (x + W * z), px = X0 + (x + 0.5) * s - A[0], pz = Z0 + (z + 0.5) * s - A[2];
        for (let y = b0; y < b1; y++) {
          const py = (y + 0.5) * s - A[1];
          let t = (px * ux + py * uy + pz * uz) / L2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t, r = op.ra + (op.rb - op.ra) * t + pad;
          if (dx * dx + dy * dy + dz * dz <= r * r) put(i + y, m);
        }
      }
    } else if (op.k === CYL) {
      const span = op.y1 - op.y0;
      for (let z = c0; z < c1; z++) for (let x = a0; x < a1; x++) {
        const dx = X0 + (x + 0.5) * s - op.cx, dz = Z0 + (z + 0.5) * s - op.cz, d = Math.sqrt(dx * dx + dz * dz);
        const i = H * (x + W * z);
        for (let y = b0; y < b1; y++) {
          const r = op.r0 + (op.r1 - op.r0) * (((y + 0.5) * s - op.y0) / span);
          if (d > r) continue;
          if (op.t && d < r - Math.max(op.t, s * 0.8)) { if (op.clear) V[i + y] = 0; continue; }
          put(i + y, m);
        }
      }
    }
  };
}
