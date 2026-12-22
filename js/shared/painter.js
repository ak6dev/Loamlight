// Paints the leaves, needles and grass. Runs in background workers, several boards at once.
// Every picture is drawn by this code; nothing is loaded from a file.
function LL_PAINTER(LL) {
  "use strict";
  const TAU = Math.PI * 2;

  // ---- brushes
  const lim = (v) => Math.round(LL.clamp(v, 0, 1) * 255);
  const board = (N) => {
    let c;
    if (typeof OffscreenCanvas !== "undefined") c = new OffscreenCanvas(N, N);
    else { c = document.createElement("canvas"); c.width = c.height = N; }
    const g = c.getContext("2d", { willReadFrequently: true });
    g.scale(N / 1024, N / 1024); // all painting is done as if the board were 1024 wide
    g.lineCap = "round";
    return g;
  };
  // one tapering blade of grass, bent a little; red tone, green height, blue dryness
  function blade(g, x, y, a, len, w, bend, k, dry, v) {
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    const mx = x + dx * len * 0.55 + nx * bend, my = y + dy * len * 0.55 + ny * bend, ex = x + dx * len + nx * bend * 2.2, ey = y + dy * len + ny * bend * 2.2;
    const q = g.createLinearGradient(x, y, ex, ey);
    q.addColorStop(0, `rgb(${lim(v * 0.42)},${lim(k * 0.55)},${lim(dry)})`);
    q.addColorStop(0.45, `rgb(${lim(v * 0.86)},${lim(k * 0.8 + 0.1)},${lim(dry)})`);
    q.addColorStop(1, `rgb(${lim(v * 1.16)},${lim(k + 0.12)},${lim(dry)})`);
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(x - nx * w, y - ny * w);
    g.quadraticCurveTo(mx - nx * w * 0.9, my - ny * w * 0.9, ex, ey);
    g.quadraticCurveTo(mx + nx * w * 0.9, my + ny * w * 0.9, x + nx * w, y + ny * w);
    g.fill();
  }
  // paints a shape again on the far side when it crosses an edge, so the tile has no seam
  function wrapped(x, y, reach, fn) {
    for (const ox of x < reach ? [0, 1024] : x > 1024 - reach ? [0, -1024] : [0]) for (const oy of y < reach ? [0, 1024] : y > 1024 - reach ? [0, -1024] : [0]) fn(x + ox, y + oy);
  }
  const GROUND = {
    // a sward seen from above: tufts that spread from their roots, and loose blades between
    turf(g, r) {
      g.fillStyle = "rgb(30,0,60)";
      g.fillRect(0, 0, 1024, 1024);
      for (let k = 0; k < 5; k++) {
        const q = k / 4, lift = 0.24 + 0.62 * q;
        for (let i = 0; i < 620; i++) {
          const x = r() * 1024, y = r() * 1024, a = r() * TAU, l = 46 + r() * 62, d = r();
          wrapped(x, y, 150, (X, Y) => blade(g, X, Y, a, l, 3.4 + 2.2 * d, (d - 0.5) * 36, lift * 0.9, 0.18 + 0.5 * d * d, 0.30 + 0.42 * q + 0.2 * d));
        }
        for (let i = 0; i < 58; i++) {
          const cx = r() * 1024, cy = r() * 1024, n = 13 + (r() * 12) | 0, dry = r() * r(), a0 = r() * TAU;
          for (let j = 0; j < n; j++) {
            const a = a0 + (j / n) * TAU + (r() - 0.5) * 0.7, l = 62 + r() * 74, s = r() * 12, b = (r() - 0.5) * 44, v = 0.34 + 0.44 * q + 0.22 * r(), w = 3.6 + 2.6 * r();
            wrapped(cx, cy, 170, (X, Y) => blade(g, X + Math.cos(a) * s, Y + Math.sin(a) * s, a, l, w, b, lift, 0.1 + 0.8 * dry, v));
          }
        }
      }
    },
    // the cut side of a sward: four rows of standing blades, one row to a block
    edge(g, r) {
      g.fillStyle = "rgb(26,0,70)";
      g.fillRect(0, 0, 1024, 1024);
      for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) for (let i = 0; i < 74; i++) {
        const x = r() * 1024, y = (row + 1) * 256 + 14 - k * 22 + r() * 34, a = -Math.PI / 2 + (r() - 0.5) * 0.75, l = 130 + r() * 105, d = r(), b = (d - 0.5) * 34, w = 4.6 + 3 * r(), v = 0.32 + 0.17 * k + 0.16 * r();
        wrapped(x, y, 260, (X, Y) => blade(g, X, Y, a, l, w, b, 0.2 + 0.2 * k, 0.1 + 0.7 * d * d * d, v));
      }
    },
    // small overlapping leaves, for hedges and moss
    leafy(g, r) {
      g.fillStyle = "rgb(24,0,40)";
      g.fillRect(0, 0, 1024, 1024);
      for (let k = 0; k < 5; k++) for (let i = 0; i < 560; i++) {
        const x = r() * 1024, y = r() * 1024, a = r() * TAU, l = 34 + r() * 30, w = l * (0.25 + 0.1 * r()), v = 0.24 + 0.15 * k + 0.16 * r(), h = 0.15 + 0.17 * k + 0.08 * r(), d = r();
        wrapped(x, y, 80, (X, Y) => {
          const c = Math.cos(a), s = Math.sin(a), q = g.createLinearGradient(X + s * w, Y - c * w, X - s * w, Y + c * w);
          q.addColorStop(0, `rgb(${lim(v * 1.15)},${lim(h - 0.05)},${lim(d)})`);
          q.addColorStop(0.48, `rgb(${lim(v)},${lim(h + 0.06)},${lim(d)})`);
          q.addColorStop(0.52, `rgb(${lim(v * 0.74)},${lim(h + 0.06)},${lim(d)})`);
          q.addColorStop(1, `rgb(${lim(v * 0.84)},${lim(h - 0.05)},${lim(d)})`);
          g.fillStyle = q;
          g.beginPath();
          g.moveTo(X, Y);
          g.bezierCurveTo(X + c * l * 0.25 + s * w, Y + s * l * 0.25 - c * w, X + c * l * 0.7 + s * w * 0.85, Y + s * l * 0.7 - c * w * 0.85, X + c * l, Y + s * l);
          g.bezierCurveTo(X + c * l * 0.7 - s * w * 0.85, Y + s * l * 0.7 + c * w * 0.85, X + c * l * 0.25 - s * w, Y + s * l * 0.25 + c * w, X, Y);
          g.fill();
        });
      }
    },
  };
  // ---- leaves and needles. Each picture is painted twice from the same dice: once for
  // light and dark, once for the way every leaf is turned. Stored as tone, turn x, turn y, shape.
  function painter(N) {
    const P = { g: null, turn: false, r: null };
    const grey = (v) => { const k = lim(v); return `rgb(${k},${k},${k})`; };
    const way = (x, y) => `rgb(${lim(x * 0.5 + 0.5)},${lim(y * 0.5 + 0.5)},128)`;
    P.line = (x0, y0, x1, y1, w, v, bx, by) => {
      const g = P.g;
      g.strokeStyle = P.turn ? way(bx || 0, by || 0) : grey(v);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      if (P.mid) g.quadraticCurveTo(P.mid[0], P.mid[1], x1, y1);
      else g.lineTo(x1, y1);
      g.stroke();
    };
    // form: 0 slender, 1 oval, 2 round, 3 heart
    P.leaf = (x, y, a, len, wid, v, form) => {
      const g = P.g, r = P.r, tx = (r() - 0.5) * 0.9, ty = (r() - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a), curl = (r() - 0.5) * wid * 0.7;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      const q = g.createLinearGradient(0, -wid, 0, wid);
      if (P.turn) {
        // the two halves of a leaf lean away from the middle rib
        const lean = 0.42, one = [s * lean + tx, -c * lean + ty], two = [-s * lean + tx, c * lean + ty];
        q.addColorStop(0, way(...one)); q.addColorStop(0.47, way(...one)); q.addColorStop(0.53, way(...two)); q.addColorStop(1, way(...two));
      } else {
        q.addColorStop(0, grey(v + 0.10)); q.addColorStop(0.46, grey(v + 0.03)); q.addColorStop(0.5, grey(v + 0.16)); q.addColorStop(0.54, grey(v - 0.09)); q.addColorStop(1, grey(v - 0.03));
      }
      g.fillStyle = q;
      g.beginPath();
      g.moveTo(0, 0);
      const w = wid;
      if (form === 3) { g.bezierCurveTo(-len * 0.16, -w * 1.25, len * 0.5, -w * 1.2, len, curl); g.bezierCurveTo(len * 0.5, w * 1.2, -len * 0.16, w * 1.25, 0, 0); }
      else if (form === 2) { g.bezierCurveTo(len * 0.1, -w * 1.3, len * 0.72, -w * 1.15, len, curl * 0.6); g.bezierCurveTo(len * 0.72, w * 1.15, len * 0.1, w * 1.3, 0, 0); }
      else if (form === 1) { g.bezierCurveTo(len * 0.22, -w * 1.15, len * 0.68, -w * 1.1, len, curl); g.bezierCurveTo(len * 0.68, w * 1.1, len * 0.22, w * 1.15, 0, 0); }
      else { g.bezierCurveTo(len * 0.3, -w * 1.2, len * 0.62, -w * 0.9, len, curl * 1.4); g.bezierCurveTo(len * 0.62, w * 0.9, len * 0.3, w * 1.2, 0, 0); }
      g.fill();
      if (!P.turn && len > 60) {
        // veins, and a darker foot where the leaf meets its stalk
        g.strokeStyle = grey(v - 0.13);
        g.lineWidth = 1.6;
        g.globalAlpha = 0.5;
        g.beginPath();
        for (let i = 1; i < 5; i++) for (const k of [-1, 1]) { const t = i / 5.4; g.moveTo(len * t, curl * t * t); g.lineTo(len * (t + 0.17), k * w * 0.74 * Math.sin(Math.min(1, t + 0.2) * Math.PI) + curl * t); }
        g.stroke();
        const f = g.createLinearGradient(0, 0, len * 0.55, 0);
        f.addColorStop(0, "rgba(0,0,0,0.42)");
        f.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-atop";
        g.fillStyle = f;
        g.fillRect(-len * 0.2, -w * 1.4, len * 0.8, w * 2.8);
        g.globalCompositeOperation = "source-over";
      }
      g.restore();
    };
    P.flower = (x, y, R, v, b0) => {
      const g = P.g, r = P.r, tx = (r() - 0.5) * 0.7, ty = (r() - 0.5) * 0.7;
      for (let p = 0; p < 5; p++) {
        const b = b0 + p * (TAU / 5), c = Math.cos(b), s = Math.sin(b);
        g.save();
        g.translate(x, y);
        g.rotate(b);
        if (P.turn) g.fillStyle = way(c * 0.45 + tx, s * 0.45 + ty);
        else { const q = g.createLinearGradient(0, 0, R, 0), k = v + (p & 1 ? 0.05 : -0.04); q.addColorStop(0, grey(k - 0.34)); q.addColorStop(0.38, grey(k)); q.addColorStop(1, grey(k + 0.14)); g.fillStyle = q; }
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(R * 0.25, -R * 0.62, R * 0.95, -R * 0.55, R * 0.9, -R * 0.06);
        g.lineTo(R * 0.82, 0);
        g.lineTo(R * 0.9, R * 0.06);
        g.bezierCurveTo(R * 0.95, R * 0.55, R * 0.25, R * 0.62, 0, 0);
        g.fill();
        g.restore();
      }
      if (!P.turn) { g.fillStyle = grey(0.04); g.beginPath(); g.arc(x, y, R * 0.15, 0, TAU); g.fill(); }
    };
    return P;
  }
  // a twig from the middle outwards with something growing along it
  function twig(P, a, reach, step, wood, grow) {
    const r = P.r, bow = (r() - 0.5) * 0.9, n = Math.max(2, Math.round(reach / step));
    let x = 512, y = 512, b = a - bow * 0.5;
    for (let i = 0; i < n; i++) {
      const nx = x + Math.cos(b) * step, ny = y + Math.sin(b) * step;
      if (wood) P.line(x, y, nx, ny, wood * (1.2 - i / n), 0.05);
      x = nx; y = ny; b += bow / n;
      grow(x, y, b, i / (n - 1), i);
    }
  }
  const FOLIAGE = {
    spray(P) {
      for (let k = 0; k < 19; k++) {
        const q = k / 18, long = P.r() < 0.55;
        twig(P, k * 2.39996 + P.r() * 0.9, long ? 300 + 125 * P.r() : 150 + 120 * P.r(), 50, 5, (x, y, b, t) => {
          for (const s of [-1, 1]) P.leaf(x, y, b + s * (0.95 - 0.35 * t) + (P.r() - 0.5) * 0.4, 86 + 34 * P.r(), 21 + 7 * P.r(), 0.26 + 0.42 * q + 0.24 * P.r(), 1);
          if (t > 0.99) P.leaf(x, y, b, 108, 25, 0.42 + 0.4 * q, 1);
        });
      }
    },
    shrub(P) {
      for (let k = 0; k < 19; k++) {
        const q = k / 18, long = P.r() < 0.55;
        twig(P, k * 2.39996 + P.r() * 0.9, long ? 300 + 120 * P.r() : 140 + 120 * P.r(), 40, 5, (x, y, b, t) => {
          for (const s of [-1, 1]) P.leaf(x, y, b + s * (0.72 - 0.25 * t) + (P.r() - 0.5) * 0.35, 92 + 30 * P.r(), 14 + 5 * P.r(), 0.26 + 0.42 * q + 0.24 * P.r(), 0);
          if (t > 0.99) P.leaf(x, y, b, 104, 17, 0.44 + 0.4 * q, 0);
        });
      }
    },
    round(P) {
      for (let k = 0; k < 17; k++) {
        const q = k / 16;
        twig(P, k * 2.39996 + P.r() * 0.9, P.r() < 0.4 ? 160 + 130 * P.r() : 300 + 130 * P.r(), 54, 3.4, (x, y, b, t) => {
          for (const s of [-1, 1]) {
            const a = b + s * (0.8 + 0.7 * P.r()), l = 16 + 10 * P.r(), X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l;
            P.line(x, y, X, Y, 2.4, 0.12);
            P.leaf(X, Y, a + (P.r() - 0.5) * 0.9, 58 + 20 * P.r(), 20 + 6 * P.r(), 0.24 + 0.44 * q + 0.28 * P.r(), 2);
          }
        });
      }
    },
    blossom(P) {
      for (let k = 0; k < 9; k++) twig(P, k * 2.39996 + 0.4, 380, 60, 6, () => 0);
      for (let k = 0; k < 14; k++) { const a = P.r() * TAU, d = 250 + 190 * P.r(); P.leaf(512 + Math.cos(a) * d, 512 + Math.sin(a) * d, a + (P.r() - 0.5), 62 + 20 * P.r(), 14, 0.02 + 0.06 * P.r(), 0); }
      for (let k = 0; k < 4; k++) for (let i = 0; i < 46; i++) {
        const a = P.r() * TAU, d = Math.sqrt(P.r()) * (440 - 26 * k);
        P.flower(512 + Math.cos(a) * d, 512 + Math.sin(a) * d, 33 + 15 * P.r(), 0.36 + 0.15 * k + 0.14 * P.r(), P.r() * TAU);
      }
    },
    strand(P) {
      for (const X of [120, 268, 420, 566, 724, 880]) {
        const b = P.r() * 6, len = 24 + P.r() * 10;
        let px = X, py = 0;
        for (let i = 0; i < len; i++) {
          const y = (i + 1) * 30, nx = X + Math.sin(i * 0.2 + b) * 26;
          P.line(px, py, nx, y, 3.4, 0.14);
          for (const s of [-1, 1]) P.leaf(nx, y, Math.PI / 2 - s * (0.34 + 0.4 * P.r()), 96 * (1.1 - (0.5 * i) / len), 10.5, 0.26 + P.r() * 0.6, 0);
          px = nx; py = y;
        }
      }
    },
    ivy(P) {
      for (let k = 0; k < 4; k++) for (let i = 0; i < 26; i++) {
        const a = P.r() * TAU, d = Math.sqrt(P.r()) * 370, l = 88 + 44 * P.r();
        P.leaf(512 + Math.cos(a) * d, 512 + Math.sin(a) * d, P.r() * TAU, l, l * 0.42, 0.24 + 0.15 * k + 0.2 * P.r(), 3);
      }
    },
    // a flat spray of fir: one shoot from left to right, side shoots, needles on all of them.
    // The card it goes on is 0.62 as wide as it is long, so it is painted stretched.
    sprig(P) {
      const g = P.g, r = P.r, K = 1 / 0.62;
      g.save();
      g.translate(0, 512);
      g.scale(1, K);
      const shoot = (x0, y0, x1, y1, len, v, thick) => {
        const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), a = Math.atan2(dy, dx), n = Math.round(l / 4.4);
        P.line(x0, y0, x1, y1, thick, 0.16);
        for (let i = 0; i < n; i++) {
          const t = (i + r()) / n, x = x0 + dx * t, y = y0 + dy * t, k = len * (1.06 - 0.4 * t) * (0.8 + 0.4 * r());
          for (const s of [-1, 1]) {
            const b = a + s * (0.62 + 0.5 * r()), c = Math.cos(b), q = Math.sin(b);
            P.line(x, y, x + c * k, y + q * k, 2.9, v + (r() - 0.5) * 0.34 + 0.16 * t, q * 0.7 + (r() - 0.5) * 0.5, -c * 0.4 + s * 0.3);
          }
        }
      };
      const sides = 11;
      for (let i = 0; i < sides; i++) for (const s of i & 1 ? [1, -1] : [-1, 1]) {
        const t = (i + 0.35 * r()) / sides, x = 14 + t * 850, L = (318 * Math.pow(1 - t, 0.85) + 44) * (0.74 + 0.36 * r()), a = s * (0.92 - 0.3 * t + (r() - 0.5) * 0.2);
        const X = x + Math.cos(a) * L, Y = Math.sin(a) * L, bow = 0.13 * L;
        P.mid = null;
        shoot(x, 0, x + Math.cos(a) * L * 0.55 + bow * 0.1, Y * 0.56, 27, 0.24 + 0.2 * r(), 5);
        shoot(x + Math.cos(a) * L * 0.55 + bow * 0.1, Y * 0.56, X + bow, Y * 0.94, 25, 0.38 + 0.24 * r(), 3.4);
      }
      for (let k = 0; k < 2; k++) { shoot(0, 0, 500, 6, 30, 0.40, k ? 0.1 : 7); shoot(500, 6, 975, 0, 28, 0.54, k ? 0.1 : 4.5); }
      g.restore();
    },
  };
  // several small copies on one board, dark behind and light in front: foliage seen from further off
  const FAR = { sprayFar: ["spray", 0.40, 30], shrubFar: ["shrub", 0.42, 28], roundFar: ["round", 0.40, 24], blossomFar: ["blossom", 0.40, 26] };

  // the same board at a few strengths of light; far quicker than a filter on every copy
  const lit = (c, N) => [0.62, 0.74, 0.86, 0.98, 1.1].map((k) => { const g = board(N); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = `brightness(${k})`; g.drawImage(c, 0, 0); return g.canvas; });
  const pick = (set, k) => set[LL.clamp(Math.round((k - 0.62) / 0.12), 0, 4)];

  // paints one picture both ways, from the same dice, and gives back the two boards
  function both(P, N, seed, fn) {
    return [false, true].map((turn) => {
      P.g = board(N);
      P.turn = turn;
      P.mid = null;
      P.r = LL.rng(seed);
      fn(P.g, P.r, turn);
      return P.g.canvas;
    });
  }
  // keys: pictures to paint, in order; a far or bough picture must follow the one it is made of
  LL.paintLeaves = function (keys, N, mips) {
    const P = painter(N), kept = {}, out = [];
    keys.forEach((key) => {
      const seed = 2024 + LL.LEAVES[key] * 37;
      let boards;
      if (FAR[key]) {
        const [from, size, n] = FAR[key], tone = lit(kept[from][0], N);
        boards = both(P, N, seed, (g, r, turn) => {
          for (let i = 0; i < n; i++) {
            const q = i / (n - 1), a = i * 2.39996, d = Math.sqrt(((i * 7) % n) / n) * 512 * (1 - size * 0.92), s = 1024 * size * (0.85 + 0.3 * r());
            g.save();
            g.translate(512 + Math.cos(a) * d, 512 + Math.sin(a) * d);
            g.rotate(r() * TAU);
            g.drawImage(turn ? kept[from][1] : pick(tone, 0.62 + 0.5 * q), -s / 2, -s / 2, s, s);
            g.restore();
          }
        });
      } else if (key === "bough") {
        // a whole branch of fir, made of the same sprigs
        const tone = lit(kept.sprig[0], N);
        boards = both(P, N, seed, (g, r, turn) => {
          const put = (x, y, a, l, k) => { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(turn ? kept.sprig[1] : pick(tone, k), 0, -l * 0.31, l, l * 0.62); g.restore(); };
          g.save();
          g.translate(0, 512);
          g.scale(1, 1 / 0.62);
          for (let i = 0; i < 15; i++) for (const s of i & 1 ? [1, -1] : [-1, 1]) { const u = i / 15; put(10 + u * 780, 0, s * (0.95 - 0.35 * u + (r() - 0.5) * 0.24), (330 * Math.pow(1 - u, 0.8) + 110) * (0.72 + 0.42 * r()), 0.68 + 0.3 * u + 0.18 * r()); }
          for (let i = 0; i < 6; i++) put(20 + i * 130, 0, (r() - 0.5) * 0.3, 330 - i * 14, 0.86 + 0.24 * r());
          g.restore();
        });
      } else boards = both(P, N, seed, () => FOLIAGE[key](P));
      kept[key] = boards;
      out.push({ key, sizes: shrink(...boards, N, mips) });
    });
    return out;
  };
  LL.paintGround = function (key, N) {
    const g = board(N);
    GROUND[key](g, LL.rng(7100 + LL.SURF[key]));
    return new Uint8Array(g.getImageData(0, 0, N, N).data.buffer);
  };

  // Smaller and smaller copies. Colour is averaged by how solid each spot is, so edges stay
  // clean, and each size is made as leafy as the first, or distant trees would go bald.
  function shrink(one, two, N, mips) {
    const read = (c) => c.getContext("2d").getImageData(0, 0, N, N).data, A = read(one), B = read(two), first = new Uint8Array(N * N * 4), out = [first];
    let sw = 0, s0 = 0;
    for (let i = 0; i < A.length; i += 4) { const w = A[i + 3]; sw += w; s0 += A[i] * w; }
    const mean = s0 / sw;
    for (let i = 0; i < A.length; i += 4) {
      const w = A[i + 3];
      if (w > 6) { first[i] = A[i]; first[i + 1] = B[i]; first[i + 2] = B[i + 1]; } else { first[i] = mean; first[i + 1] = first[i + 2] = 128; }
      first[i + 3] = w;
    }
    const count = new Uint32Array(256), leafy = (d) => { count.fill(0); for (let i = 3; i < d.length; i += 4) count[d[i]]++; };
    leafy(first);
    let want = 0;
    for (let i = 128; i < 256; i++) want += count[i];
    want /= N * N;
    let src = first, n = N;
    for (let m = 1; m < mips; m++) {
      const h = n >> 1, d = new Uint8Array(h * h * 4), row = n * 4;
      for (let y = 0; y < h; y++) for (let x = 0, o = y * h * 4, i = y * 2 * row; x < h; x++, o += 4, i += 8) {
        const a = src[i + 3], b = src[i + 7], c = src[i + row + 3], e = src[i + row + 7], s = a + b + c + e;
        if (s) for (let k = 0; k < 3; k++) d[o + k] = (src[i + k] * a + src[i + 4 + k] * b + src[i + row + k] * c + src[i + row + 4 + k] * e) / s;
        else for (let k = 0; k < 3; k++) d[o + k] = (src[i + k] + src[i + 4 + k] + src[i + row + k] + src[i + row + 4 + k]) >> 2;
        d[o + 3] = (s + 2) >> 2;
      }
      leafy(d);
      let cut = 255, sum = 0;
      while (cut > 1 && (sum += count[cut]) < want * h * h) cut--;
      const k = LL.clamp(128 / cut, 1, 5), up = d.slice();
      if (k > 1.01) for (let i = 3; i < up.length; i += 4) up[i] = Math.min(255, up[i] * k);
      out.push(up);
      src = d;
      n = h;
    }
    return out;
  }
}
