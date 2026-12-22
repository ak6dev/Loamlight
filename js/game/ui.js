// Everything drawn over the world: satchel, compass, book of patterns, map, settings.
(function (LL) {
  "use strict";
  const { M, MAT, MATS, STYLE, PL } = LL;
  const $ = (id) => document.getElementById(id);
  const el = (tag, o, ...kids) => { const e = Object.assign(document.createElement(tag), o || {}); for (const k of kids) e.append(k); return e; };

  // ---- a small painted picture of each block
  const icons = new Map();
  LL.icon = function (id) {
    if (!icons.has(id)) icons.set(id, paint(id));
    const src = icons.get(id), c = el("canvas", { width: 96, height: 96 });
    c.getContext("2d").drawImage(src, 0, 0);
    return c;
  };
  function paint(id) {
    const m = MAT[id], c = el("canvas", { width: 96, height: 96 }), g = c.getContext("2d"), r = LL.rng(id * 91 + 7), S = STYLE;
    const rgb = (h, k) => `rgb(${LL.hex(h).map((v) => Math.min(255, v * k) | 0)})`;
    if (!m) return c;
    if (m.prop) { small(g, m, r); return c; }
    if (m.glow > 0.15) { const q = g.createRadialGradient(48, 50, 12, 48, 50, 47); q.addColorStop(0, m.a + "aa"); q.addColorStop(1, m.a + "00"); g.fillStyle = q; g.fillRect(0, 0, 96, 96); }
    // three faces, each drawn in its own unit square
    const faces = [[36, 20, -36, 20, 48, 10, 1.1, 1], [36, 20, 0, 38, 12, 30, 0.86, 0], [36, -20, 0, 38, 48, 50, 0.66, 0]];
    for (const [ax, ay, bx, by, ox, oy, k, top] of faces) {
      g.setTransform(ax, ay, bx, by, ox, oy);
      const base = m.glow > 0.15 ? Math.max(k, 0.95) : k;
      g.fillStyle = rgb(top && m.style !== S.turf ? m.b : m.a, base);
      g.fillRect(0, 0, 1.01, 1.01);
      const line = (x, y, w, h, col, a) => { g.globalAlpha = a; g.fillStyle = col; g.fillRect(x, y, w, h); g.globalAlpha = 1; };
      const dk = rgb(m.c, k), lt = rgb(m.b, base);
      switch (m.style) {
        case S.plank: for (let i = 0; i < 4; i++) { line(0, i / 4, 1, 0.23, i & 1 ? lt : rgb(m.a, base), 0.6); line(0, i / 4 + 0.225, 1, 0.03, dk, 0.9); } break;
        case S.ashlar: case S.brick: { const n = m.style === S.brick ? 4 : 2; for (let j = 0; j < n; j++) { line(0, (j + 1) / n - 0.03, 1, 0.035, dk, 0.8); for (let i = 0; i < 2; i++) line((i * 0.5 + (j & 1) * 0.25) % 1, j / n, 0.035, 1 / n, dk, 0.8); if (j & 1) line(0.28, j / n, 0.46, 1 / n - 0.03, lt, 0.4); } break; }
        case S.shingle: for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { g.fillStyle = r() < 0.4 ? lt : r() < 0.4 ? dk : rgb(m.a, base); g.globalAlpha = 0.9; g.beginPath(); g.ellipse(i / 3.2 + 0.16 + (j & 1) * 0.15, j / 4 + 0.08, 0.165, 0.2, 0, 0, Math.PI); g.fill(); g.globalAlpha = 0.5; g.strokeStyle = dk; g.lineWidth = 0.02; g.stroke(); g.globalAlpha = 1; } break;
        case S.window: g.strokeStyle = m.c; g.lineWidth = 0.05; for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(i / 2, 0); g.lineTo(i / 2 + 1, 1); g.moveTo(i / 2 + 1, 0); g.lineTo(i / 2, 1); g.stroke(); } break;
        case S.strata: for (let i = 0; i < 6; i++) line(0, i / 6 + r() * 0.05, 1, 0.03 + r() * 0.08, i % 3 ? dk : lt, 0.42); break;
        case S.bark: for (let i = 0; i < 9; i++) line(i / 9, 0, 0.03 + r() * 0.05, 1, i % 3 ? dk : lt, 0.5); break;
        case S.lamp: { const q = g.createRadialGradient(0.5, 0.5, 0.05, 0.5, 0.5, 0.7); q.addColorStop(0, m.b); q.addColorStop(1, m.a); g.fillStyle = q; g.fillRect(0, 0, 1, 1); for (let i = 1; i < 4; i++) line(i / 4, 0, 0.02, 1, m.c, 0.5); break; }
        case S.cloth: for (let i = 0; i < 5; i++) line(i / 5, 0, 0.1, 1, lt, 0.4); break;
        case S.thatch: for (let i = 0; i < 26; i++) line(r(), r() * 0.8, 0.02, 0.26, r() < 0.5 ? dk : lt, 0.6); break;
        case S.crystal: for (let i = 0; i < 5; i++) { g.globalAlpha = 0.5; g.fillStyle = i & 1 ? m.b : rgb(m.c, 1.2); g.beginPath(); g.moveTo(r(), r()); g.lineTo(r(), r()); g.lineTo(r(), r()); g.fill(); g.globalAlpha = 1; } break;
        default: for (let i = 0; i < 34; i++) { g.globalAlpha = 0.45; g.fillStyle = r() < 0.5 ? dk : lt; g.beginPath(); g.ellipse(r(), r(), 0.05 + r() * (m.style === S.cobble ? 0.09 : 0.05), 0.05 + r() * 0.05, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
      }
      // light catching the carved edges
      line(0, 0, 1, 0.035, "#fff", top ? 0.4 : 0.24);
      line(0, 0, 0.035, 1, "#fff", 0.24);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (m.leaf || m.style === S.turf || m.style === S.moss) for (let i = 0; i < (m.leaf ? 30 : 14); i++) {
      const x = 14 + r() * 68, y = m.leaf ? 14 + r() * 66 : 14 + Math.abs(x - 48) * 0.55 + r() * 8;
      g.save(); g.translate(x, y); g.rotate(m.leaf ? r() * 6 : -1.57 + (r() - 0.5)); g.fillStyle = r() < 0.5 ? m.b : m.a; g.beginPath(); g.ellipse(5, 0, m.leaf ? 7 : 6, m.leaf ? 3.6 : 1.7, 0, 0, 7); g.fill(); g.restore();
    }
    return c;
  }
  function small(g, m, r) {
    const stem = (x, h) => { g.strokeStyle = "#5c8a3e"; g.lineWidth = 3.4; g.lineCap = "round"; g.beginPath(); g.moveTo(48, 88); g.quadraticCurveTo(48, 60, x, h); g.stroke(); };
    const dot = (x, y, a, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, a, 0, 7); g.fill(); };
    if (m.id === M.lamp) {
      const q = g.createRadialGradient(48, 52, 8, 48, 52, 44); q.addColorStop(0, "#ffb45ccc"); q.addColorStop(1, "#ffb45c00"); g.fillStyle = q; g.fillRect(0, 0, 96, 96);
      g.fillStyle = "#ffb35a"; g.beginPath(); g.ellipse(48, 52, 25, 24, 0, 0, 7); g.fill();
      g.fillStyle = "#ffe2a8"; g.beginPath(); g.ellipse(48, 52, 13, 20, 0, 0, 7); g.fill();
      g.strokeStyle = "#cf7a2f"; g.lineWidth = 1.6; for (const w of [7, 16, 25]) { g.beginPath(); g.ellipse(48, 52, w, 24, 0, 0, 7); g.stroke(); }
      g.fillStyle = "#3c281c"; g.fillRect(36, 25, 24, 6); g.fillRect(36, 74, 24, 6); g.fillRect(46.5, 10, 3, 16);
    } else if (m.tree) {
      g.fillStyle = "#8a6242"; g.beginPath(); g.ellipse(48, 66, 17, 21, 0.3, 0, 7); g.fill();
      g.fillStyle = "#b98a5f"; g.beginPath(); g.ellipse(43, 60, 6, 11, 0.3, 0, 7); g.fill();
      g.strokeStyle = "#5c8a3e"; g.lineWidth = 4; g.beginPath(); g.moveTo(50, 47); g.quadraticCurveTo(52, 34, 46, 24); g.stroke();
      for (const a of [-0.6, -2.5]) { g.save(); g.translate(48, 31); g.rotate(a); g.fillStyle = m.a; g.beginPath(); g.ellipse(15, 0, 15, 7.5, 0, 0, 7); g.fill(); g.restore(); }
    } else if (m.id === M.fern || m.id === M.vine) {
      for (let k = -2; k <= 2; k++) for (let i = 0; i < 7; i++) { const t = i / 7, x = 48 + k * 17 * t * 1.1, y = m.id === M.vine ? 10 + t * 74 : 84 - Math.sin(t * 2.2) * 62; dot(x + k * 2, y, 6.5 * (1 - t * 0.5), i & 1 ? "#6da053" : "#4c7f3c"); if (m.id === M.vine && i % 3 === 1) dot(x + 6, y + 4, 4, "#ffcf66"); }
    } else if (m.id === M.reed) { for (const x of [34, 48, 62]) { stem(x, 24); g.fillStyle = "#7a4d30"; g.beginPath(); g.roundRect(x - 4.5, 14, 9, 26, 4); g.fill(); } }
    else if (m.id === M.cap) { for (const [x, y, s] of [[40, 48, 1], [62, 62, 0.65]]) { g.fillStyle = "#e6dfe8"; g.fillRect(x - 4 * s, y, 8 * s, 86 - y); g.fillStyle = m.a; g.beginPath(); g.ellipse(x, y + 4, 23 * s, 19 * s, 0, Math.PI, 0); g.fill(); g.fillStyle = "#d6fff8"; dot(x - 8 * s, y - 4 * s, 3.4 * s, "#d6fff8"); dot(x + 6 * s, y - 7 * s, 2.6 * s, "#d6fff8"); } }
    else if (m.id === M.bell) { stem(50, 16); for (let i = 0; i < 9; i++) dot(48 + (i & 1 ? 9 : -9) * (0.5 + i * 0.07), 18 + i * 6, 5 + i * 0.35, i % 3 ? m.a : "#c3aef5"); }
    else if (m.id === M.puff) { stem(48, 40); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * 21; dot(48 + Math.cos(a) * d, 34 + Math.sin(a) * d, 4.6, i & 1 ? m.a : "#f3eaff"); } }
    else { stem(48, 40); const cup = m.id === M.cup, n = cup ? 5 : 9; for (let i = 0; i < n; i++) { const a = cup ? Math.PI + (i / (n - 1)) * Math.PI : (i / n) * 6.283; g.save(); g.translate(48, cup ? 44 : 34); g.rotate(a); g.fillStyle = i & 1 ? m.a : cup ? "#ff8b5c" : "#ffffff"; g.beginPath(); g.ellipse(14, 0, 14, cup ? 9 : 5.4, 0, 0, 7); g.fill(); g.restore(); } if (!cup) dot(48, 34, 7, "#f5b942"); }
  }

  class UI {
    constructor(game) {
      this.g = game;
      this.open = null;
      this.cardT = 0;
      $("shut").onclick = () => game.closePanel();
      $("print").querySelector("button").onclick = () => { $("print").hidden = true; };
      const marks = $("marks");
      this.marks = LL.Quest.ORDER.map((id) => { const b = el("b"), s = el("span", { textContent: PL[id].name }); marks.append(b, s); return { id, b, s }; });
      this.ticks = Array.from({ length: 24 }, () => { const i = el("i"); marks.append(i); return i; });
      const hold = (id, key) => { const b = $(id), t = game.input.touch; const set = (v) => (e) => { e.preventDefault(); t[key] = v; if (v && key === "jump") game.input.pressed.add("Space"); }; b.addEventListener("touchstart", set(true)); b.addEventListener("touchend", set(false)); b.addEventListener("touchcancel", set(false)); };
      hold("padTake", "take"); hold("padUse", "use"); hold("padJump", "jump");
      $("padMenu").onclick = () => game.openPanel("book");
    }
    satchel() {
      const g = this.g, b = g.build, box = $("satchel");
      box.replaceChildren(...b.slots.map((m, i) => {
        const e = el("button", { type: "button", className: i === b.slot ? "on" : "", title: m ? MAT[m].name : "Empty" });
        e.setAttribute("aria-label", (m ? MAT[m].name : "Empty") + ", slot " + (i + 1));
        if (m) e.append(LL.icon(m));
        if (i === b.slot && b.brush > 1) e.append(el("small", { textContent: b.brush }));
        e.style.marginTop = Math.pow(i - 3.5, 2) * 0.75 + "px";
        e.onclick = () => { b.slot = i; g.audio.tick(); this.satchel(); };
        return e;
      }));
      $("held").textContent = b.held ? MAT[b.held].name + (b.brush > 1 && !MAT[b.held].prop ? `, ${b.brush / 2} m brush` : "") : "";
      this.key = b.slot + "|" + b.brush + "|" + b.slots;
    }
    toast(text, icon) {
      const p = el("p", { textContent: text }), box = $("toasts");
      if ([...box.children].some((c) => c.textContent === text)) return;
      if (icon) p.prepend(LL.icon(icon));
      box.append(p);
      while (box.children.length > 4) box.firstChild.remove();
      setTimeout(() => p.remove(), 4200);
    }
    card(name, line) {
      const c = $("card");
      c.children[0].textContent = name;
      c.children[1].textContent = line || "";
      c.classList.add("on");
      this.cardT = 4.2;
    }
    update(dt) {
      const g = this.g, b = g.build;
      if (this.cardT > 0 && (this.cardT -= dt) <= 0) $("card").classList.remove("on");
      if (this.key !== b.slot + "|" + b.brush + "|" + b.slots) this.satchel();
      if (g.state !== "play") return;
      const goal = g.quest.goal();
      if (goal !== this.goalText) $("goal").textContent = this.goalText = goal;
      // compass
      const p = g.player.pos, w = $("compass").clientWidth, span = 1.9, yaw = g.cam.yaw;
      let close = null, cd = 0.13;
      for (const m of this.marks) {
        const q = PL[m.id], a = Math.atan2(q.z - p[2], q.x - p[0]), d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)), dist = Math.hypot(q.x - p[0], q.z - p[2]);
        m.off = d; m.dist = dist;
        const show = Math.abs(d) < span / 2 && dist > q.r * 0.35;
        m.b.style.display = show ? "" : "none";
        m.s.style.display = "none";
        if (!show) continue;
        m.b.style.left = w / 2 + (d / span) * w + "px";
        m.b.className = (g.quest.lit.has(m.id) ? "lit" : "") + (g.quest.seen.has(m.id) ? "" : " far");
        if (Math.abs(d) < cd) { cd = Math.abs(d); close = m; }
      }
      if (close) { close.s.style.display = ""; close.s.textContent = PL[close.id].name + ", " + Math.round(close.dist / 2) + " m"; close.s.style.left = LL.clamp(w / 2 + (close.off / span) * w - close.s.offsetWidth / 2, 0, w) + "px"; }
      this.ticks.forEach((t, i) => { const a = (i / 24) * 6.2832, d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)); t.style.left = w / 2 + (d / span) * w + "px"; t.style.opacity = Math.abs(d) < span / 2 ? (i % 6 ? 0.4 : 1) : 0; });
      const inp = g.input, loose = !inp.locked && !inp.free && !inp.touch.on;
      const aim = b.aim, hint = loose ? "Click to look around" : g.quest.near() ? "Right-click to wake the beacon" : b.tree ? "Hold to fell this tree" : g.player.glide ? "" : g.hintText || "";
      if ($("hint").textContent !== hint) $("hint").textContent = g.input.touch.on ? hint.replace("Right-click", "Tap") : hint;
      $("dot").classList.toggle("on", !!aim);
      // speech
      const s = g.life.said, box = $("say");
      if (s) {
        const q = g.project(s.at);
        if (q) {
          if (box.lastChild.textContent !== s.text) { box.firstChild.textContent = s.who; box.lastChild.textContent = s.text; }
          box.hidden = false;
          box.style.transform = `translate(${LL.clamp(q[0], 10, innerWidth - box.offsetWidth - 10)}px, ${LL.clamp(q[1] - box.offsetHeight, 70, innerHeight - 220)}px)`;
        } else box.hidden = true;
      } else box.hidden = true;
    }

    // ---------------------------------------------------------------- panels
    show(name) {
      this.open = name;
      $("panel").hidden = false;
      const tabs = { book: "Patterns", map: "Map", help: "How to play", settings: "Settings" }, g = this.g;
      $("panelName").textContent = { book: "Book of patterns", map: "The land", help: "How to play", settings: "Settings" }[name];
      $("tabs").replaceChildren(...(g.begun ? Object.keys(tabs).map((k) => { const b = el("button", { type: "button", textContent: tabs[k], onclick: () => this.show(k) }); b.role = "tab"; b.setAttribute("aria-selected", k === name); return b; }) : []));
      if (g.begun) $("tabs").append(el("button", { type: "button", textContent: "Picture mode", onclick: () => { g.closePanel(true); g.photoMode(true); } }));
      $("shut").textContent = g.begun ? "Back to the world" : "Close";
      const body = $("body");
      body.scrollTop = 0;
      body.replaceChildren(...this[name + "Page"]());
      if (name === "map") this.drawMap();
    }
    hide() { $("panel").hidden = true; this.open = null; }

    bookPage() {
      const g = this.g, b = g.build, out = [];
      const known = MATS.filter((m) => m.group && m.name);
      const n = known.filter((m) => b.known.has(m.id)).length;
      out.push(el("p", { className: "note", textContent: b.free ? "Every pattern is open to you. Pick one to put it in the chosen satchel slot." : `You know ${n} of ${known.length}. Gather something once and you can place it for ever. Pick a pattern to put it in the chosen satchel slot.` }));
      for (const group of ["Earth", "Stone", "Timber", "Roofs", "Cloth", "Light", "Leaf", "Growing", "Seeds"]) {
        const list = known.filter((m) => m.group === group);
        const box = el("div", { className: "tiles" });
        for (const m of list) {
          const ok = b.free || b.known.has(m.id), e = el("button", { type: "button", disabled: !ok, className: b.held === m.id ? "on" : "" }, ok ? LL.icon(m.id) : el("canvas", { width: 96, height: 96 }), ok ? m.name : "Not found yet");
          e.onclick = () => { b.slots[b.slot] = m.id; b.slot = b.slot; g.audio.set(m.id); this.satchel(); for (const q of $("body").querySelectorAll(".on")) q.classList.remove("on"); e.classList.add("on"); g.save.soon(); };
          box.append(e);
        }
        out.push(el("h3", { textContent: group }), box);
      }
      return out;
    }
    helpPage() {
      const rows = [["Walk", "W A S D"], ["Look", "Mouse"], ["Run", "Shift"], ["Jump", "Space"], ["Open the leaf wing", "Space in the air"], ["Dive or climb while gliding", "Look down or up"], ["Swim up, swim down", "Space, C"], ["Walk carefully", "C"],
        ["Gather", "Left mouse"], ["Place, use, pat", "Right mouse"], ["Fell a tree", "Hold left on the trunk"], ["Choose a slot", "1 to 8, or wheel"], ["Brush size", "[ and ], or Shift and wheel"], ["Copy a pattern", "Middle mouse"], ["Undo", "Z"],
        ["Book of patterns", "E"], ["Map", "M"], ["Picture mode", "P"], ["Lantern", "L"], ["Rest until the light changes", "T"], ["Fly, in free building", "F, or Space twice"], ["Hide everything", "H"]];
      const k = el("div", { className: "keys" }, ...rows.map(([a, b]) => el("p", {}, a, el("b", { textContent: b }))));
      return [el("h3", { textContent: "What there is to do" }), el("p", { className: "note", textContent: "Go where you like and build what you like. If you want a thread to follow: seven beacons have gone out. Each has three glims hiding nearby. Find them, bring them to the cold glass and hold out your hand. When all seven burn, climb the Great Wick." }), el("h3", { textContent: "Keys" }), k,
        el("p", { className: "note", textContent: "On a phone: drag the left side to walk and the right side to look, and tap to place. A gamepad works too." })];
    }
    settingsPage() {
      const g = this.g, s = g.set, out = [];
      const pick = (name, key, list) => {
        const box = el("div", { className: "pick" });
        for (const [v, t] of list) { const b = el("button", { type: "button", textContent: t, className: s[key] === v ? "on" : "" }); b.onclick = () => { s[key] = v; g.applySettings(); for (const c of box.children) c.className = ""; b.className = "on"; }; box.append(b); }
        out.push(el("div", { className: "row" }, el("label", { textContent: name }), box));
      };
      const slide = (name, key, lo, hi, step, show) => {
        const i = el("input", { type: "range", min: lo, max: hi, step, value: s[key], id: "set-" + key }), o = el("output", { textContent: show(s[key]) });
        i.oninput = () => { s[key] = +i.value; o.textContent = show(+i.value); g.applySettings(); };
        out.push(el("div", { className: "row" }, el("label", { textContent: name, htmlFor: "set-" + key }), i, o));
      };
      const pc = (v) => Math.round(v * 100) + "%";
      out.push(el("h3", { textContent: "Picture" }));
      {
        const C = LL.Cards, gpu = g.R.gpu, box = el("div", { className: "pick" }), tell = el("p", { className: "note", textContent: C.note(gpu) });
        const list = C.helper ? C.list.map((c) => [c.id, c.name]) : [["fast", "Fastest card"], ["saving", "Power-saving card"]];
        for (const [id, t] of list.length ? list : [["fast", C.name(gpu)]]) {
          const b = el("button", { type: "button", textContent: t, className: id === (C.helper ? C.now : C.wish) ? "on" : "" });
          b.onclick = async () => { if (await C.use(id, g)) tell.textContent = "Opening again on the other card."; };
          box.append(b);
        }
        out.push(el("div", { className: "row" }, el("label", { textContent: "Graphics card" }), box), tell);
      }
      pick("Detail", "quality", [["auto", "Automatic"], ["light", "Light"], ["balanced", "Balanced"], ["rich", "Rich"], ["showcase", "Showcase"]]);
      out.push(el("p", { className: "note", textContent: g.gpuNote() }));
      slide("Field of view", "fov", 50, 95, 1, (v) => v + "°");
      slide("Brightness", "bright", 0.6, 1.6, 0.05, pc);
      out.push(el("h3", { textContent: "Time" }));
      pick("Daylight", "time", [["flow", "Flows"], ["still", "Stands still"]]);
      slide("Hour", "hour", 0, 23.9, 0.1, (v) => Math.floor(v) + ":" + String(Math.floor((v % 1) * 60)).padStart(2, "0"));
      out.push(el("h3", { textContent: "Sound" }));
      slide("Music", "music", 0, 1, 0.05, pc);
      slide("World", "world", 0, 1, 0.05, pc);
      out.push(el("h3", { textContent: "Hands" }));
      slide("Look speed", "sens", 0.2, 3, 0.05, pc);
      pick("Up and down", "invert", [[false, "Normal"], [true, "Inverted"]]);
      if (g.begun) {
        const reset = el("button", { type: "button", className: "do", textContent: "Start a new world" });
        reset.onclick = () => { if (reset.sure) g.newWorld(); else { reset.sure = true; reset.textContent = "This erases what you built. Click again to do it."; } };
        const free = el("button", { type: "button", className: "do", textContent: g.build.free ? "Leave free building" : "Turn on free building" });
        free.onclick = () => { g.setFree(!g.build.free); free.textContent = g.build.free ? "Leave free building" : "Turn on free building"; };
        out.push(el("h3", { textContent: "World" }), el("p", { className: "note", textContent: "Free building opens every pattern and lets you fly." }), el("div", { className: "end" }, free, reset));
      }
      return out;
    }
    mapPage() {
      const chart = el("div", { id: "chart" }, el("canvas", { width: 1000, height: 1000 }));
      const g = this.g, side = el("div");
      side.append(el("h3", { textContent: "Places" }), el("p", { className: "note", textContent: "Places you have been are written in light. Choose one to go there." }), el("h3", { textContent: "Beacons" }), el("p", { className: "note", textContent: `${g.quest.lit.size} of 8 awake` }));
      return [el("div", { className: "mapside" }, chart, side)];
    }
    drawMap() {
      const g = this.g, map = g.world.map, cv = $("chart").firstChild, x = cv.getContext("2d"), N = 1000, C = [-40, -140], R = 1650;
      if (!map || !map.done) return;
      const n = g.world.mapN, img = x.createImageData(N, N), d = img.data;
      const at = (i, j) => { i = LL.clamp(i, 0, n - 1.01); j = LL.clamp(j, 0, n - 1.01); const a = Math.floor(i), b = Math.floor(j), u = i - a, v = j - b, h = (p, q) => map.a[(p + q * n) * 4 + 3]; return (h(a, b) * (1 - u) + h(a + 1, b) * u) * (1 - v) + (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u) * v; };
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const wx = C[0] + (i / N - 0.5) * 2 * R, wz = C[1] + (j / N - 0.5) * 2 * R, u = (wx - map.x0) / map.step - 0.5, v = (wz - map.z0) / map.step - 0.5;
        const h = at(u, v), k = (LL.clamp(Math.round(u), 0, n - 1) + LL.clamp(Math.round(v), 0, n - 1) * n) * 4, f = map.a[k + 2], am = map.b[k] / 255, bl = map.b[k + 1] / 255, dr = map.b[k + 2] / 255;
        let c;
        if (h < 64) { const t = LL.clamp((h - 36) / 28, 0, 1); c = [70 + 60 * t, 96 + 74 * t, 124 + 58 * t]; if (h > 61.5) c = [186, 208, 200]; }
        else {
          c = [226, 211, 170];
          const m = (a, q, t) => a.map((w, z) => w + (q[z] - w) * t);
          c = m(c, [222, 178, 98], am * 0.6); c = m(c, [240, 178, 172], bl * 0.85); c = m(c, [206, 158, 112], dr * 0.8); c = m(c, [138, 160, 108], f * 0.75);
          if (h > 250) c = m(c, [250, 248, 246], LL.ss(250, 300, h));
          const s = (at(u + 0.6, v) - at(u - 0.6, v)) * 0.05 + (at(u, v + 0.6) - at(u, v - 0.6)) * 0.04, q = LL.clamp(1 - s, 0.66, 1.24);
          c = c.map((w) => w * q);
          const e = h / 14; if (Math.abs(e - Math.round(e)) < 0.045 && h > 68) c = c.map((w) => w * 0.86);
        }
        const o = (i + j * N) * 4;
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      const to = (a, b) => [((a - C[0]) / R / 2 + 0.5) * N, ((b - C[1]) / R / 2 + 0.5) * N];
      x.strokeStyle = "#7a4a4a"; x.lineWidth = 3.4; x.setLineDash([9, 7]); x.lineCap = "round";
      for (const p of LL.PATHS) { x.beginPath(); p.forEach((q, i) => { const s = to(q[0], q[1]); if (i) x.lineTo(s[0], s[1]); else x.moveTo(s[0], s[1]); }); x.stroke(); }
      x.setLineDash([]);
      const p = to(g.player.pos[0], g.player.pos[2]);
      x.save(); x.translate(p[0], p[1]); x.rotate(g.player.yaw); x.fillStyle = "#e5503c"; x.strokeStyle = "#fff4ec"; x.lineWidth = 5; x.beginPath(); x.moveTo(24, 0); x.lineTo(-14, 14); x.lineTo(-7, 0); x.lineTo(-14, -14); x.closePath(); x.stroke(); x.fill(); x.restore();
      for (const id in PL) {
        const q = PL[id], s = to(q.x, q.z), seen = g.quest.seen.has(id) || g.build.free || id === "perch";
        const b = el("button", { type: "button", textContent: seen ? q.name : "?", disabled: !seen, className: g.quest.lit.has(id) ? "lit" : "" });
        b.style.left = s[0] / 10 + "%";
        b.style.top = s[1] / 10 + (id === "reach" ? 2 : 0) + "%";
        b.onclick = () => g.travel(id);
        $("chart").append(b);
      }
    }

    // ---------------------------------------------------------------- picture mode
    photo(on) {
      $("photo").hidden = !on;
      if (!on) return;
      const g = this.g, o = g.shot, dial = (name, key, lo, hi, step) => {
        const i = el("input", { type: "range", min: lo, max: hi, step, value: o[key], id: "dial-" + key });
        i.oninput = () => { o[key] = +i.value; };
        return el("label", {}, name, i);
      };
      $("views").replaceChildren(...LL.VIEWS.map((v, k) => { const b = el("button", { type: "button", textContent: v.name }); b.onclick = () => { for (const c of $("views").children) c.className = ""; b.className = "on"; g.goView(k); }; return b; }));
      this.dials = () => $("dials").replaceChildren(dial("Hour", "hour", 0, 23.95, 0.05), dial("Zoom", "zoom", 18, 95, 1), dial("Blur", "blur", 0, 1, 0.02), dial("Focus distance", "focus", 0, 1, 0.01), dial("Mist", "mist", 0, 3, 0.05), dial("Clouds", "cover", 0.1, 0.8, 0.01),
        el("button", { type: "button", textContent: "Take picture", onclick: () => g.takePicture() }), el("button", { type: "button", textContent: "Back to the world", onclick: () => g.photoMode(false) }));
      this.dials();
    }
    picture(url) { $("print").hidden = false; $("print").querySelector("img").src = url; }
  }
  LL.UI = UI;
})(window.LL);
