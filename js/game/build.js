// Gathering and building. Gather a pattern once and you know it for good.
(function (LL) {
  "use strict";
  const { M, MAT, OPAQUE, PROP } = LL;
  const REACH = 15;
  const START = ["loam", "turf", "honey", "cobble", "lamp"];

  class Builder {
    constructor(game) {
      this.g = game;
      this.known = new Set(START.map((k) => M[k]));
      this.slots = [M.honey, M.cobble, M.turf, M.loam, M.lamp, 0, 0, 0];
      this.slot = 0;
      this.brush = 1;
      this.free = false;
      this.aim = null;
      this.wait = 0;
      this.undo = [];
      this.chips = [];
      this.felling = null;
      this.saplings = []; // still growing: tree plus age
      this.fading = []; // felled: tree plus time left
    }
    get held() { return this.slots[this.slot]; }

    // which blocks a brush covers, for taking away or for adding
    cells(h, add) {
      const n = this.brush, out = [], N = [h.nx, h.ny, h.nz], P = [h.x, h.y, h.z];
      if (!N[0] && !N[1] && !N[2]) N[1] = 1;
      const lo = [0, 0, 0];
      for (let a = 0; a < 3; a++) {
        if (N[a]) lo[a] = add ? (N[a] > 0 ? P[a] + 1 : P[a] - n) : N[a] > 0 ? P[a] - n + 1 : P[a];
        else lo[a] = P[a] - Math.floor((n - 1) / 2);
      }
      for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out.push([lo[0] + x, lo[1] + y, lo[2] + z]);
      out.lo = lo;
      return out;
    }
    update(dt, inp, eye, dir) {
      const g = this.g, w = g.world;
      this.wait -= dt;
      if (inp.wheel) {
        if (g.input.keys.has("ShiftLeft")) this.brush = LL.clamp(this.brush - inp.wheel, 1, 4);
        else this.slot = (this.slot + inp.wheel + 80) % 8;
        g.audio.tick();
      }
      for (let i = 1; i <= 8; i++) if (inp.pressed.has("Digit" + i)) { this.slot = i - 1; g.audio.tick(); }
      if (inp.pressed.has("BracketRight")) { this.brush = Math.min(4, this.brush + 1); g.audio.tick(); }
      if (inp.pressed.has("BracketLeft")) { this.brush = Math.max(1, this.brush - 1); g.audio.tick(); }
      if (inp.pressed.has("KeyZ")) this.stepBack();

      let h = w.cast(eye, dir, REACH, false);
      this.aim = h;
      this.tree = h && h.m === M.ghost ? w.treeNear(h.x + 0.5, h.z + 0.5, 3) : null;
      // bushes have no trunk to bump into: look for one near where the player points
      if (!this.tree && h && h.ny > 0) {
        const t = w.treeNear(h.x + 0.5, h.z + 0.5, 1.6, true);
        if (t && !LL.TREES[t.kind].trunk) this.bush = t;
        else this.bush = null;
      } else this.bush = null;

      if (inp.clicks.includes(1)) this.pick(h);
      const take = inp.left || inp.clicks.includes(0), put = inp.right || inp.clicks.includes(2);
      if (take && this.tree) {
        // a whole tree takes a moment
        if (!this.felling || this.felling.key !== this.tree.key || this.felling.x !== this.tree.x) this.felling = Object.assign({ t: 0 }, this.tree);
        this.felling.t += dt;
        if (Math.floor(this.felling.t * 5) !== Math.floor((this.felling.t - dt) * 5)) { g.audio.hit(M.oakbark); this.burst(h.x + 0.5, h.y + 0.5, h.z + 0.5, M.oakbark, 4); }
        if (this.felling.t > 0.85) { this.fell(this.felling); this.felling = null; this.wait = 0.4; }
        return;
      }
      this.felling = null;
      if (this.wait > 0) return;
      if (take && h && h.m !== M.ghost) { if (this.bush && inp.clicks.includes(0)) this.fell(this.bush); else this.take(h); this.wait = 0.17; }
      else if (put) {
        if (g.life.touch(eye, dir) || g.quest.touch()) { this.wait = 0.5; return; }
        if (h && this.held) { this.put(h); this.wait = 0.17; }
      }
    }
    pick(h) {
      if (!h) return;
      const m = this.tree ? 0 : h.m;
      if (!m || !(this.free || this.known.has(m)) || !MAT[m].name) return;
      const i = this.slots.indexOf(m);
      if (i >= 0) this.slot = i;
      else this.slots[this.slot] = m;
      this.g.audio.tick();
      this.g.ui.satchel();
    }
    take(h) {
      const w = this.g.world, list = [], seen = new Map();
      for (const [x, y, z] of this.cells(h, false)) {
        const m = w.get(x, y, z);
        if (m <= 1 || m === M.ghost || y < 1 || m === M.cold) continue;
        list.push(x, y, z, 0);
        seen.set(m, (seen.get(m) || 0) + 1);
        // plants and lanterns cannot float
        const up = w.get(x, y + 1, z);
        if (PROP[up] && up !== M.lamp && up !== M.vine) list.push(x, y + 1, z, 0);
      }
      if (!list.length) return;
      // water runs into holes dug below the surface beside it
      for (let i = 0; i < list.length; i += 4) {
        const [x, y, z] = [list[i], list[i + 1], list[i + 2]];
        if (y < LL.SEA && [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].some((d) => w.get(x + d[0], y + d[1], z + d[2]) === M.water)) list[i + 3] = M.water;
      }
      this.commit(list);
      let main = 0, best = 0;
      for (const [m, n] of seen) { if (n > best) { best = n; main = m; } this.learn(m); }
      this.g.audio.hit(main);
      this.burst(h.x + 0.5, h.y + 0.5, h.z + 0.5, main, 9);
    }
    put(h) {
      const g = this.g, w = g.world, m = this.held, p = g.player;
      if (MAT[m].tree) return this.plant(h, MAT[m].tree);
      const list = [];
      const cells = PROP[m] ? [[h.x + h.nx, h.y + h.ny, h.z + h.nz]] : this.cells(h, true);
      for (const [x, y, z] of cells) {
        const c = w.get(x, y, z);
        if (c !== 0 && c !== M.water && !PROP[c] && !LL.HIDDEN[c]) continue;
        if (LL.SOLID[m] && x + 1 > p.pos[0] - 0.55 && x < p.pos[0] + 0.55 && z + 1 > p.pos[2] - 0.55 && z < p.pos[2] + 0.55 && y + 1 > p.pos[1] && y < p.pos[1] + 3.5) continue;
        list.push(x, y, z, m);
      }
      if (!list.length) return;
      this.commit(list);
      g.audio.set(m);
    }
    commit(list) {
      const old = this.g.world.set(list);
      if (!old.length) return;
      this.undo.push(old);
      if (this.undo.length > 60) this.undo.shift();
      this.g.save.soon();
      if (list.some((v, i) => i % 4 === 3 && LL.EMIT[v])) this.g.lampsChanged = true;
    }
    stepBack() {
      const u = this.undo.pop();
      if (!u) return;
      // undo in reverse, so overlapping changes land on what was there first
      const r = [];
      for (let i = u.length - 4; i >= 0; i -= 4) r.push(u[i], u[i + 1], u[i + 2], u[i + 3]);
      this.g.world.set(r);
      this.g.audio.tick();
      this.g.save.soon();
      this.g.lampsChanged = true;
    }
    learn(m) {
      const d = MAT[m];
      if (!d || !d.name || !d.group || this.known.has(m)) return;
      this.known.add(m);
      const empty = this.slots.indexOf(0);
      if (empty >= 0) this.slots[empty] = m;
      this.g.ui.toast("Learned " + d.name.toLowerCase(), m);
      this.g.ui.satchel();
      this.g.audio.learn();
      this.g.save.soon();
    }
    fell(t) {
      const g = this.g, kind = LL.TREES[t.kind], fam = kind.key.replace(/[ABC]$/, "");
      g.world.removeTree(t);
      this.fading.push({ x: t.x, y: t.y, z: t.z, s: t.s, kind: t.kind, turn: t.turn, tint: t.tint, left: 0.7 });
      g.audio.fell();
      const leaf = { fir: M.needle, snag: M.firbark, broad: M.broad, birch: M.goldleaf, amber: M.goldleaf, shrub: M.broad, blush: M.blush, willow: M.willow, rowan: M.rowan }[fam];
      const bark = { fir: M.firbark, snag: M.firbark, broad: M.oakbark, birch: M.silverbark, blush: M.oakbark, willow: M.oakbark, rowan: M.oakbark }[fam];
      const seed = { fir: M.seedfir, broad: M.seedbroad, birch: M.seedbirch, blush: M.seedblush, willow: M.seedwillow }[fam];
      const h = kind.h * t.s;
      for (let i = 0; i < 26; i++) this.burst(t.x + (Math.random() - 0.5) * kind.r, t.y + h * (0.3 + 0.6 * Math.random()), t.z + (Math.random() - 0.5) * kind.r, leaf, 1);
      if (bark) { this.learn(bark); this.learn({ [M.firbark]: M.pitch, [M.oakbark]: M.beam, [M.silverbark]: M.ashen }[bark]); }
      this.learn(leaf);
      if (seed) this.learn(seed);
      g.save.soon();
    }
    plant(h, kind) {
      const g = this.g, x = h.x + 0.5, z = h.z + 0.5, y = h.y + 1, on = g.world.get(h.x, h.y, h.z);
      if (h.ny < 1 || !OPAQUE[on]) return g.ui.toast("Seeds need level ground");
      if (g.world.treeNear(x, z, 5)) return g.ui.toast("Too close to another tree");
      const pick = LL.TREES.filter((t) => t.key.startsWith(kind) && t.key !== "snag"), t = pick[Math.floor(Math.random() * pick.length)];
      this.saplings.push({ x, y, z, kind: t.id, s: 0.75 + Math.random() * 0.4, turn: Math.random() * 6.28, tint: Math.random(), age: 0 });
      g.audio.plant();
      this.burst(x, y, z, on, 5);
    }
    // little pieces that fly off
    burst(x, y, z, m, n) {
      const d = MAT[m] || MAT[M.loam], cs = [d.a, d.b, d.c].map((h) => LL.hex(h).map((v) => v / 255));
      for (let i = 0; i < n && this.chips.length < 260; i++) {
        const leaf = d.leaf || PROP[m];
        this.chips.push({ p: [x + (Math.random() - 0.5) * 0.8, y + (Math.random() - 0.5) * 0.8, z + (Math.random() - 0.5) * 0.8],
          v: [(Math.random() - 0.5) * 9, 2 + Math.random() * 7, (Math.random() - 0.5) * 9], c: cs[i % 3], s: leaf ? 0.2 + Math.random() * 0.16 : 0.1 + Math.random() * 0.17,
          leaf, life: leaf ? 1.6 + Math.random() : 0.8 + Math.random() * 0.5, spin: Math.random() * 9, glow: d.glow * 0.8 });
      }
    }
    draw(dt, q) {
      const w = this.g.world;
      for (const c of this.chips) {
        c.life -= dt;
        c.v[1] -= (c.leaf ? 7 : 32) * dt;
        if (c.leaf) for (const a of [0, 1, 2]) c.v[a] *= Math.exp(-2.2 * dt);
        for (const a of [0, 1, 2]) {
          const n = c.p[a] + c.v[a] * dt, t = c.p.slice();
          t[a] = n;
          if (LL.SOLID[Math.max(0, w.get(t[0], t[1], t[2]))]) { c.v[a] *= -0.25; if (a === 1) { c.v[0] *= 0.6; c.v[2] *= 0.6; } } else c.p[a] = n;
        }
        const s = c.s * Math.min(1, c.life * 3);
        q.push().move(c.p[0], c.p[1], c.p[2]).turn(1, c.spin * c.life).turn(0, c.spin * 1.7 * c.life).box(0, 0, 0, s, c.leaf ? s * 0.18 : s, s, c.c, c.glow).pop();
      }
      this.chips = this.chips.filter((c) => c.life > 0);

      // trees growing up and fading out
      const all = [];
      for (const s of this.saplings) {
        s.age += dt / 11;
        const k = Math.min(1, s.age), e = 1 - Math.pow(1 - k, 2.4);
        all.push(Object.assign({}, s, { grow: Math.max(0.03, e * s.s * (1 + 0.05 * Math.sin(k * 20) * (1 - k))) }));
      }
      for (const s of this.saplings.filter((t) => t.age >= 1)) w.addTree({ x: s.x, y: s.y, z: s.z, kind: s.kind, s: s.s, turn: s.turn, tint: s.tint });
      if (this.saplings.some((t) => t.age >= 1)) { this.saplings = this.saplings.filter((t) => t.age < 1); this.g.save.soon(); }
      for (const f of this.fading) { f.left -= dt; all.push(Object.assign({}, f, { grow: f.s * Math.max(0.01, f.left / 0.7) })); }
      this.fading = this.fading.filter((f) => f.left > 0);
      this.moving = all;

      // outline of what a click would change
      const h = this.aim;
      if (h && this.g.state === "play" && this.g.hud) {
        const line = (x0, y0, z0, x1, y1, z1, c, g) => {
          const t = 0.045, e = 0.012;
          for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            q.box((x0 + x1) / 2, a ? y1 + e : y0 - e, b ? z1 + e : z0 - e, x1 - x0 + t, t, t, c, g);
            q.box(a ? x1 + e : x0 - e, (y0 + y1) / 2, b ? z1 + e : z0 - e, t, y1 - y0 + t, t, c, g);
            q.box(a ? x1 + e : x0 - e, b ? y1 + e : y0 - e, (z0 + z1) / 2, t, t, z1 - z0 + t, c, g);
          }
        };
        q.light = [1, 0, 0, 0];
        if (this.tree) {
          const t = this.tree, k = this.felling ? this.felling.t / 0.85 : 0, r = LL.TREES[t.kind].trunk * t.s + 0.5;
          line(t.x - r, t.y, t.z - r, t.x + r, t.y + 3.4 * (1 - k * 0.6), t.z + r, [1, 0.94, 0.82], 0.34);
        } else {
          const c = this.cells(h, false), n = this.brush;
          line(c.lo[0], c.lo[1], c.lo[2], c.lo[0] + n, c.lo[1] + n, c.lo[2] + n, [1, 0.95, 0.85], 0.3);
        }
      }
    }
  }
  LL.Builder = Builder;
})(window.LL);
