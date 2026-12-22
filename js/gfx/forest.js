// Draws every tree. Close by they are full models, further off simpler ones, and beyond
// that a picture that always faces you. Neighbouring levels melt into each other.
(function (LL) {
  "use strict";
  const { X } = LL;
  const KINDS = 17, CELLS = 7;
  // directions the pictures are taken from: turn, height. Same order as impPos in shaders-world.js
  const SHOTS = [0, 1, 2, 3].map((k) => [k * Math.PI / 2, 0.1]).concat([[0, 0.7], [Math.PI, 0.7], [0, 1.35]]);

  class Forest {
    constructor(R) {
      this.R = R;
      this.flat = new Float32Array(8 * 1024);
      this.n = 0;
      this.bins = Array.from({ length: KINDS * 3 }, () => ({ a: new Float32Array(8 * 32), n: 0 }));
      this.all = new Float32Array(8 * 1024);
      this.origin = null;
      this.k = [];
    }
    // told() is called between trees so the page can stay awake
    async build(cell, told) {
      const gl = this.R.gl;
      this.inst = gl.createBuffer();
      this.kinds = new Float32Array(KINDS * 4);
      for (let i = 0; i < KINDS; i++) {
        const g = LL.makeTree(i);
        for (const l of g.lod) {
          const vb = gl.createBuffer(), ib = gl.createBuffer();
          l.vao = gl.createVertexArray();
          gl.bindVertexArray(l.vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, vb);
          gl.bufferData(gl.ARRAY_BUFFER, l.verts, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
          gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 28, 12);
          gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, false, 28, 16);
          gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 28, 20);
          gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.UNSIGNED_BYTE, true, 28, 24);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, l.index, gl.STATIC_DRAW);
          gl.bindVertexArray(null);
          l.verts = l.index = null;
        }
        g.tint = new Float32Array(g.tint);
        g.f = LL.clamp(g.H / 25, 0.42, 1.35); // big trees keep their detail for longer
        this.k.push(g);
        this.kinds.set([g.R, g.H, g.f, 0], i * 4);
        if (i % 3 === 2) await told((i + 1) / KINDS);
      }
      this.shoot(cell);
    }
    shoot(N) {
      const R = this.R, gl = R.gl, big = N * 4, q = R.P.shot, W = N * 8, H = N * 16, mips = Math.log2(N) - 1;
      this.tA = X.tex(gl, { w: W, h: H, ifmt: gl.RGBA8, mips });
      this.tN = X.tex(gl, { w: W, h: H, ifmt: gl.RGBA8, mips });
      const make = (n) => [X.tex(gl, { w: n, h: n, ifmt: gl.RGBA8 }), X.tex(gl, { w: n, h: n, ifmt: gl.RGBA8 })];
      const z = X.tex(gl, { w: big, h: big, ifmt: gl.DEPTH_COMPONENT24, filter: gl.NEAREST }), a = make(big), b = make(big / 2), all = [this.tA, this.tN];
      const fa = X.fbo(gl, a, z), one = (t) => X.fbo(gl, [t]), from = a.map(one), half = b.map(one), to = all.map(one);
      // step the large picture down twice, for smooth edges
      const copy = (s, d, w, x, y, n) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, d.f); gl.blitFramebuffer(0, 0, w, w, x, y, x + n, y + n, gl.COLOR_BUFFER_BIT, gl.LINEAR); };
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      R.bind(5, R.tLeaves);
      R.bind(15, R.tSurf);
      this.k.forEach((g, i) => SHOTS.forEach(([az, el], k) => {
        const f = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], r = LL.norm3([-f[2], 1e-5, f[0]]), u = LL.cross3(r, f);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fa.f);
        gl.viewport(0, 0, big, big);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.depthFunc(gl.LEQUAL);
        // empty parts carry the tree's own colour, so no dark rim appears round it
        const c = [3, 4, 5].map((j) => Math.sqrt(g.tint[j] * 0.8));
        gl.clearBufferfv(gl.COLOR, 0, [c[0], c[1], c[2], 0]);
        gl.clearBufferfv(gl.COLOR, 1, [0.5, 0.85, 0.5, 0.75]);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(q.p);
        gl.uniform3fv(q.u.uT, g.tint);
        gl.uniform4f(q.u.uK, g.R, g.H * 0.5 * Math.cos(el) + g.R * Math.sin(el), g.H / 2, 0);
        gl.uniformMatrix3fv(q.u.uB, false, [...r, ...u, ...f]);
        gl.bindVertexArray(g.lod[1].vao);
        gl.drawElements(gl.TRIANGLES, g.lod[1].n, gl.UNSIGNED_SHORT, 0);
        const cell = i * CELLS + k, x = (cell & 7) * N, y = (cell >> 3) * N;
        for (let t = 0; t < 2; t++) { copy(from[t], half[t], big, 0, 0, big / 2); copy(half[t], to[t], big / 2, x, y, N); }
      }));
      for (const t of all) { gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D); }
      for (const f of [fa, ...from, ...half, ...to]) gl.deleteFramebuffer(f.f);
      for (const t of [z, ...a, ...b]) X.freeTex(gl, t);
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
    }

    // everything within reach goes into one list; called when the eye has moved a little
    gather(nodes, eye, extra) {
      const far = this.R.Q.trees[2] * 1.4 + 24;
      let n = 0;
      const room = (k) => { if ((n + k) * 8 > this.flat.length) { const b = new Float32Array(Math.max((n + k) * 8, this.flat.length * 2)); b.set(this.flat); this.flat = b; } };
      for (const q of nodes) {
        if (!q.trees || q.dist > far) continue;
        const t = q.trees;
        room(t.length / 8);
        for (let i = 0; i < t.length; i += 8) {
          const x = t[i] + q.x0, z = t[i + 2] + q.z0, dx = x - eye[0], dz = z - eye[2];
          if (dx * dx + dz * dz > far * far) continue;
          const o = n++ * 8;
          for (let j = 0; j < 8; j++) this.flat[o + j] = t[i + j];
          this.flat[o] = x;
          this.flat[o + 2] = z;
        }
      }
      if (extra) { room(extra.length); for (const t of extra) this.flat.set([t.x, t.y, t.z, t.grow, t.turn, t.kind, t.tint, 0], n++ * 8); }
      this.n = n;
      this.origin = [eye[0], 0, eye[2]];
    }
    // sorts the trees that pass a test into one bin per kind and level
    sort(P, seen, level) {
      const F = this.flat, B = this.bins, ox = Math.floor(P[0]), oz = Math.floor(P[2]);
      for (const b of B) b.n = 0;
      let total = 0;
      for (let i = 0, o = 0; i < this.n; i++, o += 8) {
        const kind = F[o + 5], g = this.k[kind], s = F[o + 3], x = F[o] - P[0], y = F[o + 1] - P[1], z = F[o + 2] - P[2];
        if (!seen(x, y + g.H * s * 0.5, z, Math.max(g.R, g.H * 0.5) * s + 1.5)) continue;
        const L = level(Math.sqrt(x * x + (y + 8) * (y + 8) + z * z) / g.f);
        for (let l = 0; l < 3; l++) if (L & (1 << l)) {
          const b = B[kind * 3 + l], at = b.n * 8;
          if (at + 8 > b.a.length) { const c = new Float32Array(b.a.length * 2); c.set(b.a); b.a = c; }
          const a = b.a;
          a[at] = F[o] - ox; a[at + 1] = F[o + 1]; a[at + 2] = F[o + 2] - oz; a[at + 3] = s;
          a[at + 4] = F[o + 4]; a[at + 5] = kind; a[at + 6] = F[o + 6]; a[at + 7] = F[o + 7];
          b.n++;
          total++;
        }
      }
      this.base = [ox, 0, oz];
      if (total * 8 > this.all.length) this.all = new Float32Array(total * 16);
      let at = 0;
      for (const b of B) { b.at = at; if (b.n) this.all.set(b.a.subarray(0, b.n * 8), at); at += b.n * 8; }
      const gl = this.R.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
      if (at) gl.bufferData(gl.ARRAY_BUFFER, this.all.subarray(0, at), gl.STREAM_DRAW);
      return total;
    }
    // draws what sort() left behind; per(g, level) sets anything the shader needs for a kind
    each(u, P, per) {
      const gl = this.R.gl, st = this.R.stats, b0 = this.base;
      gl.uniform4f(u.uO, b0[0] - P[0], -P[1], b0[2] - P[2], 1);
      gl.uniform3f(u.uW, b0[0], 0, b0[2]);
      for (let k = 0; k < KINDS; k++) for (let l = 0; l < 3; l++) {
        const b = this.bins[k * 3 + l], g = this.k[k];
        if (!b.n) continue;
        const m = g.lod[l];
        if (per) per(g, l);
        gl.bindVertexArray(m.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
        for (const a of [4, 5]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, b.at * 4 + (a - 4) * 16); gl.vertexAttribDivisor(a, 1); }
        gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, b.n);
        st.draws++;
        st.tris += (m.n / 3) * b.n;
      }
    }
    draw(P) {
      const R = this.R, gl = R.gl, D = R.Q.trees, pl = R.planes, a = 0.93, b = 1.07;
      const seen = (x, y, z, r) => { for (let i = 0; i < 4; i++) { const p = pl[i]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; } return true; };
      if (!this.n || !this.sort(P, seen, (d) => (d < D[0] * b ? 1 : 0) | (d > D[0] * a && d < D[1] * b ? 2 : 0) | (d > D[1] * a && d < D[2] * b ? 4 : 0))) return;
      const u = R.use("tree");
      let last = null;
      this.each(u, P, (g, l) => {
        if (last !== g) gl.uniform3fv(u.uT, g.tint);
        last = g;
        gl.uniform4f(u.uFade, l ? D[l - 1] * a * g.f : -2, l ? D[l - 1] * b * g.f : -1, D[l] * a * g.f, D[l] * b * g.f);
      });
    }
    // c: one shadow map; near: whether it is the closest one
    shadow(P, c, M, near) {
      const R = this.R, gl = R.gl, D = R.Q.trees, A = c.B[0], B = c.B[1], qx = P[0] - c.C[0], qy = P[1] - c.C[1], qz = P[2] - c.C[2];
      const seen = (x, y, z, r) => { x += qx; y += qy; z += qz; return Math.abs(A[0] * x + A[1] * y + A[2] * z) < c.R + r && Math.abs(B[0] * x + B[1] * y + B[2] * z) < c.R + r; };
      const fine = near ? D[1] : D[0];
      if (!this.n || !this.sort(P, seen, (d) => (d > D[2] ? 0 : d < fine ? 2 : 4))) return;
      const u = R.use("treeS");
      gl.uniformMatrix4fv(u.uL, false, M);
      this.each(u, P);
    }
  }
  LL.Forest = Forest;
})(window.LL);
