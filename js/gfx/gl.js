// Small helpers over WebGL2, and the handful of matrix functions the game needs.
(function (LL) {
  "use strict";
  const X = (LL.X = {});

  X.compile = function (gl, name, vs, fs) {
    const make = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram(), a = make(gl.VERTEX_SHADER, vs), b = make(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, a);
    gl.attachShader(p, b);
    gl.linkProgram(p);
    return { name, p, a, b, vs, fs, u: null };
  };
  // finishing is separate so the driver can compile many programs at once
  X.finish = function (gl, q) {
    if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) {
      const log = [gl.getShaderInfoLog(q.a), gl.getShaderInfoLog(q.b), gl.getProgramInfoLog(q.p)].filter(Boolean).join("\n");
      throw new Error("Shader " + q.name + " failed:\n" + log);
    }
    q.u = {};
    const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const f = gl.getActiveUniform(q.p, i);
      const key = f.name.replace(/\[0\]$/, "");
      q.u[key] = gl.getUniformLocation(q.p, f.name);
    }
    const b = gl.getUniformBlockIndex(q.p, "Frame");
    if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(q.p, b, 0);
    gl.deleteShader(q.a);
    gl.deleteShader(q.b);
    q.vs = q.fs = null;
    return q;
  };

  // o: w, h, ifmt, fmt, type, data, filter, wrap, mips, layers
  X.tex = function (gl, o) {
    const T = o.d3 ? gl.TEXTURE_3D : o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    const t = gl.createTexture();
    gl.bindTexture(T, t);
    const f = o.filter || gl.LINEAR, w = o.wrap || gl.CLAMP_TO_EDGE;
    if (o.layers) gl.texStorage3D(T, o.mips || 1, o.ifmt, o.w, o.h, o.layers);
    else gl.texStorage2D(T, o.mips || 1, o.ifmt, o.w, o.h);
    if (o.data && !o.layers) gl.texSubImage2D(T, 0, 0, 0, o.w, o.h, o.fmt, o.type, o.data);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, o.mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : f);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, w);
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, w);
    if (o.d3) gl.texParameteri(T, gl.TEXTURE_WRAP_R, w);
    if (o.data && o.mips > 1) gl.generateMipmap(T);
    return { t, T, w: o.w, h: o.h, layers: o.layers || 0, ifmt: o.ifmt };
  };
  X.fbo = function (gl, colors, depth) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.t, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.t, 0);
    gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error("Framebuffer incomplete: 0x" + s.toString(16));
    return { f, w: (colors[0] || depth).w, h: (colors[0] || depth).h };
  };
  X.freeTex = (gl, t) => t && gl.deleteTexture(t.t);
  X.freeFbo = (gl, f) => f && gl.deleteFramebuffer(f.f);

  // ---- 4x4 matrices, column major
  const M4 = (LL.M4 = {});
  M4.mul = function (o, a, b) {
    for (let c = 0; c < 4; c++) {
      const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = b[c * 4 + 3];
      for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * x + a[r + 4] * y + a[r + 8] * z + a[r + 12] * w;
    }
    return o;
  };
  M4.persp = function (o, fy, asp, n, f, jx, jy) {
    const t = 1 / Math.tan(fy / 2);
    o.fill(0);
    o[0] = t / asp; o[5] = t; o[8] = jx || 0; o[9] = jy || 0;
    o[10] = (f + n) / (n - f); o[11] = -1; o[14] = (2 * f * n) / (n - f);
    return o;
  };
  M4.ortho = function (o, l, r, b, t, n, f) {
    o.fill(0);
    o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
    return o;
  };
  // rotation-only view matrix from a right-handed basis (right, up, back)
  M4.basis = function (o, r, u, b) {
    o[0] = r[0]; o[4] = r[1]; o[8] = r[2]; o[12] = 0;
    o[1] = u[0]; o[5] = u[1]; o[9] = u[2]; o[13] = 0;
    o[2] = b[0]; o[6] = b[1]; o[10] = b[2]; o[14] = 0;
    o[3] = o[7] = o[11] = 0; o[15] = 1;
    return o;
  };
  M4.invert = function (o, a) {
    const b = [];
    const s0 = a[0] * a[5] - a[4] * a[1], s1 = a[0] * a[6] - a[4] * a[2], s2 = a[0] * a[7] - a[4] * a[3];
    const s3 = a[1] * a[6] - a[5] * a[2], s4 = a[1] * a[7] - a[5] * a[3], s5 = a[2] * a[7] - a[6] * a[3];
    const c5 = a[10] * a[15] - a[14] * a[11], c4 = a[9] * a[15] - a[13] * a[11], c3 = a[9] * a[14] - a[13] * a[10];
    const c2 = a[8] * a[15] - a[12] * a[11], c1 = a[8] * a[14] - a[12] * a[10], c0 = a[8] * a[13] - a[12] * a[9];
    const d = 1 / (s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0);
    b[0] = (a[5] * c5 - a[6] * c4 + a[7] * c3) * d; b[1] = (-a[1] * c5 + a[2] * c4 - a[3] * c3) * d;
    b[2] = (a[13] * s5 - a[14] * s4 + a[15] * s3) * d; b[3] = (-a[9] * s5 + a[10] * s4 - a[11] * s3) * d;
    b[4] = (-a[4] * c5 + a[6] * c2 - a[7] * c1) * d; b[5] = (a[0] * c5 - a[2] * c2 + a[3] * c1) * d;
    b[6] = (-a[12] * s5 + a[14] * s2 - a[15] * s1) * d; b[7] = (a[8] * s5 - a[10] * s2 + a[11] * s1) * d;
    b[8] = (a[4] * c4 - a[5] * c2 + a[7] * c0) * d; b[9] = (-a[0] * c4 + a[1] * c2 - a[3] * c0) * d;
    b[10] = (a[12] * s4 - a[13] * s2 + a[15] * s0) * d; b[11] = (-a[8] * s4 + a[9] * s2 - a[11] * s0) * d;
    b[12] = (-a[4] * c3 + a[5] * c1 - a[6] * c0) * d; b[13] = (a[0] * c3 - a[1] * c1 + a[2] * c0) * d;
    b[14] = (-a[12] * s3 + a[13] * s1 - a[14] * s0) * d; b[15] = (a[8] * s3 - a[9] * s1 + a[10] * s0) * d;
    for (let i = 0; i < 16; i++) o[i] = b[i];
    return o;
  };
  LL.norm3 = function (v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  LL.cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  LL.dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  LL.hex = function (h) {
    if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  };
})(window.LL = window.LL || {});
