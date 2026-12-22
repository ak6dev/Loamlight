// The hand-designed places, built from the shapes in kit.js.
function LL_PLACES(LL) {
  "use strict";
  const { M, KIND: K, PL, PATHS, n2, n3, ss, rng, lerp, clamp, terrain } = LL;
  const kit = (LL.kit = new LL.Kit());
  const AIR = 0;
  const TAU = Math.PI * 2;
  const gy = (x, z) => Math.round(terrain(x, z).h);
  const CORAL = [1, 0.46, 0.32], GOLD = [1, 0.74, 0.34], WARM = [1, 0.62, 0.28], TEAL = [0.35, 0.95, 0.85];

  // ---------------------------------------------------------------- pieces
  // flared roof with a concave sweep; the ridge runs along local z
  function roof(k, hx, z0, z1, y, H, mat, ov, gable) {
    for (let i = 0; i < H; i++) {
      const t = i / H, w = Math.max(1, Math.round((hx + ov) * (0.52 * Math.pow(1 - t, 2.2) + 0.48 * (1 - t))));
      k.box(-w, y + i, z0 - ov, w, y + i + 1, z1 + ov, mat);
      const q = w - 2;
      if (q >= 1) {
        k.box(-q, y + i, z0 - ov, q, y + i + 1, z1 + ov, AIR);
        k.box(-q, y + i, z0, q, y + i + 1, z0 + 1, gable);
        k.box(-q, y + i, z1 - 1, q, y + i + 1, z1, gable);
      }
    }
    // the ridge curls up at both ends
    k.box(-1, y + H, z0 - ov, 1, y + H + 1, z1 + ov, M.beam);
    k.box(-1, y + H + 1, z0 - ov - 1, 1, y + H + 2, z0 - ov + 2, M.beam);
    k.box(-1, y + H + 1, z1 + ov - 2, 1, y + H + 2, z1 + ov + 1, M.beam);
  }
  // Opens a floor where a spiral stair comes up through it. The stair climbs "pitch"
  // blocks a turn with treads "tread" thick; the floor stays shut once there is
  // more than "head" of room above the step below.
  function stairwell(k, r0, r1, y0, y1, pitch, tread, m, head) {
    k.fn(-r1, y0, -r1, r1, y1, r1, (x, y, z) => {
      const d = Math.hypot(x, z);
      if (d < r0 || d > r1) return -1;
      const s = ((Math.atan2(z, x) / TAU + 0.5) * pitch + pitch * 100 - y) % pitch;
      return s < tread ? m : pitch - s < head ? AIR : -1;
    });
  }
  function flowerBox(k, x, y, z, w) {
    k.pbox(x - w / 2, y, z, x + w / 2, y + 0.55, z + 0.8, [0.42, 0.28, 0.19]);
    const c = [[0.95, 0.42, 0.36], [1, 0.8, 0.42], [0.98, 0.9, 0.86], [0.62, 0.5, 0.9]];
    for (let i = 0; i < w * 3; i++) {
      const px = x - w / 2 + 0.2 + (i / (w * 3)) * (w - 0.3), h = 0.25 + ((i * 7) % 5) * 0.09;
      k.pbox(px, y + 0.5, z + 0.15 + ((i * 3) % 4) * 0.12, px + 0.26, y + 0.55 + h, z + 0.42 + ((i * 3) % 4) * 0.12,
        i % 3 ? c[(i * 5 + Math.round(x)) & 3] : [0.36, 0.55, 0.26], 0, 0.2);
    }
  }
  function house(k, o) {
    const hw = o.w / 2, hd = o.d / 2, fl = o.fl, FH = 8;
    k.box(-hw, -14, -hd, hw, 0, hd, M.cobble);
    k.box(-hw + 1, -1, -hd + 1, hw - 1, 0, hd - 1, M.honey);
    for (let f = 0; f < fl; f++) {
      const y = f * FH, out = f ? 1 : 0, zf = hd + out;
      k.box(-hw, y, -hd, hw, y + FH, zf, f ? o.wall : o.base);
      k.box(-hw + 1, y, -hd + 1, hw - 1, y + FH - 1, zf - 1, AIR);
      k.box(-hw, y + FH - 1, -hd, hw, y + FH, zf, M.honey);
      for (const x of [-hw, hw - 1]) for (const z of [-hd, zf - 1]) k.box(x, y, z, x + 1, y + FH, z + 1, M.beam);
      k.box(-hw, y + FH - 1, zf - 1, hw, y + FH, zf, M.beam);
      k.box(-hw, y + FH - 1, -hd, hw, y + FH, -hd + 1, M.beam);
      const wx = Math.round(hw * 0.56);
      for (const s of [-1, 1]) {
        k.box(s * wx - 1, y + 2, zf - 1, s * wx + 1, y + 6, zf, M.window);
        k.box(s * wx - 2, y + 2, zf - 1, s * wx - 1, y + 6, zf, o.trim);
        k.box(s * wx + 1, y + 2, zf - 1, s * wx + 2, y + 6, zf, o.trim);
        if ((f + s + o.seed) % 2) flowerBox(k, s * wx, y + 1.4, zf, 3);
        const xs = s < 0 ? -hw : hw - 1;
        k.box(xs, y + 2, -1, xs + 1, y + 5, 1, M.window);
      }
      k.box(-1, y + 2, -hd, 1, y + 5, -hd + 1, M.window);
      k.lamp(0, y + FH - 1.4, 0, 0.6, WARM, 0);
    }
    // door, step and a rug inside
    k.box(-1, 0, hd - 1, 1, 6, hd, AIR);
    k.box(-2, 0, hd - 1, -1, 6, hd, M.beam);
    k.box(1, 0, hd - 1, 2, 6, hd, M.beam);
    k.box(-2, 6, hd - 1, 2, 7, hd, M.beam);
    k.box(-2, -1, hd, 2, 0, hd + 2, M.ashlar);
    k.pbox(-0.96, 0, hd - 2.7, -0.76, 5.7, hd - 0.9, [0.55, 0.28, 0.2]);
    k.box(-2, -1, -2, 2, 0, 2, o.rug);
    k.pbox(hw - 3.4, 1.5, -hd + 1.3, hw - 1.2, 1.8, -hd + 3.6, [0.62, 0.44, 0.28]);
    k.pbox(hw - 3.2, 0, -hd + 1.5, hw - 2.9, 1.5, -hd + 1.8, [0.4, 0.28, 0.2]);
    k.pbox(hw - 1.6, 0, -hd + 3.0, hw - 1.3, 1.5, -hd + 3.3, [0.4, 0.28, 0.2]);
    if (fl > 1) {
      // ladder hole
      k.box(-hw + 1, FH - 1, -hd + 1, -hw + 3, FH, -hd + 4, AIR);
      for (let i = 0; i < 8; i++) k.box(-hw + 1, i, -hd + 1, -hw + 3, i + 1, -hd + 4 - Math.min(2, i >> 1), i % 1 ? AIR : i < 7 ? M.honey : AIR);
      k.box(-hw + 1, 4, -hd + 1, -hw + 3, FH + 3, -hd + 2, AIR);
    }
    const top = fl * FH, H = Math.round(hw * 1.15) + 6, zf = hd + (fl > 1 ? 1 : 0);
    roof(k, hw, -hd, zf, top, H, o.roof, 3, o.wall);
    k.box(-1, top + 2, zf - 1, 1, top + 6, zf, M.window);
    k.beamp(0, top + 7, zf - 0.5, 0, top + 7, zf + 2.4, 0.3, [0.24, 0.17, 0.13]);
    k.lamp(0, top + 6.4, zf + 2.2, 0.85, o.light, 1);
    if (o.balcony && fl > 1) {
      k.box(-hw + 1, FH - 1, hd + 1, hw - 1, FH, hd + 4, M.honey);
      k.box(-hw + 1, 0, hd + 3, -hw + 2, FH - 1, hd + 4, M.beam);
      k.box(hw - 2, 0, hd + 3, hw - 1, FH - 1, hd + 4, M.beam);
      k.rail(-hw + 1.4, hd + 3.6, hw - 1.4, hd + 3.6, FH, 3);
      k.box(-1, FH, zf - 1, 1, FH + 6, zf, AIR);
    }
    const cx = hw - 3;
    k.box(cx, top - 1, -hd + 2, cx + 2, top + H + 1, -hd + 4, M.brick);
    k.box(cx - 1, top + H + 1, -hd + 1, cx + 3, top + H + 2, -hd + 5, M.basalt);
    k.chimneySmoke(cx + 1, top + H + 3, -hd + 3);
  }
  // walkway between two points
  function deck(ax, az, bx, bz, hw, y, mat, rise, rails) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const top = (t) => y + (rise || 0) * Math.sin((Math.PI * clamp(t, 0, L)) / L);
    kit.fn(Math.min(ax, bx) - hw - 1, y - 16, Math.min(az, bz) - hw - 1, Math.max(ax, bx) + hw + 1,
      y + (rise || 0) + 7, Math.max(az, bz) + hw + 1, (x, Y, z, cur) => {
        const px = x - ax, pz = z - az, t = px * ux + pz * uz, s = px * uz - pz * ux;
        if (t < -0.5 || t > L + 0.5 || Math.abs(s) > hw) return -1;
        const h = Math.round(top(t));
        if (Y < h && Y > h - 1) return mat;
        if (Y >= h && Y < h + 6) return cur === M.water ? -1 : AIR;
        if (Y < h && (cur === AIR || cur === M.water) && Math.abs(s) > hw - 1.1 && ((t + 60) % 7) < 1 && !rise) return M.beam;
        return -1;
      });
    if (rails) {
      const n = Math.max(2, Math.round(L / 3.4)), wood = [0.34, 0.25, 0.18];
      for (const s of [-1, 1]) {
        let p = null;
        for (let i = 0; i <= n; i++) {
          const t = (i / n) * L, x = ax + ux * t + uz * s * (hw - 0.3), z = az + uz * t - ux * s * (hw - 0.3), h = Math.round(top(t));
          kit.beamp(x, h - 0.5, z, x, h + 2.2, z, 0.34, wood);
          if (p) kit.beamp(p[0], p[1], p[2], x, h + 2, z, 0.14, [0.6, 0.48, 0.32]);
          p = [x, h + 2, z];
        }
      }
    }
  }
  function boat(x, y, z, turn, c) {
    kit.at(x, y, z, turn, (k) => {
      const dark = c.map((v) => v * 0.7);
      k.pbox(-1.1, -0.35, -2.6, 1.1, -0.15, 2.6, dark, 0, 2);
      for (const s of [-1, 1]) {
        k.pbox(s * 1.25 - 0.13, -0.35, -2.4, s * 1.25 + 0.13, 0.7, 2.4, c, 0, 2);
        k.pbox(s * 0.8 - 0.13, -0.2, 2.3, s * 0.8 + 0.13, 0.95, 3.3, c, 0, 2);
        k.pbox(s * 0.8 - 0.13, -0.2, -3.3, s * 0.8 + 0.13, 0.95, -2.3, c, 0, 2);
      }
      k.pbox(-0.8, -0.1, 3.2, 0.8, 1.15, 3.45, c, 0, 2);
      k.pbox(-0.8, -0.1, -3.45, 0.8, 1.15, -3.2, c, 0, 2);
      k.pbox(-1.2, 0.25, -0.5, 1.2, 0.4, 0.3, [0.66, 0.5, 0.33], 0, 2);
      k.pbox(-1.2, 0.25, 1.4, 1.2, 0.4, 2.1, [0.66, 0.5, 0.33], 0, 2);
      k.ghost(-1, -1, -3, 1, 0, 3);
    });
  }
  function ropeBridge(ax, ay, az, bx, by, bz, sag) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.62), ux = (bx - ax) / L, uz = (bz - az) / L, hw = 1.6;
    let old = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t) - 4 * t * (1 - t) * sag;
      kit.beamp(x + uz * hw, y - 0.16, z - ux * hw, x - uz * hw, y - 0.16, z + ux * hw, 0.3,
        i % 3 ? [0.55, 0.42, 0.29] : [0.47, 0.35, 0.24], 0, 0.12);
      kit.ghost(Math.floor(x) - 1, Math.round(y) - 1, Math.floor(z) - 1, Math.floor(x) + 2, Math.round(y), Math.floor(z) + 2);
      if (i % 5 === 0) {
        const now = [];
        for (const s of [-1, 1]) {
          const X = x + uz * hw * s, Z = z - ux * hw * s;
          now.push([X, y + 2.2, Z]);
          kit.beamp(X, y - 0.2, Z, X, y + 2.2, Z, 0.09, [0.6, 0.48, 0.32], 0, 0.12);
        }
        if (old) for (const j of [0, 1]) kit.beamp(old[j][0], old[j][1], old[j][2], now[j][0], now[j][1], now[j][2], 0.13, [0.6, 0.48, 0.32], 0, 0.12);
        old = now;
      }
    }
  }
  function pennants(ax, ay, az, bx, by, bz, sag, n) {
    kit.rope(ax, ay, az, bx, by, bz, sag, 0);
    const cs = [[0.85, 0.36, 0.3], [0.93, 0.7, 0.3], [0.94, 0.89, 0.78], [0.25, 0.55, 0.54], [0.33, 0.37, 0.6]];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, d = 4 * t * (1 - t) * sag;
      const x = lerp(ax, bx, t), y = lerp(ay, by, t) - d, z = lerp(az, bz, t);
      kit.pbox(x - 0.34, y - 1.0, z - 0.05, x + 0.34, y - 0.05, z + 0.05, cs[i % 5], 0, 0.7);
    }
  }
  function cairn(x, z, h, r) {
    const y = gy(x, z);
    for (let i = 0; i < h; i++) {
      const w = r * (1 - (i / h) * 0.72);
      kit.ell(x + n2(i * 3.1, x) * 0.6, y + i + 0.4, z + n2(i * 2.7, z) * 0.6, w, 0.75, w * 0.9, i & 1 ? M.fell : M.chalk);
    }
    return y + h;
  }

  // ---------------------------------------------------------------- the Perch
  function perch() {
    const C = PL.perch;
    kit.at(C.x, 128, C.z, 0, (k) => {
      // sail shelter on four poles, open towards the valley
      const P = [[-13, -9, 6.4], [-13, 1, 7.6], [-4, -10, 4.6], [-4, 0, 5.6]];
      for (const p of P) k.beamp(p[0], -1, p[1], p[0], p[2] + 0.6, p[1], 0.42, [0.36, 0.26, 0.19]);
      k.fn(-15, 3, -12, -2, 10, 3, (x, y, z) => {
        const u = clamp((x + 13) / 9, -0.15, 1.15), v = clamp((z + 9.5) / 10, -0.15, 1.15);
        const h = lerp(lerp(6.4, 7.6, v), lerp(4.6, 5.6, v), u) - 5.2 * u * (1 - u) * v * (1 - v);
        return Math.abs(y - h) < 0.62 && x > -14.4 && x < -2.6 && z > -11 && z < 1.6 ? (Math.floor(z + 40) % 4 ? M.canvas : M.coralcloth) : -1;
      });
      k.pbox(-11.5, 0, -7, -9.4, 0.5, -2, [0.85, 0.42, 0.34]);
      k.pbox(-11.5, 0.5, -7, -9.4, 0.85, -5.6, [0.95, 0.9, 0.8]);
      k.box(-7, 0, -9, -5, 2, -7, M.honey);
      k.box(-5, 0, -8, -4, 1, -7, M.pitch);
      // fire ring
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        k.pbox(1 + Math.cos(a) * 1.9 - 0.45, 0, -5 + Math.sin(a) * 1.9 - 0.45, 1 + Math.cos(a) * 1.9 + 0.45, 0.7, -5 + Math.sin(a) * 1.9 + 0.45, [0.47, 0.46, 0.47]);
      }
      k.beamp(0, 0.1, -5.9, 2, 0.6, -4.2, 0.45, [0.25, 0.16, 0.12]);
      k.beamp(2, 0.1, -5.9, 0.1, 0.7, -4.1, 0.45, [0.25, 0.16, 0.12]);
      k.box(1, 0, -5, 2, 1, -4, M.airember, { only: 1, far: 1 });
      k.lamps.push([C.x + 1, 129, C.z - 5, 1.7, 1, 0.42, 0.14]);
      k.chimneySmoke(1, 1.5, -5);
      // bench looking east
      k.pbox(5.4, 1.1, 1.5, 6.9, 1.4, 6.5, [0.62, 0.45, 0.3]);
      k.pbox(5.6, 0, 1.9, 6.7, 1.1, 2.4, [0.42, 0.3, 0.21]);
      k.pbox(5.6, 0, 5.6, 6.7, 1.1, 6.1, [0.42, 0.3, 0.21]);
      k.post(11, 0, -11, 7, 3, WARM);
      k.post(-8, 0, 9, 7, 2, GOLD);
      k.tree(-20, 0, 10, K.firA, 1.05, 1, 0.4);
      k.tree(-24, 0, -8, K.firC, 1, 2, 0.6);
      k.tree(-17, 0, 17, K.firB, 0.8, 4, 0.5);
    });
    const y1 = cairn(C.x + 12, C.z + 12, 5, 1.7);
    pennants(C.x + 12, y1 + 0.4, C.z + 12, C.x - 8, 135.4, C.z + 9, 1.6, 12);
  }

  // ---------------------------------------------------------------- Skerry Reach
  function reach() {
    const C = PL.reach, Y = 88;
    kit.at(C.x, Y, C.z, 0, (k) => {
      k.cyl(0, 0, -10, 1, 11, 9.5, M.fell);
      k.cyl(0, 0, 0, 1, 10, 10, M.ashlar);
      // a slim tower with a coral ribbon winding up it
      k.fn(-8, 1, -8, 8, 38, 8, (x, y, z) => {
        const d = Math.hypot(x, z), r = 6.4 - y * 0.03 + (y < 4 ? 0.9 : 0) + (y > 35 ? 1.4 : 0);
        if (d > r) return -1;
        const a = Math.atan2(z, x);
        if (d < r - 1.5) {
          // spiral stair round an open well
          if (d < 0.9) return M.beam;
          const s = ((a / TAU + 0.5) * 7 + 700 - y) % 7;
          return s < 1 ? M.ashen : AIR;
        }
        if (z > 0 && Math.abs(x) < 1.1 && y < 7) return AIR;
        const w = ((a / TAU) * 2 + y / 17 + 20) % 1;
        if (y > 8 && y < 33 && Math.abs(((a / TAU) * 4 + 8.5) % 1 - 0.5) < 0.09 && (y % 11) > 6 && (y % 11) < 9.5) return M.window;
        return w < 0.26 ? M.coralwood : M.lime;
      });
      k.cyl(0, 0, 38, 39, 8, 8, M.beam);
      stairwell(k, 0.9, 4.1, 38, 39, 7, 1, M.ashen, 5.5);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.39;
        k.beamp(Math.cos(a) * 5.2, 39, Math.sin(a) * 5.2, Math.cos(a) * 5.2, 45.4, Math.sin(a) * 5.2, 0.42, [0.42, 0.3, 0.16]);
        const b = a + TAU / 8;
        k.beamp(Math.cos(a) * 7.5, 41.1, Math.sin(a) * 7.5, Math.cos(b) * 7.5, 41.1, Math.sin(b) * 7.5, 0.2, [0.42, 0.3, 0.16]);
        k.beamp(Math.cos(a) * 7.5, 39, Math.sin(a) * 7.5, Math.cos(a) * 7.5, 41.2, Math.sin(a) * 7.5, 0.22, [0.42, 0.3, 0.16]);
      }
      k.cyl(0, 0, 39, 40, 2, 2, M.brass);
      k.ell(0, 42.4, 0, 2.5, 2.6, 2.5, M.cold);
      for (let i = 0; i < 9; i++) k.cyl(0, 0, 45 + i, 46 + i, 6.8 * Math.pow(1 - i / 9, 1.5) + 0.7, 6.8 * Math.pow(1 - i / 9, 1.5) + 0.7, M.verdigris);
      k.cap(0, 53, 0, 0, 57, 0, 0.6, 0.5, M.brass);
      k.beacon("reach", 0, 40, 0, 9);
      k.at(-10, 0, -4, 3, (j) => house(j, { w: 10, d: 8, fl: 1, base: M.cobble, wall: M.lime, trim: M.tealwood, roof: M.tealroof, rug: M.coralcloth, light: GOLD, seed: 1 }));
      k.post(8, 1, 7, 6, 1, WARM);
      k.tree(3, 0, -13, K.firB, 0.6, 1, 0.5);
    });
    // steps wind down the stack to a jetty
    kit.fn(C.x - 27, 60, C.z - 27, C.x + 27, 96, C.z + 27, (x, y, z, cur) => {
      const dx = x - C.x, dz = z - C.z, d = Math.hypot(dx, dz);
      // the foot of the stair meets the jetty; its head comes out by the lighthouse door
      const u = ((Math.atan2(dz, dx) / TAU + 1.7683) % 1) / 0.86;
      if (u > 1 || cur === M.lime || cur === M.beam) return -1;
      const h = Math.round(88 - 22 * u), r = 15 + 6.4 * u;
      if (Math.abs(d - r) > 2.1) return -1;
      if (y < h && y > h - 1) return M.ashlar;
      if (y < h && y > 62) return d < r + 1 ? M.fell : cur === M.water || cur === AIR ? M.fell : -1;
      return y >= h && y < h + 7 ? AIR : -1;
    });
    deck(C.x + 20, C.z + 13, C.x + 33, C.z + 22, 2, 66, M.ashen, 0, true);
    boat(C.x + 30, 64.1, C.z + 25, 1, [0.82, 0.4, 0.32]);
    kit.post(C.x + 32, 66, C.z + 20, 6, 0, TEAL);
    // a natural arch wades out from the north cliff
    kit.fn(150, 52, -112, 196, 124, -34, (x, y, z, cur) => {
      const t = (z + 73) / 36, Yy = (y - 62) / 46;
      const R = Math.sqrt(t * t + Yy * Yy) + 0.07 * n3(x * 0.07, y * 0.07, z * 0.07);
      const w = 7.5 + 3 * n2(z * 0.05, y * 0.04), cx = 172 + 6 * n2(z * 0.03, 4);
      if (R < 1.08 && R > 0.74 && Math.abs(x - cx) < w && cur !== M.turf) return Yy > 0.86 && R > 1.02 ? M.moss : M.slate;
      return -1;
    });
  }

  // ---------------------------------------------------------------- Tarnwick
  function tarnwick() {
    const C = PL.tarnwick, r = rng(4121);
    const at = (a, d) => [C.x + Math.cos(a) * d, C.z + Math.sin(a) * d];
    kit.fn(C.x - 67, 50, C.z - 67, C.x + 67, 73, C.z + 67, (x, y, z, cur) => {
      const dx = x - C.x, dz = z - C.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < 55.5 || d > 65.5) return -1;
      if (y > 65 && y < 66) return d > 64.4 ? M.cobble : M.ashen;
      if (y > 66) return AIR;
      if (d < 58.5 && (cur === M.water || cur === AIR)) {
        const a = (Math.atan2(dz, dx) * 57) / 6;
        if (d < 56.8 && Math.abs(a - Math.round(a)) < 0.1) return M.beam;
      }
      return -1;
    });
    const piers = [1.75, 3.05, 4.5, 5.9];
    const n = 52;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, m = (a + b) / 2;
      if (piers.some((p) => Math.abs(m - p) < 0.075)) continue;
      const p = at(a, 56.2), q = at(b, 56.2);
      kit.rail(p[0], p[1], q[0], q[1], 66, 3.4);
    }
    piers.forEach((a, i) => {
      const p = at(a, 57), q = at(a, i === 1 ? 12 : 39);
      deck(p[0], p[1], q[0], q[1], 2, 66, M.ashen, i === 1 ? 4 : 0, true);
      if (i !== 1) {
        kit.post(q[0], 66, q[1], 6, (i + 1) & 3, i ? CORAL : GOLD);
        const s = at(a + 0.1, 43);
        boat(s[0], 64.1, s[1], i & 1, [[0.23, 0.53, 0.52], [0.82, 0.4, 0.32], [0.86, 0.62, 0.26], [0.3, 0.35, 0.58]][i]);
        const s2 = at(a - 0.11, 47);
        boat(s2[0], 64.1, s2[1], (i + 1) & 1, [[0.86, 0.62, 0.26], [0.3, 0.35, 0.58], [0.23, 0.53, 0.52], [0.82, 0.4, 0.32]][i]);
      }
    });

    // houses on three rings, all facing the water
    const roofs = [M.tealroof, M.coralroof, M.saffronroof, M.slateroof, M.tealroof, M.coralroof];
    const walls = [M.plaster, M.lime, M.ochrewood, M.plaster, M.indigowood, M.coralwood, M.lime, M.tealwood];
    const trims = [M.tealwood, M.coralwood, M.indigowood, M.ochrewood];
    const lights = [GOLD, WARM, CORAL, GOLD];
    const stairsA = [1.38, 2.62, 4.02, 5.42], stairsB = [2.0, 3.34, 4.72];
    const near = (a, list, d) => list.some((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) < d);
    let id = 0;
    for (const [R, y, count, off, taken] of [[72, 66, 15, 0.17, stairsA], [92, 73, 15, 0.33, stairsA.concat(stairsB)], [113, 82, 12, 0.1, stairsB]]) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + off, w = 10 + 2 * Math.floor(r() * 3), fl = 1 + (r() < 0.72 ? 1 : 0) + (r() < 0.22 ? 1 : 0);
        const seed = id++, pick = r(), pick2 = r();
        if (near(a, [0.45], R > 100 ? 0.75 : 0.62) || near(a, taken, 10.5 / R)) continue;
        const [x, z] = at(a, R), fx = -Math.cos(a), fz = -Math.sin(a);
        const turn = Math.abs(fz) >= Math.abs(fx) ? (fz > 0 ? 0 : 2) : fx > 0 ? 3 : 1;
        kit.at(Math.round(x), y, Math.round(z), turn, (k) => house(k, {
          w, d: 10, fl: Math.min(fl, R > 100 ? 2 : 3), base: pick < 0.4 ? M.cobble : M.plaster,
          wall: walls[Math.floor(pick * 8)], trim: trims[seed & 3], roof: roofs[(seed * 5 + Math.floor(pick2 * 2)) % 6],
          rug: [M.coralcloth, M.tealcloth, M.goldcloth][seed % 3], light: lights[seed & 3], balcony: pick2 > 0.45, seed,
        }));
      }
    }
    // stairs climb between the rings
    const stairs = (a, r0, r1, y0, y1) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      kit.fn(C.x - r1 - 4, y0 - 6, C.z - r1 - 4, C.x + r1 + 4, y1 + 9, C.z + r1 + 4, (x, y, z) => {
        const dx = x - C.x, dz = z - C.z, t = dx * ca + dz * sa, s = dx * sa - dz * ca;
        if (t < r0 || t > r1 || Math.abs(s) > 3.4) return -1;
        const h = Math.round(lerp(y0, y1, (t - r0) / (r1 - r0)));
        if (Math.abs(s) > 2.4) return y < h + 1 ? M.ashlar : -1;
        return y < h ? M.cobble : y < h + 7 ? AIR : -1;
      });
      const p = at(a + 3.6 / r1, r1 + 1), q = at(a - 3.6 / r0, r0 - 1);
      kit.post(p[0], y1, p[1], 5.5, 0, GOLD);
      kit.post(q[0], y0, q[1], 5.5, 2, WARM);
    };
    for (const a of stairsA) stairs(a, 71, 86, 66, 73);
    for (const a of stairsB) stairs(a, 92, 108, 73, 82);

    // flower beds and small trees fill the gaps
    kit.fn(C.x - 122, 65, C.z - 122, C.x + 122, 84, C.z + 122, (x, y, z, cur) => {
      if (cur !== M.turf) return -1;
      const dx = x - C.x, dz = z - C.z, d = Math.sqrt(dx * dx + dz * dz), a = Math.atan2(dz, dx);
      const band = (d > 66.5 && d < 69) || (d > 82.5 && d < 85.5) || (d > 103.5 && d < 106);
      if (band && ((a * d) / 9 + 400) % 1 > 0.3 && y > 65) return M.bed;
      if ((d > 69 && d < 71.5) || (d > 85.5 && d < 87) || (d > 106 && d < 107.5)) return M.path;
      return -1;
    });
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU, d = [78, 98, 120][i % 3] + r() * 2;
      if (near(a, stairsA.concat(stairsB), 0.09)) continue;
      const p = at(a, d);
      kit.tree(Math.floor(p[0]) + 0.5, gy(p[0], p[1]), Math.floor(p[1]) + 0.5, [K.blushC, K.amberA, K.shrubA, K.rowan, K.birchB][Math.floor(r() * 5)], 0.5 + r() * 0.25, r() * 6, r());
    }
    // lantern strings over the boardwalk
    const cols = [GOLD, CORAL, [1, 0.9, 0.7], TEAL];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU + 0.08, b = ((i + 1) / 20) * TAU + 0.08;
      const p = at(a, 64.6), q = at(b, 64.6);
      kit.beamp(p[0], 65, p[1], p[0], 75, p[1], 0.44, [0.27, 0.19, 0.14]);
      kit.ghost(Math.floor(p[0]), 66, Math.floor(p[1]), Math.floor(p[0]) + 1, 74, Math.floor(p[1]) + 1);
      kit.rope(p[0], 74.7, p[1], q[0], 74.7, q[1], 2.6, 3, 0.55, cols);
    }
    // the islet: an old willow hung with lights, and the beacon at its foot
    kit.tree(C.x - 3.5, 67, C.z - 2.5, K.willow, 1.12, 0.6, 0.5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, d = 5 + (i % 3) * 2.6;
      kit.lamp(C.x - 3.5 + Math.cos(a) * d, 78 - (i % 4) * 1.6, C.z - 2.5 + Math.sin(a) * d, 0.5, cols[i & 3], 1);
    }
    kit.at(C.x + 5, 67, C.z + 4, 0, (k) => {
      k.cyl(0, 0, -2, 1, 3.4, 3.2, M.ashlar);
      k.cyl(0, 0, 1, 3, 1.2, 0.9, M.basalt);
      k.ell(0, 4.6, 0, 1.6, 1.6, 1.6, M.cold);
      k.beacon("tarnwick", 0, 3, 0, 7);
    });
    // the mill
    const [mx, mz] = at(3.62, 72);
    kit.at(Math.round(mx), 66, Math.round(mz), 3, (k) => {
      house(k, { w: 14, d: 12, fl: 2, base: M.cobble, wall: M.plaster, trim: M.ochrewood, roof: M.thatch, rug: M.goldcloth, light: GOLD, seed: 2 });
    });
    kit.wheels.push({ x: C.x + Math.cos(3.62) * 58, y: 67.5, z: C.z + Math.sin(3.62) * 58 - 10, r: 6.4, axis: 1 });
  }

  // ---------------------------------------------------------------- Highwick
  function highwick() {
    const C = PL.highwick;
    kit.at(C.x, 150, C.z, 0, (k) => {
      k.fn(-37, -4, -37, 37, 0, 37, (x, y, z, cur) => {
        const d = Math.hypot(x, z);
        if (cur === AIR || d > 31 + 4 * n2(x * 0.15, z * 0.15)) return -1;
        if (y < -2) return M.cobble;
        if (n2(x * 0.11 + 9, z * 0.11) > 0.2 && d > 16) return M.turf;
        return (Math.floor(d / 3.4) & 1) ? M.basalt : M.ashlar;
      });
      // the great drum
      const lancet = (y, a, b) => y > a && y < b;
      k.fn(-18, 0, -18, 18, 62, 18, (x, y, z) => {
        const d = Math.hypot(x, z);
        if (d > 17.5) return -1;
        const a = Math.atan2(z, x), c8 = Math.cos(8 * a);
        let R = 13.4 - y * 0.035;
        const band = y < 3 || (y > 19 && y < 21) || (y > 39 && y < 41) || y > 58;
        if (band) R += y > 58 ? 2.4 : 1.2;
        if (c8 > 0.8 && y < 58) R += 1.4 - y * 0.012;
        if (d > R) return -1;
        const inner = 10.4;
        if (d < inner) {
          if (d < 1.4) return M.basalt;
          const s = ((a / TAU + 0.5) * 20 + 2000 - y) % 20;
          if (d > 4 && s < 1.2) return M.honey;
          return y > 59 && !(d > 4 && 20 - s < 8) ? M.ashlar : AIR;
        }
        if (z > 0 && Math.abs(x) < 2.4 - Math.max(0, y - 7) * 0.8 && y < 10) return AIR;
        const off = Math.abs((((a / TAU) * 8 + 8.5) % 1) - 0.5) * (TAU / 8) * d;
        for (const [lo, hi] of [[7, 16], [25, 36], [44, 55]]) {
          if (lancet(y, lo, hi) && off < 1.5 - Math.max(0, y - hi + 3) * 0.5) return d > R - 1.1 ? AIR : d > R - 2.2 ? M.window : AIR;
        }
        return band ? M.basalt : n2(a * 9, y * 0.16) > 0.46 ? M.fell : M.ashlar;
      });
      // open colonnade and the split copper dome
      k.cyl(0, 0, 62, 63, 16.2, 16.2, M.basalt);
      stairwell(k, 4, 10.2, 62, 63, 20, 1.2, M.honey, 8);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        k.cyl(Math.cos(a) * 12.6, Math.sin(a) * 12.6, 63, 72, 1.1, 1.0, M.lime);
        k.post(Math.cos(a) * 14.8, 63, Math.sin(a) * 14.8, 3.5, 0, i & 1 ? WARM : GOLD);
      }
      k.cyl(0, 0, 72, 74, 14.6, 14.6, M.ashlar, 4, { clear: 1 });
      k.fn(-15, 74, -15, 15, 92, 15, (x, y, z) => {
        const t = (y - 74) / 17;
        if (t > 1) return -1;
        const R = 14 * Math.pow(1 - Math.pow(t, 1.9), 0.62), d = Math.hypot(x, z);
        if (d > R + 0.3) return -1;
        if (d < R - 1.7 && t < 0.93) return AIR;
        if (z > 0 && Math.abs(x) < 2.6) return AIR;
        return Math.abs(Math.sin(Math.atan2(z, x) * 6)) > 0.97 ? M.brass : M.verdigris;
      });
      k.cap(0, 90, 0, 0, 100, 0, 0.8, 0.5, M.brass);
      k.ell(0, 101, 0, 1.7, 1.7, 1.7, M.brass);
      // the long glass
      k.cyl(0, 0, 63, 67, 3, 2.2, M.basalt);
      k.cap(0, 67, -5, 0, 84, 15, 1.7, 1.9, M.brass);
      k.cap(0, 85, 16, 0, 85.6, 16.8, 1.6, 1.6, M.tide);
      k.ell(0, 69, 0, 2.2, 2.2, 2.2, M.cold);
      k.beacon("highwick", 0, 63, 6, 11);
      // star rings
      const ring = (R, th, nx, ny, nz) => {
        const l = Math.hypot(nx, ny, nz);
        nx /= l; ny /= l; nz /= l;
        k.fn(-R - 2, 79 - R - 2, -R - 2, R + 2, 79 + R + 2, R + 2, (x, y, z) => {
          const Y = y - 79, d2 = x * x + Y * Y + z * z;
          if (d2 < (R - 2) * (R - 2) || d2 > (R + 2) * (R + 2)) return -1;
          const h = x * nx + Y * ny + z * nz, e = Math.sqrt(Math.max(0, d2 - h * h)) - R;
          return e * e + h * h < th * th ? M.brass : -1;
        });
      };
      ring(21, 1.05, 0.42, 1, 0.12);
      ring(23.5, 0.95, -0.75, 0.5, 0.45);
      ring(18.6, 0.9, 0.9, 0.25, -0.5);
      for (const a of [0.4, 2.5, 4.6]) k.cap(Math.cos(a) * 14, 62, Math.sin(a) * 14, Math.cos(a) * 20.5, 71, Math.sin(a) * 20.5, 0.8, 0.7, M.brass);

      // west tower and its flying bridge
      const tower = (x, z, r, y0, y1, cone, broken) => {
        k.fn(x - r - 2, y0, z - r - 2, x + r + 2, y1 + 3, z + r + 2, (X, y, Z) => {
          const dx = X - x, dz = Z - z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
          const topY = broken ? y1 - 12 * Math.max(0, 0.4 + n2(a * 1.3 + 3, 2)) - 2 * n2(X * 0.7, Z * 0.7) : y1;
          const rr = r + (y > y1 - 3 && !broken ? 1 : 0) + (((y + 400) % 14) < 1 ? 0.7 : 0);
          if (d > rr || y > topY) return -1;
          if (d < r - 1.6) return y < 0.2 ? M.cobble : AIR;
          const off = Math.abs((((a / TAU) * 4 + 4.5) % 1) - 0.5) * (TAU / 4) * d;
          if (y > 5 && off < 0.9 && ((y + 400) % 14) > 6 && ((y + 400) % 14) < 11) return broken ? AIR : M.window;
          return n2(a * 5 + x, y * 0.15) > 0.42 ? M.fell : M.ashlar;
        });
        if (cone) for (let i = 0; i < cone; i++) {
          const w = (r + 2.4) * (0.45 * Math.pow(1 - i / cone, 2.4) + 0.55 * (1 - i / cone)) + 0.4;
          k.cyl(x, z, y1 + i, y1 + i + 1, w, w, M.verdigris, i < cone - 5 ? 1.6 : 0);
        }
        if (cone) k.cap(x, y1 + cone, z, x, y1 + cone + 5, z, 0.6, 0.5, M.brass);
      };
      tower(-26, 5, 5.6, -40, 36, 20, false);
      tower(18, -21, 5, -36, 46, 0, true);
      tower(9.5, 12.5, 3.4, 30, 54, 13, false);
      k.fn(-24, 6, 2, -10, 22, 8, (x, y, z) => {
        if (Math.abs(z - 5) > 2.6) return -1;
        const t = (x + 17) / 7, under = 19 - 9 * Math.pow(Math.abs(t), 1.7);
        if (y > under && y < 20) return y > 19 ? M.basalt : M.ashlar;
        if (y > 20 && Math.abs(z - 5) > 1.7 && y < 21.2) return M.ashlar;
        return -1;
      });
      // roofless hall, taken over by birches
      k.fn(15, 0, 4, 33, 18, 27, (x, y, z) => {
        const top = 14 - 10 * ss(0.05, 0.6, n2(x * 0.09 + 3, z * 0.09)) + 2 * n2(x * 0.4, z * 0.4);
        const ex = Math.min(x - 15, 33 - x), ez = Math.min(z - 4, 27 - z), e = Math.min(ex, ez);
        if (e > 1.6) return y < 1 && n2(x * 0.2, z * 0.2) > 0.1 ? M.turf : -1;
        if (y > top) return -1;
        const u = ex < ez ? z : x, f = Math.abs(((u / 6 + 9) % 1) - 0.5) * 6;
        if (y > 2 && y < 11 && f < 1.4 - Math.max(0, y - 8) * 0.5) return -1;
        return M.ashlar;
      });
      k.tree(22.5, 0, 12.5, K.birchA, 0.9, 1, 0.5);
      k.tree(28.5, 0, 20.5, K.birchB, 0.8, 3, 0.7);
      k.tree(-14.5, 0, -22.5, K.rowan, 1, 2, 0.4);
      k.tree(-20.5, 0, -15.5, K.birchA, 1, 5, 0.6);
      k.tree(-8.5, 0, 26.5, K.birchB, 1, 1, 0.3);
      // long banners
      const banner = (x, y, z, turn, m, h) => k.at(x, y, z, turn, (b) => {
        b.box(-2, -h, 0, 2, 0, 1, m, { only: 1 });
        b.box(-1, -h - 1, 0, 1, -h, 1, m, { only: 1 });
        b.box(-3, 0, 0, 3, 1, 1, M.beam, { only: 1 });
      });
      banner(-7, 56, 13.6, 0, M.coralcloth, 22);
      banner(7, 56, 14, 0, M.tealcloth, 14);
      banner(-26, 33, 11.4, 0, M.goldcloth, 16);
      for (const [x, z, t] of [[-6, 20, 0], [8, 22, 2], [-24, -4, 1], [2, -20, 3]]) k.post(x, 0, z, 6.5, t, WARM);
    });
    // a ramp winds up the crag
    const prof = [[150, 33], [121, 43], [97, 59], [84, 80]];
    const radiusAt = (h) => {
      for (let i = 0; i < 3; i++) if (h >= prof[i + 1][0]) return lerp(prof[i + 1][1], prof[i][1], (h - prof[i + 1][0]) / (prof[i][0] - prof[i + 1][0]));
      return 80;
    };
    kit.fn(C.x - 86, 74, C.z - 86, C.x + 86, 160, C.z + 86, (x, y, z, cur) => {
      const dx = x - C.x, dz = z - C.z, d = Math.hypot(dx, dz);
      if (d < 27 || d > 86) return -1;
      const base = (Math.atan2(dz, dx) - 2.0 + TAU * 2) % TAU;
      for (let i = 0; i < 2; i++) {
        const u = (base + i * TAU) / 8.6;
        if (u > 1) continue;
        const h = Math.round(86 + 64 * u), R = radiusAt(h);
        if (Math.abs(d - R) > 2.9) continue;
        if (y < h && y > h - 1.2) return M.cobble;
        if (y < h && y > h - 7) return cur === AIR ? (Math.abs(d - R) < 2 ? M.fell : -1) : -1;
        if (y >= h && y < h + 7.5) return AIR;
      }
      return -1;
    }, { far: 2 });
    // two rock pillars reached by rope bridges
    for (const [x, z, r, top] of [[C.x - 66, C.z - 26, 8, 146], [C.x - 104, C.z + 8, 6.5, 141]]) {
      kit.fn(x - r - 6, 60, z - r - 6, x + r + 6, top, z + r + 6, (X, y, Z, cur) => {
        const d = Math.hypot(X - x, Z - z) + 2.4 * n3(X * 0.09, y * 0.05, Z * 0.09);
        const rr = r + (top - y) * 0.055 + 1.4 * Math.sin(y * 0.24);
        if (d > rr) return -1;
        return y > top - 1 ? M.turf : y > top - 3 ? M.loam : M.fell;
      });
      kit.post(x + 2, top, z + 3, 6, 1, GOLD);
    }
    kit.tree(C.x - 69.5, 146, C.z - 29.5, K.birchB, 0.7, 1, 0.5);
    kit.tree(C.x - 106.5, 141, C.z + 6.5, K.rowan, 0.6, 1, 0.5);
    ropeBridge(C.x - 32, 150, C.z - 6, C.x - 59, 146, C.z - 23, 2.4);
    ropeBridge(C.x - 72, 146, C.z - 22, C.x - 99, 141, C.z + 4, 2.4);
  }

  // ---------------------------------------------------------------- Blushwood
  function blushwood() {
    const C = PL.blushwood, r = rng(77);
    const gx = C.x, gz = C.z, y = gy(gx, gz);
    kit.at(gx, y, gz, 0, (k) => {
      k.cyl(0, 0, -5, 1, 13, 13, M.ashlar);
      k.cyl(0, 0, 0, 2, 11, 11, M.chalk);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(-4, -2, s > 0 ? 10 + i * 2 : -16 + (2 - i) * 2, 4, 2 - i, s > 0 ? 12 + i * 2 : -14 + (2 - i) * 2, M.ashlar);
      // the moon gate
      k.fn(-14, 2, -3, 14, 27, 3, (x, Y, z) => {
        const d = Math.hypot(x, Y - 12.4), q = d - 10.4;
        const a = Math.atan2(Y - 12.4, x);
        if (Y < 3.4 && Math.abs(x) > 3 && Math.abs(x) < 8 && Math.abs(z) < 2.2) return M.ashlar;
        if (q * q * 0.8 + z * z > 2.5) return -1;
        if (Math.abs(z) > 1 && Math.abs(q) < 0.9 && Math.abs(((a / TAU) * 14 + 14.5) % 1 - 0.5) < 0.11) return M.dusk;
        return n2(a * 6, z) > 0.45 ? M.moss : M.chalk;
      });
      k.ell(0, 3.4, 0, 1.2, 1.2, 1.2, M.cold);
      k.cyl(0, 0, 2, 3, 1.8, 1.6, M.basalt);
      k.beacon("blushwood", 0, 2, 0, 8);
    });
    // leaning stones
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.35, d = 27 + 3 * n2(i, 3), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d, h = 6 + 5 * r();
      const Y = gy(x, z), lx = (r() - 0.5) * 3, lz = (r() - 0.5) * 3;
      kit.cap(x, Y - 2, z, x + lx, Y + h, z + lz, 2.1, 1.2, i % 3 ? M.fell : M.moss);
      if (i % 3 === 0) kit.box(x + lx * 0.5 - 0.5, Y + 3, z + lz * 0.5 + 1, x + lx * 0.5 + 0.5, Y + 5, z + lz * 0.5 + 2, M.dusk);
    }
    // blossom trees on a loose grid
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
      const x = Math.floor(gx + i * 22 + (r() - 0.5) * 13) + 0.5, z = Math.floor(gz + j * 22 + (r() - 0.5) * 13) + 0.5;
      const v = r(), s = 0.82 + r() * 0.42, t = r(), turn = r() * 6;
      const d = Math.hypot(x - gx, z - gz);
      if (d < 23 || d > 138) continue;
      const T = terrain(x, z);
      if (T.path > 0 || LL.pathDist(x, z) < 6 || T.pond < 34) continue;
      kit.tree(x, Math.round(T.h), z, v < 0.42 ? K.blushA : v < 0.8 ? K.blushB : K.blushC, s, turn, t);
    }
    // pond
    kit.fn(gx - 6, 78, gz - 66, gx + 74, 92, gz + 6, (x, Y, z, cur) => (cur === AIR && Y < 86.2 && terrain(x, z).pond < 32 ? M.water : -1));
    for (const [a, d] of [[0.3, 20], [2.2, 21], [4.0, 20], [5.3, 22]]) {
      const x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
      kit.post(x, gy(x, z), z, 6, Math.floor(a), a > 3 ? CORAL : GOLD);
    }
  }

  // ---------------------------------------------------------------- the Underglow
  const UG = (LL.UG = { x: 418, y: 62, z: 420 });
  function caveAt(x, y, z) {
    const dx = (x - UG.x) / 50, dy = (y - UG.y) / (y > UG.y ? 31 : 21), dz = (z - UG.z) / 43;
    const d = dx * dx + dy * dy + dz * dz;
    if (d > 1.7) return 9;
    return d + 0.3 * n3(x * 0.045, y * 0.06, z * 0.045) + 0.13 * n3(x * 0.13, y * 0.13, z * 0.13);
  }
  LL.caveAt = caveAt;
  function underglow() {
    const r = rng(9191);
    const pool = (x, z) => Math.hypot((x - 434) * 0.9, z - 408) + 5 * n2(x * 0.08, z * 0.08);
    const floorAt = (x, z) => {
      const s = 53 + 7 * n2(x * 0.035 + 2, z * 0.035) + 2 * n2(x * 0.1, z * 0.1), q = s / 2.5, f = Math.floor(q);
      return lerp(44, (f + ss(0.4, 0.8, q - f)) * 2.5, ss(17, 25, pool(x, z)));
    };
    kit.fn(362, 34, 370, 476, 98, 470, (x, y, z, cur) => {
      const v = caveAt(x, y, z);
      if (v < 1) {
        const f = Math.max(floorAt(x, z), 40);
        if (y < f) return y > f - 1.3 ? (n2(x * 0.09, z * 0.09) > 0.42 ? M.glowmoss : M.moss) : M.slate;
        return y < 50 ? M.water : AIR;
      }
      if (v < 1.16 && cur !== AIR && cur !== M.water) {
        const g = n3(x * 0.085, y * 0.085, z * 0.085), e = n3(x * 0.16 + 40, y * 0.16, z * 0.16);
        if (e > 0.62) return M.amber;
        if (e < -0.68) return M.tide;
        return g > 0.16 ? M.moss : g < -0.34 ? M.night : M.slate;
      }
      return -1;
    }, { far: 1 });
    // way in from the west
    const T = { far: 1 };
    kit.cap(318, 87, 420, 348, 82, 419, 6, 6, AIR, T);
    kit.cap(348, 82, 419, 366, 70, 422, 6, 5.5, AIR, T);
    kit.cap(366, 70, 422, 384, 60, 421, 5.5, 6, AIR, T);
    kit.fn(314, 50, 412, 384, 90, 430, (x, y, z, cur) => {
      if (Math.abs(z - 420.5) > 3 || cur !== AIR) return -1;
      const h = x < 348 ? lerp(81, 77, (x - 314) / 34) : x < 366 ? lerp(77, 65.5, (x - 348) / 18) : lerp(65.5, 55, (x - 366) / 18);
      return y < Math.round(h) && y > h - 5 ? M.path : -1;
    }, T);
    for (const [x, y, z, t] of [[326, 81, 416.4, 0], [345, 78, 423.6, 2], [360, 70, 418, 0], [376, 60, 425, 2]]) kit.post(x, y, z, 4.6, t, x < 350 ? WARM : TEAL);
    // stone lintel over the entrance
    kit.box(331, 74, 412, 334, 92, 415, M.ashlar);
    kit.box(331, 74, 426, 334, 92, 429, M.ashlar);
    kit.box(330, 90, 411, 335, 93, 430, M.basalt);
    // the sky hole
    // it slants south, so the noon sun can reach the water
    kit.fn(414, 74, 392, 452, 142, 466, (x, y, z, cur) => {
      if (cur === M.water) return -1;
      const d = Math.hypot(x - 433, z - 410 - 0.585 * (y - 80)) + 3 * n3(x * 0.09, y * 0.05, z * 0.09);
      return d < 9.5 + (y - 80) * 0.035 ? AIR : d < 11.5 + (y - 80) * 0.035 && cur !== AIR && n3(x * 0.1, y * 0.1, z * 0.1) > -0.1 ? M.moss : -1;
    }, { far: 1 });
    // giant glowcaps
    for (const [x, z, h, R] of [[394, 402, 15, 7.5], [404, 446, 10, 5.2], [446, 440, 18, 8.5], [456, 402, 9, 5], [388, 434, 8, 4.2], [424, 450, 7, 3.6], [410, 390, 12, 5.6], [398, 398, 7, 3.2], [451, 447, 9, 4]]) {
      const Y = Math.round(floorAt(x, z)), lean = (r() - 0.5) * 3;
      kit.cap(x, Y - 1, z, x + lean, Y + h, z + lean * 0.6, 1.3 + R * 0.08, 0.9, M.stalk, T);
      kit.ell(x + lean, Y + h - R * 0.12, z + lean * 0.6, R, R * 0.62, R, M.glowcap, { half: 1, far: 1 });
      kit.cyl(x + lean, z + lean * 0.6, Y + h - R * 0.12 - 1, Y + h - R * 0.12, R * 0.82, R * 0.86, M.stalk, 0, T);
    }
    // crystals
    for (const [x, z, m, n] of [[448, 396, M.tide, 6], [414, 398, M.dusk, 5], [386, 446, M.ember, 5], [458, 424, M.dusk, 6], [430, 436, M.tide, 4]]) {
      const Y = floorAt(x, z);
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, t = 0.2 + r() * 0.5, L = 4 + r() * 7;
        kit.cap(x, Y - 1, z, x + Math.cos(a) * t * L, Y + L, z + Math.sin(a) * t * L, 1.1, 0.35, m, T);
      }
    }
    // roots of the old tree above
    for (const [ax, az, bx, bz, R] of [[408, 408, 398, 414, 2.2], [446, 420, 455, 430, 2.4], [424, 432, 418, 442, 1.8], [442, 398, 450, 390, 1.9], [418, 400, 409, 396, 1.6]]) {
      const Y = floorAt(bx, bz), mx = (ax + bx) / 2 + (r() - 0.5) * 9, mz = (az + bz) / 2 + (r() - 0.5) * 9;
      kit.cap(ax, 98, az, mx, 78, mz, R, R * 0.85, M.oakbark, T);
      kit.cap(mx, 78, mz, bx, Y - 1, bz, R * 0.85, R * 0.6, M.oakbark, T);
    }
    // shrine by the water
    const Y = 53;
    kit.at(414, Y, 420, 0, (k) => {
      k.cyl(0, 0, -8, 0, 7, 6.4, M.ashlar);
      k.cyl(0, 0, 0, 1, 4.6, 4.6, M.basalt);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.3;
        k.cap(Math.cos(a) * 5.6, 0, Math.sin(a) * 5.6, Math.cos(a) * 4.6, 6, Math.sin(a) * 4.6, 0.9, 0.7, M.oakbark);
        k.cap(Math.cos(a) * 4.6, 6, Math.sin(a) * 4.6, Math.cos(a) * 1.4, 10.5, Math.sin(a) * 1.4, 0.7, 0.6, M.oakbark);
        k.lamp(Math.cos(a) * 3.4, 7.2, Math.sin(a) * 3.4, 0.5, i & 1 ? TEAL : GOLD, 1);
      }
      k.cyl(0, 0, 1, 2, 1.4, 1.1, M.brass);
      k.ell(0, 3.6, 0, 1.5, 1.6, 1.5, M.cold);
      k.beacon("underglow", 0, 1, 0, 7);
    });
    kit.tree(447.5, gy(447, 398), 398.5, K.willow, 1.35, 2, 0.4);
    kit.tree(399.5, gy(399, 436), 436.5, K.broadA, 1.5, 1, 0.5);
  }

  // ---------------------------------------------------------------- Rimewall
  function rimewall() {
    const hx = -84, hz = -1012, y = gy(hx, hz);
    kit.box(hx - 14, y - 6, hz - 12, hx + 14, y, hz + 14, M.cobble);
    kit.box(hx - 14, y, hz - 12, hx + 14, y + 12, hz + 14, AIR);
    kit.at(hx, y, hz, 2, (k) => house(k, { w: 14, d: 12, fl: 1, base: M.cobble, wall: M.pitch, trim: M.coralwood, roof: M.slateroof, rug: M.coralcloth, light: WARM, seed: 3 }));
    kit.post(hx - 11, y, hz - 9, 6, 1, WARM);
    kit.post(hx + 11, y, hz + 11, 6, 3, GOLD);
    const bx = -122, bz = -1064, by = gy(bx, bz);
    kit.at(bx, by, bz, 0, (k) => {
      k.cyl(0, 0, -5, 1, 8, 7.4, M.chalk);
      k.cyl(0, 0, 1, 2, 5.4, 5.2, M.fell);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        k.cap(Math.cos(a) * 6, 0, Math.sin(a) * 6, Math.cos(a) * 3.2, 11, Math.sin(a) * 3.2, 1.2, 0.8, M.chalk);
      }
      k.cyl(0, 0, 10, 12, 4.4, 3.6, M.slate, 1.6);
      k.cyl(0, 0, 2, 4, 1.3, 1, M.brass);
      k.ell(0, 5.6, 0, 1.6, 1.7, 1.6, M.cold);
      k.beacon("rimewall", 0, 2, 0, 8);
    });
    const a = cairn(-150, -1046, 7, 2.2), b = cairn(-96, -1088, 7, 2.2);
    pennants(bx, by + 12, bz, -150, a + 0.3, -1046, 3, 14);
    pennants(bx, by + 12, bz, -96, b + 0.3, -1088, 3, 14);
  }

  // ---------------------------------------------------------------- Kettle Hollow
  function kettle() {
    const C = PL.kettle;
    for (let i = 0; i < 13; i++) {
      const a = i * 0.56, d = 26 - i * 0.9, x = C.x + Math.cos(a) * d, z = C.z + Math.sin(a) * d, y = gy(x, z), h = 5 + i * 1.3;
      kit.cap(x, y - 2, z, x + Math.cos(a + 1.4) * 1.2, y + h, z + Math.sin(a + 1.4) * 1.2, 1.7, 0.95, i & 1 ? M.umber : M.chalk);
      kit.fn(x - 3, y + h - 4, z - 3, x + 3, y + h - 1, z + 3, (X, Y, Z) => (Math.hypot(X - x - Math.cos(a + 1.4), Z - z - Math.sin(a + 1.4)) < 0.8 ? AIR : -1), { far: 0 });
    }
    const y = gy(C.x, C.z);
    kit.at(C.x, y, C.z, 0, (k) => {
      k.cyl(0, 0, -5, 1, 4.6, 4.4, M.umber);
      k.cyl(0, 0, 1, 3, 1.4, 1, M.brass);
      k.ell(0, 4.6, 0, 1.6, 1.7, 1.6, M.cold);
      k.beacon("kettle", 0, 2, 0, 7);
    });
    const tx = C.x - 44, tz = C.z + 18, ty = gy(tx, tz);
    kit.at(tx, ty, tz, 3, (k) => {
      for (const s of [-1, 1]) k.fn(-8, 0, -6, 8, 8, 6, (x, Y, z) => (Math.abs(Y - (7 - Math.abs(x) * 0.95)) < 0.75 && Math.abs(z) < 5 && x * s >= 0 ? (Math.floor(z + 40) % 5 ? M.goldcloth : M.canvas) : -1));
      k.beamp(0, 0, -5.4, 0, 7.4, -5.4, 0.4, [0.36, 0.26, 0.19]);
      k.beamp(0, 0, 5.4, 0, 7.4, 5.4, 0.4, [0.36, 0.26, 0.19]);
      k.box(-2, 0, -4, 2, 1, 1, M.coralcloth);
      k.lamp(0, 5.4, 4.6, 0.7, WARM, 1);
      k.post(9, 0, 6, 6, 0, WARM);
    });
  }

  // ---------------------------------------------------------------- the Great Wick
  function greatwick() {
    const C = PL.greatwick, Y = 98;
    kit.at(C.x, Y, C.z, 0, (k) => {
      k.cyl(0, 0, -14, 1, 42, 40, M.basalt);
      k.cyl(0, 0, 1, 3, 37, 36, M.night);
      const body = (y) => {
        const t = Math.min(1, y / 196);
        return 12.4 + 20 * Math.pow(1 - t, 2.3) + 5.5 * ss(0.86, 1, t);
      };
      k.fn(-40, 0, -40, 40, 197, 40, (x, y, z) => {
        const d = Math.hypot(x, z);
        if (d > 39) return -1;
        const a = Math.atan2(z, x), R = body(y);
        // ten flutes twist slowly upwards; ledges like runs of old wax
        const f = Math.cos(10 * a + y * 0.028);
        const wax = 2.6 * Math.pow(Math.max(0, n2(a * 2.2 + 5, y * 0.021)), 1.2) + ((y + 6) % 34 < 2 ? 1.3 : 0);
        const r = R + 1.7 * f * (1 - 0.35 * (y / 196)) + wax;
        if (d > r) return -1;
        if (d < 8.4) {
          if (d < 1.6) return M.basalt;
          const s = ((a / TAU + 0.5) * 13 + 2600 - y) % 13;
          return s < 1.1 ? M.night : AIR;
        }
        if (x > 0 && Math.abs(z) < 3.6 - Math.max(0, y - 8) * 0.55 && y < 15 && y > 1) return AIR;
        const s2 = Math.abs((((a / TAU) * 5 + 5.5) % 1) - 0.5) * (TAU / 5) * d;
        if (y > 24 && y < 186 && y % 26 > 9 && y % 26 < 19 - s2 * 3 && s2 < 1.1) return d > r - 3 ? AIR : d > 9.4 ? AIR : M.window;
        // seams of old amber show where the wax has split
        if (f < -0.965 && y > 10 && y < 180 && n2(a * 3 + 9, y * 0.045) > 0.22) return M.amber;
        return (y + 6) % 34 < 2 ? M.basalt : M.night;
      });
      // a crown of six stone petals cupped round the bowl
      k.fn(-34, 190, -34, 34, 236, 34, (x, y, z) => {
        const d = Math.hypot(x, z), a = Math.atan2(z, x), t = (y - 190) / 44;
        if (t < 0 || t > 1) return -1;
        // two rings of petals, the outer ones opening like a lily
        for (let k = 0; k < 2; k++) {
          const tt = k ? t * 1.5 : t;
          if (tt > 1) continue;
          const w = Math.abs((((a / TAU) * 6 + 6.5 + k * 0.5) % 1) - 0.5) * 2; // 0 at petal middle
          const R = (k ? 12.5 : 16.5) + (k ? 1.5 : 12) * Math.pow(tt, 1.35) + 1.6 * Math.sin(tt * 3.1);
          const half = 0.8 * Math.pow(1 - tt, 0.72) + 0.03;
          if (w > half || Math.abs(d - R) > 1.6 - 0.7 * tt) continue;
          return k ? M.brass : w > half - 0.16 || w < 0.07 ? M.brass : M.basalt;
        }
        return -1;
      });
      k.cyl(0, 0, 196, 198, 17.5, 18.5, M.basalt);
      stairwell(k, 1.6, 7.6, 196, 198, 13, 1.1, M.night, 7.5);
      k.cyl(0, 0, 198, 201, 8, 9.4, M.brass, 2);
      k.cap(0, 196, 0, 0, 208, 0, 2.2, 1.3, M.oakbark);
      k.beacon("greatwick", 0, 198, 0, 14);
      for (let i = 0; i < 5; i++) k.box(36 + i * 2, -14, -7, 38 + i * 2, 3 - i, 7, M.basalt);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.31;
        k.post(Math.cos(a) * 46, 0, Math.sin(a) * 46, 8, (i + 2) & 3, i & 1 ? WARM : GOLD);
      }
      for (let i = 0; i < 14; i++) k.lamp(Math.cos(i * 1.9) * 5, 12 + i * 13, Math.sin(i * 1.9) * 5, 0.7, WARM, 0);
      k.lamp(30.5, 11, 0, 1.1, GOLD, 1);
    });
  }

  // lamp posts beside every path
  function wayside() {
    for (const p of PATHS) {
      let left = 26, side = 1;
      for (let i = 0; i < p.length - 1; i++) {
        const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
        while (left < L) {
          const x = Math.floor(ax + ux * left + uz * 4.4 * side) + 0.5, z = Math.floor(az + uz * left - ux * 4.4 * side) + 0.5;
          const T = terrain(x, z);
          if (T.h > 67 && T.wall === 0) {
            const turn = Math.abs(ux) > Math.abs(uz) ? (side * ux > 0 ? 0 : 2) : side * uz > 0 ? 1 : 3;
            kit.post(x, Math.round(T.h), z, 6, turn, side > 0 ? GOLD : WARM);
          }
          left += 54;
          side = -side;
        }
        left -= L;
      }
    }
  }

  perch();
  reach();
  tarnwick();
  highwick();
  blushwood();
  underglow();
  rimewall();
  kettle();
  greatwick();
  wayside();
}
