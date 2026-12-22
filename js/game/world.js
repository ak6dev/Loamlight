// Keeps the world around the player loaded: fine blocks nearby, coarser ones
// further out, all built by background workers.
(function (LL) {
  "use strict";
  const CS = 32, CH = 384, RANGE = 5200;
  const HERO = [["reach", 30, 1], ["highwick", 64, 0.62], ["greatwick", 48, 0.7], ["tarnwick", 122, 0.45], ["blushwood", 18, 1], ["kettle", 30, 0.8]].map(([k, r, f]) => [LL.PL[k].x, LL.PL[k].z, r, f]);
  const vkey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

  class World {
    constructor(R) {
      this.R = R;
      this.roots = new Map();
      this.vox = new Map(); // chunk key to its blocks
      this.edits = new Map(); // chunk key to { cx, cz, m: Map(index, block) }
      this.cut = new Set(); // trees that have been felled
      this.grown = []; // trees that were planted and have grown up
      this.jobs = new Map();
      this.ready = [];
      this.list = [];
      this.tick = 0;
      this.id = 0;
      this.changed = true;
      this.wanted = 0;
      this.onMap = null;
      this.start();
    }
    start() {
      const parts = [LL_NOISE, LL_MATERIALS, LL_TERRAIN, LL_FLORA, LL_KIT, LL_PLACES, LL_DETAILS, LL_MESHER];
      const n = LL.clamp((navigator.hardwareConcurrency || 4) - 3, 2, 10);
      this.workers = [];
      try {
        const src = "const LL={};\n" + parts.map((f) => "(" + f.toString() + ")(LL);").join("\n") + "\n(" + LL_WORKER.toString() + ")(LL,self);";
        const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
        for (let i = 0; i < n; i++) {
          const w = new Worker(url);
          w.load = 0;
          w.onmessage = (e) => this.receive(w, e.data);
          w.onerror = (e) => { console.error("World worker:", e.message); };
          this.workers.push(w);
        }
      } catch (e) {
        // no workers here: do the same jobs on the page, a few at a time
        LL_DETAILS(LL);
        LL_MESHER(LL);
        const w = { load: 0, q: [], postMessage(m) { w.q.push(m); } };
        w.run = () => {
          const j = w.q.shift();
          if (!j) return;
          const r = j.type === "map" ? Object.assign(LL.mapJob(j), { type: "map" }) : Object.assign(LL.chunkJob(j), { type: "chunk" });
          r.id = j.id;
          this.receive(w, r);
        };
        this.workers.push(w);
        this.inline = w;
      }
      this.mapN = 512;
      this.askMap(0, 0);
    }
    // the coarse map used for mist, far shadows, ground colour and the paper map
    askMap(cx, cz) {
      const N = this.mapN, step = 12, half = (N * step) / 2, parts = 16;
      this.map = { x0: cx - half, z0: cz - half, step, left: parts, a: new Float32Array(N * N * 4), b: new Uint8Array(N * N * 4), cx, cz, done: false };
      for (let i = 0; i < parts; i++) {
        const w = this.workers[i % this.workers.length];
        w.load++;
        w.postMessage({ type: "map", id: -1, n: N, r0: (N / parts) * i, r1: (N / parts) * (i + 1), x0: this.map.x0, z0: this.map.z0, step });
      }
    }
    receive(w, r) {
      w.load--;
      if (r.type === "map") {
        const m = this.map, N = this.mapN;
        m.a.set(r.a, r.r0 * N * 4);
        m.b.set(r.b, r.r0 * N * 4);
        if (--m.left === 0) {
          m.done = true;
          const size = N * m.step;
          this.R.setMap(N, [m.x0, m.z0, 1 / size, size], m.a, m.b);
          if (this.onMap) this.onMap(m);
        }
        return;
      }
      if (r.type === "fail") {
        // leave the gap to a coarser piece rather than asking for ever
        console.error("World worker, " + r.text);
        const n = this.jobs.get(r.id);
        this.jobs.delete(r.id);
        if (n) n.busy = n.failed = true;
        return;
      }
      this.ready.push(r);
      this.feed(w);
    }
    // give a worker that has just finished its next piece without waiting for a frame
    feed(w) {
      while (this.queue && this.queue.length && w.load < 2) {
        const n = this.queue.shift();
        if (!n.busy && !n.mesh && !n.split) this.send(n, w);
      }
    }

    makeNode(L, cx, cz) {
      const size = CS << L, x0 = cx * size, z0 = cz * size;
      // buildings keep their fine shape from much further away than plain land
      const place = HERO.find((h) => x0 < h[0] + h[2] && x0 + size > h[0] - h[2] && z0 < h[1] + h[2] && z0 + size > h[1] - h[2]), hero = place ? place[3] : 0;
      return { hero, L, cx, cz, size, cell: 1 << L, x0: cx * size, z0: cz * size, mesh: null, kids: null, split: false, dist: 0, busy: false, dirty: false,
        redo: false, used: 0, lo: 0, hi: 0, treeTop: 0, trees: null, w: null };
    }
    visit(n, P, high) {
      const dx = Math.max(n.x0 - P[0], 0, P[0] - n.x0 - n.size), dz = Math.max(n.z0 - P[2], 0, P[2] - n.z0 - n.size);
      const flat = Math.sqrt(dx * dx + dz * dz);
      n.dist = Math.sqrt(flat * flat + high * high);
      n.split = n.L > 0 && n.dist < this.near * (n.hero ? Math.max(1.3, this.heroK * n.hero) : 1) * (1 << (n.L - 1));
      if (n.split) {
        if (!n.kids) {
          n.kids = [];
          for (let i = 0; i < 4; i++) n.kids.push(this.makeNode(n.L - 1, n.cx * 2 + (i & 1), n.cz * 2 + (i >> 1)));
        }
        for (const k of n.kids) this.visit(k, P, high);
      } else {
        n.used = this.tick;
        if (!n.mesh && !n.busy) this.want.push(n);
        else if (n.dirty && !n.busy) this.late.push(n);
      }
    }
    cover(n) {
      if (!n.split) {
        if (n.mesh) { this.list.push(n); return true; }
        if (!n.kids) return false;
        const m = this.list.length;
        for (const k of n.kids) if (!this.coverOld(k)) { this.list.length = m; return false; }
        return true;
      }
      const m = this.list.length;
      let ok = true;
      for (const k of n.kids) if (!this.cover(k)) ok = false;
      if (!ok && n.mesh) { this.list.length = m; this.list.push(n); n.used = this.tick; return true; }
      return ok;
    }
    coverOld(n) {
      if (n.mesh) { this.list.push(n); n.used = this.tick; return true; }
      if (!n.kids) return false;
      for (const k of n.kids) if (!this.coverOld(k)) return false;
      return true;
    }
    update(P, budget) {
      this.tick++;
      const Q = this.R.Q, top = Q.lods, size = CS << top;
      this.near = Q.near;
      this.heroK = Q.hero || 2.2;
      const t0 = performance.now();
      if (this.inline) this.inline.run();
      while (this.ready.length && performance.now() - t0 < budget) this.place(this.ready.shift());
      this.want = [];
      this.queue = null;
      this.late = [];
      const high = Math.max(0, P[1] - 190) * 0.8, range = Q.lods < 5 ? 2600 : RANGE;
      const roots = [];
      for (let z = Math.floor((P[2] - range) / size); z <= (P[2] + range) / size; z++) {
        for (let x = Math.floor((P[0] - range) / size); x <= (P[0] + range) / size; x++) {
          const k = top + ":" + x + ":" + z;
          let n = this.roots.get(k);
          if (!n) this.roots.set(k, (n = this.makeNode(top, x, z)));
          this.visit(n, P, high);
          if (n.dist < range) roots.push(n);
        }
      }
      this.list = [];
      for (const n of roots) this.cover(n);
      this.wanted = this.want.length + this.jobs.size;
      this.dispatch(P);
      if (this.tick % 90 === 0) this.sweep();
      const m = this.map;
      if (m && m.done && Math.hypot(P[0] - m.cx, P[2] - m.cz) > 1500) this.askMap(Math.round(P[0] / 96) * 96, Math.round(P[2] / 96) * 96);
    }
    dispatch(P) {
      if (this.late.length) {
        this.late.sort((a, b) => a.dist - b.dist);
        for (const n of this.late) {
          const w = n.w || this.workers[0];
          if (w.load > 5) continue;
          this.send(n, w);
        }
      }
      if (!this.want.length) return;
      this.want.sort((a, b) => a.dist / a.size - b.dist / b.size || b.L - a.L);
      this.queue = this.want;
      for (let i = 0; i < 2; i++) for (const w of this.workers) if (w.load <= i && this.queue.length) {
        const n = this.queue.shift();
        if (!n.busy && !n.mesh) this.send(n, w);
      }
    }
    send(n, w) {
      n.busy = true;
      n.dirty = false;
      n.w = w;
      w.load++;
      const id = ++this.id, pad = n.L ? n.cell * 3 : 12, e = [];
      const x0 = n.x0 - pad, z0 = n.z0 - pad, x1 = n.x0 + n.size + pad, z1 = n.z0 + n.size + pad;
      for (const c of this.edits.values()) {
        const X = c.cx * CS, Z = c.cz * CS;
        if (X >= x1 || Z >= z1 || X + CS <= x0 || Z + CS <= z0) continue;
        for (const [i, m] of c.m) {
          const y = i % CH, q = (i - y) / CH;
          e.push(X + (q % CS), y, Z + ((q / CS) | 0), m);
        }
      }
      this.jobs.set(id, n);
      w.postMessage({ type: "chunk", id, cx: n.cx, cz: n.cz, lod: n.L, plain: !!this.R.Q.small, edits: e.length ? new Int32Array(e) : null, cut: this.cut.size ? [...this.cut] : null, grown: this.grown.length ? this.grown : null });
    }
    place(r) {
      const n = this.jobs.get(r.id);
      this.jobs.delete(r.id);
      if (!n) return;
      n.busy = false;
      if (n.mesh) this.R.freeMesh(n.mesh);
      n.mesh = this.R.makeMesh(r);
      n.lo = r.lo; n.hi = r.hi; n.treeTop = r.treeTop;
      n.trees = r.trees.length ? r.trees : null;
      n.ms = r.ms;
      if (r.vox) {
        // changes made while the worker was busy are still waiting in the edit list
        const e = this.edits.get(vkey(n.cx, n.cz));
        if (e) for (const [i, m] of e.m) r.vox[i] = m;
        this.vox.set(vkey(n.cx, n.cz), r.vox);
      }
      if (n.redo) { n.redo = false; n.dirty = true; }
      this.changed = true;
    }
    sweep() {
      const drop = (n) => {
        let alive = false;
        if (n.kids) {
          for (const k of n.kids) if (drop(k)) alive = true;
          if (!alive && !n.split) n.kids = null;
        }
        if (n.mesh && this.tick - n.used > 500) {
          this.R.freeMesh(n.mesh);
          n.mesh = null;
          n.trees = null;
          if (!n.L) this.vox.delete(vkey(n.cx, n.cz));
        }
        return alive || !!n.mesh || n.busy;
      };
      for (const [k, n] of this.roots) if (!drop(n) && this.tick - n.used > 500 && !n.split) this.roots.delete(k);
    }

    // ---------------------------------------------------------------- blocks
    chunkAt(x, z) { return this.vox.get(vkey(Math.floor(x / CS), Math.floor(z / CS))); }
    get(x, y, z) {
      x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
      if (y < 0 || y >= CH) return 0;
      const c = this.chunkAt(x, z);
      if (!c) return -1;
      return c[y + CH * ((x & 31) + CS * (z & 31))];
    }
    // blocks: [x, y, z, block, ...]; returns what was there before, in the same form
    set(blocks) {
      const old = [], hit = new Set(), near = new Set();
      for (let i = 0; i < blocks.length; i += 4) {
        const x = blocks[i], y = blocks[i + 1], z = blocks[i + 2], m = blocks[i + 3];
        if (y < 1 || y >= CH - 2) continue;
        const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = vkey(cx, cz), c = this.vox.get(k);
        const q = y + CH * ((x & 31) + CS * (z & 31));
        if (c) {
          if (c[q] === m) continue;
          old.push(x, y, z, c[q]);
          c[q] = m;
        }
        let e = this.edits.get(k);
        if (!e) this.edits.set(k, (e = { cx, cz, m: new Map() }));
        e.m.set(q, m);
        hit.add(cx + "," + cz);
        const lx = x & 31, lz = z & 31;
        for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
          if ((a || b) && (a < 0 ? lx < 12 : a > 0 ? lx > 19 : true) && (b < 0 ? lz < 12 : b > 0 ? lz > 19 : true)) near.add(cx + a + "," + (cz + b));
        }
      }
      if (hit.size) this.touch([...hit], [...near]);
      return old;
    }
    // ask for pieces to be rebuilt
    touch(hit, near) {
      const mark = (list) => {
        for (const s of list) {
          const [cx, cz] = s.split(",").map(Number);
          for (const n of this.path(cx, cz)) {
            if (n.busy) n.redo = true;
            else n.dirty = true;
          }
        }
      };
      mark(hit);
      if (near) mark(near);
    }
    path(cx, cz) {
      const out = [], top = this.R.Q.lods;
      let n = this.roots.get(top + ":" + Math.floor(cx / (1 << top)) + ":" + Math.floor(cz / (1 << top)));
      while (n) {
        if (n.mesh || n.busy) out.push(n);
        if (!n.kids) break;
        const s = 1 << (n.L - 1);
        n = n.kids.find((k) => Math.floor(cx / s) === k.cx && Math.floor(cz / s) === k.cz);
      }
      return out;
    }
    // walk along a ray through the grid; returns the first block that can be touched
    cast(o, d, max, water) {
      let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
      const sx = d[0] > 0 ? 1 : -1, sy = d[1] > 0 ? 1 : -1, sz = d[2] > 0 ? 1 : -1;
      const ix = Math.abs(1 / (d[0] || 1e-9)), iy = Math.abs(1 / (d[1] || 1e-9)), iz = Math.abs(1 / (d[2] || 1e-9));
      let tx = (d[0] > 0 ? x + 1 - o[0] : o[0] - x) * ix, ty = (d[1] > 0 ? y + 1 - o[1] : o[1] - y) * iy, tz = (d[2] > 0 ? z + 1 - o[2] : o[2] - z) * iz;
      let t = 0, nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < 400 && t <= max; i++) {
        const m = this.get(x, y, z);
        if (m > 0 && (m !== 1 || water) && !(LL.HIDDEN[m] && m !== LL.M.ghost)) return { x, y, z, m, nx, ny, nz, t };
        if (tx < ty && tx < tz) { t = tx; tx += ix; x += sx; nx = -sx; ny = nz = 0; }
        else if (ty < tz) { t = ty; ty += iy; y += sy; ny = -sy; nx = nz = 0; }
        else { t = tz; tz += iz; z += sz; nz = -sz; nx = ny = 0; }
      }
      return null;
    }
    // the tree or bush standing nearest to a spot, with the key used to remove it
    treeNear(x, z, r, bushes) {
      let best = null, bd = r * r;
      const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const n = this.path(cx + a, cz + b).find((q) => q.L === 0);
        if (!n || !n.trees) continue;
        for (let i = 0; i < n.trees.length; i += 8) {
          const kind = n.trees[i + 5];
          if (!bushes && !LL.TREES[kind].trunk) continue;
          const X = n.trees[i] + n.x0, Z = n.trees[i + 2] + n.z0, d = (X - x) ** 2 + (Z - z) ** 2;
          if (d < bd) { bd = d; best = { x: X, y: n.trees[i + 1], z: Z, s: n.trees[i + 3], turn: n.trees[i + 4], kind, tint: n.trees[i + 6] }; }
        }
      }
      if (best) {
        const near = (t) => Math.abs(t.x - best.x) < 0.7 && Math.abs(t.z - best.z) < 0.7;
        const p = LL.kit.trees.find(near), g = this.grown.find(near);
        best.key = p ? p.key : g ? null : LL.TREES[best.kind].trunk ? Math.floor(best.x / 9) + "," + Math.floor(best.z / 9) : "s" + Math.floor(best.x / 6) + "," + Math.floor(best.z / 6);
        best.grown = g || null;
      }
      return best;
    }
    removeTree(t) {
      if (t.grown) this.grown = this.grown.filter((g) => g !== t.grown);
      else this.cut.add(t.key);
      // a felled tree may leave invisible trunk behind in the loaded blocks
      const r = Math.ceil(LL.TREES[t.kind].trunk * t.s) + 1;
      for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) {
        const c = this.chunkAt(t.x + x, t.z + z);
        if (!c) continue;
        const b = CH * ((Math.floor(t.x + x) & 31) + CS * (Math.floor(t.z + z) & 31));
        for (let y = t.y; y < Math.min(CH - 1, t.y + 40); y++) if (c[b + y] === LL.M.ghost) c[b + y] = 0;
      }
      this.touchTree(t);
    }
    addTree(t) { this.grown.push(t); this.touchTree(t); }
    touchTree(t) {
      const cx = Math.floor(t.x / CS), cz = Math.floor(t.z / CS), near = [];
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) near.push(cx + a + "," + (cz + b));
      this.touch([cx + "," + cz], near);
    }
  }
  LL.World = World;
})(window.LL);
