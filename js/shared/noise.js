// Noise and hashing. Runs on the page and inside the world workers.
function LL_NOISE(LL) {
  "use strict";
  const P = new Uint8Array(1024);
  const G = new Float32Array(32);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    G[i * 2] = Math.cos(a);
    G[i * 2 + 1] = Math.sin(a);
  }
  let s = 731983;
  const next = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const t = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = (next() * (i + 1)) | 0;
    const k = t[i];
    t[i] = t[j];
    t[j] = k;
  }
  for (let i = 0; i < 1024; i++) P[i] = t[i & 255];

  // 2D gradient noise, about -1..1
  function n2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y);
    const fx = x - X, fy = y - Y, xi = X & 255, yi = Y & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const A = P[xi] + yi, B = P[xi + 1] + yi;
    const a = (P[A] & 15) * 2, b = (P[B] & 15) * 2;
    const c = (P[A + 1] & 15) * 2, d = (P[B + 1] & 15) * 2;
    const p0 = G[a] * fx + G[a + 1] * fy;
    const p1 = G[b] * (fx - 1) + G[b + 1] * fy;
    const q0 = G[c] * fx + G[c + 1] * (fy - 1);
    const q1 = G[d] * (fx - 1) + G[d + 1] * (fy - 1);
    const p = p0 + (p1 - p0) * u, q = q0 + (q1 - q0) * u;
    return (p + (q - p) * v) * 1.5;
  }

  function g3(h, x, y, z) {
    h &= 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  }
  // 3D gradient noise, about -1..1
  function n3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const fx = x - X, fy = y - Y, fz = z - Z;
    const xi = X & 255, yi = Y & 255, zi = Z & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const A = P[xi] + yi, AA = P[A] + zi, AB = P[A + 1] + zi;
    const B = P[xi + 1] + yi, BA = P[B] + zi, BB = P[B + 1] + zi;
    const a = g3(P[AA], fx, fy, fz), b = g3(P[BA], fx - 1, fy, fz);
    const c = g3(P[AB], fx, fy - 1, fz), d = g3(P[BB], fx - 1, fy - 1, fz);
    const e = g3(P[AA + 1], fx, fy, fz - 1), f = g3(P[BA + 1], fx - 1, fy, fz - 1);
    const g = g3(P[AB + 1], fx, fy - 1, fz - 1), h = g3(P[BB + 1], fx - 1, fy - 1, fz - 1);
    const x0 = a + (b - a) * u, x1 = c + (d - c) * u, x2 = e + (f - e) * u, x3 = g + (h - g) * u;
    const y0 = x0 + (x1 - x0) * v, y1 = x2 + (x3 - x2) * v;
    return y0 + (y1 - y0) * w;
  }

  function fbm2(x, y, o) {
    let a = 0.5, r = 0, n = 0;
    for (let i = 0; i < o; i++) {
      r += a * n2(x, y);
      n += a;
      a *= 0.5;
      const X = x * 1.62 + y * 1.18 + 13.7;
      y = y * 1.62 - x * 1.18 + 4.1;
      x = X;
    }
    return r / n;
  }
  // ridged noise, 0..1, sharp crests
  function ridge2(x, y, o) {
    let a = 0.5, r = 0, n = 0, w = 1;
    for (let i = 0; i < o; i++) {
      let v = 1 - Math.abs(n2(x, y));
      v *= v;
      r += a * v * w;
      n += a;
      w = Math.min(1, v * 1.6);
      a *= 0.5;
      const X = x * 1.62 + y * 1.18 + 7.3;
      y = y * 1.62 - x * 1.18 + 2.9;
      x = X;
    }
    return r / n;
  }

  function hash(x, y, z) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1440662683)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 15), 1911520717);
    return (h ^ (h >>> 16)) >>> 0;
  }
  const rnd = (x, y, z) => hash(x, y, z) / 4294967296;

  // a small seeded sequence, handy when placing many things
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let q = Math.imul(a ^ (a >>> 15), 1 | a);
      q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
      return ((q ^ (q >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  function ss(a, b, x) {
    x = (x - a) / (b - a);
    return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  }
  Object.assign(LL, { n2, n3, fbm2, ridge2, hash, rnd, rng, clamp, lerp, ss });
}
