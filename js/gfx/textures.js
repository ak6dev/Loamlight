// Turns the painted boards, noise and block colours into textures. The painting itself is in
// js/shared/painter.js, and nothing is loaded from a file.
(function (LL) {
  "use strict";
  const { X } = LL;

  const wide = (gl, T, n) => {
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    if (ext) gl.texParameterf(T, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  };

  LL.makeNoise = function (R, aniso) {
    const gl = R.gl, N = 1024, r = LL.rng(404), lots = [];
    for (const n of [16, 64, 256, 1024, 4096, 16384, 576, 576]) for (let i = 0; i < n; i++) lots.push(r());
    const data = new Float32Array(256 * Math.ceil(lots.length / 256));
    data.set(lots);
    const seed = X.tex(gl, { w: 256, h: data.length / 256, ifmt: gl.R32F, fmt: gl.RED, type: gl.FLOAT, data, filter: gl.NEAREST });
    const t = X.tex(gl, { w: N, h: N, ifmt: gl.RGBA8, wrap: gl.REPEAT, mips: 11 });
    const f = X.fbo(gl, [t]);
    R.once("noise", f, seed);
    gl.deleteFramebuffer(f.f);
    X.freeTex(gl, seed);
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    wide(gl, gl.TEXTURE_2D, aniso);
    return t;
  };

  // one column per block: body + style, light + roughness, dark + glow, extras
  LL.makeMatTex = function (gl) {
    const d = new Uint8Array(256 * 4 * 4);
    const put = (row, id, c, w) => {
      const o = (id + row * 256) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = w;
    };
    for (const m of LL.MATS) {
      put(0, m.id, LL.hex(m.a), m.style);
      put(1, m.id, LL.hex(m.b), m.rough * 255);
      put(2, m.id, LL.hex(m.c), m.glow * 255);
      put(3, m.id, [m.trans * 255, m.metal * 255, m.leaf], 255);
    }
    return X.tex(gl, { w: 256, h: 4, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: d, filter: gl.NEAREST });
  };

  // layers of the surface texture and of the leaf texture; the shaders use the same numbers
  LL.SURF = { turf: 0, rock: 1, oak: 2, fir: 3, pale: 4, blush: 5, leafy: 6, edge: 7 };
  LL.LEAVES = { spray: 0, sprig: 1, blossom: 2, round: 3, strand: 4, ivy: 5, shrub: 6, bough: 7, sprayFar: 8, blossomFar: 9, roundFar: 10, shrubFar: 11 };

  // Has every board painted, by workers if the browser allows them.
  // sizes: { ground, leaf }. told(k) hears how far it is, 0..1
  LL.paintAll = async function (sizes, told) {
    const mips = Math.log2(sizes.leaf) - 1;
    const jobs = [["sprig", "bough"], ["blossom", "blossomFar"], ["spray", "sprayFar"], ["shrub", "shrubFar"], ["round", "roundFar"], ["strand", "ivy"]].map((keys) => ({ keys, N: sizes.leaf, mips }));
    for (const ground of ["turf", "edge", "leafy"]) jobs.push({ ground, N: sizes.ground });
    const out = { leaves: {}, ground: {}, mips }, all = jobs.length;
    const take = (j, r) => { if (j.ground) out.ground[j.ground] = r; else for (const q of r) out.leaves[q.key] = q.sizes; told((all - jobs.length) / all); };
    const here = async () => { LL_PAINTER(LL); while (jobs.length) { const j = jobs.shift(); take(j, j.ground ? LL.paintGround(j.ground, j.N) : LL.paintLeaves(j.keys, j.N, j.mips)); await new Promise((r) => setTimeout(r)); } };
    if (typeof OffscreenCanvas === "undefined") { await here(); return out; }
    try {
      const src = `const LL={SURF:${JSON.stringify(LL.SURF)},LEAVES:${JSON.stringify(LL.LEAVES)}};(${LL_NOISE})(LL);(${LL_PAINTER})(LL);
        onmessage=(e)=>{const j=e.data;if(j.ground){const r=LL.paintGround(j.ground,j.N);postMessage(r,[r.buffer]);}else{const r=LL.paintLeaves(j.keys,j.N,j.mips);postMessage(r,r.flatMap((q)=>q.sizes.map((s)=>s.buffer)));}};`;
      const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" })), n = LL.clamp((navigator.hardwareConcurrency || 4) - 2, 2, 6);
      await Promise.all(Array.from({ length: n }, () => new Promise((done, fail) => {
        const w = new Worker(url);
        let j = null;
        const next = () => { j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
        w.onmessage = (e) => { take(j, e.data); next(); };
        w.onerror = (e) => { if (j) jobs.push(j); w.terminate(); fail(e); };
        next();
      })));
      URL.revokeObjectURL(url);
    } catch (e) { await here(); }
    return out;
  };

  LL.makeSurf = function (R, painted, N, aniso) {
    const gl = R.gl, L = 8, T = gl.TEXTURE_2D_ARRAY, out = gl.createTexture();
    gl.bindTexture(T, out);
    gl.texStorage3D(T, Math.log2(N) + 1, gl.RGBA8, N, N, L);
    const f = { f: gl.createFramebuffer(), w: N, h: N };
    const rough = X.tex(gl, { w: N, h: N, ifmt: gl.RGBA16F, wrap: gl.REPEAT }), fr = X.fbo(gl, [rough]);
    const up = [2.2, 6, 5, 5, 3.2, 4.4, 2.6, 2.0]; // how deep the carving of each layer looks
    for (const key in LL.SURF) {
      const i = LL.SURF[key], src = painted[key] ? X.tex(gl, { w: N, h: N, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: painted[key], wrap: gl.REPEAT }) : rough;
      if (src === rough) R.once("surf", fr, R.tNoise, (u) => gl.uniform1i(u.uKind, i));
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.f);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, out, 0, i);
      R.once("surfN", f, src, (u) => gl.uniform1f(u.uUp, (up[i] * N) / 2048));
      if (src !== rough) X.freeTex(gl, src);
    }
    gl.deleteFramebuffer(f.f);
    gl.deleteFramebuffer(fr.f);
    X.freeTex(gl, rough);
    return ready(gl, T, out, aniso, gl.REPEAT, N, L, true);
  };
  // leaves: { key: [first size, half, quarter, ...] }, stored as tone, turn x, turn y, shape
  LL.makeLeaves = function (gl, leaves, N, mips, aniso) {
    const L = Object.keys(LL.LEAVES).length, T = gl.TEXTURE_2D_ARRAY, t = gl.createTexture();
    gl.bindTexture(T, t);
    gl.texStorage3D(T, mips, gl.RGBA8, N, N, L);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const key in LL.LEAVES) leaves[key].forEach((d, m) => gl.texSubImage3D(T, m, 0, 0, LL.LEAVES[key], N >> m, N >> m, 1, gl.RGBA, gl.UNSIGNED_BYTE, d));
    return ready(gl, T, t, aniso, gl.CLAMP_TO_EDGE, N, L, false);
  };
  function ready(gl, T, t, aniso, wrap, N, L, mips) {
    gl.bindTexture(T, t);
    if (mips) gl.generateMipmap(T);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, wrap);
    wide(gl, T, aniso);
    return { t, T, w: N, h: N, layers: L };
  }
})(window.LL);
