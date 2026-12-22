// A tiny local web server for the game: node serve.mjs, then open http://localhost:5178
// To play on the graphics card of your choice, use "Play Loamlight.cmd" instead (see play.mjs).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".md": "text/plain; charset=utf-8" };

export function site(req, res) {
  const name = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.normalize(path.join(root, name === "/" ? "index.html" : name));
  const hidden = path.relative(root, file).split(path.sep).some((p) => p.startsWith("."));
  const ok = file.startsWith(root + path.sep) && !hidden && types[path.extname(file)];
  if (!ok || !fs.existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "content-type": types[path.extname(file)], "cache-control": "no-store" });
  fs.createReadStream(file).pipe(res);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 5178;
  http.createServer(site).listen(port, "127.0.0.1", () => console.log("Loamlight is at http://localhost:" + port));
}
