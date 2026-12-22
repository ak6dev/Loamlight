// Opens Loamlight in its own window, drawn by the graphics card you choose.
// Double-click "Play Loamlight.cmd", or run: node play.mjs
//
// A web page cannot pick the graphics card: the program showing it does, once, when that
// program starts. So this starts a separate browser window for the game and tells that
// browser which card to use. Settings, Graphics card inside the game switches it.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { site } from "./serve.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = 5179; // always the same, because the saved world belongs to this address
const ORIGIN = "http://localhost:" + PORT;
const HOME = path.join(root, ".player"); // the game window's own profile: saved world and settings
const WINDOW = path.join(HOME, "window");
const NOTE = path.join(HOME, "card.json");
const FLAG = { fast: "--force_high_performance_gpu", saving: "--force_low_power_gpu" };
const FAST = /nvidia|geforce|rtx|gtx|quadro|radeon (rx|pro)|\barc\b/i;

const say = (t) => console.log(t);
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

function browser() {
  const e = process.env, at = [e["ProgramFiles(x86)"], e.ProgramFiles, e.LOCALAPPDATA].filter(Boolean);
  // Edge comes last: in a new profile it signs in with the Windows account and asks about sync
  const names = ["BraveSoftware/Brave-Browser/Application/brave.exe", "Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"];
  const list = names.flatMap((n) => at.map((a) => path.join(a, n)));
  list.push("/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge");
  return list.find((f) => fs.existsSync(f));
}
// the cards in this computer: [{ id: "fast" | "saving", name }]
function findCards() {
  return new Promise((done) => {
    if (process.platform !== "win32") return done([]);
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name }"], { timeout: 15000, windowsHide: true }, (err, out) => {
      const names = err ? [] : out.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !/basic|remote|virtual|mirror|parsec/i.test(s));
      const fast = names.find((n) => FAST.test(n)), other = names.find((n) => n !== fast);
      done(fast && other ? [{ id: "fast", name: fast }, { id: "saving", name: other }] : names.slice(0, 1).map((name) => ({ id: "fast", name })));
    });
  });
}

let card = "fast", next = null, windows = 0, leaving = 0, opened = 0;
try { const c = JSON.parse(fs.readFileSync(NOTE, "utf8")).card; if (FLAG[c]) card = c; } catch { /* first time */ }
const cards = findCards();

const reply = (res, code, o) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(o)); };
const server = http.createServer(async (req, res) => {
  const at = new URL(req.url, ORIGIN).pathname;
  if (!at.startsWith("/play/")) return site(req, res);
  // only the game's own page may ask for these
  const from = req.headers.origin;
  if (req.headers.host !== "localhost:" + PORT || (from && from !== ORIGIN) || (req.method !== "GET" && from !== ORIGIN)) return reply(res, 403, {});
  if (at === "/play/cards") return reply(res, 200, { cards: await cards, now: card });
  if (at === "/play/live") {
    // stays open as long as the game window does
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    res.write("retry: 700\n\n");
    windows++;
    opened = 0;
    clearTimeout(leaving);
    res.on("close", () => { if (--windows <= 0) { clearTimeout(leaving); leaving = setTimeout(finish, next ? 100 : 2500); } });
    return;
  }
  const pick = /^\/play\/use\/(fast|saving)$/.exec(at);
  if (pick && req.method === "POST") {
    next = pick[1];
    reply(res, 200, { ok: true });
    setTimeout(() => { if (next && windows) finish(); }, 5000); // in case the window did not close itself
    return;
  }
  reply(res, 404, {});
});

// The browser keeps a lock file in its profile for as long as it runs. Its first process
// only starts the real one and ends at once, so that one says nothing.
const LOCK = path.join(WINDOW, process.platform === "win32" ? "lockfile" : "SingletonLock");
const running = () => { try { fs.lstatSync(LOCK); return true; } catch { return false; } };
async function gone(ms) { for (let t = 0; t < ms && running(); t += 100) await nap(100); return !running(); }
// asks the game's own browser, found by its profile folder, to stop
function stop(force) {
  if (process.platform !== "win32") return;
  const find = "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:LOAMLIGHT_WINDOW) -and $_.CommandLine -notlike '*--type=*' -and $_.Name -match '^(msedge|chrome|brave).exe$' } | ForEach-Object { taskkill /PID $_.ProcessId /T" + (force ? " /F" : "") + " }";
  return new Promise((done) => execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", find], { timeout: 15000, windowsHide: true, env: { ...process.env, LOAMLIGHT_WINDOW: WINDOW } }, () => done()));
}
let busy = false;
async function finish() {
  if (busy) return;
  busy = true;
  if (!(await gone(3000))) { await stop(false); if (!(await gone(3000))) { await stop(true); await gone(3000); } }
  if (!next) process.exit(0);
  card = next;
  next = null;
  windows = 0;
  busy = false;
  fs.writeFileSync(NOTE, JSON.stringify({ card }));
  open();
}

async function open() {
  const app = browser();
  if (!app) {
    say("Loamlight could not find Edge, Chrome or Brave. Open " + ORIGIN + " in your browser instead.");
    return;
  }
  const extra = (process.env.LOAMLIGHT_FLAGS || "").split(" ").filter(Boolean); // only used for testing
  spawn(app, ["--app=" + ORIGIN + "/", "--user-data-dir=" + WINDOW, FLAG[card], "--start-maximized", "--no-first-run", "--no-default-browser-check", "--disable-background-mode", ...extra], { stdio: "ignore", detached: true }).unref();
  opened = Date.now();
  const name = ((await cards).find((c) => c.id === card) || {}).name;
  say("Opened Loamlight" + (name ? " on " + name : "") + ". Closing the game window ends this too.");
}
setInterval(() => { if (opened && Date.now() - opened > 120000) { say("The game window did not open."); process.exit(1); } }, 5000).unref();

fs.mkdirSync(HOME, { recursive: true });
server.on("error", async (e) => {
  if (e.code !== "EADDRINUSE") throw e;
  say("Loamlight is already open, or another program is using port " + PORT + ".");
  await nap(4000);
  process.exit(1);
});
server.listen(PORT, "127.0.0.1", open);
