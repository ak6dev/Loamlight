// The lie of the land. terrain(x, z) fills LL.T with everything the world
// needs to know about one column: height, mist, forest, colours, rock.
// Units are blocks (half a metre). Sea level is 64, the world is 384 tall.
function LL_TERRAIN(LL) {
  "use strict";
  const { n2, fbm2, ridge2, ss, lerp } = LL;
  LL.SEA = 64;
  LL.CH = 384;
  LL.CS = 32;

  // the places, all invented for this game
  const PL = (LL.PL = {
    perch: { x: -96, z: 8, y: 128, r: 60, name: "The Perch" },
    reach: { x: 268, z: -6, y: 88, r: 150, name: "Skerry Reach" },
    highwick: { x: 330, z: -560, y: 150, r: 130, name: "Highwick" },
    tarnwick: { x: -560, z: -230, y: 66, r: 170, name: "Tarnwick" },
    blushwood: { x: -340, z: 440, y: 90, r: 170, name: "Blushwood" },
    underglow: { x: 410, z: 420, y: 54, r: 90, name: "The Underglow" },
    rimewall: { x: -120, z: -1120, y: 124, r: 330, name: "Rimewall" },
    kettle: { x: 800, z: 700, y: 96, r: 170, name: "Kettle Hollow" },
    greatwick: { x: -900, z: 150, y: 98, r: 140, name: "The Great Wick" },
  });

  // centre line and half-width of the drowned valley, running east to the sunrise
  const FJ = [
    [-40, 2, 14], [40, 12, 34], [150, -20, 54], [290, 16, 72], [470, -26, 92],
    [700, 36, 122], [980, -10, 180], [1400, 10, 320], [2100, 0, 720],
  ];
  // sea stacks standing in it: x, z, radius, top
  const STACKS = [
    [96, 38, 8, 90], [132, -52, 9, 97], [204, 34, 7, 83], [268, -6, 18, 88], [344, -58, 12, 104],
    [372, 58, 9, 92], [478, 18, 11, 86], [540, -84, 15, 110], [640, 92, 14, 101], [742, -30, 16, 96],
  ];
  // trodden paths between places
  const PATHS = [
    [[-104, 8], [-190, -40], [-330, -118], [-430, -172], [-492, -200]],
    [[-100, 0], [-92, -120], [-20, -262], [92, -382], [214, -470], [282, -512]],
    [[-106, 16], [-172, 112], [-242, 232], [-300, 336], [-332, 398]],
    [[-268, 452], [-100, 472], [92, 432], [246, 404], [322, 418]],
    [[-634, -190], [-764, -90], [-850, 36], [-892, 92]],
    [[318, -650], [182, -802], [22, -932], [-84, -1010]],
    [[486, 452], [566, 524], [676, 612], [716, 640]],
  ];
  // waterfalls: x centre, half-width, z range, on cliffs facing the valley
  const FALLS = [
    [104, 2.6, 34, 132], [232, 3.4, -190, -58], [392, 3, 80, 200], [520, 4, -230, -100], [-6, 2.2, -110, -14],
  ];
  // building sites where nothing may grow wild: x, z, radius
  const SITES = [
    [PL.reach.x, PL.reach.z, 23], [PL.blushwood.x, PL.blushwood.z, 25], [PL.kettle.x, PL.kettle.z, 31],
    [PL.kettle.x - 44, PL.kettle.z + 18, 14], [-84, -1012, 19], [-122, -1064, 15],
  ];
  Object.assign(LL, { FJ, PATHS, FALLS, STACKS });

  function segDist(x, z, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - (a[0] + dx * t), ez = z - (a[1] + dz * t);
    segDist.t = t;
    return Math.sqrt(ex * ex + ez * ez);
  }
  function fjord(x, z) {
    let best = 1e9;
    for (let i = 0; i < FJ.length - 1; i++) {
      const d = segDist(x, z, FJ[i], FJ[i + 1]) - lerp(FJ[i][2], FJ[i + 1][2], segDist.t);
      if (d < best) best = d;
    }
    return best;
  }
  const boxes = PATHS.map((p) => {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    return [Math.min(...xs) - 24, Math.min(...zs) - 24, Math.max(...xs) + 24, Math.max(...zs) + 24];
  });
  function pathDist(x, z) {
    let best = 99;
    for (let i = 0; i < PATHS.length; i++) {
      const b = boxes[i];
      if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) continue;
      const p = PATHS[i];
      for (let k = 0; k < p.length - 1; k++) {
        const d = segDist(x, z, p[k], p[k + 1]);
        if (d < best) best = d;
      }
    }
    return best;
  }
  LL.pathDist = pathDist;

  const T = (LL.T = {
    h: 0, mist: 0, blush: 0, amber: 0, dry: 0, cool: 0, forest: 0, wall: 0, fall: 0,
    rock: 0, snow: 0, bare: 0, path: 0, q: 0, clear: 0, moor: 0,
  });

  function terrain(x, z) {
    T.blush = T.dry = T.wall = T.fall = T.snow = T.bare = T.clear = 0;
    const w1 = n2(x * 0.0105, z * 0.0105), w2 = n2(x * 0.0105 + 31.7, z * 0.0105 - 12.1);
    const wx = x + 24 * w1 + 6 * n2(x * 0.041 + 9, z * 0.041);
    const wz = z + 24 * w2 + 6 * n2(x * 0.041, z * 0.041 + 17);
    const r0 = Math.sqrt(x * x + z * z);
    const big = fbm2(x * 0.0009 - 5, z * 0.0009 + 2, 2);

    // land and sea
    let land = ss(-0.05, 0.13, fbm2(x * 0.0006 + 1.3, z * 0.0006 + 8.2, 3) * 0.7 + 1.02 - r0 / 1420);
    if (r0 > 1500) {
      const isle = fbm2(x * 0.0011 - 4, z * 0.0011 + 6, 3);
      land = Math.max(land, ss(0.1, 0.24, isle) * ss(1500, 2000, r0));
    }

    // rolling ground, then mountains, then broad steps
    let soft = 90 + 24 * fbm2(wx * 0.0036, wz * 0.0036, 4) + 5 * n2(wx * 0.015 + 4.4, wz * 0.015);
    const mm = ss(0.02, 0.42, big + ss(700, 1300, r0) * 0.32);
    if (mm > 0.001) {
      const m = ridge2(wx * 0.0018 + 3.1, wz * 0.0018 - 7.7, 5);
      soft += 170 * mm * m * m;
    }
    const tm = ss(-0.2, 0.3, n2(x * 0.0045 + 2, z * 0.0045 - 9)) * 0.85;
    const k = soft / 11, kf = Math.floor(k);
    let h = lerp(soft, (kf + ss(0.45, 0.92, k - kf)) * 11, tm);
    h = lerp(40 + 6 * w1, h, land);
    soft = lerp(40 + 6 * w1, soft, land);

    T.mist = 0.2 * ss(92, 66, h);
    T.amber = ss(0.12, 0.42, n2(x * 0.0031 + 40, z * 0.0031 - 11));
    T.rock = n2(x * 0.0024 - 3, z * 0.0024 + 14);
    T.moor = ss(0.1, 0.5, n2(x * 0.0026 - 22, z * 0.0026 + 5));

    // the drowned valley
    let q = 1e9;
    if (x > -320 && z > -900 && z < 900) q = fjord(x, z);
    T.q = q;
    if (q < 230) {
      const nq = q + 13 * n2(x * 0.021 + 3, z * 0.021) + 5 * n2(x * 0.06, z * 0.06 + 5);
      const plate = 130 + 16 * n2(x * 0.006 + 8, z * 0.006) + 5 * w2;
      let v = 38 + 28 * ss(-18, 1, nq);
      v += 17 * ss(5, 10, nq + 7 * n2(x * 0.033 - 4, z * 0.033));
      v += 21 * ss(22, 30, nq + 12 * n2(x * 0.019 + 14, z * 0.019));
      v += 16 * ss(46, 55, nq + 14 * n2(x * 0.017 - 21, z * 0.017));
      v += Math.max(0, plate - 120) * ss(72, 112, nq);
      if (q < 4) {
        for (const s of STACKS) {
          const dx = x - s[0], dz = z - s[1], d2 = dx * dx + dz * dz, R = s[2] + 14;
          if (d2 < R * R) {
            const d = Math.sqrt(d2) + 3.4 * n2(x * 0.11, z * 0.11) + 2 * n2(x * 0.25, z * 0.25);
            const top = s[3] + 3 * n2(x * 0.09 + 5, z * 0.09);
            v = Math.max(v, lerp(48, top, ss(s[2] + 7, s[2] + 4.5, d) * 0.28 + ss(s[2] + 3, s[2] - 1, d) * 0.72));
          }
        }
      }
      const open = ss(1000, 1500, x);
      v = lerp(v, Math.min(v, 44), open);
      h = lerp(v, h, ss(100, 215, q));
      soft = lerp(v, soft, ss(100, 215, q));
      T.mist = Math.max(T.mist, ss(170, 20, q) * ss(140, 84, h) * (1 - open * 0.5));
      for (const f of FALLS) {
        if (z < f[2] || z > f[3]) continue;
        const cx = f[0] + 2.4 * Math.sin(z * 0.13) + 1.2 * Math.sin(z * 0.31 + 2);
        if (Math.abs(x - cx) < f[1] && h > 65.5) {
          T.fall = 1;
          h -= 1.6;
        }
      }
    }

    // the Perch: a flat lookout above the head of the valley
    let dx = x - PL.perch.x, dz = z - PL.perch.z, r = Math.sqrt(dx * dx + dz * dz);
    if (r < 70) {
      h = lerp(128 + 0.8 * n2(x * 0.1, z * 0.1), h, ss(13, 42, r + 4 * n2(x * 0.08, z * 0.08)));
      T.clear = Math.max(T.clear, ss(44, 22, r));
    }
    if (x > -100 && x < 30 && Math.abs(z - 8) < 30 + (x + 100) * 0.4) T.clear = 1;

    // Tarnwick: a round lake with garden terraces climbing away from it
    dx = x - PL.tarnwick.x; dz = z - PL.tarnwick.z; r = Math.sqrt(dx * dx + dz * dz);
    if (r < 270) {
      const rr = r + 5 * n2(x * 0.03 + 7, z * 0.03) * ss(58, 90, r);
      const a = Math.atan2(dz, dx);
      let da = Math.abs(a - 0.45);
      if (da > Math.PI) da = 2 * Math.PI - da;
      const open = ss(0.85, 0.35, da);
      let v;
      if (r < 58) v = 62.4 - 13 * Math.pow(Math.max(0, 1 - (r / 58) * (r / 58)), 0.7);
      else v = 66 + 7 * ss(79, 81, rr) + 9 * ss(100, 102, rr) + 10 * ss(122, 125, rr) + 22 * ss(142, 200, rr);
      if (r > 58) v = lerp(v, 66 + ss(70, 170, r) * 14, open);
      if (r < 13) v = Math.max(v, 67.5 + 1.2 * n2(x * 0.2, z * 0.2) - ss(8, 13, r) * 10);
      h = lerp(v, h, ss(185, 265, r));
      T.wall = r > 74 && r < 130 ? 1 : 0;
      T.clear = Math.max(T.clear, ss(150, 132, r));
      T.mist = lerp(Math.max(T.mist, 0.3 * ss(110, 40, r)), T.mist, ss(150, 260, r));
      T.amber *= ss(130, 230, r);
    }

    // Highwick: a sheer crag above a cove
    dx = x - PL.highwick.x; dz = z - PL.highwick.z; r = Math.sqrt(dx * dx + dz * dz);
    if (r < 240) {
      const rn = r + 7 * n2(x * 0.045, z * 0.045) + 3 * n2(x * 0.12 + 4, z * 0.12);
      let v = 150 - 30 * ss(33, 42, rn) - 24 * ss(48, 58, rn) - 14 * ss(66, 84, rn);
      const cove = Math.hypot(dx + 26, dz - 104) + 8 * n2(x * 0.03 + 60, z * 0.03);
      v = lerp(44, v, ss(56, 74, cove));
      if (cove < 90 && v > 60 && v < 74) T.bare = 0.6;
      h = lerp(v, h, ss(110, 225, r));
      T.amber = Math.max(T.amber, ss(240, 90, r));
      T.clear = Math.max(T.clear, ss(46, 38, rn));
      T.mist = Math.max(T.mist, 0.55 * ss(120, 50, cove));
    }

    // Blushwood: a high, gently rolling meadow
    dx = x - PL.blushwood.x; dz = z - PL.blushwood.z; r = Math.sqrt(dx * dx + dz * dz);
    if (r < 270) {
      let v = 90 + 5 * n2(x * 0.018, z * 0.018) + 1.8 * n2(x * 0.055, z * 0.055);
      const pond = Math.hypot(dx - 34, (dz + 30) * 1.3) + 5 * n2(x * 0.07, z * 0.07);
      v = lerp(82, v, ss(17, 27, pond));
      T.pond = pond;
      h = lerp(v, h, ss(150, 262, r));
      T.blush = ss(215, 120, r + 22 * n2(x * 0.017, z * 0.017));
      T.amber *= 1 - T.blush;
      T.clear = Math.max(T.clear, ss(30, 24, pond));
    }

    // The Underglow: a wooded dome that hides a cavern
    dx = x - PL.underglow.x; dz = z - PL.underglow.z; r = Math.sqrt(dx * dx + dz * dz);
    if (r < 200) {
      const v = 84 + 46 * ss(98, 24, r + 10 * n2(x * 0.03, z * 0.03)) + 3 * n2(x * 0.05, z * 0.05);
      h = lerp(v, h, ss(110, 195, r));
      // a sloping cutting leads down to the way in
      if (Math.abs(dz) < 14 && dx < -60) h = lerp(h, lerp(80.5, h, ss(5, 14, Math.abs(dz))), ss(-162, -102, dx));
      soft = lerp(h, soft, ss(110, 195, r));
      // keep the woods away from the sky hole
      T.clear = Math.max(T.clear, ss(24, 16, Math.hypot(dx - 23, dz - 17)));
    }

    // Rimewall: pale peaks in a ring, open to the south, snow in the gullies
    dx = x - PL.rimewall.x; dz = z - PL.rimewall.z; r = Math.sqrt(dx * dx + dz * dz);
    if (r < 640) {
      const a = Math.atan2(dz, dx);
      const south = ss(0.55, 1.25, Math.sin(a) + 0.25 * w1 + 0.35);
      const g = 1 - Math.abs(n2(a * 5.2 + 2 * w1, r * 0.0042));
      const gully = ss(0.8, 0.98, g) * ss(110, 220, r) * ss(520, 360, r);
      const crest = ridge2(x * 0.0052 + 11, z * 0.0052 - 4, 5);
      const rim = Math.exp(-Math.pow((r - 335) / (r < 335 ? 118 : 165), 2));
      let v = 120 + 14 * n2(x * 0.008, z * 0.008) + 24 * ss(90, 230, r);
      v += (112 + 150 * crest) * rim * (1 - south * 0.93);
      v -= 24 * gully * rim;
      // thin beds of rock, like stacked pages
      const b = v / 7, bf = Math.floor(b);
      v = lerp(v, (bf + ss(0.35, 0.9, b - bf)) * 7, 0.75 * ss(150, 185, v));
      const mix = ss(430, 630, r);
      h = lerp(v, h, mix);
      soft = lerp(v, soft, mix);
      if (mix < 0.6) {
        T.rock = 0.9;
        T.amber *= mix;
        T.bare = ss(168, 206, v + 16 * n2(x * 0.02, z * 0.02));
        T.snow = gully * ss(150, 172, v) + ss(300, 326, v + 10 * n2(x * 0.03, z * 0.03));
      }
    }

    // Kettle Hollow: a stepped ochre bowl
    dx = x - PL.kettle.x; dz = z - PL.kettle.z;
    const kx = dx * 0.94 + dz * 0.34, kz = dz * 1.12 - dx * 0.3;
    r = Math.sqrt(kx * kx + kz * kz);
    if (r < 300) {
      const rn = r + 15 * n2(x * 0.014 + 5, z * 0.014) + 5 * n2(x * 0.05, z * 0.05);
      const rim = 140 + 9 * n2(x * 0.01, z * 0.01);
      let v = 97 + (rim - 97) * ss(62, 126, rn);
      const st = v / 3, sf = Math.floor(st);
      v = lerp(v, (sf + ss(0.4, 0.9, st - sf)) * 3, 0.9);
      v += 8 * ss(22, 8, r) - 5 * ss(9, 4, r);
      v = lerp(v, rim - 18 * ss(130, 230, rn), ss(122, 136, rn));
      h = lerp(v, h, ss(190, 292, r));
      T.dry = ss(168, 118, rn);
      T.bare = Math.max(T.bare, ss(146, 128, rn));
      T.clear = Math.max(T.clear, ss(150, 130, rn) * ss(-20, -60, kx - kz * 0.4));
      T.amber *= ss(150, 250, r);
    }

    // The Great Wick stands on a low rise in the western woods
    dx = x - PL.greatwick.x; dz = z - PL.greatwick.z; r = Math.sqrt(dx * dx + dz * dz);
    if (r < 230) {
      h = lerp(98 - 12 * ss(44, 150, r) + 3 * n2(x * 0.03, z * 0.03) * ss(40, 80, r), h, ss(140, 225, r));
      T.clear = Math.max(T.clear, ss(62, 46, r));
      T.amber *= ss(120, 220, r);
    }

    // paths ease the steps away and keep the trees back
    const p = pathDist(x, z);
    T.path = 0;
    if (p < 22) {
      const inFjord = q < 60 ? 1 : 0;
      if (!inFjord && T.wall === 0) h = lerp(soft < 66 ? h : Math.min(soft, h + 12), h, ss(4, 20, p));
      const wob = p + 1.1 * n2(x * 0.16, z * 0.16);
      T.path = h > 66 ? ss(2.9, 2.1, wob) : 0;
      T.clear = Math.max(T.clear, ss(8, 5, p));
    }

    for (const s of SITES) {
      const sx = x - s[0], sz = z - s[1], d2 = sx * sx + sz * sz;
      if (d2 < (s[2] + 6) * (s[2] + 6)) T.clear = Math.max(T.clear, ss(s[2] + 6, s[2], Math.sqrt(d2)));
    }

    if (h > 63.2 && h < 65.6) h = h > 64.4 ? 65.6 : 63.2;
    if (h > 372) h = 372;
    if (h < 6) h = 6;
    T.h = h;
    T.cool = ss(118, 170, h + 18 * big);

    // woods
    let f = ss(-0.16, 0.16, fbm2(x * 0.0055 + 5, z * 0.0055, 3) + (T.cool > 0.2 ? 0.05 : 0));
    f *= ss(66.5, 70, h) * ss(236, 196, h + 14 * n2(x * 0.03, z * 0.03));
    f *= 1 - T.clear;
    f *= 1 - 0.75 * T.bare;
    f *= 1 - T.fall;
    T.forest = f;
    return T;
  }
  LL.terrain = terrain;
  LL.heightAt = (x, z) => terrain(x, z).h;
}
