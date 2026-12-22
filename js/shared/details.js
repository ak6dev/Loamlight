// Small models that are not blocks: flowers, ferns, reeds, vines, lanterns, ropes.
// They all go into one vertex list per chunk (28 bytes a vertex, four a quad).
function LL_DETAILS(LL) {
  "use strict";
  const { M, rng } = LL;
  const CAP = 200000;
  const buf = new ArrayBuffer(CAP * 28);
  const F = new Float32Array(buf), U = new Uint8Array(buf), I = new Int8Array(buf), W = new Uint32Array(buf);
  const D = (LL.D = {
    n: 0, light: 0xff, top: 0, fine: 1,
    reset() { D.n = 0; D.top = 0; },
    slice() { return buf.slice(0, D.n * 28); },
  });

  // one corner. e glow, sw sway, tr light passing through, ph sway phase, fl 1 = bobs on water
  function v(x, y, z, nx, ny, nz, c, k, e, sw, tr, ph, fl) {
    const i = D.n * 7, b = i * 4;
    F[i] = x; F[i + 1] = y; F[i + 2] = z;
    const r = c[0] * k, g = c[1] * k, l = c[2] * k;
    U[b + 12] = r > 1 ? 255 : r * 255; U[b + 13] = g > 1 ? 255 : g * 255; U[b + 14] = l > 1 ? 255 : l * 255; U[b + 15] = e * 255;
    I[b + 16] = nx * 127; I[b + 17] = ny * 127; I[b + 18] = nz * 127; I[b + 19] = fl;
    W[i + 5] = D.light;
    U[b + 24] = Math.min(255, sw * 255); U[b + 25] = tr * 255; U[b + 26] = ph * 255; U[b + 27] = 0;
    D.n++;
    if (y > D.top) D.top = y;
  }
  const full = () => D.n > CAP - 64;
  // quad with a normal, colour strength at its base and tip, and sway at base and tip
  function quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, c, k0, k1, e, s0, s1, tr, ph, fl) {
    if (full()) return;
    v(ax, ay, az, nx, ny, nz, c, k0, e, s0, tr, ph, fl || 0);
    v(bx, by, bz, nx, ny, nz, c, k0, e, s0, tr, ph, fl || 0);
    v(cx, cy, cz, nx, ny, nz, c, k1, e, s1, tr, ph, fl || 0);
    v(dx, dy, dz, nx, ny, nz, c, k1, e, s1, tr, ph, fl || 0);
  }

  function box(x0, y0, z0, x1, y1, z1, c, e, sw, fl) {
    const k = [0.86, 0.94, 1.06, 0.7, 0.98, 0.9], ph = (x0 * 0.37 + z0 * 0.61) % 1;
    const s = fl ? 0 : sw, P = ph < 0 ? ph + 1 : ph;
    quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, c, k[0], k[0], e, s, s, 0, P, fl);
    quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, c, k[1], k[1], e, s, s, 0, P, fl);
    quad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, c, k[2], k[2], e, s, s, 0, P, fl);
    quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, c, k[3], k[3], e, s, s, 0, P, fl);
    quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, c, k[4], k[4], e, s, s, 0, P, fl);
    quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, c, k[5], k[5], e, s, s, 0, P, fl);
  }
  // square beam between two points
  function beam(a, b, w, c, e, sw) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const L = Math.hypot(dx, dy, dz) || 1;
    dx /= L; dy /= L; dz /= L;
    let ux = -dz, uy = 0, uz = dx, l = Math.hypot(ux, uz);
    if (l < 0.02) { ux = 1; uz = 0; l = 1; }
    ux /= l; uz /= l;
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux, h = w / 2;
    for (let i = 0; i < 4; i++) {
      const s = [[1, 0], [0, 1], [-1, 0], [0, -1]][i], t = [[0, 1], [-1, 0], [0, -1], [1, 0]][i];
      const nx = ux * s[0] + vx * s[1], ny = uy * s[0] + vy * s[1], nz = uz * s[0] + vz * s[1];
      const tx = ux * t[0] + vx * t[1], ty = uy * t[0] + vy * t[1], tz = uz * t[0] + vz * t[1];
      quad(a[0] + (nx - tx) * h, a[1] + (ny - ty) * h, a[2] + (nz - tz) * h,
        a[0] + (nx + tx) * h, a[1] + (ny + ty) * h, a[2] + (nz + tz) * h,
        b[0] + (nx + tx) * h, b[1] + (ny + ty) * h, b[2] + (nz + tz) * h,
        b[0] + (nx - tx) * h, b[1] + (ny - ty) * h, b[2] + (nz - tz) * h, nx, ny, nz, c, 1, 1, e, sw, sw, 0, 0.5, 0);
    }
    if (w > 0.25) for (const [p, q] of [[a, -1], [b, 1]]) {
      quad(p[0] + (ux + vx) * h, p[1] + (uy + vy) * h, p[2] + (uz + vz) * h, p[0] + (-ux + vx) * h, p[1] + (-uy + vy) * h, p[2] + (-uz + vz) * h,
        p[0] + (-ux - vx) * h, p[1] + (-uy - vy) * h, p[2] + (-uz - vz) * h, p[0] + (ux - vx) * h, p[1] + (uy - vy) * h, p[2] + (uz - vz) * h,
        dx * q, dy * q, dz * q, c, 1, 1, e, sw, sw, 0, 0.5, 0);
    }
  }
  // paper lantern: a ribbed barrel with dark rims
  const PAPER = [0, 0.1, 0.24, 0.42, 0.6, 0.78, 0.92, 1].map((t) => [0.44 + 0.6 * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.62), -1.42 * t]);
  function lantern(x, y, z, r, c, swing) {
    const N = D.fine ? 16 : 9, ph = ((x * 0.31 + z * 0.17) % 1 + 1) % 1, s = swing * 0.32, K = D.fine ? 1 : 2;
    for (let i = 0; i < PAPER.length - 1; i += K) for (let j = 0; j < N; j++) {
      const a = (j / N) * 6.2832, b = ((j + 1) / N) * 6.2832, p = PAPER[i], q = PAPER[Math.min(PAPER.length - 1, i + K)], m = (a + b) / 2, rib = j & 1 ? 0.95 : 1.03, mid = 0.8 + 0.24 * Math.sin((Math.PI * (i + 0.5)) / (PAPER.length - 1));
      quad(x + Math.cos(a) * q[0] * r, y + q[1] * r, z + Math.sin(a) * q[0] * r, x + Math.cos(b) * q[0] * r, y + q[1] * r, z + Math.sin(b) * q[0] * r,
        x + Math.cos(b) * p[0] * r, y + p[1] * r, z + Math.sin(b) * p[0] * r, x + Math.cos(a) * p[0] * r, y + p[1] * r, z + Math.sin(a) * p[0] * r,
        Math.cos(m), 0.1, Math.sin(m), c, rib * mid, rib * mid, 0.62 * mid, s, s, 0.4, ph, 0);
    }
    // turned wooden rims
    const d = [0.2, 0.14, 0.1], ring = (y0, y1, w) => { for (let j = 0; j < 10; j++) { const a = (j / 10) * 6.2832, b = ((j + 1) / 10) * 6.2832, A = Math.cos(a) * w, B = Math.sin(a) * w, C = Math.cos(b) * w, E = Math.sin(b) * w; quad(x + A, y0, z + B, x + C, y0, z + E, x + C, y1, z + E, x + A, y1, z + B, A / w, 0.2, B / w, d, 1, 1.1, 0, s, s, 0, ph, 0); quad(x, y1, z, x + A, y1, z + B, x + C, y1, z + E, x, y1, z, 0, 1, 0, d, 1.2, 1.2, 0, s, s, 0, ph, 0); quad(x, y0, z, x + A, y0, z + B, x + C, y0, z + E, x, y0, z, 0, -1, 0, d, 0.8, 0.8, 0, s, s, 0, ph, 0); } };
    ring(y - 0.03, y + 0.14 * r, 0.52 * r);
    ring(y - 1.58 * r, y - 1.4 * r, 0.52 * r);
    // a tassel
    for (let j = 0; j < 5; j++) { const a = j * 1.2566, A = Math.cos(a), B = Math.sin(a), w = 0.05 * r; quad(x - B * w, y - 1.56 * r, z + A * w, x + B * w, y - 1.56 * r, z - A * w, x + A * 0.15 * r + B * w, y - 2.15 * r, z + B * 0.15 * r - A * w, x + A * 0.15 * r - B * w, y - 2.15 * r, z + B * 0.15 * r + A * w, A, 0.3, B, [c[0] * 0.8, c[1] * 0.5, c[2] * 0.4], 0.9, 1.1, 0.1, s, s * 1.4, 0.2, ph, 0); }
  }

  // ---- plants. (x, y, z) is the middle of the ground they grow from
  const GREEN = [0.38, 0.49, 0.23], DARK = [0.26, 0.38, 0.19];
  // a thin stem that bends over: three faces, so it is round enough from every side
  function stem(x, y, z, h, w, lx, lz, c, ph) {
    w *= 0.62;
    const S = D.fine ? 3 : 1;
    for (let k = 0; k < S; k++) {
      const t0 = k / S, t1 = (k + 1) / S, x0 = x + lx * t0 * t0, z0 = z + lz * t0 * t0, x1 = x + lx * t1 * t1, z1 = z + lz * t1 * t1, w0 = w * (1 - 0.4 * t0), w1 = w * (1 - 0.4 * t1);
      for (let i = 0; i < 3; i++) { const a = i * 2.0944, b = a + 2.0944, m = a + 1.0472; quad(x0 + Math.cos(a) * w0, y + h * t0, z0 + Math.sin(a) * w0, x0 + Math.cos(b) * w0, y + h * t0, z0 + Math.sin(b) * w0, x1 + Math.cos(b) * w1, y + h * t1, z1 + Math.sin(b) * w1, x1 + Math.cos(a) * w1, y + h * t1, z1 + Math.sin(a) * w1, Math.cos(m), 0.35, Math.sin(m), c, 0.55 + 0.45 * t0, 0.55 + 0.45 * t1, 0, 0.5 * t0 * t0, 0.5 * t1 * t1, 0.4, ph, 0); }
    }
  }
  // a pointed petal or leaf in two parts: from p along d, w wide at its middle, cupped by cup
  function petal(x, y, z, dx, dy, dz, sx, sz, len, w, cup, c, k0, k1, e, sw, tr, ph) {
    const mx = x + dx * len * 0.52, my = y + dy * len * 0.52 - cup, mz = z + dz * len * 0.52, nx = -dx * dy * 0.6, nz = -dz * dy * 0.6, km = (k0 + k1) / 2;
    if (full()) return;
    // two halves folded along the middle rib
    for (const s of [-1, 1]) {
      const ex = mx + sx * w * s, ez = mz + sz * w * s, N = [nx + sx * s * -0.32, 0.9, nz + sz * s * -0.32];
      v(x, y, z, N[0], N[1], N[2], c, k0, e, sw, tr, ph, 0);
      v(ex, my + cup * 0.9, ez, N[0], N[1], N[2], c, km * (s < 0 ? 0.94 : 1.04), e, sw, tr, ph, 0);
      v(x + dx * len, y + dy * len, z + dz * len, N[0], N[1], N[2], c, k1, e, sw, tr, ph, 0);
      v(mx, my, mz, N[0], N[1], N[2], c, km, e, sw, tr, ph, 0);
    }
  }
  function leafBlade(x, y, z, a, len, h, w, c, ph) {
    const dx = Math.cos(a), dz = Math.sin(a), l = Math.hypot(len, h);
    petal(x, y, z, dx * len / l, h / l, dz * len / l, -dz, dx, l, w, 0.05, c, 0.55, 1.08, 0, 0.25, 0.5, ph);
  }
  const plants = (LL.plants = {
    // a spire of small bells, each hanging out from the stem
    bell(x, y, z, r, c) {
      const h = 1.5 + r() * 1.3, lx = (r() - 0.5) * 0.4, lz = (r() - 0.5) * 0.4, ph = r(), n = D.fine ? 15 : 11, E = D.fine ? 5 : 3, W = 6.2832 / E;
      stem(x, y, z, h, 0.045, lx, lz, GREEN, ph);
      for (let i = 0; i < (D.fine ? 4 : 2); i++) leafBlade(x, y, z, r() * 6.28, 0.6 + 0.3 * r(), 0.3 + 0.2 * r(), 0.055, GREEN, ph);
      for (let i = 0; i < n; i++) {
        const t = 0.34 + (0.66 * i) / n, a = i * 2.4 + ph * 6, s = 1.22 - 0.72 * t, px = x + lx * t * t, pz = z + lz * t * t, py = y + h * t, dx = Math.cos(a), dz = Math.sin(a), o = 0.03, L = 0.2 * s, R0 = 0.035 * s, R1 = 0.095 * s, k = 0.7 + t * 0.4;
        // axis of the bell leans out and down
        const ax = dx * 0.62, ay = -0.78, az = dz * 0.62, ux = -dz, uz = dx, wx = ay * uz, wy = az * ux - ax * uz, wz = -ay * ux, cx = px + dx * o, cy = py + 0.03, cz = pz + dz * o;
        for (let j = 0; j < E; j++) {
          const b0 = j * W, b1 = b0 + W, bm = b0 + W / 2, P = (b, R, q) => [cx + ax * q + (ux * Math.cos(b) + wx * Math.sin(b)) * R, cy + ay * q + wy * Math.sin(b) * R, cz + az * q + (uz * Math.cos(b) + wz * Math.sin(b)) * R];
          const A = P(b0, R0, 0), B = P(b1, R0, 0), C = P(b1, R1, L * (D.fine ? 0.78 : 1)), D2 = P(b0, R1, L * (D.fine ? 0.78 : 1)), T = P(bm, R1 * 1.45, L * 1.08), N = [(ux * Math.cos(bm) + wx * Math.sin(bm)) * 0.7 + dx * 0.2, 0.45 + wy * Math.sin(bm) * 0.6, (uz * Math.cos(bm) + wz * Math.sin(bm)) * 0.7 + dz * 0.2];
          quad(...A, ...B, ...C, ...D2, ...N, c, k * 0.78, k, 0, t * 0.5, t * 0.5, 0.6, ph, 0);
          if (D.fine) quad(...D2, ...C, ...T, ...T, ...N, c, k, k * 1.22, 0, t * 0.5, t * 0.5, 0.7, ph, 0);
        }
      }
    },
    daisy(x, y, z, r, c) {
      const h = 0.7 + r() * 0.8, lx = (r() - 0.5) * 0.4, lz = (r() - 0.5) * 0.4, ph = r(), n = D.fine ? 11 : 7, R = 0.19 + r() * 0.07;
      stem(x, y, z, h, 0.035, lx, lz, GREEN, ph);
      const X = x + lx, Y = y + h, Z = z + lz;
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + ph, dx = Math.cos(a), dz = Math.sin(a), u = 0.16 + 0.12 * r(); petal(X + dx * 0.03, Y, Z + dz * 0.03, dx * 0.97, u, dz * 0.97, -dz, dx, R, R * (D.fine ? 0.2 : 0.3), 0.012, c, 0.82, 1.06, 0, 0.5, 0.5, ph); }
      for (let i = 0; i < 6; i++) { const a = i * 1.0472, b = a + 1.0472, q = 0.052; quad(X + Math.cos(a) * q, Y + 0.02, Z + Math.sin(a) * q, X + Math.cos(b) * q, Y + 0.02, Z + Math.sin(b) * q, X, Y + 0.065, Z, X, Y + 0.065, Z, Math.cos(a + 0.5) * 0.5, 0.85, Math.sin(a + 0.5) * 0.5, [0.98, 0.72, 0.2], 0.82, 1.1, 0.04, 0.5, 0.5, 0.3, ph, 0); }
    },
    // a cupped flower with broad overlapping petals
    cup(x, y, z, r, c) {
      const h = 0.9 + r() * 0.9, lx = (r() - 0.5) * 0.5, lz = (r() - 0.5) * 0.5, ph = r(), R = 0.27 + r() * 0.07;
      stem(x, y, z, h, 0.035, lx, lz, GREEN, ph);
      for (let i = 0; i < 2; i++) leafBlade(x, y, z, r() * 6.28, 0.7, 0.45, 0.06, GREEN, ph);
      const X = x + lx, Y = y + h, Z = z + lz;
      for (let k = 0; k < (D.fine ? 2 : 1); k++) for (let i = 0; i < 4; i++) { const a = (i + k * 0.5) * 1.5708 + ph * 6, u = k ? 0.95 : 0.62, l = Math.hypot(1, u); petal(X, Y - 0.02, Z, Math.cos(a) / l, u / l, Math.sin(a) / l, -Math.sin(a), Math.cos(a), R * (k ? 0.92 : 1.08), R * 0.42, 0.045, c, 0.5, k ? 1.12 : 1.0, 0, 0.52, 0.8, ph); }
      for (let i = 0; i < 4; i++) { const a = i * 1.5708; quad(X + Math.cos(a) * 0.05, Y + 0.02, Z + Math.sin(a) * 0.05, X + Math.cos(a + 1.5708) * 0.05, Y + 0.02, Z + Math.sin(a + 1.5708) * 0.05, X, Y + 0.13, Z, X, Y + 0.13, Z, Math.cos(a + 0.8) * 0.5, 0.8, Math.sin(a + 0.8) * 0.5, [0.2, 0.13, 0.16], 1, 1, 0, 0.52, 0.52, 0, ph, 0); }
    },
    // a ball of many small florets
    puff(x, y, z, r, c) {
      const h = 1.1 + r() * 1.0, lx = (r() - 0.5) * 0.3, lz = (r() - 0.5) * 0.3, ph = r(), n = D.fine ? 40 : 15, R = 0.2 + 0.05 * r();
      stem(x, y, z, h, 0.035, lx, lz, GREEN, ph);
      const X = x + lx, Y = y + h + R * 0.6, Z = z + lz;
      for (let i = 0; i < n; i++) {
        const t = 1 - (1.86 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - t * t), dx = Math.cos(a) * q, dz = Math.sin(a) * q, k = 0.74 + 0.2 * t + 0.16 * r();
        petal(X + dx * R * 0.35, Y + t * R * 0.35, Z + dz * R * 0.35, dx, t, dz, -Math.sin(a), Math.cos(a), R * (0.9 + 0.25 * r()), D.fine ? 0.055 : 0.1, 0, c, k * 0.72, k * 1.16, 0, 0.5, 0.6, ph);
      }
    },
    fern(x, y, z, r, c) {
      const n = 5 + Math.floor(r() * 3), ph = r(), R = 1.0 + r() * 0.7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832 + ph * 3 + r() * 0.4, dx = Math.cos(a), dz = Math.sin(a), k = 0.85 + r() * 0.3;
        const rise = (t) => y + 0.95 * Math.sin(t * 2.2) * R * 0.75, N = D.fine ? 10 : 5;
        for (let j = 0; j < N; j++) {
          // an arching rib with slim leaflets that close up towards the tip
          const t = (j + 0.6) / N, d = R * t, py = rise(t), w = R * 0.34 * Math.pow(Math.sin(Math.min(1, t + 0.16) * Math.PI), 0.7) + 0.03, g = (R / N) * 0.62;
          const t0 = j / N, t1 = (j + 1) / N, q = 0.02;
          quad(x + dx * R * t0 - dz * q, rise(t0), z + dz * R * t0 + dx * q, x + dx * R * t0 + dz * q, rise(t0), z + dz * R * t0 - dx * q, x + dx * R * t1 + dz * q, rise(t1), z + dz * R * t1 - dx * q, x + dx * R * t1 - dz * q, rise(t1), z + dz * R * t1 + dx * q,
            0, 1, 0, c || GREEN, 0.62 * k, 0.7 * k, 0, t0 * 0.35, t1 * 0.35, 0.4, ph, 0);
          for (const s of [-1, 1]) {
            const bx = x + dx * d, bz = z + dz * d, ex = -dz * s * w + dx * w * 0.45, ez = dx * s * w + dz * w * 0.45;
            quad(bx - dx * g * 0.5, py, bz - dz * g * 0.5, bx + dx * g * 0.5, py + 0.01, bz + dz * g * 0.5, bx + ex + dx * 0.02, py - w * 0.22, bz + ez + dz * 0.02, bx + ex - dx * 0.02, py - w * 0.22, bz + ez - dz * 0.02,
              -dz * s * 0.25, 0.95, dx * s * 0.25, c || GREEN, 0.7 * k, 1.08 * k, 0, t * 0.35, t * 0.42, 0.55, ph, 0);
          }
        }
      }
    },
    reed(x, y, z, r) {
      const c = [0.55, 0.6, 0.3];
      for (let i = 0; i < 4; i++) {
        const px = x + (r() - 0.5) * 0.7, pz = z + (r() - 0.5) * 0.7, h = 2.4 + r() * 1.9, lx = (r() - 0.5) * 0.6, lz = (r() - 0.5) * 0.6, ph = r();
        stem(px, y, pz, h, 0.045, lx, lz, c, ph);
        if (i < 2) box(px + lx * 0.86 - 0.09, y + h * 0.84, pz + lz * 0.86 - 0.09, px + lx * 0.86 + 0.09, y + h * 0.84 + 0.62, pz + lz * 0.86 + 0.09, [0.42, 0.27, 0.17], 0, 0.45, 0);
      }
    },
    kelp(x, y, z, r, h) {
      for (let k = 0; k < 2; k++) {
        const px = x + (r() - 0.5) * 0.8, pz = z + (r() - 0.5) * 0.8, H = h * (0.6 + r() * 0.4), ph = r(), a0 = r() * 6;
        for (let q = 0; q < H; q += 0.62) {
          const t = q / H, a = a0 + q * 1.9, dx = Math.cos(a), dz = Math.sin(a), L = 0.62 * (1 - 0.5 * t);
          quad(px, y + q, pz, px, y + q + 0.62, pz, px + dx * L, y + q + 0.95, pz + dz * L, px + dx * L * 0.9, y + q + 0.45, pz + dz * L * 0.9,
            -dz * 0.5, 0.8, dx * 0.5, [0.2, 0.45, 0.27], 0.8 + t * 0.4, 1 + t * 0.5, 0, t * 0.9, t * 0.9 + 0.05, 0.5, ph, 0);
        }
      }
    },
    lily(x, y, z, r) {
      const R = 0.5 + r() * 0.45, a0 = r() * 6, c = [0.27, 0.5, 0.24], n = 5;
      for (let i = 0; i < n; i++) {
        const a = a0 + i * 1.18, b = a + 0.59, d = a + 1.18;
        quad(x, y, z, x + Math.cos(a) * R, y, z + Math.sin(a) * R, x + Math.cos(b) * R * 1.05, y, z + Math.sin(b) * R * 1.05, x + Math.cos(d) * R, y, z + Math.sin(d) * R,
          0, 1, 0, c, 0.9 + (i & 1) * 0.08, 1.05, 0, 0, 0, 0.2, 0.3, 1);
      }
      if (r() < 0.32) for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + (i & 1) * 0.2, dx = Math.cos(a), dz = Math.sin(a), o = i & 1 ? 0.18 : 0.3;
        quad(x - dz * 0.05, y + 0.05, z + dx * 0.05, x + dz * 0.05, y + 0.05, z - dx * 0.05, x + dx * o + dz * 0.1, y + 0.32, z + dz * o - dx * 0.1, x + dx * o - dz * 0.1, y + 0.32, z + dz * o + dx * 0.1,
          dx * 0.3, 0.9, dz * 0.3, [1, 0.78, 0.8], 0.86, 1.06, 0.02, 0, 0, 0.6, 0.3, 1);
      }
    },
    cap(x, y, z, r, glow) {
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const px = x + (r() - 0.5) * 0.7, pz = z + (r() - 0.5) * 0.7, h = 0.35 + r() * 0.75, R = 0.16 + h * 0.3;
        box(px - 0.05, y, pz - 0.05, px + 0.05, y + h, pz + 0.05, [0.86, 0.82, 0.86], glow ? 0.05 : 0, 0, 0);
        for (let j = 0; j < 6; j++) {
          const a = j * 1.0472, b = a + 1.0472;
          quad(px + Math.cos(a) * R, y + h - 0.04, pz + Math.sin(a) * R, px + Math.cos(b) * R, y + h - 0.04, pz + Math.sin(b) * R, px + Math.cos(b) * R * 0.45, y + h + R * 0.62, pz + Math.sin(b) * R * 0.45,
            px + Math.cos(a) * R * 0.45, y + h + R * 0.62, pz + Math.sin(a) * R * 0.45, Math.cos(a + 0.5) * 0.6, 0.8, Math.sin(a + 0.5) * 0.6, glow ? [0.45, 0.92, 0.88] : [0.78, 0.4, 0.3], 1, 1.1, glow ? 0.2 : 0, 0, 0, 0.3, 0, 0);
        }
        quad(px - R * 0.4, y + h + R * 0.62, pz - R * 0.4, px + R * 0.4, y + h + R * 0.62, pz - R * 0.4, px + R * 0.4, y + h + R * 0.62, pz + R * 0.4, px - R * 0.4, y + h + R * 0.62, pz + R * 0.4, 0, 1, 0, glow ? [0.6, 1, 0.94] : [0.84, 0.48, 0.36], 1, 1, glow ? 0.24 : 0, 0, 0, 0.3, 0, 0);
      }
    },
    // hangs down from y. glow is how many lights it carries, 0..1
    vine(x, y, z, r, len, glow, c) {
      const ph = r(), n = Math.floor(len / 0.42), a0 = r() * 6, col = c || [0.38, 0.6, 0.27];
      for (let i = 0; i < n; i++) {
        const t = i / n, py = y - i * 0.42, a = a0 + i * 2.1, dx = Math.cos(a), dz = Math.sin(a), L = 0.42 * (1.1 - t * 0.5), sw = t * t * 0.8;
        quad(x - dx * 0.03, py, z - dz * 0.03, x + dz * 0.13, py - 0.1, z - dx * 0.13, x + dx * L, py - 0.4, z + dz * L, x - dz * 0.13, py - 0.1, z + dx * 0.13,
          dx * 0.5, 0.6, dz * 0.5, col, 0.8, 1.12, 0, sw, sw + 0.03, 0.7, ph, 0);
        if (glow && r() < glow) {
          const q = 0.065 + r() * 0.04, bx = x + dz * 0.14, bz = z - dx * 0.14;
          box(bx - q, py - 0.3 - q, bz - q, bx + q, py - 0.3 + q, bz + q, [1, 0.78, 0.34], 0.85, sw, 0);
        }
      }
    },
  });

  const FLOWERS = {
    meadow: [["daisy", [1, 0.95, 0.86]], ["daisy", [1, 0.8, 0.36]], ["cup", [0.95, 0.38, 0.24]], ["bell", [0.52, 0.45, 0.9]], ["puff", [0.86, 0.76, 0.95]]],
    blush: [["daisy", [1, 0.75, 0.78]], ["daisy", [1, 0.93, 0.92]], ["puff", [0.98, 0.7, 0.78]], ["bell", [0.9, 0.56, 0.82]]],
    amber: [["daisy", [1, 0.72, 0.28]], ["cup", [0.98, 0.55, 0.2]], ["bell", [0.86, 0.36, 0.42]]],
    high: [["daisy", [0.95, 0.96, 1]], ["bell", [0.42, 0.5, 0.92]], ["puff", [0.96, 0.92, 0.84]]],
  };
  LL.flower = function (set, x, y, z, r, pick) {
    const list = FLOWERS[set], f = list[Math.floor(Math.abs(pick) * list.length) % list.length];
    plants[f[0]](x, y, z, r, f[1]);
  };
  // things placed by hand, one per block
  LL.smallThing = function (m, x, y, z, above, r) {
    const cx = x + 0.5, cz = z + 0.5;
    switch (m) {
      case M.lamp:
        if (above) {
          box(cx - 0.04, y + 0.9, cz - 0.04, cx + 0.04, y + 1, cz + 0.04, [0.2, 0.15, 0.1], 0, 0, 0);
          lantern(cx, y + 0.92, cz, 0.44, [1, 0.68, 0.32], 0.4);
        } else {
          box(cx - 0.3, y, cz - 0.3, cx + 0.3, y + 0.12, cz + 0.3, [0.25, 0.18, 0.13], 0, 0, 0);
          lantern(cx, y + 0.84, cz, 0.42, [1, 0.68, 0.32], 0);
        }
        break;
      case M.bell: for (let i = 0; i < 3; i++) plants.bell(cx + (r() - 0.5) * 0.5, y, cz + (r() - 0.5) * 0.5, r, [0.52, 0.45, 0.9]); break;
      case M.daisy: for (let i = 0; i < 3; i++) plants.daisy(cx + (r() - 0.5) * 0.6, y, cz + (r() - 0.5) * 0.6, r, [1, 0.95, 0.86]); break;
      case M.cup: for (let i = 0; i < 3; i++) plants.cup(cx + (r() - 0.5) * 0.6, y, cz + (r() - 0.5) * 0.6, r, [0.95, 0.38, 0.24]); break;
      case M.puff: for (let i = 0; i < 2; i++) plants.puff(cx + (r() - 0.5) * 0.6, y, cz + (r() - 0.5) * 0.6, r, [0.86, 0.76, 0.95]); break;
      case M.fern: plants.fern(cx, y, cz, r); break;
      case M.reed: plants.reed(cx, y, cz, r); break;
      case M.cap: plants.cap(cx, y, cz, r, true); break;
      case M.vine: plants.vine(cx, y + 1, cz, r, 1.3, 0.5); break;
      default: // a seedling
        stem(cx, y, cz, 0.5, 0.04, 0.05, 0.02, DARK, 0.3);
        leafBlade(cx, y + 0.3, cz, 0.6, 0.4, 0.2, 0.09, GREEN, 0.3);
        leafBlade(cx, y + 0.3, cz, 3.6, 0.4, 0.2, 0.09, GREEN, 0.3);
    }
  };
  LL.drawProp = function (p, ox, oz) {
    if (p.t === 0) box(p.x0 - ox, p.y0, p.z0 - oz, p.x1 - ox, p.y1, p.z1 - oz, p.c, p.e, p.s >= 2 ? 0 : p.s, p.s >= 2 ? 1 : 0);
    else if (p.t === 1) beam([p.a[0] - ox, p.a[1], p.a[2] - oz], [p.b[0] - ox, p.b[1], p.b[2] - oz], p.w, p.c, p.e, p.s);
    else lantern(p.x - ox, p.y, p.z - oz, p.r, p.c, p.s);
  };
  LL.propPos = (p) => (p.t === 0 ? [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2] : p.t === 1 ? [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2] : [p.x, p.y - p.r * 0.7, p.z]);
  LL.detailRng = rng;
}
