// Draws one frame: shadows, solid things, light, water, mist, air, final picture.
(function (LL) {
  "use strict";
  const { X, M4 } = LL;
  const UNIT = { tNoise: 0, tVol: 1, tMapA: 2, tMapB: 3, tMat: 4, tEnv: 4, tLeaves: 5, tTerr: 5, tShadow: 6, tShadowRaw: 7,
    tDepth: 8, tG0: 9, tG1: 10, tG2: 11, tG3: 12, tSrc: 13, tSrc2: 14, tSrc3: 15, tImpA: 13, tImpN: 14, tSurf: 15 };
  const DEPTH_RANGE = 3200;

  // scale: how much of the finished size is really drawn; the rest is filled in over time.
  // trees: how far each level of detail reaches. grass: reach, blades: tufts close, further, far
  LL.QUALITY = {
    light: { name: "Light", scale: 0.58, shadow: 1024, casc: [24, 90, 340, 0], fogDiv: 4, fog: 8, cloudDiv: 4, cloud: 11, ao: 0, taps: 4, ssr: 0, grass: 58, blades: [7, 5, 3], trees: [11, 36, 140], leaf: 60, near: 60, lods: 4, air: 0.3, plants: 40, thin: true, hero: 3.4, every: [2, 4, 12, 1], small: true },
    balanced: { name: "Balanced", scale: 0.75, shadow: 1536, casc: [24, 92, 340, 1200], fogDiv: 3, fog: 12, cloudDiv: 4, cloud: 15, ao: 6, taps: 7, ssr: 14, grass: 84, blades: [9, 6, 3], trees: [26, 80, 300], leaf: 110, near: 104, lods: 5, air: 0.65, plants: 70, hero: 3.6, every: [1, 2, 4, 8] },
    rich: { name: "Rich", scale: 1, shadow: 2048, casc: [26, 104, 380, 1400], fogDiv: 2, fog: 18, cloudDiv: 3, cloud: 22, ao: 9, taps: 12, ssr: 24, grass: 120, blades: [14, 8, 4], trees: [44, 140, 480], leaf: 160, near: 136, lods: 5, air: 1, plants: 110, hero: 4.4 },
    showcase: { name: "Showcase", scale: 1.25, shadow: 4096, casc: [30, 120, 440, 1700], fogDiv: 2, fog: 28, cloudDiv: 2, cloud: 30, ao: 14, taps: 18, ssr: 34, grass: 160, blades: [16, 11, 6], trees: [70, 210, 720], leaf: 220, near: 176, lods: 5, air: 1.3, plants: 170, hero: 3.8 },
  };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = (this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: LL.Cards.power(), preserveDrawingBuffer: false }));
      if (!gl) throw new Error("webgl2");
      if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("webgl2-float");
      gl.getExtension("OES_texture_float_linear");
      this.par = gl.getExtension("KHR_parallel_shader_compile");
      this.multi = gl.getExtension("WEBGL_multi_draw");
      this.many = [new Int32Array(6), new Int32Array(6)];
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      this.gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      this.frame = 0;
      this.data = new Float32Array(LL.FRAME_FLOATS);
      this.ubo = gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo);
      gl.bufferData(gl.UNIFORM_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
      this.vp = new Float32Array(16); this.ivp = new Float32Array(16); this.vpn = new Float32Array(16);
      this.pvp = new Float32Array(16); this.view = new Float32Array(16); this.proj = new Float32Array(16); this.projn = new Float32Array(16);
      this.prev = null;
      this.tmp = new Float32Array(16);
      this.fade = 1;
      this.focus = { on: 0, at: 40 };
      this.tuned = 1;
      this.stats = { draws: 0, tris: 0 };
      const none = gl.createVertexArray();
      this.noVao = none;
      gl.disable(gl.DITHER);
    }

    // ---------------------------------------------------------------- set-up
    compileAll() {
      const S = LL.SH, gl = this.gl;
      const P = {
        vox: [S.voxV, S.voxF], voxLite: [S.voxV, S.voxLiteF], voxS: [S.voxSV, S.nullF], grass: [S.grassV, S.grassF], leaf: [S.leafV, S.leafF], det: [S.detV, S.detF], detS: [S.detSV, S.nullF],
        noise: [S.fullV, S.noiseF], surf: [S.fullV, S.surfF], surfN: [S.fullV, S.surfNF],
        tree: [S.treeV, S.treeF], treeS: [S.treeSV, S.treeSF], shot: [S.shotV, S.shotF], imp: [S.impV, S.impF], impS: [S.impSV, S.impSF], cube: [S.cubeV, S.cubeF], cubeS: [S.cubeSV, S.nullF],
        vol: [S.fullV, S.volF], terr: [S.fullV, S.terrF], cloud: [S.fullV, S.cloudF], env: [S.fullV, S.envF], ao: [S.fullV, S.aoF], light: [S.fullV, S.lightF], water: [S.waterV, S.waterF],
        fog: [S.fullV, S.fogF], fogUp: [S.fullV, S.fogUpF], taa: [S.fullV, S.taaF], taaLite: [S.fullV, S.taaLiteF], exp: [S.fullV, S.expF], down: [S.fullV, S.downF], up: [S.fullV, S.upF], final: [S.fullV, S.finalF],
        petal: [S.petalV, S.petalF], mote: [S.moteV, S.moteF], halo: [S.haloV, S.haloF], puff: [S.puffV, S.puffF], beam: [S.beamV, S.beamF],
      };
      this.P = {};
      for (const k in P) this.P[k] = X.compile(gl, k, P[k][0], P[k][1]);
    }
    compiled() {
      const gl = this.gl, L = Object.values(this.P);
      if (!this.par) return 1;
      return L.filter((q) => q.u || gl.getProgramParameter(q.p, this.par.COMPLETION_STATUS_KHR)).length / L.length;
    }
    finish() {
      const gl = this.gl;
      for (const k in this.P) {
        const q = this.P[k];
        if (q.u) continue;
        X.finish(gl, q);
        gl.useProgram(q.p);
        for (const n in UNIT) if (q.u[n]) gl.uniform1i(q.u[n], UNIT[n]);
      }
    }
    // one full-screen step into f, reading src
    once(k, f, src, set) {
      const gl = this.gl;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      const u = this.use(k);
      this.bind(UNIT.tSrc, src);
      if (set) set(u);
      this.to(f);
      this.tri();
    }
    // paints every texture and grows every tree. small: for slow graphics. told(text, k): progress
    async build(small, told) {
      const gl = this.gl, size = small ? 512 : 1024, aniso = small ? 4 : 8, rest = () => new Promise((r) => setTimeout(r));
      this.tNoise = LL.makeNoise(this, aniso);
      this.tMat = LL.makeMatTex(gl);
      const painted = await LL.paintAll({ ground: size, leaf: size }, (k) => told("Painting the leaves", k * 0.7));
      this.tSurf = LL.makeSurf(this, painted.ground, size, aniso);
      await rest();
      this.tLeaves = LL.makeLeaves(gl, painted.leaves, size, painted.mips, small ? 2 : 4);
      await rest();
      this.forest = new LL.Forest(this);
      await this.forest.build(small ? 128 : 256, async (k) => { told("Growing the trees", 0.7 + 0.3 * k); await rest(); });
      // cloud noise volume, drawn slice by slice
      const N = 64, vol = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, vol);
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, N, N, N);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.useProgram(this.P.vol.p);
      gl.viewport(0, 0, N, N);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(this.noVao);
      for (let i = 0; i < N; i++) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, vol, 0, i);
        gl.uniform1f(this.P.vol.u.uZ, (i + 0.5) / N);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.deleteFramebuffer(f);
      this.tVol = { t: vol, T: gl.TEXTURE_3D };

      // shared index buffers
      const MQ = 1 << 17, idx = new Uint32Array(MQ * 6);
      for (let i = 0; i < MQ; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      this.quadIdx = gl.createBuffer();
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quadIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const bl = [];
      for (let i = 0; i < 16; i++) for (const k of [0, 1, 3, 0, 3, 2, 2, 3, 4]) bl.push(i * 5 + k);
      this.bladeIdx = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bladeIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bl), gl.STATIC_DRAW);

      // creatures, halos, puffs
      this.cubeBuf = gl.createBuffer();
      this.cubeVao = gl.createVertexArray();
      gl.bindVertexArray(this.cubeVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuf);
      for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 80, i * 16); gl.vertexAttribDivisor(i, 1); }
      this.cubeN = 0;
      this.haloBuf = gl.createBuffer();
      this.haloVao = gl.createVertexArray();
      gl.bindVertexArray(this.haloVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.haloBuf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(0, 1);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(1, 1);
      this.haloN = 0;
      this.puffBuf = gl.createBuffer();
      this.puffVao = gl.createVertexArray();
      gl.bindVertexArray(this.puffVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.puffBuf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(0, 1);
      this.puffN = 0;
      gl.bindVertexArray(null);

      // a stand-in ground map until the workers send the real one
      this.setMap(1, [-1, -1, 1, 1], new Float32Array([90, 0, 0, 90]), new Uint8Array(4));
      this.samp = gl.createSampler();
      gl.samplerParameteri(this.samp, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.samplerParameteri(this.samp, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.samplerParameteri(this.samp, gl.TEXTURE_COMPARE_MODE, gl.NONE);
      gl.samplerParameteri(this.samp, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.samplerParameteri(this.samp, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const env = { w: 256, h: 128, ifmt: gl.RGBA16F, wrap: gl.CLAMP_TO_EDGE, mips: 6 };
      this.tEnv = X.tex(gl, env);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      this.fEnv = X.fbo(gl, [this.tEnv]);
      this.tTerr = X.tex(gl, { w: 512, h: 512, ifmt: gl.RG16F });
      this.fTerr = X.fbo(gl, [this.tTerr]);
      this.tExp = [0, 1].map(() => X.tex(gl, { w: 1, h: 1, ifmt: gl.R16F, filter: gl.NEAREST }));
      this.fExp = this.tExp.map((t) => X.fbo(gl, [t]));
      for (const e of this.fExp) { gl.bindFramebuffer(gl.FRAMEBUFFER, e.f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    }
    // rect: corner x, corner z, 1/size, size
    setMap(n, rect, a, b) {
      const gl = this.gl;
      X.freeTex(gl, this.tMapA);
      X.freeTex(gl, this.tMapB);
      this.mapRect = rect;
      const h = new Uint16Array(a.length);
      for (let i = 0; i < a.length; i++) h[i] = half(a[i]);
      this.tMapA = X.tex(gl, { w: n, h: n, ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT, data: h });
      this.tMapB = X.tex(gl, { w: n, h: n, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: b });
      this.terrSun = null;
    }

    setQuality(q) {
      this.Q = q;
      const gl = this.gl;
      if (this.shRes !== q.shadow) {
        this.shRes = q.shadow;
        if (this.tShadow) { gl.deleteTexture(this.tShadow.t); this.fShadow.forEach((f) => gl.deleteFramebuffer(f)); }
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, q.shadow, q.shadow, 4);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        this.tShadow = { t, T: gl.TEXTURE_2D_ARRAY };
        this.fShadow = [0, 1, 2, 3].map((i) => {
          const f = gl.createFramebuffer();
          gl.bindFramebuffer(gl.FRAMEBUFFER, f);
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, t, 0, i);
          gl.drawBuffers([gl.NONE]);
          return f;
        });
        this.casc = [];
      }
      this.casc = [];
      this.sizeKey = "";
    }
    resize() {
      const gl = this.gl, c = this.canvas, q = this.Q;
      const dpr = Math.min(window.devicePixelRatio || 1, q.scale > 1 ? 2 : 1.5);
      const W = Math.max(2, Math.round(c.clientWidth * dpr)), H = Math.max(2, Math.round(c.clientHeight * dpr));
      const cap = Math.min(1, Math.sqrt((q.scale > 1 ? 5.2e6 : 2.4e6) / (W * H)));
      const s = q.scale * cap * this.tuned;
      const w = Math.max(64, Math.round(W * s)), h = Math.max(36, Math.round(H * s));
      const key = [W, H, w, h, q.name].join();
      if (key === this.sizeKey) return;
      this.sizeKey = key;
      c.width = W;
      c.height = H;
      this.free();
      this.w = w;
      this.h = h;
      const T = (o) => X.tex(gl, Object.assign({ w, h, filter: gl.NEAREST }, o));
      this.tDepth = T({ ifmt: gl.DEPTH_COMPONENT24 });
      this.tDepth2 = T({ ifmt: gl.DEPTH_COMPONENT24 });
      this.g = [T({ ifmt: gl.RGBA8 }), T({ ifmt: gl.RGB10_A2 }), T({ ifmt: gl.RGBA8 }), T({ ifmt: gl.RGBA8 })];
      this.fG = X.fbo(gl, this.g, this.tDepth);
      const lit = q.small ? gl.R11F_G11F_B10F : gl.RGBA16F; // half the memory traffic on slow graphics
      this.tHdr = T({ ifmt: lit, filter: gl.LINEAR });
      this.tHdr2 = T({ ifmt: lit, filter: gl.LINEAR });
      this.fHdr = X.fbo(gl, [this.tHdr]);
      this.fHdrZ = X.fbo(gl, [this.tHdr], this.tDepth);
      this.fHdr2 = X.fbo(gl, [this.tHdr2], this.tDepth2);
      // the picture is put together over time at the size of the page, or the drawn size if that is larger
      const most = q.small ? Math.min(cap, Math.sqrt(1.3e6 / (W * H))) : cap, FW = Math.max(w, Math.round(W * most)), FH = Math.max(h, Math.round(H * most));
      this.fw = FW;
      this.fh = FH;
      this.tHist = [0, 1].map(() => X.tex(gl, { w: FW, h: FH, ifmt: lit }));
      this.fHist = this.tHist.map((t) => X.fbo(gl, [t]));
      const d = (k) => [Math.max(8, Math.ceil(w / k)), Math.max(8, Math.ceil(h / k))];
      let [a, b] = d(2);
      this.tAo = X.tex(gl, { w: a, h: b, ifmt: gl.R8 });
      this.fAo = X.fbo(gl, [this.tAo]);
      [a, b] = d(q.fogDiv);
      this.tFog = X.tex(gl, { w: a, h: b, ifmt: gl.RGBA16F });
      this.fFog = X.fbo(gl, [this.tFog]);
      [a, b] = d(q.cloudDiv);
      this.tCloud = [0, 1].map(() => X.tex(gl, { w: a, h: b, ifmt: gl.RGBA16F }));
      this.fCloud = this.tCloud.map((t) => X.fbo(gl, [t]));
      this.bloom = [];
      let bw = q.small ? FW / 2 : FW, bh = q.small ? FH / 2 : FH;
      for (let i = 0; i < 7 && Math.min(bw, bh) > 12; i++) {
        bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2);
        const t = X.tex(gl, { w: bw, h: bh, ifmt: lit });
        this.bloom.push({ t, f: X.fbo(gl, [t]) });
      }
      this.fresh = 0;
    }
    free() {
      const gl = this.gl;
      if (!this.tDepth) return;
      [this.tDepth, this.tDepth2, ...this.g, this.tHdr, this.tHdr2, ...this.tHist, this.tAo, this.tFog, ...this.tCloud, ...this.bloom.map((b) => b.t)].forEach((t) => X.freeTex(gl, t));
      [this.fG, this.fHdr, this.fHdrZ, this.fHdr2, ...this.fHist, this.fAo, this.fFog, ...this.fCloud, ...this.bloom.map((b) => b.f)].forEach((f) => X.freeFbo(gl, f));
    }

    // ---------------------------------------------------------------- pieces of world
    makeMesh(r) {
      const gl = this.gl, m = { solid: null, water: null, leaf: null, grass: null, det: null, imp: null, bytes: 0 };
      const buf = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); m.bytes += data.byteLength; return b; };
      const quads = (data) => {
        if (!data.length) return null;
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const b = buf(data);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 8, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quadIdx);
        return { vao, b, n: Math.min(data.length / 8, 1 << 17) * 6 };
      };
      const inst = (data, idx) => {
        if (!data.length) return null;
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const b = buf(data);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 8, 0);
        gl.vertexAttribDivisor(0, 1);
        if (idx) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
        return { vao, b, n: data.length / 2 };
      };
      m.solid = quads(r.solid);
      if (m.solid) m.solid.sides = r.sides;
      m.water = quads(r.water);
      m.leaf = inst(r.leaf);
      m.grass = inst(r.grass, this.bladeIdx);
      if (r.detail) {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const b = buf(r.detail);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 28, 12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.BYTE, true, 28, 16);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 28, 20);
        gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 28, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quadIdx);
        m.det = { vao, b, n: Math.min(r.detailVerts / 4, 1 << 17) * 6, plants: Math.min(r.plants / 4, 1 << 17) * 6 };
      }
      if (r.trees.length) {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const b = buf(r.trees);
        for (const i of [4, 5]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 4) * 16); gl.vertexAttribDivisor(i, 1); }
        m.imp = { vao, b, n: r.trees.length / 8 };
      }
      gl.bindVertexArray(null);
      return m;
    }
    freeMesh(m) {
      const gl = this.gl;
      for (const k of ["solid", "water", "leaf", "grass", "det", "imp"]) if (m[k]) { gl.deleteVertexArray(m[k].vao); gl.deleteBuffer(m[k].b); }
    }
    gatherTrees(nodes, eye) { this.forest.gather(nodes, eye, this.extraTrees); }
    get treeOrigin() { return this.forest.origin; }
    setHalos(list) { this.haloN = list.length / 7; this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.haloBuf); this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(list), this.gl.DYNAMIC_DRAW); }
    setPuffs(list) { this.puffN = list.length / 4; this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.puffBuf); this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(list), this.gl.DYNAMIC_DRAW); }
    setCubes(arr, n) { this.cubeN = n; if (!n) return; const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuf); gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, n * 20), gl.DYNAMIC_DRAW); }

    // draws the blocks of one piece of world, leaving out the sides named in skip (one bit each)
    blocks(m, skip) {
      const gl = this.gl, at = m.sides, [count, from] = this.many;
      let k = 0, end = -1;
      for (let f = 0; f < 6; f++) {
        const a = Math.min(at[f], 1 << 17), b = Math.min(at[f + 1], 1 << 17);
        if (a === b || skip & (1 << f)) continue;
        if (a === end) count[k - 1] += (b - a) * 6;
        else { from[k] = a * 24; count[k++] = (b - a) * 6; }
        end = b;
        this.stats.tris += (b - a) * 2;
      }
      if (!k) return;
      gl.bindVertexArray(m.vao);
      if (this.multi && k > 1) this.multi.multiDrawElementsWEBGL(gl.TRIANGLES, count, 0, gl.UNSIGNED_INT, from, 0, k);
      else for (let i = 0; i < k; i++) gl.drawElements(gl.TRIANGLES, count[i], gl.UNSIGNED_INT, from[i]);
      this.stats.draws++;
    }
    // sides of a piece that point away from the eye
    hidden(n, P) {
      return (P[0] <= n.x0 ? 1 : 0) | (P[0] >= n.x0 + n.size ? 2 : 0) | (P[1] <= n.lo ? 4 : 0) | (P[1] >= n.hi ? 8 : 0) | (P[2] <= n.z0 ? 16 : 0) | (P[2] >= n.z0 + n.size ? 32 : 0);
    }

    // ---------------------------------------------------------------- frame
    bind(u, t) { this.gl.activeTexture(this.gl.TEXTURE0 + u); this.gl.bindTexture(t.T, t.t); }
    use(k) { const q = this.P[k]; this.gl.useProgram(q.p); return q.u; }
    to(f, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.f : null); gl.viewport(0, 0, w || f.w, h || f.h); }
    tri() { this.gl.bindVertexArray(this.noVao); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

    // cam: { pos, yaw, pitch, roll, fov }, day from LL.dayAt, s: everything else about this moment
    render(cam, day, s) {
      const gl = this.gl, Q = this.Q, F = this.data;
      this.resize();
      const w = this.w, h = this.h, fr = this.frame++;
      this.stats.draws = this.stats.tris = 0;
      // when this.prof is an object, time every step (only used while tuning)
      const px = new Uint8Array(16), wait = () => {
        const f = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fAo.f);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      };
      let last = this.prof ? (wait(), performance.now()) : 0;
      const mark = (k) => {
        if (!this.prof) return;
        wait();
        const t = performance.now();
        this.prof[k] = (this.prof[k] || 0) + t - last;
        last = t;
      };

      // camera
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const fwd = [cy * cp, sp, sy * cp];
      let right = [-sy, 0, cy], up = LL.cross3(right, fwd);
      if (cam.roll) {
        const c = Math.cos(cam.roll), q = Math.sin(cam.roll), r2 = right.map((v, i) => v * c + up[i] * q);
        up = up.map((v, i) => v * c - right[i] * q);
        right = r2;
      }
      this.fwd = fwd; this.right = right; this.up = up;
      const near = 0.12, far = 7000, asp = w / h;
      const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
      const k = (fr % (w < this.fw ? 32 : 16)) + 1, jx = (hal(k, 2) - 0.5) / w, jy = (hal(k, 3) - 0.5) / h;
      M4.basis(this.view, right, up, [-fwd[0], -fwd[1], -fwd[2]]);
      M4.persp(this.proj, cam.fov, asp, near, far, -2 * jx, -2 * jy);
      M4.persp(this.projn, cam.fov, asp, near, far, 0, 0);
      M4.mul(this.vp, this.proj, this.view);
      M4.mul(this.vpn, this.projn, this.view);
      M4.invert(this.ivp, this.vp);
      const P = cam.pos;
      if (this.prev) {
        const t = this.tmp;
        t.fill(0); t[0] = t[5] = t[10] = t[15] = 1;
        t[12] = P[0] - this.prev.p[0]; t[13] = P[1] - this.prev.p[1]; t[14] = P[2] - this.prev.p[2];
        if (Math.hypot(t[12], t[13], t[14]) > 40) this.fresh = 0;
        M4.mul(this.pvp, this.prev.vp, t);
      } else this.pvp.set(this.vpn);

      // shadow maps for the main light
      const L = day.light, lit = day.sun[0] + day.sun[1] + day.sun[2] > 0.004;
      this.sunDir = L;
      this.planShadows(P, fwd, L, s.ground);

      // per-frame values, in the order of the Frame block
      F.set(this.vp, 0); F.set(this.ivp, 16); F.set(this.pvp, 32); F.set(this.view, 48); F.set(this.proj, 64);
      for (let i = 0; i < 4; i++) if (this.casc[i]) F.set(this.shadowMatrix(this.casc[i], P, false), 80 + i * 16);
      const v4 = (o, a, b, c, d) => { F[o] = a; F[o + 1] = b; F[o + 2] = c; F[o + 3] = d; };
      const lens = Math.tan(cam.fov / 2), under = s.under ? 1 : 0, cave = s.cave || 0;
      v4(144, P[0], P[1], P[2], s.time);
      v4(148, L[0], L[1], L[2], day.isSun ? 1 : 0);
      v4(152, ...day.sun, day.sunDir[1]);
      v4(156, w, h, 1 / w, 1 / h);
      v4(160, ...day.z, 0); v4(164, ...day.m, 0); v4(168, ...day.h, 0);
      v4(172, ...day.s); v4(176, ...day.a);
      v4(180, ...day.amb, day.night);
      v4(184, ...day.bnc, s.lampK || 1);
      v4(188, 1, 1, 1, day.haze * (s.hazeK || 1) * (1 - cave * 0.6));
      v4(192, day.mist * 0.021 * (s.mistK === undefined ? 1 : s.mistK), 15, 1, cave);
      v4(196, s.cover === undefined ? day.cover : s.cover, 1, 430, 270);
      v4(200, ...day.cl, 0); v4(204, ...day.cd, 0);
      v4(208, fr % 64, s.exposure || 1, under, s.aurora || 0);
      for (let i = 0; i < 4; i++) F[212 + i] = this.casc[i] && lit ? this.casc[i].R : 0;
      v4(216, this.mapRect[0], this.mapRect[1], this.mapRect[2], this.mapRect[3]);
      v4(220, 0.83, 0.56, s.wind === undefined ? 1 : s.wind, Q.near);
      v4(224, ...day.sunDir, day.disc);
      v4(228, ...day.moonDir, day.moon);
      v4(232, lens * asp, lens, near, far);
      const pl = s.lights || [];
      for (let i = 0; i < 16; i++) {
        const q = pl[i];
        if (q) { v4(236 + i * 4, q.x - P[0], q.y - P[1], q.z - P[2], q.r); v4(300 + i * 4, q.c[0], q.c[1], q.c[2], 0); }
      }
      v4(364, Math.min(16, pl.length), s.tone === undefined ? 1 : s.tone, day.sat, day.con);
      v4(368, 1, 1, 1, s.vignette === undefined ? 0.34 : s.vignette);
      v4(376, day.mist * 0.11 * (s.mistK === undefined ? 1 : s.mistK) * (1 - cave), 8, 64, 1);
      v4(372, Math.log2(w / this.fw) - (w < this.fw ? 0.35 : 0.25), 7, this.fw, this.fh);
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F);

      for (const [u, t] of [[0, this.tNoise], [1, this.tVol], [2, this.tMapA], [3, this.tMapB]]) this.bind(u, t);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);

      const nodes = s.nodes;
      this.frustum(this.vpn);
      mark("plan");
      if (lit) this.drawShadows(nodes, P);
      this.hillShadow(day);
      mark("shadows");

      // ---- solid things
      this.to(this.fG);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.bind(UNIT.tMat, this.tMat);
      this.bind(UNIT.tLeaves, this.tLeaves);
      this.bind(UNIT.tSurf, this.tSurf);
      const seen = [];
      for (const n of nodes) if (this.inView(n, P)) seen.push(n);
      seen.sort((a, b) => a.dist - b.dist);
      this.seen = seen.length;
      if (this.cubeN) {
        this.use("cube");
        gl.bindVertexArray(this.cubeVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.cubeN);
      }
      let u = this.use(Q.thin ? "voxLite" : "vox");
      gl.enable(gl.CULL_FACE);
      for (const n of seen) {
        const m = n.mesh.solid;
        if (!m) continue;
        gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], n.cell);
        this.blocks(m, this.hidden(n, P));
      }
      gl.disable(gl.CULL_FACE);
      mark("blocks");
      this.bind(UNIT.tSurf, this.tSurf);
      this.forest.draw(P);
      mark("trees");
      // leaf fluff, grass, small models
      u = this.use("leaf");
      for (const n of seen) {
        const m = n.mesh.leaf;
        if (!m || n.dist > Q.leaf) continue;
        gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], n.cell);
        gl.uniform3f(u.uW, n.x0, 0, n.z0);
        gl.bindVertexArray(m.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, m.n);
        this.stats.draws++; this.stats.tris += 4 * m.n;
      }
      u = this.use("grass");
      for (const n of seen) {
        const m = n.mesh.grass;
        if (!m || n.dist > Q.grass) continue;
        const b = Q.blades[n.dist < Q.grass * 0.2 ? 0 : n.dist < Q.grass * 0.5 ? 1 : 2];
        gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], 1);
        gl.uniform3f(u.uW, n.x0, 0, n.z0);
        gl.uniform3f(u.uG, Q.grass, (12 / b) ** 0.62, 1);
        gl.bindVertexArray(m.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, b * 9, gl.UNSIGNED_SHORT, 0, m.n);
        this.stats.draws++; this.stats.tris += b * 3 * m.n;
      }
      mark("grass");
      u = this.use("det");
      for (const n of seen) {
        const m = n.mesh.det, from = m && n.dist > Q.plants ? m.plants : 0;
        if (!m || from >= m.n) continue;
        gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], 1);
        gl.uniform3f(u.uW, n.x0, 0, n.z0);
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.n - from, gl.UNSIGNED_INT, from * 4);
        this.stats.draws++; this.stats.tris += (m.n - from) / 3;
      }
      mark("details");
      // trees far away
      u = this.use("imp");
      this.bind(UNIT.tImpA, this.forest.tA);
      this.bind(UNIT.tImpN, this.forest.tN);
      gl.uniform4fv(u.uK, this.forest.kinds);
      gl.uniform4f(u.uEye, 0, 0, 0, 0);
      gl.uniform4f(u.uFade, Q.trees[2] * 0.93, Q.trees[2] * 1.07, 0, 0);
      for (const n of seen) {
        const m = n.mesh.imp;
        if (!m || n.dist + n.size * 1.5 < Q.trees[2] * 0.38) continue;
        gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], 1);
        gl.uniform3f(u.uW, n.x0, 0, n.z0);
        gl.bindVertexArray(m.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, m.n);
        this.stats.draws++; this.stats.tris += 2 * m.n;
      }

      mark("far trees");
      // ---- full-screen steps
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      const ci = fr & 1;
      this.to(this.fEnv);
      this.use("env");
      if (fr % 2 === 0 || this.fresh < 3) { this.tri(); this.bind(UNIT.tEnv, this.tEnv); gl.generateMipmap(gl.TEXTURE_2D); }
      this.bind(UNIT.tEnv, this.tEnv);
      this.bind(UNIT.tTerr, this.tTerr);
      this.bind(UNIT.tShadow, this.tShadow);
      this.bind(UNIT.tShadowRaw, this.tShadow);
      gl.bindSampler(UNIT.tShadowRaw, this.samp);
      this.bind(UNIT.tDepth, this.tDepth);
      this.g.forEach((t, i) => this.bind(UNIT.tG0 + i, t));

      u = this.use("cloud");
      this.to(this.fCloud[ci]);
      this.bind(UNIT.tSrc, this.tCloud[1 - ci]);
      gl.uniform1f(u.uKeep, this.fresh > 2 ? 0.9 : this.fresh ? 0.5 : 0);
      gl.uniform1i(u.uSteps, Q.cloud);
      this.tri();

      mark("sky");
      this.to(this.fAo);
      if (Q.ao) { u = this.use("ao"); gl.uniform1i(u.uTaps, Q.ao); this.tri(); } else { gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); }

      mark("corners");
      this.to(this.fHdr);
      u = this.use("light");
      this.bind(UNIT.tSrc2, this.tCloud[ci]);
      this.bind(UNIT.tSrc3, this.tAo);
      gl.uniform1i(u.uTaps, Q.taps);
      this.tri();

      mark("light");
      // ---- water reads a copy of the picture so far
      const wet = seen.filter((n) => n.mesh.water);
      if (wet.length) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fHdrZ.f);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fHdr2.f);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        this.to(this.fHdrZ);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        this.bind(UNIT.tDepth, this.tDepth2);
        this.bind(UNIT.tSrc, this.tHdr2);
        u = this.use("water");
        gl.uniform1i(u.uSteps, Q.ssr);
        for (const n of wet) {
          const m = n.mesh.water;
          gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], n.cell);
          gl.uniform3f(u.uW, n.x0, 0, n.z0);
          gl.bindVertexArray(m.vao);
          gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
          this.stats.draws++;
        }
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        this.bind(UNIT.tDepth, this.tDepth);
      }

      mark("water");
      // ---- mist
      this.to(this.fFog);
      u = this.use("fog");
      gl.uniform1i(u.uSteps, Q.fog);
      this.tri();
      this.to(this.fHdr);
      this.use("fogUp");
      this.bind(UNIT.tSrc, this.tFog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.SRC_ALPHA);
      this.tri();

      mark("mist");
      // ---- things in the air
      this.to(this.fHdrZ);
      this.bind(UNIT.tDepth, this.tDepth2);
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(this.noVao);
      if (!under) {
        this.use("petal");
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.round(1500 * Q.air));
      }
      if (this.puffN) {
        this.use("puff");
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindVertexArray(this.puffVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 48, this.puffN);
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      u = this.use("mote");
      gl.bindVertexArray(this.noVao);
      gl.uniform1f(u.uFly, 0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.round(420 * Q.air));
      if (day.night > 0.25 && cave < 0.6) { gl.uniform1f(u.uFly, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.round(260 * Q.air)); }
      if (this.haloN) {
        u = this.use("halo");
        gl.uniform1f(u.uK, (0.1 + 0.9 * Math.max(day.night, cave * 0.8, LL.ss(0.5, 0.2, day.amb[2]) * 0.55)) * 1.1);
        gl.bindVertexArray(this.haloVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.haloN);
      }
      if (s.beams && s.beams.length) {
        u = this.use("beam");
        gl.bindVertexArray(this.noVao);
        for (const b of s.beams) { gl.uniform4f(u.uB, b.x - P[0], b.y - P[1], b.z - P[2], b.k); gl.drawArrays(gl.TRIANGLES, 0, 6); }
      }
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      this.bind(UNIT.tDepth, this.tDepth);

      mark("air");
      // ---- steady, expose, bloom, finish
      const hi = fr & 1;
      this.to(this.fHist[hi]);
      u = this.use(Q.small ? "taaLite" : "taa");
      this.bind(UNIT.tSrc, this.tHdr);
      this.bind(UNIT.tSrc2, this.tHist[1 - hi]);
      gl.uniform4f(u.uJit, jx, jy, this.fresh ? 1 : 0, 0);
      this.tri();
      mark("steady");
      u = this.use("down");
      let src = this.tHist[hi];
      this.bloom.forEach((b, i) => {
        this.to(b.f);
        this.bind(UNIT.tSrc, src);
        gl.uniform1f(u.uFirst, i ? 0 : 1);
        this.tri();
        src = b.t;
      });
      u = this.use("exp");
      this.to(this.fExp[hi]);
      this.bind(UNIT.tSrc, this.bloom[Math.min(4, this.bloom.length - 1)].t);
      this.bind(UNIT.tSrc2, this.tExp[1 - hi]);
      gl.uniform1f(u.uRate, this.fresh < 4 ? 1 : 1 - Math.exp(-(s.dt || 0.016) * 1.6));
      this.tri();
      u = this.use("up");
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1f(u.uK, 0.9);
      for (let i = this.bloom.length - 1; i > 0; i--) { this.to(this.bloom[i - 1].f); this.bind(UNIT.tSrc, this.bloom[i].t); this.tri(); }
      gl.disable(gl.BLEND);
      mark("glow");
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      u = this.use("final");
      this.bind(UNIT.tSrc, this.tHist[hi]);
      this.bind(UNIT.tSrc2, this.bloom[0].t);
      this.bind(UNIT.tSrc3, this.tExp[hi]);
      gl.uniform4f(u.uFx, 0.2, this.focus.on, this.focus.at, this.fade);
      this.tri();
      gl.bindSampler(UNIT.tShadowRaw, null);
      gl.bindVertexArray(null);
      mark("finish");
      this.prev = { vp: this.vpn.slice(), p: P.slice() };
      this.fresh++;
    }

    // ---------------------------------------------------------------- shadows
    planShadows(P, fwd, L, ground) {
      const Q = this.Q, fr = this.frame;
      const high = LL.clamp((P[1] - (ground || P[1])) / 90, 1, 3.4);
      const r = LL.norm3(LL.cross3(Math.abs(L[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0], L)), u = LL.cross3(L, r);
      this.redo = [];
      for (let i = 0; i < 4; i++) {
        let R = Q.casc[i];
        if (!R) { this.casc[i] = null; continue; }
        if (i) R *= i === 3 ? Math.min(high, 1.6) : high;
        const old = this.casc[i];
        const every = (Q.every || [1, 1, 2, 7])[i];
        const C0 = [P[0] + fwd[0] * R * 0.62, P[1] + fwd[1] * R * 0.4, P[2] + fwd[2] * R * 0.62];
        if (old && fr % every !== i % every && Math.abs(old.R - R) < R * 0.2 && Math.hypot(old.W[0] - C0[0], old.W[1] - C0[1], old.W[2] - C0[2]) < R * 0.4) continue;
        if (old && Math.abs(old.R - R) < R * 0.12) R = old.R;
        // keep the light still between frames so shadow edges do not crawl
        let B = [r, u, L];
        if (old && LL.dot3(old.B[2], L) > 1 - 1.5e-7 * (i < 2 ? 1 : 4)) B = old.B;
        const tx = (2 * R) / this.shRes, a = Math.round(LL.dot3(C0, B[0]) / tx) * tx, b = Math.round(LL.dot3(C0, B[1]) / tx) * tx, c = Math.round(LL.dot3(C0, B[2]) / 16) * 16;
        const C = [0, 1, 2].map((q) => B[0][q] * a + B[1][q] * b + B[2][q] * c);
        this.casc[i] = { R, B, C, W: C0 };
        this.redo.push(i);
      }
    }
    // clip: true for drawing the map, false for reading it
    shadowMatrix(c, P, clip) {
      const m = new Float32Array(16), k = clip ? 1 / c.R : 0.5 / c.R, d = clip ? 2 / DEPTH_RANGE : 1 / DEPTH_RANGE, o = clip ? 0 : 0.5;
      const q = [P[0] - c.C[0], P[1] - c.C[1], P[2] - c.C[2]];
      for (let i = 0; i < 3; i++) { m[i * 4] = c.B[0][i] * k; m[i * 4 + 1] = c.B[1][i] * k; m[i * 4 + 2] = -c.B[2][i] * d; }
      m[12] = LL.dot3(q, c.B[0]) * k + o; m[13] = LL.dot3(q, c.B[1]) * k + o; m[14] = -LL.dot3(q, c.B[2]) * d + o; m[15] = 1;
      return m;
    }
    drawShadows(nodes, P) {
      const gl = this.gl, Q = this.Q, N = this.shRes;
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.LEQUAL);
      gl.viewport(0, 0, N, N);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      this.bind(UNIT.tLeaves, this.tLeaves);
      this.bind(UNIT.tImpA, this.forest.tA);
      const L = this.sunDir;
      for (const i of this.redo) {
        const c = this.casc[i], M = this.shadowMatrix(c, P, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fShadow[i]);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.polygonOffset(1.6, 2);
        const list = [];
        for (const n of nodes) {
          const e = n.size / 2, top = Math.max(n.hi, n.treeTop || 0), hy = (top - n.lo) / 2, x = n.x0 + e - c.C[0], y = (top + n.lo) / 2 - c.C[1], z = n.z0 + e - c.C[2];
          let ok = true;
          for (let a = 0; a < 2 && ok; a++) {
            const b = c.B[a];
            if (Math.abs(b[0] * x + b[1] * y + b[2] * z) > c.R + Math.abs(b[0]) * e + Math.abs(b[1]) * hy + Math.abs(b[2]) * e) ok = false;
          }
          if (ok) list.push(n);
        }
        let u = this.use("voxS");
        gl.uniformMatrix4fv(u.uL, false, M);
        // only the sides the light falls on can cast a shadow
        const dark = (L[0] < 0.001 ? 1 : 0) | (L[0] > -0.001 ? 2 : 0) | (L[1] < 0.001 ? 4 : 0) | (L[1] > -0.001 ? 8 : 0) | (L[2] < 0.001 ? 16 : 0) | (L[2] > -0.001 ? 32 : 0);
        for (const n of list) {
          const m = n.mesh.solid;
          if (!m) continue;
          gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], n.cell);
          this.blocks(m, dark);
        }
        if (i < 2) {
          u = this.use("detS");
          gl.uniformMatrix4fv(u.uL, false, M);
          for (const n of list) {
            // the shadow of a small plant only matters close by
            const m = n.mesh.det, from = m && n.dist > Q.plants * (i ? 0.25 : 0.5) ? m.plants : 0;
            if (!m || from >= m.n) continue;
            gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], 1);
            gl.uniform3f(u.uW, n.x0, 0, n.z0);
            gl.bindVertexArray(m.vao);
            gl.drawElements(gl.TRIANGLES, m.n - from, gl.UNSIGNED_INT, from * 4);
          }
          if (this.cubeN) { u = this.use("cubeS"); gl.uniformMatrix4fv(u.uL, false, M); gl.bindVertexArray(this.cubeVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.cubeN); }
        }
        const full = i < 2;
        if (full) this.forest.shadow(P, c, M, i === 0);
        u = this.use("impS");
        gl.uniformMatrix4fv(u.uL, false, M);
        gl.uniform4fv(u.uK, this.forest.kinds);
        gl.uniform4f(u.uEye, L[0], L[1], L[2], 1);
        gl.uniform4f(u.uFade, full ? Q.trees[2] : -1, 0, 0, 0);
        for (const n of list) {
          const m = n.mesh.imp;
          if (!m || (full && n.dist + n.size * 1.5 < Q.trees[2] * 0.4)) continue;
          gl.uniform4f(u.uO, n.x0 - P[0], -P[1], n.z0 - P[2], 1);
          gl.bindVertexArray(m.vao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, m.n);
          this.stats.draws++; this.stats.tris += 2 * m.n;
        }
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    hillShadow(day) {
      const L = day.light, o = this.terrSun;
      if (o && Math.abs(o[0] - L[0]) + Math.abs(o[1] - L[1]) + Math.abs(o[2] - L[2]) < 0.0022) return;
      this.terrSun = L.slice();
      const gl = this.gl;
      gl.disable(gl.DEPTH_TEST);
      this.to(this.fTerr);
      this.use("terr");
      this.tri();
    }

    // ---------------------------------------------------------------- culling
    frustum(m) {
      const p = [];
      for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
        const a = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]];
        const l = Math.hypot(a[0], a[1], a[2]);
        p.push(a.map((v) => v / l));
      }
      this.planes = p;
    }
    inView(n, P) {
      const x0 = n.x0 - 4 - P[0], x1 = n.x0 + n.size + 4 - P[0], z0 = n.z0 - 4 - P[2], z1 = n.z0 + n.size + 4 - P[2];
      const y0 = n.lo - 1 - P[1], y1 = Math.max(n.hi + 2, n.treeTop || 0) - P[1];
      for (const p of this.planes) {
        if (p[0] * (p[0] > 0 ? x1 : x0) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z1 : z0) + p[3] < 0) return false;
      }
      return true;
    }
  }
  LL.Renderer = Renderer;

  const fb = new Float32Array(1), ib = new Uint32Array(fb.buffer);
  function half(v) {
    fb[0] = v;
    const x = ib[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112, m = (x >> 13) & 1023;
    if (e <= 0) return s;
    if (e > 30) return s | 0x7bff;
    return s | (e << 10) | m;
  }
})(window.LL);
