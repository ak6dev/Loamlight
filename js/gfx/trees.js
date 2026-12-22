// Models every tree and bush, each at three levels of detail: 0 beside you, 1 nearby, 2 across
// the valley. Beyond that a tree becomes a picture of itself, taken by renderer.js.
//
// Vertex, 28 bytes: place (3 floats), normal + sway (4 bytes), picture place (2 shorts, 1/1024),
// layer, leaf or bark, two spare (4 bytes), light, colour shift, see-through, spare (4 bytes).
(function (LL) {
  "use strict";
  const LV = LL.LEAVES, BK = LL.SURF, TAU = Math.PI * 2, UP = [0, 1, 0];
  const { lerp, ss, clamp, norm3, cross3, dot3 } = LL;
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sum = (a, i, b, j, c, k) => [a[0] * i + b[0] * j + c[0] * k, a[1] * i + b[1] * j + c[1] * k, a[2] * i + b[2] * j + c[2] * k];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  class Model {
    constructor(seed) {
      this.v = [];
      this.i = [];
      this.r = LL.rng(seed);
      this.light = () => 1; // how much daylight reaches a spot inside the crown, 0..1
    }
    vert(p, n, sway, u, w, layer, kind, shade, hue, tr) {
      this.v.push([p[0], p[1], p[2], n[0], n[1], n[2], sway, u, w, layer, kind, shade, hue, tr]);
      return this.v.length - 1;
    }
    // bark round a smooth line of points. foot: how far the roots spread at the ground
    limb(P, R, sides, layer, foot) {
      const n = P.length, ph = this.r() * TAU, around = Math.max(1, Math.round(R[0] * 1.9)), tall = ((TAU * Math.max(R[0], 0.06)) / around) * 1.8;
      let U = [1, 0, 0], prev = null, len = this.r() * 3;
      for (let k = 0; k < n; k++) {
        const D = norm3(sum(P[Math.min(n - 1, k + 1)], 1, P[Math.max(0, k - 1)], -1, UP, 0));
        if (!k && Math.abs(D[0]) > 0.8) U = [0, 0, 1];
        U = norm3(add(U, D, -dot3(U, D))); // the frame is carried along, so bark never twists
        const W = cross3(D, U), ring = [];
        if (k) len += dist(P[k], P[k - 1]);
        const shade = this.light(P[k]);
        for (let i = 0; i <= sides; i++) {
          const a = (i / sides) * TAU, c = Math.cos(a), s = Math.sin(a), N = sum(U, c, W, s, UP, 0);
          let q = R[k];
          if (foot) q *= 1 + foot * Math.exp(-Math.max(0, P[k][1]) * 0.75) * (0.55 + 0.45 * Math.cos(a * 5 + ph)) + 0.07 * Math.sin(a * 3 + ph + P[k][1] * 0.35);
          const p = add(P[k], N, q);
          ring.push(this.vert(p, N, clamp(p[1] * 0.004, 0, 0.3), (i / sides) * around, len / tall, layer, 0, shade, 0.5, 0));
        }
        if (prev) for (let i = 0; i < sides; i++) this.i.push(prev[i], ring[i + 1], prev[i + 1], prev[i], ring[i], ring[i + 1]);
        prev = ring;
      }
    }
    // a leaf card. c middle, a and b its two half-sides, b towards the top of the picture.
    // look(p) gives the way a corner faces and its light, so cards melt into one round crown
    card(c, a, b, look, sway, layer, hue, tr) {
      const q = [];
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = sum(c, 1, a, s, b, t), [n, light] = look(p, t); q.push(this.vert(p, n, sway, (s + 1) / 2, (1 - t) / 2, layer, 1, light, hue, tr)); }
      this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    // a card that follows a curve. at(q) place, wide(q) half its width as a vector, q from 0 to 1
    strip(n, at, wide, normal, shade, sway, layer, hue, tr) {
      let last = null;
      for (let k = 0; k <= n; k++) {
        const q = k / n, p = at(q), w = wide(q), N = normal(q), s = shade(q);
        const e = [this.vert(sum(p, 1, w, -1, UP, 0), N, sway * (0.3 + 0.7 * q), q, 0, layer, 1, s, hue, tr), this.vert(sum(p, 1, w, 1, UP, 0), N, sway * (0.3 + 0.7 * q), q, 1, layer, 1, s, hue, tr)];
        if (last) this.i.push(last[0], last[1], e[1], last[0], e[1], e[0]);
        last = e;
      }
    }
    done() {
      const nv = this.v.length, buf = new ArrayBuffer(nv * 28), F = new Float32Array(buf), U = new Uint8Array(buf), I = new Int8Array(buf), H = new Uint16Array(buf), b = (x) => clamp(Math.round(x * 255), 0, 255);
      this.v.forEach((v, k) => {
        const o = k * 28, f = k * 7;
        F[f] = v[0]; F[f + 1] = v[1]; F[f + 2] = v[2];
        I[o + 12] = v[3] * 127; I[o + 13] = v[4] * 127; I[o + 14] = v[5] * 127; I[o + 15] = clamp(v[6], 0, 1) * 127;
        H[k * 14 + 8] = clamp(Math.round(v[7] * 1024), 0, 65535); H[k * 14 + 9] = clamp(Math.round(v[8] * 1024), 0, 65535);
        U[o + 20] = v[9]; U[o + 21] = v[10];
        U[o + 24] = b(v[11]); U[o + 25] = b(v[12]); U[o + 26] = b(v[13]);
      });
      return { verts: buf, index: new Uint16Array(this.i), n: this.i.length, nv };
    }
  }

  // a smooth line through a few points
  function curve(P, n) {
    const out = [], m = P.length - 1, g = (i) => P[clamp(i, 0, m)];
    for (let k = 0; k <= n; k++) {
      const x = (k / n) * m, i = Math.min(m - 1, Math.floor(x)), t = x - i, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
      out.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
    }
    return out;
  }

  // ------------------------------------------------------------------ firs
  // One bough: it leaves the trunk, sags under its own weight and lifts again at the tip.
  function bough(m, p0, a, L, t, o, lod) {
    const r = m.r, c = Math.cos(a), s = Math.sin(a), side = [-s, 0, c];
    const rise = lerp(-0.26, 0.66, Math.pow(t, 1.15)) - o.droop + (r() - 0.5) * 0.18, sag = lerp(0.36, 0.1, t) * (0.75 + 0.5 * r()), lift = sag * 0.62;
    const at = (q) => { const d = q * L; return [p0[0] + c * d, p0[1] + d * rise - L * (sag * q * q - lift * q * q * q * q), p0[2] + s * d]; };
    const along = (q) => norm3(sum(at(Math.min(1, q + 0.08)), 1, at(Math.max(0, q - 0.08)), -1, UP, 0));
    // the inside of the tree is dark; tips and the crown's top catch the light
    const lit = (q) => (0.13 + 0.87 * Math.pow(clamp(q, 0, 1), 0.8)) * (0.72 + 0.28 * t);
    const N = (q, k) => norm3([c * 0.55 * q + side[0] * k * 0.34, 0.86, s * 0.55 * q + side[2] * k * 0.34]);
    const hue = r(), sway = 0.05 + p0[1] * 0.004;
    if (lod === 0) {
      if (L > 1.5) m.limb([0, 0.3, 0.62, 0.92].map(at), [0.05 + 0.014 * L, 0.035 + 0.011 * L, 0.03, 0.01], 3, BK.fir);
      const n = Math.max(3, Math.round((L * 0.86) / (0.30 + 0.042 * L)));
      const sprig = (p, d, len, roll, q, k) => {
        const w0 = norm3(cross3(d, UP)), u0 = cross3(w0, d), w = sum(w0, Math.cos(roll), u0, Math.sin(roll), UP, 0), h = len * 0.31;
        m.strip(1, (x) => add(p, d, x * len), () => [w[0] * h, w[1] * h, w[2] * h], () => N(q, k), (x) => lit(q + x * 0.18) * (0.86 + 0.2 * r()), sway + q * 0.08, LV.sprig, hue * 0.6 + r() * 0.4, 0.34);
      };
      for (let j = 0; j < n; j++) for (const k of [-1, 1]) {
        const q = 0.1 + (0.84 * (j + 0.7 * r())) / n, d = along(q), g = 0.98 - 0.32 * q + (r() - 0.5) * 0.3;
        const dir = norm3(add(sum(d, Math.cos(g), side, k * Math.sin(g), UP, 0), UP, -0.12 - 0.26 * r() * (1.1 - t)));
        sprig(at(q), dir, (0.31 * L * Math.pow(1 - q, 0.8) + 0.62 + 0.05 * L) * (0.76 + 0.42 * r()), k * 0.3 + (r() - 0.5) * 0.9, q, k);
      }
      for (let j = 0; j < 3; j++) { const q = 0.08 + 0.27 * j; sprig(at(q), norm3(add(along(q), UP, 0.05 + 0.12 * r())), 0.34 * L + 0.5, (r() - 0.5) * 0.9, q + 0.1, 0); }
      sprig(at(0.86), along(0.9), 0.24 * L + 0.75, (r() - 0.5) * 0.6, 0.92, 0);
      return;
    }
    const far = lod === 2, K = far ? 1.12 : 1.05, W = far ? 0.44 * L + 0.42 : 0.33 * L + 0.24;
    for (const roll of far ? [0.62, -0.6] : L < 1.6 ? [0.5] : [0.52, -0.56]) {
      const w = sum(side, Math.cos(roll) * W, UP, Math.sin(roll) * W, UP, 0);
      m.strip(far ? 1 : 3, (q) => add(at(q * K), UP, -Math.abs(roll) * 0.2), () => w, (q) => N(q, roll), (q) => lit(q * 1.04 + 0.04), sway + 0.05, LV.bough, hue, 0.34);
    }
  }
  function fir(m, o, lod) {
    const r = m.r, { H, R, bare } = o, lx = (r() - 0.5) * 1.1, lz = (r() - 0.5) * 1.1;
    const axis = (y) => { const t = Math.max(0, y / H); return [lx * t * t + 0.13 * t * Math.sin(t * 6 + lz * 9), y, lz * t * t + 0.13 * t * Math.cos(t * 5 + lx * 9)]; };
    const wide = (t) => R * (0.05 + 0.95 * Math.pow(1 - t, 0.88)) * (0.66 + 0.34 * ss(0, 0.14, t));
    m.light = (p) => (p[1] < H * bare ? 0.62 : lerp(0.3, 0.8, p[1] / H));
    const n = [15, 8, 4][lod], P = [], Q = [];
    for (let k = 0; k <= n; k++) { const t = k / n, y = lerp(-1.4, H * 0.985, Math.pow(t, 1.25)), h = Math.max(0, y / H); P.push(axis(y)); Q.push(o.thick * (0.04 + 0.96 * Math.pow(1 - h, 0.92))); }
    m.limb(P, Q, [11, 7, 4][lod], BK.fir, lod < 2 ? 0.75 : 0);
    let y = H * bare;
    while (y < H * 0.965) {
      const t = (y - H * bare) / (H * (1 - bare)), k = lod === 2 ? 5 : t > 0.82 ? 5 : 6, a0 = r() * TAU;
      for (let i = 0; i < k; i++) {
        const gone = r() < o.gaps * (1 - t), L = wide(t) * (0.68 + 0.46 * r()), a = a0 + (i / k) * TAU + (r() - 0.5) * 0.55, up = (r() - 0.5) * 0.7;
        if (!gone) bough(m, axis(y + up), a, L, t, o, lod);
      }
      y += lerp(1.62, 0.6, t) * (0.8 + 0.4 * r()) * (H / 34) * (lod === 2 ? 1.5 : 1);
    }
    // the leading shoot
    const top = axis(H * 0.955);
    for (let i = 0; i < (lod === 2 ? 2 : 4); i++) {
      const a = i * 1.7 + r(), w = [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55];
      m.strip(1, (q) => add(top, UP, q * H * 0.066), () => w, () => norm3([w[2] * 0.6, 0.8, -w[0] * 0.6]), () => 0.95, 0.3, LV.sprig, r(), 0.34);
    }
    // dead twigs low on the trunk
    if (lod < 2) for (let i = 0; i < (lod ? 6 : 14); i++) {
      const a = r() * TAU, h = H * bare * (0.3 + 0.75 * r()), l = 1 + r() * 2.2, p = axis(h);
      m.limb([p, [p[0] + Math.cos(a) * l * 0.5, h - 0.05, p[2] + Math.sin(a) * l * 0.5], [p[0] + Math.cos(a) * l, h - 0.3 - 0.4 * r(), p[2] + Math.sin(a) * l]], [0.1, 0.055, 0.015], 3, BK.fir);
    }
  }

  // ------------------------------------------------------------------ everything with a round crown
  // The crown is an egg filled with soft pads of leaves; every pad hangs on a limb of its own.
  function crown(m, o, lod) {
    const r = m.r, { H, R, base } = o, cx = (r() - 0.5) * o.lean, cz = (r() - 0.5) * o.lean, cy = (H * (1 + base)) / 2, ry = (H * (1 - base)) / 2, mid = [cx, cy, cz];
    const rel = (p) => [(p[0] - cx) / R, (p[1] - cy) / ry, (p[2] - cz) / R];
    m.light = (p) => { const q = rel(p), e = Math.hypot(...q); return p[1] < H * base ? 0.8 : 0.24 + 0.6 * ss(0.35, 1.05, e); };
    // the pads
    const pads = [];
    for (let k = 0; k < o.pads; k++) {
      const y = 1 - (o.under * (k + 0.5)) / o.pads, a = k * 2.39996 + r() * 0.6, q = Math.sqrt(Math.max(0, 1 - y * y)), e = 0.47 + 0.2 * r(), d = [Math.cos(a) * q, y, Math.sin(a) * q];
      pads.push({ d, a, c: [cx + d[0] * R * e, cy + d[1] * ry * e, cz + d[2] * R * e], r: o.pad * R * (0.8 + 0.4 * r()), hue: r() });
    }
    // trunk
    const stems = o.stems || 1, fork = H * o.fork, trunks = [];
    for (let s = 0; s < stems; s++) {
      const a = (s / stems) * TAU + r(), sp = stems > 1 ? 1 : 0, w = o.wob, tip = [cx * 0.8 + Math.cos(a) * sp * R * 0.34, cy + ry * 0.3, cz * 0.8 + Math.sin(a) * sp * R * 0.34], f = [cx * 0.4 + (r() - 0.5) * w + Math.cos(a) * sp * R * 0.12, fork, cz * 0.4 + (r() - 0.5) * w + Math.sin(a) * sp * R * 0.12];
      const P = curve([[Math.cos(a) * sp * 0.4, -1.5, Math.sin(a) * sp * 0.4], [(r() - 0.5) * w * 0.4 + Math.cos(a) * sp * 0.5, fork * 0.3, (r() - 0.5) * w * 0.4 + Math.sin(a) * sp * 0.5], [f[0] * 0.6 + (r() - 0.5) * w * 0.7, fork * 0.68, f[2] * 0.6 + (r() - 0.5) * w * 0.7], f, sum(f, 0.5, tip, 0.5, UP, 0.4), tip], [15, 9, 5][lod]);
      const T = o.thick / Math.sqrt(stems), n = P.length - 1;
      m.limb(P, P.map((p, i) => T * (1.22 - 0.34 * ss(0, 0.35, i / n) - 0.72 * ss(0.4, 1, i / n))), [12, 8, 4][lod], o.bark, lod < 2 && !o.bush ? o.foot : 0);
      trunks.push(P);
    }
    // limbs: the lowest pad on each side gets one from the trunk, the others branch from it
    const mains = new Map();
    pads.slice().sort((a, b) => a.c[1] - b.c[1]).forEach((p) => {
      const sector = Math.floor((((p.a % TAU) + TAU) % TAU) / (TAU / o.limbs)), own = mains.get(sector), run = Math.hypot(p.c[0] - cx, p.c[2] - cz);
      let S, thick;
      if (own && p.d[1] < 0.75) { const k = 1 + Math.floor(r() * (own.length - 2)); S = own[k]; thick = o.thick * 0.24; }
      else {
        const P = trunks[Math.floor(r() * trunks.length)], want = clamp(p.c[1] - run * (0.55 + 0.4 * r()), o.bush ? 0.2 : fork * 0.86, cy + ry * 0.24);
        S = P.reduce((b, q) => (Math.abs(q[1] - want) < Math.abs(b[1] - want) ? q : b));
        thick = o.thick * (own ? 0.3 : 0.44);
      }
      if (lod === 2 && own) return;
      const out = sum(p.c, 1, S, -1, UP, 0), bow = Math.hypot(...out) * 0.16, L = curve([S, add(sum(S, 0.62, p.c, 0.38, UP, 0), UP, -bow * (0.4 + 0.6 * r())), add(sum(S, 0.3, p.c, 0.7, UP, 0), UP, -bow * 0.35), p.c], [6, 4, 2][lod]);
      m.limb(L, L.map((_, i) => thick * (1 - (0.86 * i) / (L.length - 1))), [6, 4, 3][lod], o.bark);
      if (!own) mains.set(sector, L);
      // twigs that carry the leaves
      if (lod === 0) for (let i = 0; i < 4; i++) { const b = r() * TAU, y = r() * 0.9 - 0.2, k = p.r * 0.8; m.limb([p.c, [p.c[0] + Math.cos(b) * k * 0.5, p.c[1] + y * k * 0.4, p.c[2] + Math.sin(b) * k * 0.5], [p.c[0] + Math.cos(b) * k, p.c[1] + y * k * o.flat, p.c[2] + Math.sin(b) * k]], [0.075, 0.045, 0.012], 3, o.bark); }
    });
    // leaves
    const n = Math.max(5, Math.round(o.cards * [1, 0.5, 0.3][lod])), size = o.size * [1, 1.36, 1.72][lod], layer = lod === 2 ? o.far : o.leaf;
    for (const p of pads) for (let j = 0; j < n; j++) {
      const y = 1 - (2 * (j + 0.5)) / n, a = j * 2.39996 + r() * 0.8, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q];
      if (y < -0.5 && r() < 0.45) continue; // bare underneath
      const e = lod === 2 ? 0.35 + 0.4 * r() : 0.5 + 0.5 * Math.sqrt(r()), c = [p.c[0] + d[0] * p.r * e, p.c[1] + d[1] * p.r * e * o.flat, p.c[2] + d[2] * p.r * e];
      // most cards lie on the pad like scales, the rest stand out of it so the outline is leafy
      const jit = [r() - 0.5, r() - 0.5, r() - 0.5];
      let f = r() < 0.6 ? norm3(add(d, jit, 1.25)) : norm3(cross3(d, norm3(add(jit, UP, 0.2))));
      const u = norm3(cross3(Math.abs(dot3(f, d)) > 0.92 ? (Math.abs(f[1]) > 0.9 ? [1, 0, 0] : UP) : d, f)), w = cross3(f, u), S = size * (0.78 + 0.44 * r()), g = r() * TAU, cs = Math.cos(g) * S, sn = Math.sin(g) * S;
      const look = (v) => {
        const k = rel(v), out = Math.hypot(...k) || 1, l = [(v[0] - p.c[0]) / p.r, (v[1] - p.c[1]) / (p.r * o.flat), (v[2] - p.c[2]) / p.r], h = Math.max(1, Math.hypot(...l));
        const lit = (0.17 + 0.83 * ss(0.36, 1.02, out)) * (0.58 + 0.42 * clamp(l[1] * 0.5 + 0.5, 0, 1)) * (0.74 + 0.26 * ss(-0.9, 0.45, k[1])) * (0.72 + 0.28 * Math.min(1, h * e));
        return [norm3([(l[0] / h) * 0.62 + (k[0] / out) * 0.6, (l[1] / h) * 0.62 + (k[1] / out) * 0.6 + 0.2, (l[2] / h) * 0.62 + (k[2] / out) * 0.6]), clamp(lit * 1.08, 0.04, 1)];
      };
      m.card(c, sum(u, cs, w, sn, UP, 0), sum(w, cs, u, -sn, UP, 0), look, 0.07 + c[1] * 0.006, layer, lod ? 0.3 + 0.4 * p.hue + 0.3 * r() * (2 - lod) : r(), o.tr);
    }
  }
  function willow(m, o, lod) {
    crown(m, o, lod);
    const r = m.r, n = [190, 80, 34][lod], k = [1, 1.6, 2.5][lod], H = o.H, R = o.R;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, q = 0.42 + 0.6 * Math.sqrt((i + 1) / n), x = Math.cos(a) * R * q, z = Math.sin(a) * R * q, b = a + 1.57 + (r() - 0.5) * 1.1;
      const top = H * (0.93 - 0.32 * q * q) + (r() - 0.5) * 1.4, L = Math.min(top - 1.6, H * (0.26 + 0.36 * q) * (0.65 + 0.6 * r())), w = [Math.cos(b) * 0.95 * k, 0, Math.sin(b) * 0.95 * k], dx = Math.cos(a) * 0.05 * L, dz = Math.sin(a) * 0.05 * L;
      const N = norm3([Math.cos(a) * 0.85, 0.5, Math.sin(a) * 0.85]);
      m.card([x + dx, top - L / 2, z + dz], w, [-dx, L / 2, -dz], (p, t) => [N, t < 0 ? 0.55 + 0.4 * q : 0.35 + 0.45 * q], 0.5, LV.strand, r(), 0.42);
    }
  }
  function snag(m, o, lod) {
    const r = m.r, H = o.H, P = curve([[0, -1.3, 0], [0.5, H * 0.3, -0.2], [0.3, H * 0.65, 0.6], [1.3, H, 0.9]], [14, 8, 4][lod]);
    m.light = () => 0.95;
    m.limb(P, P.map((_, i) => o.thick * (1 - (0.93 * i) / (P.length - 1))), [10, 6, 4][lod], BK.oak, 0.8);
    for (let i = 0; i < [18, 12, 7][lod]; i++) {
      const p = P[Math.floor(P.length * (0.3 + 0.62 * r()))], a = r() * TAU, l = 1.2 + r() * 3.4, u = 0.3 + r() * 1.5;
      m.limb(curve([p, [p[0] + Math.cos(a) * l * 0.55, p[1] + u * 0.2, p[2] + Math.sin(a) * l * 0.55], [p[0] + Math.cos(a + 0.4) * l, p[1] + u, p[2] + Math.sin(a + 0.4) * l]], lod ? 2 : 5), lod ? [0.17, 0.09, 0.02] : [0.19, 0.16, 0.12, 0.08, 0.05, 0.015], lod ? 3 : 5, BK.oak);
    }
  }

  // colours: leaf in shade, leaf, leaf in light, then bark
  const TINT = {
    firA: ["#1a2315", "#3e4a27", "#6d7242", "#685446"], firB: ["#1e2715", "#495428", "#7c7c45", "#685446"], firC: ["#192317", "#39482b", "#646e44", "#615042"],
    snag: ["#777", "#999", "#bbb", "#8f8172"], broadA: ["#1c2a10", "#4c622a", "#8b9648", "#6e5f4f"], broadB: ["#222f11", "#596b2c", "#9ba24e", "#6e5f4f"],
    birchA: ["#5c3b10", "#bd8526", "#ecc862", "#e4ddd1"], birchB: ["#4a3a12", "#9d8430", "#dac266", "#e4ddd1"],
    amberA: ["#46270f", "#96601f", "#cf9f4c", "#665243"], amberB: ["#42200f", "#874a1e", "#bf853c", "#665243"],
    shrubA: ["#1e2a10", "#4c5e28", "#8c9449", "#665243"], shrubB: ["#262f11", "#5d6829", "#a09c50", "#665243"],
    blushA: ["#8c3f52", "#e09aa0", "#fbded6", "#7a675c"], blushB: ["#96504f", "#eab3a7", "#fdece1", "#7a675c"], blushC: ["#833a55", "#d98499", "#f6cccd", "#7a675c"],
    willow: ["#28360f", "#6a7d33", "#adb866", "#7b6853"], rowan: ["#55170d", "#b34727", "#ea9450", "#70604e"],
  };
  const leafy = { stems: 1, limbs: 6, pads: 20, under: 1.72, pad: 0.36, flat: 0.78, cards: 34, size: 1.35, leaf: LV.spray, far: LV.sprayFar, bark: BK.oak, fork: 0.34, base: 0.26, thick: 1.0, foot: 0.65, wob: 1.6, lean: 1.8, tr: 0.5 };
  const bush = { bush: true, fork: 0.1, base: -0.16, thick: 0.34, foot: 0, wob: 0.6, lean: 0.5, stems: 3, limbs: 5, under: 1.35 };
  const KIND = {
    firA: [fir, { H: 36, R: 7.2, bare: 0.13, droop: 0.05, gaps: 0.07, thick: 0.86 }],
    firB: [fir, { H: 29, R: 6.8, bare: 0.06, droop: 0.0, gaps: 0.04, thick: 0.78 }],
    firC: [fir, { H: 41, R: 5.9, bare: 0.27, droop: 0.13, gaps: 0.2, thick: 0.86 }],
    snag: [snag, { H: 24, thick: 0.8 }],
    broadA: [crown, { ...leafy, H: 24, R: 9 }],
    broadB: [crown, { ...leafy, H: 20, R: 8, limbs: 5, pads: 17, fork: 0.28, base: 0.2 }],
    birchA: [crown, { ...leafy, H: 27, R: 5.3, pads: 24, pad: 0.4, flat: 1.05, cards: 19, size: 1.2, leaf: LV.round, far: LV.roundFar, bark: BK.pale, fork: 0.3, base: 0.27, thick: 0.52, foot: 0.4, limbs: 7, wob: 1.1, tr: 0.6 }],
    birchB: [crown, { ...leafy, H: 23, R: 5.8, stems: 2, pads: 22, pad: 0.38, flat: 1.0, cards: 19, size: 1.2, leaf: LV.round, far: LV.roundFar, bark: BK.pale, fork: 0.3, base: 0.24, thick: 0.6, foot: 0.4, limbs: 6, wob: 1.2, tr: 0.6 }],
    amberA: [crown, { ...leafy, ...bush, H: 8.6, R: 6.2, pads: 17, pad: 0.34, cards: 30, size: 1.05, leaf: LV.shrub, far: LV.shrubFar, tr: 0.5 }],
    amberB: [crown, { ...leafy, ...bush, H: 6.6, R: 4.9, pads: 13, pad: 0.36, cards: 28, size: 0.98, leaf: LV.shrub, far: LV.shrubFar, tr: 0.5 }],
    shrubA: [crown, { ...leafy, ...bush, H: 4.4, R: 3.1, pads: 9, pad: 0.42, cards: 20, size: 0.82, thick: 0.2, leaf: LV.shrub, far: LV.shrubFar, tr: 0.45 }],
    shrubB: [crown, { ...leafy, ...bush, H: 3.1, R: 2.5, pads: 7, pad: 0.44, cards: 19, size: 0.74, thick: 0.17, tr: 0.45 }],
    blushA: [crown, { ...leafy, H: 26, R: 13.6, pads: 30, under: 1.36, pad: 0.27, flat: 0.6, cards: 40, size: 1.42, leaf: LV.blossom, far: LV.blossomFar, bark: BK.blush, fork: 0.24, base: 0.3, thick: 1.42, foot: 0.8, limbs: 7, wob: 3.0, lean: 3, tr: 0.62 }],
    blushB: [crown, { ...leafy, H: 22, R: 12.2, pads: 26, under: 1.36, pad: 0.28, flat: 0.62, cards: 38, size: 1.38, leaf: LV.blossom, far: LV.blossomFar, bark: BK.blush, fork: 0.26, base: 0.31, thick: 1.28, foot: 0.8, limbs: 6, wob: 3.2, lean: 3, tr: 0.62 }],
    blushC: [crown, { ...leafy, H: 16, R: 7.8, pads: 19, under: 1.4, pad: 0.32, flat: 0.66, cards: 32, size: 1.22, leaf: LV.blossom, far: LV.blossomFar, bark: BK.blush, fork: 0.3, base: 0.32, thick: 0.8, foot: 0.7, limbs: 5, wob: 2, lean: 2, tr: 0.62 }],
    willow: [willow, { ...leafy, H: 25, R: 12, pads: 20, under: 1.2, pad: 0.3, flat: 0.62, cards: 26, size: 1.35, leaf: LV.shrub, far: LV.shrubFar, fork: 0.3, base: 0.42, thick: 1.5, foot: 0.9, limbs: 7, wob: 2.6, lean: 3 }],
    rowan: [crown, { ...leafy, H: 19, R: 7.1, pads: 19, pad: 0.35, cards: 32, size: 1.2, fork: 0.32, base: 0.26, thick: 0.72 }],
  };

  // one entry per kind: { R, H, tint, key, lod: [three models] }
  LL.makeTree = function (i) {
    const key = LL.TREES[i].key, [grow, o] = KIND[key], g = { key, lod: [], R: 0, H: 0 };
    for (let l = 0; l < 3; l++) {
      const m = new Model(900 + i * 77);
      grow(m, o, l);
      if (l === 1) for (const v of m.v) { g.R = Math.max(g.R, Math.hypot(v[0], v[2])); g.H = Math.max(g.H, v[1]); }
      g.lod.push(m.done());
    }
    g.R += 0.3;
    g.H += 0.3;
    g.tint = TINT[key].flatMap((c) => LL.hex(c).map((q) => Math.pow(q / 255, 2.2)));
    return g;
  };
})(window.LL);
