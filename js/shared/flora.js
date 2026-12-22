// Where trees and bushes grow. The trees themselves are modelled in js/gfx/trees.js
function LL_FLORA(LL) {
  "use strict";
  const { hash, n2, ss, terrain } = LL;

  // h and r are the height and crown radius at scale 1, trunk is its half-width
  const TREES = (LL.TREES = [
    { key: "firA", h: 36, r: 6.6, trunk: 0.8 },
    { key: "firB", h: 29, r: 6.0, trunk: 0.7 },
    { key: "firC", h: 41, r: 5.2, trunk: 0.8 },
    { key: "snag", h: 24, r: 3.0, trunk: 0.7 },
    { key: "broadA", h: 24, r: 9.0, trunk: 1.0 },
    { key: "broadB", h: 20, r: 8.0, trunk: 0.9 },
    { key: "birchA", h: 27, r: 5.6, trunk: 0.6 },
    { key: "birchB", h: 23, r: 6.0, trunk: 0.6 },
    { key: "amberA", h: 9, r: 6.4, trunk: 0 },
    { key: "amberB", h: 7, r: 5.0, trunk: 0 },
    { key: "shrubA", h: 4.4, r: 3.2, trunk: 0 },
    { key: "shrubB", h: 3.2, r: 2.6, trunk: 0 },
    { key: "blushA", h: 27, r: 14.0, trunk: 1.5 },
    { key: "blushB", h: 23, r: 12.5, trunk: 1.4 },
    { key: "blushC", h: 16, r: 8.0, trunk: 0.9 },
    { key: "willow", h: 25, r: 13.0, trunk: 1.5 },
    { key: "rowan", h: 19, r: 7.4, trunk: 0.8 },
  ]);
  const K = (LL.KIND = {});
  TREES.forEach((t, i) => { t.id = i; K[t.key] = i; });

  const f01 = (x, z, s) => hash(x, z, s) / 4294967296;
  const GT = 9, GS = 6;

  // Calls cb(x, y, z, kind, scale, turn, tint, key) for everything rooted in the box.
  LL.eachTree = function (x0, z0, x1, z1, lod, cut, cb) {
    const thin = lod >= 4 ? 0.62 : 1; // far away: fewer, slightly larger
    for (let gz = Math.floor(z0 / GT); gz * GT < z1; gz++) {
      for (let gx = Math.floor(x0 / GT); gx * GT < x1; gx++) {
        const x = Math.floor((gx + 0.1 + 0.8 * f01(gx, gz, 1)) * GT) + 0.5;
        const z = Math.floor((gz + 0.1 + 0.8 * f01(gx, gz, 2)) * GT) + 0.5;
        if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
        const u = f01(gx, gz, 3);
        if (u > 0.86 * thin) continue;
        const T = terrain(x, z);
        if (T.forest < 0.02 || u > T.forest * 0.86 * thin) continue;
        const h = T.h, amber = T.amber, blush = T.blush, cool = T.cool, q = T.q, dry = T.dry;
        const v = f01(gx, gz, 4), w = f01(gx, gz, 5);
        let kind;
        const firness = Math.max(ss(-0.34, 0.12, n2(x * 0.0038 + 70, z * 0.0038)), cool, q < 260 ? 0.85 : 0);
        if (blush > 0.42) kind = v < 0.4 ? K.blushC : v < 0.7 ? K.blushB : K.blushA;
        else if (amber > 0.5 && v < 0.42) kind = v < 0.2 ? K.birchA : v < 0.34 ? K.birchB : K.rowan;
        else if (w < firness) kind = v < 0.42 ? K.firA : v < 0.72 ? K.firB : v < 0.975 ? K.firC : K.snag;
        else kind = v < 0.44 ? K.broadA : v < 0.82 ? K.broadB : K.birchA;
        if (blush > 0.42 && w > 0.5) continue; // blossom trees need room
        const h2 = terrain(x + 2, z).h, h3 = terrain(x, z + 2).h;
        if (Math.abs(h2 - h) > 4.5 || Math.abs(h3 - h) > 4.5) continue;
        const key = gx + "," + gz;
        if (cut && cut.has(key)) continue;
        let s = 0.68 + 0.62 * f01(gx, gz, 6) * f01(gx, gz, 7) + 0.18 * f01(gx, gz, 7);
        s *= (1 - 0.32 * ss(170, 236, h)) * (dry > 0.2 ? 0.8 : 1) * (lod >= 4 ? 1.18 : 1);
        cb(x, Math.round(h), z, kind, s, f01(gx, gz, 8) * 6.2832, f01(gx, gz, 9), key);
      }
    }
    if (lod > 2) return;
    for (let gz = Math.floor(z0 / GS); gz * GS < z1; gz++) {
      for (let gx = Math.floor(x0 / GS); gx * GS < x1; gx++) {
        const u = f01(gx, gz, 21);
        if (u > 0.62) continue;
        const x = Math.floor((gx + f01(gx, gz, 22)) * GS) + 0.5;
        const z = Math.floor((gz + f01(gx, gz, 23)) * GS) + 0.5;
        if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
        const T = terrain(x, z);
        if (T.h < 67 || T.path > 0.1 || T.fall || T.snow > 0.4) continue;
        const room = 1 - T.clear;
        let d = 0.035 + 0.1 * T.forest + 0.16 * T.moor * (1 - T.forest);
        const isAmber = T.amber > 0.42;
        if (isAmber) d += 0.34 * T.amber * (1 - 0.35 * T.forest);
        if (T.dry > 0.2) d = 0.05 + 0.34 * ss(-10, 70, x - 800 + (z - 700) * 0.5) * room;
        else d *= room * (1 - 0.8 * T.blush);
        d *= 1 - 0.7 * T.bare;
        if (u > d) continue;
        const h = T.h, dry = T.dry;
        if (Math.abs(terrain(x + 1, z).h - h) > 3.2) continue;
        const key = "s" + gx + "," + gz;
        if (cut && cut.has(key)) continue;
        const v = f01(gx, gz, 24);
        let kind = v < 0.5 ? K.shrubA : K.shrubB;
        if (isAmber && dry < 0.2 && v < 0.62) kind = v < 0.34 ? K.amberA : K.amberB;
        cb(x, Math.round(h), z, kind, 0.6 + 0.75 * f01(gx, gz, 25), f01(gx, gz, 26) * 6.2832, f01(gx, gz, 27), key);
      }
    }
  };
}
