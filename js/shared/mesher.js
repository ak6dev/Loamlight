// Turns one square of the world into blocks, light and geometry.
// lod 0 is full detail; each step up doubles the size of a grid cell.
function LL_MESHER(LL) {
  "use strict";
  const { M, OPAQUE, LEAF, EMIT, PROP, HIDDEN, TREES, PL, UG, D, plants } = LL;
  const { n2, n3, ss, rnd, rng, terrain } = LL;
  const CS = LL.CS, CH = LL.CH, SEA = LL.SEA, MARG = 12, WM = CS + 2 * MARG;
  const V = new Uint8Array(WM * WM * CH);
  const S = new Uint8Array(V.length); // daylight 0..15
  const B = new Uint16Array(V.length); // lamp light, 4 bits each of red, green, blue
  const Q = new Int32Array(1 << 20), QM = Q.length - 1;
  const tops = new Int32Array(WM * WM);
  const shade = new Float32Array(WM * WM);
  const NI = 16;
  const info = new Float32Array(WM * WM * NI);
  const hgt = new Float32Array((WM + 2) * (WM + 2));
  const outS = new Uint32Array(1 << 20), outW = new Uint32Array(1 << 15);
  const outL = new Uint32Array(1 << 18), outG = new Uint32Array(1 << 13);
  const FOREST = 0, MOOR = 1, BLUSH = 2, AMBER = 3, DRY = 4, PATH = 5, COOL = 6, ROCK = 7,
    SNOW = 8, BARE = 9, WALL = 10, FALL = 11, FQ = 12, CLEAR = 13, HH = 14, GRAD = 15;

  // ------------------------------------------------------------- ground
  function generate(X0, Z0, W, H, s, lod) {
    V.fill(0, 0, W * W * H);
    const HW = W + 2;
    for (let z = -1; z <= W; z++) for (let x = -1; x <= W; x++) {
      const T = terrain(X0 + (x + 0.5) * s, Z0 + (z + 0.5) * s);
      hgt[x + 1 + HW * (z + 1)] = T.h;
      if (x < 0 || z < 0 || x === W || z === W) continue;
      const k = (x + W * z) * NI;
      info[k] = T.forest; info[k + 1] = T.moor; info[k + 2] = T.blush; info[k + 3] = T.amber;
      info[k + 4] = T.dry; info[k + 5] = T.path; info[k + 6] = T.cool; info[k + 7] = T.rock;
      info[k + 8] = T.snow; info[k + 9] = T.bare; info[k + 10] = T.wall; info[k + 11] = T.fall;
      info[k + 12] = T.q; info[k + 13] = T.clear; info[k + 14] = T.h;
    }
    const seaCell = SEA / s, cliff = s === 1 ? 1.15 : s === 2 ? 1.0 : 0.85;
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const c = x + W * z, k = c * NI, b = H * c, h = info[k + HH];
      const wx = X0 + (x + 0.5) * s, wz = Z0 + (z + 0.5) * s;
      const hw = hgt[x + HW * (z + 1)], he = hgt[x + 2 + HW * (z + 1)];
      const hn = hgt[x + 1 + HW * z], hs = hgt[x + 1 + HW * (z + 2)];
      const lo = Math.min(hw, he, hn, hs, h);
      const g = Math.max(Math.abs(he - hw), Math.abs(hs - hn)) / (2 * s);
      info[k + GRAD] = g;
      let tp = Math.round(h / s);
      if (h < 64) tp = Math.min(tp, seaCell - 1);
      else if (tp < seaCell) tp = seaCell;
      if (tp < 1) tp = 1;
      if (tp > H - 2) tp = H - 2;
      const rk = info[k + ROCK], q = info[k + FQ], wall = info[k + WALL], dry = info[k + DRY];
      const rock = dry > 0.35 ? M.umber : wall ? M.cobble : q < 235 ? M.slate : rk > 0.42 ? M.chalk : rk > -0.22 ? M.fell : M.slate;
      V.fill(rock, b, b + tp);
      if (s === 1) V.fill(M.night, b, b + Math.min(tp, Math.round(27 + 5 * n2(wx * 0.05, wz * 0.05))));
      const steep = g > cliff;
      if (steep && !wall) {
        const alt = rock === M.umber ? M.sand : rock === M.fell ? M.chalk : M.fell;
        const nb = 7 * n2(wx * 0.016, wz * 0.016) + 400;
        for (let y = Math.max(1, Math.floor(lo / s) - 3); y < tp; y++) {
          const f = ((y + 0.5) * s + nb) % 19;
          if (f < 2.8 || (f > 9 && f < 10)) V[b + y] = alt;
        }
      }
      if (info[k + FALL]) {
        V.fill(M.fall, b + Math.max(1, tp - Math.ceil((h - lo) / s) - 1), b + tp);
      } else if (h < 65) {
        if (!steep) {
          const n = n2(wx * 0.045, wz * 0.045);
          V.fill(n > 0.26 ? M.shingle : n < -0.22 ? M.loam : M.sand, b + Math.max(1, tp - 2), b + tp);
        }
      } else {
        const n = n2(wx * 0.052 + 3, wz * 0.052);
        const tarn = Math.abs(wx - PL.tarnwick.x) < 150 && Math.abs(wz - PL.tarnwick.z) < 150;
        let top = -1, under = s === 1 ? 2 + (rnd(wx, wz, 5) < 0.5 ? 1 : 0) : s === 2 ? 1 : 0;
        if (info[k + SNOW] > 0.45 + 0.25 * n && g < 2.6) { top = M.rime; under = s === 1 ? 2 : 0; }
        else if (info[k + PATH] > 0.5) top = M.path;
        else if (!tarn && !wall && h < 66.9 + 1.7 * n && !steep) top = q < 235 ? (n > 0.1 ? M.sand : M.shingle) : n > 0.35 ? M.shingle : M.sand;
        else if (steep) { if (!wall && g < 2.4 && info[k + BARE] < 0.4 && dry < 0.3 && n > (q < 235 ? -0.25 : 0.2)) { top = M.moss; under = 0; } else under = 0; }
        else if (info[k + BARE] > 0.5 + 0.55 * n) {
          under = 0;
          if (dry > 0.35) top = n > 0.3 ? M.sand : n > -0.25 ? M.path : M.umber;
        } else top = M.turf;
        if (top >= 0) {
          if (under) V.fill(top === M.rime ? M.rime : top === M.sand || top === M.shingle ? top : M.loam, b + Math.max(1, tp - 1 - under), b + tp - 1);
          V[b + tp - 1] = top;
        }
      }
      if (tp < seaCell) V.fill(M.water, b + tp, b + seaCell);
    }
    if (lod === 0) caves(X0, Z0, W, H);
    for (const op of LL.kit.ops) LL.raster(op, V, W, H, X0, Z0, s, lod);
    // nothing may sit on the very top or bottom layer
    for (let i = 0, n = W * W; i < n; i++) { V[i * H + H - 1] = 0; V[i * H] = M.night; }
  }

  // winding tunnels where two noise fields cross zero together
  const L4 = 17, LY = 64, lat = new Float32Array(L4 * L4 * LY);
  function caves(X0, Z0, W, H) {
    let any = false;
    for (let i = 0; i < W * W; i += 37) if (info[i * NI + HH] > 84) { any = true; break; }
    if (!any) return;
    const nx = W / 4 + 1;
    let maxH = 0;
    for (let i = 0; i < W * W; i++) maxH = Math.max(maxH, info[i * NI + HH]);
    const ny = Math.min(LY, Math.ceil(Math.min(maxH, 232) / 4) + 1);
    for (let k = 0; k < nx; k++) for (let i = 0; i < nx; i++) for (let j = 1; j < ny; j++) {
      const x = (X0 + i * 4) * 0.0205, y = j * 4 * 0.034, z = (Z0 + k * 4) * 0.0205;
      const a = n3(x, y, z), b = n3(x + 57.3, y + 11.1, z - 33.7);
      lat[j + LY * (i + nx * k)] = a * a + b * b - 0.0075 - 0.011 * ss(70, 34, j * 4);
    }
    for (let k = 0; k < nx - 1; k++) for (let i = 0; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) {
      const o = j + LY * (i + nx * k), dx = LY, dz = LY * nx;
      const c0 = lat[o], c1 = lat[o + dx], c2 = lat[o + dz], c3 = lat[o + dx + dz];
      const d0 = lat[o + 1], d1 = lat[o + dx + 1], d2 = lat[o + dz + 1], d3 = lat[o + dx + dz + 1];
      if (Math.min(c0, c1, c2, c3, d0, d1, d2, d3) > 0) continue;
      for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
        const c = i * 4 + x + W * (k * 4 + z), h = info[c * NI + HH];
        if (h < 84) continue;
        const low = info[c * NI + FQ] < 130 ? 68 : 8, u = (x + 0.5) / 4, w = (z + 0.5) / 4;
        const e = (c0 + (c1 - c0) * u) * (1 - w) + (c2 + (c3 - c2) * u) * w;
        const f = (d0 + (d1 - d0) * u) * (1 - w) + (d2 + (d3 - d2) * u) * w;
        for (let y = 0; y < 4; y++) {
          const Y = j * 4 + y;
          if (Y < low || Y > h - 7) continue;
          if (e + ((f - e) * (y + 0.5)) / 4 < 0) V[H * c + Y] = 0;
        }
      }
    }
    // living floors
    for (let c = 0; c < W * W; c++) {
      const h = Math.min(H - 2, Math.floor(info[c * NI + HH]) - 6), b = H * c;
      for (let y = 9; y < h; y++) {
        if (V[b + y] === 0 && V[b + y - 1] !== 0) {
          const x = c % W, z = (c / W) | 0, n = n3((X0 + x) * 0.07, y * 0.07, (Z0 + z) * 0.07);
          if (n > 0.3) V[b + y - 1] = n > 0.52 ? M.glowmoss : M.moss;
          else if (n < -0.6) V[b + y - 1] = M.tide;
        }
      }
    }
  }

  // ------------------------------------------------------------- light
  function light(W, H) {
    const N = W * W * H, sz = H * W;
    S.fill(0, 0, N);
    B.fill(0, 0, N);
    let head = 0, tail = 0;
    for (let c = 0; c < W * W; c++) {
      const b = H * c;
      let y = H - 1;
      while (y > 0 && V[b + y] === 0) y--;
      tops[c] = y + 1;
      S.fill(15, b + y + 1, b + H);
      let l = 15;
      for (; y > 0; y--) {
        const m = V[b + y];
        if (OPAQUE[m]) {
          if (LEAF[m] && l > 2) l -= 2;
          else break;
        }
        S[b + y] = l;
      }
    }
    for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) {
      const c = x + W * z, b = H * c, t = tops[c];
      for (let y = t - 1; y > 0; y--) {
        const l = S[b + y];
        if (l < 2) break;
        if (l < 15) Q[tail++ & QM] = b + y;
      }
      const nt = Math.max(tops[c - 1], tops[c + 1], tops[c - W], tops[c + W]);
      for (let y = t; y < nt; y++) Q[tail++ & QM] = b + y;
      for (let y = 1; y < t; y++) {
        const e = EMIT[V[b + y]];
        if (e) B[b + y] = e;
      }
    }
    for (let i = 0; i < W; i++) for (const c of [i, i + W * (W - 1), W * i, W * i + W - 1]) S.fill(255, H * c, H * c + H);
    const off = [1, -1, H, -H, sz, -sz];
    while (head !== tail) {
      const i = Q[head++ & QM], l = S[i];
      if (l < 2 || l === 255) continue;
      for (let k = 0; k < 6; k++) {
        const j = i + off[k], m = V[j];
        let n = l - 1;
        if (OPAQUE[m]) { if (!LEAF[m]) continue; n = l - 2; }
        if (S[j] < n) { S[j] = n; Q[tail++ & QM] = j; }
      }
    }
    // lamp light, three colours at once
    head = tail = 0;
    for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) {
      const b = H * (x + W * z), t = tops[x + W * z];
      for (let y = 1; y < t; y++) if (B[b + y]) Q[tail++ & QM] = b + y;
    }
    if (head === tail) return;
    for (let i = 0; i < W; i++) for (const c of [i, i + W * (W - 1), W * i, W * i + W - 1]) B.fill(0xfff, H * c, H * c + H);
    while (head !== tail) {
      const i = Q[head++ & QM], v = B[i];
      let r = v & 15, g = (v >> 4) & 15, b = (v >> 8) & 15;
      r = r > 1 ? r - 1 : 0; g = g > 1 ? g - 1 : 0; b = b > 1 ? b - 1 : 0;
      if (!(r | g | b)) continue;
      for (let k = 0; k < 6; k++) {
        const j = i + off[k];
        if (OPAQUE[V[j]]) continue;
        const o = B[j], R = o & 15, G = (o >> 4) & 15, L = (o >> 8) & 15;
        if (r > R || g > G || b > L) {
          B[j] = (r > R ? r : R) | ((g > G ? g : G) << 4) | ((b > L ? b : L) << 8);
          Q[tail++ & QM] = j;
        }
      }
    }
  }

  // ------------------------------------------------------------- geometry
  const FLIP = [1, 0, 1, 0, 0, 1]; // faces whose corners run the other way round
  const CU = [0, 1, 1, 0], CV = [0, 0, 1, 1];
  const ao = [0, 0, 0, 0], lr = [0, 0, 0, 0];
  const st = { s: 0, w: 0, l: 0, g: 0, lo: 0, hi: 0 };

  function build(j, MG, W, H, s, lod, X0, Z0) {
    const sx = H, sz = H * W, off = [sx, -sx, 1, -1, sz, -sz];
    const ua = [sz, sz, sx, sx, sx, sx], va = [1, 1, sz, sz, 1, 1];
    let os = 0, ow = 0, ol = 0, og = 0, lo = 1e9, hi = 0;
    const ivyA = Math.hypot(X0 + W / 2 - PL.highwick.x, Z0 + W / 2 - PL.highwick.z) < 110;
    const ivyB = Math.hypot(X0 + W / 2 - PL.tarnwick.x, Z0 + W / 2 - PL.tarnwick.z) < 160;
    const nearUG = lod === 0 && Math.abs(X0 + W / 2 - UG.x) < 100 && Math.abs(Z0 + W / 2 - UG.z) < 90;
    const wmax = outW.length - 16, smax = outS.length - 16;
    let run = null;
    const endRun = () => {
      if (!run || ow > wmax) { run = null; return; }
      const a1 = (M.water | (run.sky << 8)) >>> 0;
      for (const c of [0, 3, 2, 1]) {
        const x = run.x0 + CU[c] * (run.x1 - run.x0), z = run.z0 + CV[c] * (run.z1 - run.z0);
        outW[ow++] = (x | (z << 6) | (run.y << 12) | (2 << 21) | (3 << 24) | (c << 26)) >>> 0;
        outW[ow++] = a1;
      }
      run = null;
    };
    // open water with nothing else in it becomes one quad
    let sheet = true;
    const y0 = SEA / s - 1;
    for (let z = MG; z < MG + CS && sheet; z++) for (let x = MG; x < MG + CS; x++) {
      const c = x + W * z;
      if (tops[c] !== y0 + 1 || V[H * c + y0] !== M.water) { sheet = false; break; }
    }
    if (sheet) { run = { x0: 0, x1: CS, z0: 0, z1: CS, y: y0 + 1, sky: 60 }; endRun(); }

    for (let z = MG; z < MG + CS; z++) {
      for (let x = MG; x < MG + CS; x++) {
        const c = x + W * z, b = H * c, X = x - MG, Z = z - MG, top = tops[c], k0 = c * NI;
        const edge = X === 0 || Z === 0 || X === CS - 1 || Z === CS - 1;
        // on a cliff the coarser neighbour may start far lower down, so the hidden
        // skirt has to reach the lowest ground nearby
        let foot = info[k0 + HH];
        if (edge) for (let b2 = -3; b2 <= 3; b2++) for (let a2 = -3; a2 <= 3; a2++) {
          const q = info[(x + a2 + W * (z + b2)) * NI + HH];
          if (q < foot) foot = q;
        }
        const skirt = Math.max(1, Math.round(foot / s) - 3), sh = shade[c];
        const wx = X0 + (x + 0.5) * s, wz = Z0 + (z + 0.5) * s, ground = info[k0 + HH] + 12;
        for (let y = 1; y < top; y++) {
          const i = b + y, m = V[i];
          if (m === 0 || HIDDEN[m]) continue;
          if (m === M.water) {
            if (!sheet && V[i + 1] !== M.water && !OPAQUE[V[i + 1]]) {
              const sky = Math.min(60, S[i + 1] * 4);
              if (run && run.y === y + 1 && run.z0 === Z && run.x1 === X && run.sky === sky) run.x1 = X + 1;
              else { endRun(); run = { x0: X, x1: X + 1, z0: Z, z1: Z + 1, y: y + 1, sky }; }
              if (y > hi) hi = y;
            }
            continue;
          }
          if (PROP[m]) {
            if (lod === 0) {
              D.light = pack(i);
              LL.smallThing(m, X, y, Z, OPAQUE[V[i + 1]], rng((wx * 73856093) ^ (y * 19349663) ^ (wz * 83492791)));
              if (y < lo) lo = y;
              if (y + 1 > hi) hi = y + 1;
            }
            continue;
          }
          const leaf = LEAF[m];
          let mask = 0;
          for (let f = 0; f < 6; f++) {
            const o = off[f], n = V[i + o];
            if (OPAQUE[n]) {
              if (!edge || y < skirt || f === 2 || f === 3) continue;
              if (!((f === 0 && X === CS - 1) || (f === 1 && X === 0) || (f === 4 && Z === CS - 1) || (f === 5 && Z === 0))) continue;
              if (os > smax) continue;
              // hidden skirt that closes gaps between levels of detail
              for (let q = 0; q < 4; q++) {
                const cc = FLIP[f] ? (4 - q) & 3 : q, cu = CU[cc], cv = CV[cc];
                const px = f < 2 ? X + (f === 0 ? 1 : 0) : X + cu, pz = f < 2 ? Z + cu : Z + (f === 4 ? 1 : 0);
                outS[os++] = (px | (pz << 6) | ((y + cv) << 12) | (f << 21) | (2 << 24) | (cc << 26)) >>> 0;
                outS[os++] = (m | (40 << 8)) >>> 0;
              }
              continue;
            }
            mask |= 1 << f;
            if (os > smax) continue;
            const F = i + o, U = ua[f], T = va[f];
            const oU0 = OPAQUE[V[F - U]], oU1 = OPAQUE[V[F + U]], oV0 = OPAQUE[V[F - T]], oV1 = OPAQUE[V[F + T]];
            let e = 0;
            if (!leaf) {
              if (!oU0 && !OPAQUE[V[i - U]]) e |= 1;
              if (!oU1 && !OPAQUE[V[i + U]]) e |= 2;
              if (!oV0 && !OPAQUE[V[i - T]]) e |= 4;
              if (!oV1 && !OPAQUE[V[i + T]]) e |= 8;
            }
            const sF = S[F], bF = B[F];
            for (let q = 0; q < 4; q++) {
              const hu = CU[q], hv = CV[q], a = hu ? oU1 : oU0, d = hv ? oV1 : oV0;
              const Fu = hu ? F + U : F - U, Fv = hv ? F + T : F - T, Fd = Fu + (hv ? T : -T);
              const dd = OPAQUE[V[Fd]];
              ao[q] = a && d ? 0 : 3 - a - d - dd;
              let sky = sF, r = bF & 15, g = (bF >> 4) & 15, l = (bF >> 8) & 15, cnt = 1;
              if (!a) { sky += S[Fu]; const v = B[Fu]; r += v & 15; g += (v >> 4) & 15; l += (v >> 8) & 15; cnt++; }
              if (!d) { sky += S[Fv]; const v = B[Fv]; r += v & 15; g += (v >> 4) & 15; l += (v >> 8) & 15; cnt++; }
              if (!dd && !(a && d)) { sky += S[Fd]; const v = B[Fd]; r += v & 15; g += (v >> 4) & 15; l += (v >> 8) & 15; cnt++; }
              let sk = (sky / cnt) * 4.2;
              if (y * s < ground) sk *= sh;
              const K = 31 / 15 / cnt;
              lr[q] = (m | (Math.min(63, sk) << 8) | (Math.min(31, r * K) << 14) | (Math.min(31, g * K) << 19) | (Math.min(31, l * K) << 24)) >>> 0;
            }
            const st0 = ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0;
            for (let q = 0; q < 4; q++) {
              const p = (q + st0) & 3, cc = FLIP[f] ? (4 - p) & 3 : p, cu = CU[cc], cv = CV[cc];
              let px, py, pz;
              if (f < 2) { px = X + (f === 0 ? 1 : 0); pz = Z + cu; py = y + cv; }
              else if (f < 4) { py = y + (f === 2 ? 1 : 0); px = X + cu; pz = Z + cv; }
              else { pz = Z + (f === 4 ? 1 : 0); px = X + cu; py = y + cv; }
              outS[os++] = (px | (pz << 6) | (py << 12) | (f << 21) | (ao[cc] << 24) | (cc << 26) | (e << 28)) >>> 0;
              outS[os++] = lr[cc];
            }
            if (lod === 0) {
              if (f === 2) above(m, i, X, y, Z, wx, wz, k0);
              else if (f === 3) { if (nearUG) below(i, X, y, Z, wx, wz); }
              else if ((ivyA || ivyB) && !leaf && ol < outL.length - 2 && (m === M.ashlar || m === M.cobble || m === M.fell || m === M.plaster)) {
                const N = n3(wx * 0.1 + f, y * 0.085, wz * 0.1);
                if (N > (ivyA ? 0.18 : m === M.cobble ? 0.3 : 0.5) && rnd(wx + f * 31, y, wz) < 0.6 && V[F] === 0) {
                  const nx = f === 0 ? 1 : f === 1 ? -1 : 0, nz = f === 4 ? 1 : f === 5 ? -1 : 0;
                  const ex = X + nx, ez = Z + nz;
                  if (ex >= 0 && ez >= 0 && ex < CS && ez < CS) {
                    outL[ol++] = (ex | (ez << 5) | (y << 10) | (5 << 19) | ((1 << f) << 23)) >>> 0;
                    outL[ol++] = inst(F, wx, y, wz);
                  }
                }
              }
            }
          }
          if (mask) {
            if (y < lo) lo = y;
            if (y > hi) hi = y;
            if (leaf && lod < 2 && ol < outL.length - 2) {
              outL[ol++] = (X | (Z << 5) | (y << 10) | (leafKind(m) << 19) | (mask << 23)) >>> 0;
              outL[ol++] = inst(mask & 4 ? i + 1 : mask & 1 ? i + sx : mask & 2 ? i - sx : mask & 16 ? i + sz : mask & 32 ? i - sz : i - 1, wx, y, wz);
            }
          }
        }
      }
      endRun();
    }

    function pack(i) {
      const v = B[i];
      return ((S[i] > 15 ? 15 : S[i]) * 17 | ((v & 15) * 17 << 8) | (((v >> 4) & 15) * 17 << 16) | (((v >> 8) & 15) * 17 << 24)) >>> 0;
    }
    function inst(i, x, y, z) {
      const v = B[i];
      return ((S[i] > 15 ? 15 : S[i]) | ((v & 15) << 4) | (((v >> 4) & 15) << 8) | (((v >> 8) & 15) << 12) | ((rnd(x, y, z) * 65535) << 16)) >>> 0;
    }
    // things growing on top of a block
    function above(m, i, X, y, Z, wx, wz, k) {
      const a = V[i + 1], r1 = rnd(wx, wz, 71);
      if (a === M.water) {
        const deep = SEA - y - 1;
        if (deep < 3 || deep > 26 || m === M.slate) return;
        const n = n2(wx * 0.055 + 9, wz * 0.055);
        if (r1 < (n > 0.02 ? 0.16 : 0.012)) {
          D.light = pack(i + 1);
          plants.kelp(X + 0.5, y + 1, Z + 0.5, rng(r1 * 4e9), Math.min(deep - 1.2, 3 + 9 * rnd(wx, wz, 72)));
        }
        if (deep < 9 && info[k + FQ] > 60 && r1 > 0.95 && n2(wx * 0.08, wz * 0.08 + 7) > 0.1) {
          D.light = pack(i + deep + 1);
          plants.lily(X + 0.5, SEA - 0.1, Z + 0.5, rng(r1 * 4e9));
        }
        return;
      }
      if (a !== 0) return;
      const sky = S[i + 1];
      if (m === M.turf || m === M.moss || m === M.bed) {
        const forest = info[k + FOREST], blush = info[k + BLUSH], moor = info[k + MOOR], amber = info[k + AMBER];
        const r2 = rnd(wx, wz, 73);
        D.light = pack(i + 1);
        if (m === M.bed) {
          if (r2 < 0.82) LL.flower(r1 < 0.6 ? "meadow" : "blush", X + 0.5, y + 1, Z + 0.5, rng(r1 * 4e9), n2(wx * 0.17, wz * 0.17) * 0.5 + 0.5 + r2 * 0.2);
          return;
        }
        if (sky < 5) {
          if (sky < 4 && r1 < 0.05) plants.cap(X + 0.5, y + 1, Z + 0.5, rng(r2 * 4e9), true);
          else if (r1 < 0.11) plants.fern(X + 0.5, y + 1, Z + 0.5, rng(r2 * 4e9), [0.3, 0.52, 0.34]);
          return;
        }
        if (og < outG.length - 2 && r1 < (m === M.moss ? 0.45 : 0.96 - 0.3 * forest)) {
          const tall = ss(-0.1, 0.55, n2(wx * 0.028 + 7, wz * 0.028) + 0.45 * moor + 0.3 * amber - 0.35 * blush - 0.2 * forest);
          const h = m === M.moss ? 1 : 2 + 4 * r2 + 9 * tall * (0.45 + 0.55 * rnd(wx, wz, 74));
          outG[og++] = (X | (Z << 5) | (y << 10) | (Math.min(15, h) << 19)) >>> 0;
          outG[og++] = inst(i + 1, wx, y, wz);
        }
        let p = 0.006 + 0.1 * ss(0.12, 0.5, n2(wx * 0.045 + 11, wz * 0.045)) * (1 - 0.8 * forest);
        if (blush > 0.4) p = 0.13;
        if (r2 < p) {
          const set = blush > 0.4 ? "blush" : info[k + HH] > 150 ? "high" : amber > 0.5 ? "amber" : "meadow";
          LL.flower(set, X + 0.5, y + 1, Z + 0.5, rng(r1 * 4e9), n2(wx * 0.05, wz * 0.05) * 0.8 + 0.5 + r1 * 0.25);
        } else if (r2 > 0.985 - 0.075 * forest - 0.02 * moor) plants.fern(X + 0.5, y + 1, Z + 0.5, rng(r1 * 4e9), amber > 0.55 && r1 < 0.5 ? [0.72, 0.5, 0.2] : null);
        else if (forest > 0.5 && r2 > 0.86 && r2 < 0.866) plants.cap(X + 0.5, y + 1, Z + 0.5, rng(r1 * 4e9), false);
      }
      if (y < 67 && y > 63 && (m === M.sand || m === M.turf || m === M.loam) && r1 > 0.86) {
        const w = V[i - 2 + 1 + 2 * H - 1] === M.water || V[i - 1 - 2 * H] === M.water || V[i - 1 + 2 * H * W] === M.water || V[i - 1 - 2 * H * W] === M.water;
        if (w && n2(wx * 0.05 + 30, wz * 0.05) > -0.05) { D.light = pack(i + 1); plants.reed(X + 0.5, y + 1, Z + 0.5, rng(r1 * 4e9)); }
      }
    }
    // things hanging under a block in the cavern
    function below(i, X, y, Z, wx, wz) {
      if (y < 58 || V[i - 1] !== 0 || LL.caveAt(wx, y, wz) > 1.5) return;
      const n = n2(wx * 0.09 + 4, wz * 0.09), r = rnd(wx, y, wz);
      if (r > 0.03 + 0.2 * ss(0.0, 0.55, n)) return;
      let len = 0;
      while (len < 26 && V[i - 1 - len] === 0) len++;
      const L = Math.min(len - 4, 3 + 17 * rnd(wx, wz, 88));
      if (L < 2) return;
      D.light = pack(i - 1);
      plants.vine(X + 0.5, y, Z + 0.5, rng(r * 4e9), L, r < 0.09 ? 0.2 : 0.03, r > 0.13 ? [0.3, 0.52, 0.3] : null);
    }
    st.s = os; st.w = ow; st.l = ol; st.g = og;
    st.lo = lo > 1e8 ? 0 : lo * s;
    st.hi = (hi + 1) * s;
    st.pack = pack;
  }
  // Puts the quads in order of the side they face, so whole sides that point away can be skipped.
  // at[f]..at[f + 1] are the quads of side f
  function bySide(n) {
    const at = new Uint32Array(7), out = new Uint32Array(n), next = new Uint32Array(6);
    for (let i = 0; i < n; i += 8) at[((outS[i] >>> 21) & 7) + 1]++;
    for (let f = 0; f < 6; f++) { at[f + 1] += at[f]; next[f] = at[f] * 8; }
    for (let i = 0; i < n; i += 8) { const f = (outS[i] >>> 21) & 7, o = next[f]; for (let k = 0; k < 8; k++) out[o + k] = outS[i + k]; next[f] = o + 8; }
    return { out, at };
  }
  // which leaf picture and colour: index into the leaf table in the shaders
  const LK = new Uint8Array(256);
  [[M.needle, 0], [M.broad, 1], [M.blush, 2], [M.pale, 3], [M.goldleaf, 4], [M.hangleaf, 5], [M.willow, 6], [M.rowan, 7]].forEach(([a, b]) => { LK[a] = b; });
  const leafKind = (m) => LK[m];

  // ------------------------------------------------------------- props by chunk
  const propMap = new Map();
  for (const p of LL.kit.props) {
    const q = LL.propPos(p), key = Math.floor(q[0] / CS) + "," + Math.floor(q[2] / CS);
    if (!propMap.has(key)) propMap.set(key, []);
    propMap.get(key).push(p);
  }

  const cache = new Map();
  const CACHE = 6;

  // j: { cx, cz, lod, edits: Int32Array of x,y,z,block, cut: [tree keys], grown: [trees] }
  LL.chunkJob = function (j) {
    const lod = j.lod, s = 1 << lod, MG = lod ? 3 : MARG, W = CS + 2 * MG, H = CH >> lod;
    const size = CS * s, X = j.cx * size, Z = j.cz * size, X0 = X - MG * s, Z0 = Z - MG * s;
    const key = lod ? "" : j.cx + "," + j.cz;
    const old = lod ? null : cache.get(key);
    if (old) {
      V.set(old.V);
      info.set(old.info);
      cache.delete(key);
      cache.set(key, old);
    } else {
      generate(X0, Z0, W, H, s, lod);
      if (!lod) {
        cache.set(key, { V: V.slice(0, W * W * H), info: info.slice(0, W * W * NI) });
        if (cache.size > CACHE) cache.delete(cache.keys().next().value);
      }
    }

    // trees: a list for drawing, trunks you can bump into, and shade beneath them
    const cut = j.cut && j.cut.length ? new Set(j.cut) : null;
    const pad = lod === 0 ? 11 : lod === 1 ? 6 : 0, trees = [];
    const wide = W * W;
    if (lod < 2) shade.fill(0, 0, wide);
    else for (let c = 0; c < wide; c++) shade[c] = 1 - 0.42 * info[c * NI];
    const take = (x, y, z, kind, sc, turn, tint) => {
      const t = TREES[kind];
      if (lod === 0 && t.trunk) {
        const w = t.trunk * sc > 1.25 ? 1 : 0, gx = Math.floor(x) - X0, gz = Math.floor(z) - Z0;
        for (let c = gz - w; c <= gz + w; c++) for (let a = gx - w; a <= gx + w; a++) {
          if (a < 0 || c < 0 || a >= W || c >= W) continue;
          const i = H * (a + W * c);
          for (let q = y; q < Math.min(H - 2, y + Math.round(t.h * sc * 0.42)); q++) if (V[i + q] === 0) V[i + q] = M.ghost;
        }
      }
      if (lod < 2) {
        const R = (t.r * sc * 0.95) / s, cx = (x - X0) / s, cz = (z - Z0) / s, k = t.trunk ? 0.6 : 0.42;
        for (let c = Math.max(0, Math.floor(cz - R)); c < Math.min(W, cz + R); c++) for (let a = Math.max(0, Math.floor(cx - R)); a < Math.min(W, cx + R); a++) {
          const d = ((a + 0.5 - cx) ** 2 + (c + 0.5 - cz) ** 2) / (R * R);
          if (d < 1) shade[a + W * c] += k * (1 - d);
        }
      }
      if (x >= X && x < X + size && z >= Z && z < Z + size) trees.push(x - X, y, z - Z, sc, turn, kind, tint, 0);
    };
    if (lod < 5) {
      LL.eachTree(X - pad * s, Z - pad * s, X + size + pad * s, Z + size + pad * s, lod, cut, take);
      for (const t of LL.kit.trees) {
        if (t.x < X - pad * s || t.z < Z - pad * s || t.x >= X + size + pad * s || t.z >= Z + size + pad * s) continue;
        if (!(cut && cut.has(t.key))) take(t.x, t.y, t.z, t.kind, t.s, t.turn, t.tint);
      }
      if (j.grown) for (const t of j.grown) if (t.x >= X - pad * s && t.z >= Z - pad * s && t.x < X + size + pad * s && t.z < Z + size + pad * s) take(t.x, t.y, t.z, t.kind, t.s, t.turn, t.tint);
    }
    if (lod < 2) for (let c = 0; c < wide; c++) shade[c] = 1 / (1 + 0.95 * shade[c]);

    const E = j.edits;
    if (E && E.length) {
      if (!lod) {
        for (let i = 0; i < E.length; i += 4) {
          const x = E[i] - X0, z = E[i + 2] - Z0;
          if (x >= 0 && z >= 0 && x < W && z < W) V[E[i + 1] + H * (x + W * z)] = E[i + 3];
        }
      } else {
        const votes = new Map();
        for (let i = 0; i < E.length; i += 4) {
          const x = Math.floor((E[i] - X0) / s), z = Math.floor((E[i + 2] - Z0) / s), y = E[i + 1] >> lod;
          if (x < 0 || z < 0 || x >= W || z >= W) continue;
          const q = y + H * (x + W * z);
          let v = votes.get(q);
          if (!v) votes.set(q, (v = [0, 0, 0]));
          if (OPAQUE[E[i + 3]]) { v[0]++; v[2] = E[i + 3]; } else v[1]++;
        }
        const need = (s * s * s) / 4;
        for (const [q, v] of votes) {
          if (v[0] >= need) V[q] = v[2];
          else if (v[1] >= need * 2) V[q] = 0;
        }
      }
    }

    light(W, H);
    D.reset();
    D.fine = j.plain ? 0 : 1;
    build(j, MG, W, H, s, lod, X0, Z0);
    const at = (x, y, z) => {
      const a = Math.max(1, Math.min(W - 2, Math.floor((x - X0) / s))), c = Math.max(1, Math.min(W - 2, Math.floor((z - Z0) / s)));
      let b = Math.max(1, Math.min(H - 2, Math.floor(y / s))) + H * (a + W * c);
      for (let k = 0; k < 3 && OPAQUE[V[b]]; k++) b++;
      return b;
    };
    const plants = D.n; // everything after this many corners is lanterns, ropes and the like
    if (lod === 0) {
      const list = propMap.get(key);
      if (list) for (const p of list) {
        const q = LL.propPos(p);
        D.light = st.pack(at(q[0], q[1], q[2]));
        LL.drawProp(p, X, Z);
        if (q[1] - 2 < st.lo) st.lo = q[1] - 2;
      }
    }
    let treeTop = 0;
    for (let i = 0; i < trees.length; i += 8) {
      const p = at(trees[i] + X, trees[i + 1] + 5, trees[i + 2] + Z), v = B[p];
      trees[i + 7] = v === 0xfff ? 0 : v;
      treeTop = Math.max(treeTop, trees[i + 1] + TREES[trees[i + 5]].h * trees[i + 3]);
    }

    let vox = null;
    if (!lod) {
      vox = new Uint8Array(CS * CS * CH);
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const b = H * (x + MG + W * (z + MG));
        vox.set(V.subarray(b, b + CH), CH * (x + CS * z));
      }
    }
    const sides = bySide(st.s);
    return {
      cx: j.cx, cz: j.cz, lod, vox, plants,
      solid: sides.out, sides: sides.at, water: outW.slice(0, st.w), leaf: outL.slice(0, st.l), grass: outG.slice(0, st.g),
      detail: D.n ? D.slice() : null, detailVerts: D.n, trees: new Float32Array(trees),
      lo: st.lo, hi: Math.max(st.hi, D.top + 1), treeTop,
    };
  };

  // A coarse picture of the land for the mist, far shadows, ground colours and map.
  // Rows z0..z1 of an n by n grid whose corner is (x0, z0w) and cell is "step".
  LL.mapJob = function (j) {
    const { n, r0, r1, x0, z0, step } = j;
    const a = new Float32Array(n * (r1 - r0) * 4), b = new Uint8Array(n * (r1 - r0) * 4);
    let k = 0;
    for (let z = r0; z < r1; z++) for (let x = 0; x < n; x++) {
      const T = terrain(x0 + (x + 0.5) * step, z0 + (z + 0.5) * step);
      a[k] = T.h + 15 * T.forest;
      a[k + 1] = T.mist;
      a[k + 2] = T.forest;
      a[k + 3] = T.h;
      b[k] = T.amber * 255;
      b[k + 1] = T.blush * 255;
      b[k + 2] = Math.max(T.dry, 0.55 * T.bare) * 255;
      b[k + 3] = T.cool * 255;
      k += 4;
    }
    return { r0, r1, a, b };
  };
}
