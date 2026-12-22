// Ties everything together: start-up, the loop, and moving between screens.
(function (LL) {
  "use strict";
  const { PL, M } = LL;
  const $ = (id) => document.getElementById(id);

  // twelve places to stand, each with its hour
  LL.VIEWS = [
    { name: "Skerry Reach, first light", pos: [-88, 133.5, 10], at: [260, 100, 2], hour: 6.8, zoom: 63 },
    { name: "Highwick, rose dusk", pos: [262, 152, -452], at: [330, 176, -560], hour: 18.35, zoom: 63 },
    { name: "Tarnwick, late morning", pos: [-505, 84, -168], at: [-575, 72, -240], hour: 10.4, zoom: 63 },
    { name: "Tarnwick, lamplight", pos: [-512, 82, -262], at: [-575, 74, -222], hour: 19.05, zoom: 62 },
    { name: "Blushwood, noon", pos: [-338, 95, 412], at: [-340.5, 104, 442], hour: 13, zoom: 74 },
    { name: "The Underglow", pos: [452, 58, 421], at: [424, 70, 398], hour: 12.5, zoom: 74 },
    { name: "Amber woods", pos: [52, 112, -296], at: [120, 116, -390], hour: 17.2, zoom: 60 },
    { name: "Above the firs", pos: [-250, 300, -560], at: [-140, 90, -640], hour: 8.4, zoom: 60 },
    { name: "Last light, western sea", pos: [-1326, 113, 585], at: [-1900, 72, 540], hour: 19.1, zoom: 62 },
    { name: "Fire in the clouds", pos: [-740, 196, -30], at: [-1500, 128, 60], hour: 18.8, zoom: 62 },
    { name: "Rimewall", pos: [-100, 196, -930], at: [-125, 205, -1300], hour: 11, zoom: 62 },
    { name: "The Great Wick, blue dusk", pos: [-742, 116, 176], at: [-900, 206, 150], hour: 19.2, zoom: 72 },
    { name: "Kettle Hollow", pos: [700, 290, 820], at: [800, 100, 700], hour: 15.6, zoom: 60 },
  ];

  // the lantern in the hand: height, width and brightness of each paper ring
  const BELLY = [0, 1, 2, 3, 4, 5].map((i) => { const t = (i + 0.5) / 6, b = Math.sin(Math.PI * (0.12 + 0.76 * t)); return [-0.127 - 0.036 * i, 0.055 + 0.062 * b, b]; });

  class Game {
    constructor() {
      this.state = "load";
      this.begun = false;
      this.time = 0;
      this.hour = 6.7;
      this.hud = true;
      this.lantern = true;
      this.cave = 0;
      this.cam = { pos: PL.perch, yaw: 0, pitch: 0, fov: 1.1, roll: 0 };
      this.set = Object.assign({ quality: "auto", fov: 68, bright: 1, time: "flow", music: 0.6, world: 0.8, sens: 1, invert: false }, LL.Save.prototype.settings.call(null));
      this.shot = { hour: 7, zoom: 63, blur: 0, focus: 0.4, mist: 1, cover: 0.4 };
      this.nearLamps = [];
      this.lampsChanged = true;
      this.fps = { t: 0, n: 0, cool: 3 };
      this.fadeTo = 1;
      this.settled = 0;
    }

    async boot() {
      const say = (t, k) => { $("loadText").textContent = t; $("wax").firstChild.style.width = Math.round(4 + k * 96) + "%"; };
      const nap = (ms) => new Promise((r) => setTimeout(r, ms));
      try {
        say("Mixing the light", 0.02);
        await LL.Cards.meet();
        await nap(20);
        const R = (this.R = new LL.Renderer($("view")));
        R.compileAll();
        for (let i = 0; i < 1200; i++) { const k = R.compiled(); say("Mixing the light", 0.05 + 0.4 * k); if (k >= 1) break; await nap(25); }
        R.finish();
        await R.build(LL.Cards.slow(R.gpu), (t, k) => say(t, 0.42 + 0.13 * k));
        this.auto = LL.Cards.fast(R.gpu) ? "rich" : LL.Cards.slow(R.gpu) ? "light" : "balanced";
        this.best = this.auto === "balanced" ? "rich" : this.auto;
        this.input = new LL.Input($("view"));
        this.audio = new LL.Sound();
        this.world = new LL.World(R);
        this.player = new LL.Player(this.world);
        this.save = new LL.Save(this);
        this.build = new LL.Builder(this);
        this.life = new LL.Life(this);
        this.quest = new LL.Quest(this);
        this.cubes = new LL.Cubes();
        this.ui = new LL.UI(this);
        this.applySettings();
        this.day = LL.dayAt(this.hour);
        this.lookFrom(LL.VIEWS[0]);
        if (matchMedia("(pointer: coarse)").matches) $("tip").textContent = "Drag the left side to walk and the right side to look. Jump again in the air to glide.";
        this.menu();
        // wait for the first view to fill in
        const t0 = performance.now();
        let most = 1;
        while (performance.now() - t0 < 25000) {
          this.world.update(this.cam.pos, 12);
          most = Math.max(most, this.world.wanted);
          const k = 1 - this.world.wanted / most;
          say("Laying the land", 0.55 + 0.45 * k);
          if (this.world.map.done && this.world.wanted < 12 && performance.now() - t0 > 250) break;
          await nap(12);
        }
        R.fade = 0;
        this.state = "title";
        $("load").hidden = true;
        $("menu").hidden = false;
        this.last = performance.now();
        const loop = (now) => { this.raf = requestAnimationFrame(loop); this.frame(now); };
        this.raf = requestAnimationFrame(loop);
        if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => { this.save.write(); return { playing: this.begun }; });
        addEventListener("pagehide", () => this.save.write());
        document.addEventListener("visibilitychange", () => { if (document.hidden) { this.save.write(); this.audio.quiet(true); } else { this.last = performance.now(); this.audio.quiet(false); } });
      } catch (e) { this.sorry(e); }
    }
    sorry(e) {
      console.error(e);
      $("wax").hidden = true;
      $("loadText").textContent = /webgl2/.test(e.message) ? "This browser cannot draw the world: it needs WebGL 2 with graphics acceleration switched on. Try a current Chrome, Edge, Brave or Firefox." : "Something went wrong while starting. Reload the page to try again.";
    }

    menu() {
      const old = this.save.has();
      $("goOn").hidden = !old;
      $("goNew").className = old ? "" : "main";
      $("goNew").textContent = old ? "New world" : "Wander";
      $("goOn").onclick = () => { this.save.load(); this.begin(); };
      $("goNew").onclick = () => {
        if (old && !this.sure) { this.sure = true; $("goNew").textContent = "Erase the old world and start?"; return; }
        this.save.clear();
        this.fresh(false);
      };
      $("goFree").onclick = () => { if (old) this.save.load(); else this.fresh(true, true); this.setFree(true); this.begin(); };
      $("goHelp").onclick = () => this.openPanel("help");
      $("goSet").onclick = () => this.openPanel("settings");
      // never let the slow chip pass unnoticed
      if (LL.Cards.slow(this.R.gpu)) {
        $("chip").firstElementChild.textContent = "Drawing with " + LL.Cards.name(this.R.gpu) + ", so the picture is simplified.";
        $("chip").lastElementChild.onclick = () => this.openPanel("settings");
        $("chip").hidden = false;
      }
    }
    fresh(free, hold) {
      this.hour = 6.55;
      this.player.place(PL.perch.x + 5, 129, PL.perch.z + 1, 0.02, -0.1);
      this.build.free = free;
      if (!hold) this.begin();
    }
    begin() {
      this.begun = true;
      this.audio.start();
      this.input.playing = true;
      this.input.onFree = () => this.ui.toast("Hold and drag to look around");
      this.input.onUnlock = () => { if (this.state === "play") this.openPanel("map"); };
      $("title").classList.add("gone");
      setTimeout(() => { $("title").hidden = true; }, 700);
      $("hud").hidden = false;
      this.player.canFly = this.build.free;
      this.world.touch([...this.world.edits.values()].map((c) => c.cx + "," + c.cz));
      this.ui.satchel();
      this.state = "play";
      this.lampsChanged = true;
      this.input.grab();
      $("view").focus();
      if (matchMedia("(pointer: coarse)").matches) { this.input.touch.on = true; $("pads").hidden = false; }
      this.save.write();
    }
    newWorld() { this.save.clear(); this.begun = false; location.reload(); }
    setFree(on) { this.build.free = on; this.player.canFly = on; if (!on) this.player.fly = false; this.save.soon(); }

    applySettings() {
      const s = this.set, q = s.quality === "auto" ? this.auto : s.quality, Q = LL.QUALITY[q] || LL.QUALITY.balanced;
      if (this.R.Q !== Q) { this.R.tuned = 1; this.R.setQuality(Q); this.fps.cool = 3; if (this.world) this.world.changed = true; }
      this.input.sens = s.sens;
      this.input.invert = s.invert;
      this.audio.vol = { music: s.music, world: s.world };
      this.audio.setVol();
      if (s.hour !== undefined && this.begun && this.ui && this.ui.open === "settings" && s.hour !== this.hourSet) { this.hour = s.hour; this.hourSet = s.hour; }
      const keep = Object.assign({}, s);
      delete keep.hour;
      this.save.settings(keep);
    }
    gpuNote() {
      const sharp = Math.round(this.R.tuned * 100);
      return `Now on ${this.R.Q.name} at ${sharp > 99 ? "full" : sharp + "%"} sharpness. Automatic softens the picture when the computer is slow, for example in a low power mode, and sharpens it again afterwards. Choose a level yourself to keep it at full sharpness.`;
    }

    // ---------------------------------------------------------------- screens
    openPanel(name) {
      if (this.state === "load") return;
      if (this.state === "photo") this.photoMode(false);
      if (this.state === "play") this.state = "panel";
      this.set.hour = this.hourSet = Math.round(this.hour * 10) / 10;
      this.input.release();
      this.input.playing = false;
      $("hud").hidden = true;
      this.ui.show(name);
      $("shut").focus();
    }
    closePanel(stay) {
      this.ui.hide();
      if (this.state !== "panel") return;
      this.state = "play";
      this.input.playing = true;
      $("hud").hidden = !this.hud;
      if (!stay) this.input.grab();
    }
    travel(id) {
      const p = PL[id], spots = { perch: [p.x + 5, 129, p.z + 1, 0], reach: [259, 90, 8, -1.2], tarnwick: [-512, 67, -196, 2.6], highwick: [336, 152, -532, -1.7], blushwood: [-338, 97, 412, 1.6], underglow: [298, 0, 420.5, 0], rimewall: [-84, 140, -1034, -1.6], kettle: [752, 116, 724, -0.4], greatwick: [-838, 100, 150, 3.14] };
      const s = spots[id];
      this.closePanel();
      this.jump(() => {
        this.player.place(s[0], Math.max(s[1], id === "highwick" || id === "reach" ? 0 : LL.heightAt(s[0], s[2]) + 1), s[2], s[3], 0);
        this.player.fly = false;
      });
    }
    // fade out, move, wait for the ground, fade in
    jump(fn) { this.moving = { fn, t: 0, done: false }; }

    photoMode(on) {
      if (on) {
        this.state = "photo";
        this.ui.cardT = 0.01;
        $("toasts").replaceChildren();
        this.input.release();
        this.input.playing = true;
        this.wasFree = this.input.free;
        this.input.free = true;
        $("hud").hidden = true;
        const c = this.cam;
        this.eye = { pos: c.pos.slice(), yaw: c.yaw, pitch: c.pitch };
        Object.assign(this.shot, { hour: this.hour, zoom: this.set.fov, mist: 1, cover: this.day.cover, blur: 0 });
        this.ui.photo(true);
      } else {
        this.state = "play";
        this.input.free = this.wasFree;
        this.ui.photo(false);
        this.R.focus.on = 0;
        $("hud").hidden = !this.hud;
        this.input.grab();
      }
    }
    goView(k) {
      const v = LL.VIEWS[k];
      this.jump(() => { const e = this.eye; e.pos = v.pos.slice(); this.aimAt(e, v.at); Object.assign(this.shot, { hour: v.hour, zoom: v.zoom, mist: 1, cover: LL.dayAt(v.hour).cover, blur: 0 }); this.ui.dials(); });
    }
    aimAt(c, at) { const d = [0, 1, 2].map((i) => at[i] - c.pos[i]); c.yaw = Math.atan2(d[2], d[0]); c.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); }
    lookFrom(v) { this.cam = { pos: v.pos.slice(), yaw: 0, pitch: 0, fov: (v.zoom * Math.PI) / 180, roll: 0 }; this.aimAt(this.cam, v.at); this.base = Object.assign({}, this.cam); }
    takePicture() { this.snap = true; }

    // where a point in the world falls on the page, or null if it is behind
    project(p) {
      const m = this.R.vpn, c = this.cam.pos, x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w <= 0.1) return null;
      return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * innerWidth, (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * innerHeight];
    }

    // ---------------------------------------------------------------- one frame
    frame(now) {
      const raw = (now - this.last) / 1000;
      this.last = now;
      if (document.hidden) return;
      const dt = LL.clamp(raw, 0.001, 0.05);
      this.time += dt;
      this.tune(raw);
      const inp = this.input.poll(dt), R = this.R, P = this.player, playing = this.state === "play";

      // travelling between places
      if (this.moving) {
        const m = this.moving;
        m.t += dt;
        if (!m.done) { this.fadeTo = 0; if (R.fade < 0.02) { m.fn(); m.done = true; m.t = 0; R.fresh = 0; } }
        else if ((this.world.wanted < 24 && m.t > 0.25) || m.t > 5) { this.moving = null; this.fadeTo = 1; this.arrived = m.t; }
      }
      R.fade += LL.clamp(this.fadeTo - R.fade, -dt * 3.2, dt * 1.5);

      if (playing) this.keys(inp);
      if (playing || this.state === "panel") {
        if (this.set.time === "flow") this.hour = (this.hour + (dt / 60) * (this.hour > 20 || this.hour < 5 ? 1.7 : 1) * (this.rest ? 90 : 1)) % 24;
        else if (this.rest) this.hour = (this.hour + dt * 1.5) % 24;
        if (this.rest && (this.rest -= dt) <= 0) this.rest = 0;
      }
      const hour = this.state === "photo" ? this.shot.hour : this.state === "title" ? 6.8 : this.hour;
      this.day = LL.dayAt(hour);

      if (playing && !this.moving) {
        P.update(dt, inp, this.time);
        for (const e of P.events) this.hear(e);
      }
      const cam = this.cam;
      if (this.state === "title") {
        const b = this.base, k = this.time * 0.11;
        cam.pos = [b.pos[0] + Math.sin(k) * 3.2, b.pos[1] + Math.sin(k * 1.3) * 0.7, b.pos[2] + Math.cos(k * 0.8) * 3.4 - 3.4];
        cam.yaw = b.yaw + Math.sin(k * 0.7) * 0.05;
        cam.pitch = b.pitch + 0.02;
        cam.roll = 0;
      } else if (this.state === "photo") {
        const e = this.eye, c = Math.cos(e.yaw), s = Math.sin(e.yaw), v = (inp.run ? 90 : 24) * dt, cp = Math.cos(e.pitch), sp = Math.sin(e.pitch);
        e.yaw += inp.dx; e.pitch = LL.clamp(e.pitch - inp.dy, -1.55, 1.55);
        e.pos[0] += (c * cp * inp.z - s * inp.x) * v; e.pos[1] += (sp * inp.z + (inp.up ? 1 : 0) - (inp.down ? 1 : 0)) * v; e.pos[2] += (s * cp * inp.z + c * inp.x) * v;
        Object.assign(cam, { pos: e.pos, yaw: e.yaw, pitch: e.pitch, roll: 0, fov: (this.shot.zoom * Math.PI) / 180 });
        R.focus = { on: this.shot.blur * 1.5, at: 2 * Math.pow(320, this.shot.focus) };
        if (inp.pressed.has("KeyP") || inp.pressed.has("Escape")) this.photoMode(false);
        if (inp.pressed.has("KeyH")) $("photo").hidden = !$("photo").hidden;
      } else {
        cam.pos = P.eye();
        cam.yaw = P.yaw; cam.pitch = P.pitch; cam.roll = P.roll * 0.4;
        const fast = P.glide ? LL.ss(16, 46, Math.hypot(P.vel[0], P.vel[1], P.vel[2])) * 13 : P.speed > 11 && !P.fly ? 4 : 0;
        this.wide = (this.wide || 0) + (fast - (this.wide || 0)) * Math.min(1, dt * 4);
        cam.fov = ((this.set.fov + this.wide) * Math.PI) / 180;
      }

      const eye = cam.pos;
      this.world.update(eye, this.moving ? 24 : 5);
      if (playing && !this.moving) { this.build.update(dt, inp, eye, P.look()); this.quest.update(dt, this.time); }
      if (this.state !== "title" && this.state !== "panel") this.life.update(dt, this.time);
      this.scene(dt, eye);
      this.ui.update(dt);
      if (this.begun) this.save.update(dt);
      this.listen(dt);
      if (this.snap) { this.snap = false; this.ui.picture($("view").toDataURL("image/jpeg", 0.94)); }
    }
    keys(inp) {
      const k = inp.pressed;
      if (k.has("KeyE")) this.openPanel("book");
      else if (k.has("KeyM")) this.openPanel("map");
      else if (k.has("KeyP")) this.photoMode(true);
      else if (k.has("Escape") && !this.input.locked) this.openPanel("map");
      if (k.has("KeyL")) { this.lantern = !this.lantern; this.audio.tick(); }
      if (k.has("KeyH")) { this.hud = !this.hud; $("hud").hidden = !this.hud; }
      if (k.has("KeyT") && !this.rest) { this.rest = 2.6; this.ui.toast("Resting a while"); }
    }
    hear(e) {
      const a = this.audio;
      if (e.k === "step") a.step(e.m);
      else if (e.k === "splash") a.splash(e.v);
      else if (e.k === "wing") a.wing(e.on);
      else if (e.k === "land") a.land(e.v);
    }

    // gather everything that moves or glows, then draw
    scene(dt, eye) {
      const R = this.R, w = this.world, t = this.time, q = this.cubes, P = this.player, day = this.day;
      const ground = LL.heightAt(eye[0], eye[2]), below = eye[1] < ground - 5 ? 1 : 0;
      this.cave += (below - this.cave) * Math.min(1, dt * 1.6);
      if (this.moving && this.moving.done) this.cave = below;
      if (this.lampsChanged || !this.lampAt || Math.hypot(this.lampAt[0] - eye[0], this.lampAt[1] - eye[2]) > 12) this.findLamps(eye);

      q.begin(eye);
      this.build.draw(dt, q);
      this.life.draw(q, t, dt, eye);
      this.quest.draw(q, t, eye);
      const lights = this.quest.lights.slice();
      if (this.state === "play" || this.state === "panel") this.hand(q, t, dt, lights);
      R.setCubes(q.a, q.n);

      const party = this.quest.skyHalos(t, eye);
      if (party.length || this.partyWas || this.haloDirty) { R.setHalos(this.halos.concat(party)); this.haloDirty = false; this.partyWas = party.length > 0; }
      R.extraTrees = this.build.moving && this.build.moving.length ? this.build.moving : null;
      const o = R.treeOrigin;
      if (w.changed || R.extraTrees || this.extraWas || !o || Math.hypot(eye[0] - o[0], eye[2] - o[2]) > 7) { R.gatherTrees(w.list, eye); w.changed = false; }
      this.extraWas = !!R.extraTrees;

      const photo = this.state === "photo", s = this.shot;
      lights.sort((a, b) => Math.hypot(a.x - eye[0], a.y - eye[1], a.z - eye[2]) - Math.hypot(b.x - eye[0], b.y - eye[1], b.z - eye[2]));
      const m = w.get(eye[0], eye[1], eye[2]) === M.water;
      R.render(this.cam, day, {
        time: t, dt, nodes: w.list, ground, lights, beams: this.quest.beams(t), under: m, cave: this.cave, exposure: this.set.bright,
        mistK: photo ? s.mist : 1, cover: photo ? s.cover : undefined, aurora: this.quest.party,
      });
    }
    // the lantern the player carries
    hand(q, t, dt, lights) {
      const P = this.player, e = this.cam.pos, y = this.cam.yaw, p = this.cam.pitch;
      if (!this.lantern && !P.glide) return;
      const night = Math.max(this.day.night, this.cave);
      this.sway = (this.sway || 0) + (LL.clamp(P.speed * 0.02, 0, 0.3) - (this.sway || 0)) * Math.min(1, dt * 5);
      const b = P.bob, sw = Math.sin(b) * (0.05 + this.sway * 0.3), wood = [0.36, 0.26, 0.19];
      q.light = LL.lightAt(this.world, this.nearLamps, e[0], e[1] - 1, e[2]);
      // the scene is lit from outside; keep the hand from going black against the sun
      q.light = [q.light[0], Math.max(q.light[1], 0.44), Math.max(q.light[2], 0.40), Math.max(q.light[3], 0.33)];
      q.push().move(e[0], e[1], e[2]).face(y).turn(2, p).move(1.5, -0.62 + Math.abs(Math.sin(b)) * 0.05 * this.sway, 0.98 + sw * 0.2).size(0.8);
      q.rod(-0.75, -0.62, 0.34, -0.1, 0.04, 0.1, 0.035, wood).rod(-0.1, 0.04, 0.1, 0.12, 0.13, 0.0, 0.03, wood);
      q.rod(-1.0, -0.72, 0.42, -0.5, -0.36, 0.25, 0.17, this.build.free ? [0.46, 0.34, 0.55] : [0.25, 0.5, 0.49]).rod(-0.52, -0.38, 0.26, -0.4, -0.27, 0.21, 0.13, [0.95, 0.8, 0.66]);
      q.push().move(0.12, 0.13, 0).turn(2, -p + sw * 0.5).turn(0, Math.sin(b * 0.5) * 0.12);
      const g = 0.11 + 0.13 * night;
      // six crossed slabs make a twelve-sided ring; rings of different width make the paper belly
      const ring = (y, r, h, c, glow) => { for (let i = 0; i < 6; i++) q.push().turn(1, i * 0.5236).box(0, y, 0, 2 * r, h, 0.536 * r, c, glow).pop(); };
      q.box(0, -0.05, 0, 0.012, 0.1, 0.012, wood);
      ring(-0.1, 0.062, 0.022, wood);
      BELLY.forEach(([y, r, m]) => ring(y, r, 0.0365, [1, 0.56 + 0.26 * m, 0.24 + 0.3 * m], g * (0.62 + 0.5 * m)));
      ring(-0.334, 0.058, 0.02, wood);
      q.box(0, -0.375, 0, 0.02, 0.07, 0.02, [0.82, 0.4, 0.3]).pop().pop();
      if (P.glide) {
        const c = [0.93, 0.86, 0.72], d = [0.87, 0.45, 0.36], f = Math.sin(t * 9) * 0.02;
        q.light = [1, 0, 0, 0];
        q.push().move(e[0], e[1], e[2]).face(y).turn(2, p * 0.9).move(1.05, 1.02, 0);
        for (const s of [-1, 1]) q.push().turn(0, -s * (0.16 + f)).box(0.1, 0, s * 0.95, 1.5, 0.05, 1.9, c).box(0.1, -0.03, s * 0.95, 0.1, 0.08, 1.95, wood).box(-0.05, 0.02, s * 2.15, 1.1, 0.05, 0.55, d).box(-0.2, 0.03, s * 2.6, 0.6, 0.05, 0.4, c).pop();
        q.box(0.1, 0, 0, 1.7, 0.09, 0.12, wood).pop();
      }
      if (night > 0.02) lights.push({ x: e[0] + Math.cos(y) * 0.7 - Math.sin(y) * 0.6, y: e[1] - 0.4, z: e[2] + Math.sin(y) * 0.7 + Math.cos(y) * 0.6, r: 30, c: [1.55 * night, 0.98 * night, 0.46 * night] });
    }
    findLamps(eye) {
      if (this.lampsChanged) {
        this.lampsChanged = false;
        const own = [];
        for (const c of this.world.edits.values()) for (const [k, m] of c.m) if (m === M.lamp || m === M.lantern) { const y = k % LL.CH, i = (k - y) / LL.CH; own.push([c.cx * 32 + (i % 32) + 0.5, y + 0.6, c.cz * 32 + ((i / 32) | 0) + 0.5, 0.9, 1, 0.7, 0.34]); }
        // the great flame is made of hundreds of glowing blocks: one halo is enough for it
        const big = this.quest.beacons.greatwick, mine = own.filter((l) => Math.hypot(l[0] - big.x, l[2] - big.z) > 14);
        for (const id of this.quest.lit) { const b = this.quest.beacons[id]; if (b) mine.push(id === "greatwick" ? [b.x, b.y + 30, b.z, 34, 1, 0.74, 0.36] : [b.x, b.y + 3, b.z, 4.5, 1, 0.78, 0.44]); }
        this.lampList = LL.kit.lamps.concat(mine);
        this.halos = this.lampList.flat();
        this.haloDirty = true;
        const falls = [];
        for (const f of LL.FALLS) for (const at of [0.2, 0.55]) { const z = LL.lerp(f[2], f[3], f[2] < 0 ? 1 - at * 0.6 : at * 0.6); falls.push(f[0] + 2.4 * Math.sin(z * 0.13), LL.heightAt(f[0], z) + 0.5, z, 1); }
        this.R.setPuffs(LL.kit.smoke.flatMap((s) => [...s, 0]).concat(falls));
      }
      this.lampAt = [eye[0], eye[2]];
      this.nearLamps = this.lampList.filter((l) => Math.hypot(l[0] - eye[0], l[2] - eye[2]) < 90);
    }

    listen(dt) {
      const P = this.player, p = P.pos, q = this.quest.here();
      this.earT = (this.earT || 0) - dt;
      if (this.earT < 0) {
        this.earT = 0.4;
        let wet = 0;
        for (let i = 0; i < 6; i++) { const a = i * 1.047; if (LL.heightAt(p[0] + Math.cos(a) * 16, p[2] + Math.sin(a) * 16) < 64) wet += 0.25; }
        this.wet = Math.min(1, wet) * LL.clamp(1 - (p[1] - 66) / 40, 0, 1);
        this.fallNear = 0;
        for (const f of LL.FALLS) { const z = LL.clamp(p[2], Math.min(f[2], f[3]), Math.max(f[2], f[3])), d = Math.hypot(p[0] - f[0], p[2] - z); this.fallNear = Math.max(this.fallNear, LL.clamp(1 - d / 60, 0, 1)); }
      }
      this.audio.update({ wet: this.wet || 0, fall: this.fallNear || 0, cave: this.cave, night: this.day.night, under: P.head, place: q, party: this.quest.party > 0.5,
        high: LL.clamp((p[1] - 120) / 120, 0, 1), rush: P.glide ? Math.hypot(P.vel[0], P.vel[1], P.vel[2]) : Math.max(0, -P.vel[1] - 12) });
    }
    // Automatic only: trade sharpness for speed when frames run slow, and win it back
    // as soon as there is room. A level chosen by hand is always drawn at full sharpness.
    tune(raw) {
      const f = this.fps, R = this.R;
      f.cool -= raw;
      f.hold = (f.hold || 0) - raw;
      if (raw > 0.4) { f.t = f.n = 0; return; }
      f.t += raw;
      f.n++;
      if (f.n < 40) return;
      const span = f.t, ms = (this.ms = (f.t / f.n) * 1000);
      f.t = f.n = 0;
      if (this.set.quality !== "auto") { R.tuned = 1; return; }
      if (f.cool > 0 || this.moving || this.world.wanted > 20) return;
      const order = ["light", "balanced", "rich"], at = order.indexOf(this.auto), weak = this.auto === "light";
      const slow = ms > (weak ? 37 : 23), roomy = ms < (weak ? 35 : 18.4);
      f.since = (f.since || 0) + span;
      if (slow) {
        // a step up that did not hold: wait longer before the next try
        if (f.raised && f.since < 8) { f.back = Math.min(90, (f.back || 6) * 2); f.hold = f.back; }
        f.raised = false;
        f.good = 0;
        if (R.tuned > 0.56) { R.tuned = Math.max(0.55, R.tuned * (ms > 45 ? 0.78 : 0.9)); f.cool = 1.2; }
        else if (at > 0) { this.auto = order[at - 1]; this.applySettings(); }
        return;
      }
      if (f.raised && f.since > 14) { f.raised = false; f.back = 6; }
      f.good = roomy ? (f.good || 0) + span : 0;
      if (f.good < 2.2 || f.hold > 0) return;
      if (R.tuned < 1) R.tuned = Math.min(1, R.tuned * 1.14);
      else if (at < order.indexOf(this.best)) { this.auto = order[at + 1]; this.applySettings(); R.tuned = 0.85; }
      else return;
      f.raised = true;
      f.since = f.good = 0;
      f.cool = 0.8;
    }
  }
  LL.game = new Game();
  LL.game.boot();
})(window.LL);
