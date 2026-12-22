// Remembers the world in this browser. Works without it if storage is not allowed.
(function (LL) {
  "use strict";
  const KEY = "loamlight.world.v1", SET = "loamlight.settings.v1";
  const pack = (u) => { const b = new Uint8Array(u.buffer); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };
  const unpack = (s) => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return new Uint32Array(b.buffer); };

  class Save {
    constructor(game) { this.g = game; this.wait = 0; this.data = null; this.full = false; }
    has() { return !!this.peek(); }
    peek() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
    soon() { if (!this.wait) this.wait = 3; }
    update(dt) {
      if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { this.wait = 0; this.write(); } }
      this.idle = (this.idle || 0) + dt;
      if (this.idle > 30) { this.idle = 0; this.write(); }
    }
    state() {
      const g = this.g, w = g.world, edits = {}, p = g.player;
      for (const [, c] of w.edits) { const u = new Uint32Array(c.m.size); let i = 0; for (const [k, m] of c.m) u[i++] = k * 256 + m; edits[c.cx + "," + c.cz] = pack(u); }
      const r = (v) => Math.round(v * 100) / 100;
      return { v: 1, pos: p.pos.map(r), yaw: r(p.yaw), pitch: r(p.pitch), hour: r(g.hour), free: g.build.free, known: [...g.build.known], slots: g.build.slots, brush: g.build.brush,
        quest: g.quest.state(), edits, cut: [...w.cut], grown: w.grown.concat(g.build.saplings).map((t) => [r(t.x), t.y, r(t.z), t.kind, r(t.s), r(t.turn), r(t.tint)]) };
    }
    write() {
      if (this.g.state === "load" || !this.g.begun) return;
      this.wait = 0;
      try { localStorage.setItem(KEY, JSON.stringify(this.state())); this.full = false; } catch (e) {
        if (!this.full) { this.full = true; this.g.ui.toast("This browser will not keep the world after you leave"); }
      }
    }
    load() {
      const d = this.peek(), g = this.g;
      if (!d || d.v !== 1) return false;
      try {
        const w = g.world;
        for (const k in d.edits) {
          const [cx, cz] = k.split(",").map(Number), m = new Map();
          for (const v of unpack(d.edits[k])) m.set(Math.floor(v / 256), v % 256);
          w.edits.set((cx + 32768) * 65536 + (cz + 32768), { cx, cz, m });
        }
        w.cut = new Set(d.cut || []);
        w.grown = (d.grown || []).map((t) => ({ x: t[0], y: t[1], z: t[2], kind: t[3], s: t[4], turn: t[5], tint: t[6] }));
        g.build.known = new Set(d.known);
        g.build.slots = d.slots;
        g.build.brush = d.brush || 1;
        g.build.free = !!d.free;
        g.quest.load(d.quest || {});
        g.hour = d.hour;
        g.player.place(d.pos[0], d.pos[1], d.pos[2], d.yaw, d.pitch);
        return true;
      } catch (e) { console.warn("Could not read the saved world", e); return false; }
    }
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } }
    settings(s) {
      try {
        if (s) localStorage.setItem(SET, JSON.stringify(s));
        else return JSON.parse(localStorage.getItem(SET) || "{}");
      } catch (e) { /* storage not allowed */ }
      return {};
    }
  }
  LL.Save = Save;
})(window.LL);
