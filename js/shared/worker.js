// Runs inside each world worker: one message in, one finished piece of world out.
function LL_WORKER(LL, scope) {
  "use strict";
  scope.onmessage = function (e) {
    const j = e.data;
    if (j.type === "map") {
      const r = LL.mapJob(j);
      scope.postMessage({ type: "map", id: j.id, r0: r.r0, r1: r.r1, a: r.a, b: r.b }, [r.a.buffer, r.b.buffer]);
      return;
    }
    const t = performance.now();
    let r;
    try {
      r = LL.chunkJob(j);
    } catch (err) {
      scope.postMessage({ type: "fail", id: j.id, text: "chunk " + [j.lod, j.cx, j.cz] + ": " + (err.stack || err) });
      return;
    }
    r.type = "chunk";
    r.id = j.id;
    r.stamp = j.stamp;
    r.ms = performance.now() - t;
    const move = [r.solid.buffer, r.sides.buffer, r.water.buffer, r.leaf.buffer, r.grass.buffer, r.trees.buffer];
    if (r.vox) move.push(r.vox.buffer);
    if (r.detail) move.push(r.detail);
    scope.postMessage(r, move);
  };
}
