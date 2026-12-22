// Keyboard, mouse, touch and gamepad, boiled down to a few simple values.
(function (LL) {
  "use strict";
  class Input {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.pressed = new Set(); // since the last frame
      this.dx = this.dy = 0;
      this.wheel = 0;
      this.left = this.right = false;
      this.clicks = [];
      this.locked = false;
      this.free = false; // true when the page is not allowed to hold the mouse: drag to look instead
      this.drag = null;
      this.touch = { on: false, x: 0, y: 0, look: null, stick: null, jump: false, use: false, take: false };
      this.playing = false;
      this.sens = 1;
      this.invert = false;
      this.onUnlock = null;
      const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || "");
      addEventListener("keydown", (e) => {
        if (typing(e) && e.code !== "Escape") return;
        if (this.playing && /^(Space|Tab|Arrow|Quote|Slash)/.test(e.code)) e.preventDefault();
        if (!e.repeat) this.pressed.add(e.code);
        this.keys.add(e.code);
      });
      addEventListener("keyup", (e) => this.keys.delete(e.code));
      addEventListener("blur", () => { this.keys.clear(); this.left = this.right = false; });
      document.addEventListener("pointerlockchange", () => {
        const was = this.locked;
        this.locked = document.pointerLockElement === canvas;
        if (this.locked) this.everLocked = true;
        this.left = this.right = false;
        if (was && !this.locked && this.onUnlock) this.onUnlock();
      });
      canvas.addEventListener("mousedown", (e) => {
        if (!this.playing) return;
        if (!this.locked && !this.free) { this.grab(); return; }
        if (this.free) this.drag = { x: e.clientX, y: e.clientY, moved: 0, button: e.button };
        else this.button(e.button, true);
      });
      addEventListener("mouseup", (e) => {
        if (this.drag) {
          if (this.drag.moved < 6) this.clicks.push(this.drag.button);
          this.drag = null;
        }
        this.button(e.button, false);
      });
      addEventListener("mousemove", (e) => {
        if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; }
        else if (this.drag) {
          this.dx += (e.clientX - this.drag.x) * 1.6;
          this.dy += (e.clientY - this.drag.y) * 1.6;
          this.drag.moved += Math.abs(e.clientX - this.drag.x) + Math.abs(e.clientY - this.drag.y);
          this.drag.x = e.clientX;
          this.drag.y = e.clientY;
        }
      });
      canvas.addEventListener("wheel", (e) => { if (this.playing) { e.preventDefault(); this.wheel += Math.sign(e.deltaY); } }, { passive: false });
      canvas.addEventListener("contextmenu", (e) => e.preventDefault());
      this.touchSetup();
    }
    button(b, down) {
      if (b === 0) { this.left = down; if (down) this.clicks.push(0); }
      if (b === 2) { this.right = down; if (down) this.clicks.push(2); }
      if (b === 1 && down) this.clicks.push(1);
    }
    // must be called from a click
    grab() {
      if (this.touch.on || this.free) return;
      try {
        const p = this.canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => this.refuse());
      } catch (e) { this.refuse(); }
    }
    refuse() {
      // browsers also refuse for a second after Escape, so only give up on a page
      // that has never once been allowed to hold the mouse
      if (document.pointerLockElement || this.everLocked) return;
      this.fails = (this.fails || 0) + 1;
      if (this.fails > 1 && !this.free) { this.free = true; if (this.onFree) this.onFree(); }
    }
    release() { if (document.pointerLockElement) document.exitPointerLock(); }
    touchSetup() {
      const t = this.touch, c = this.canvas;
      c.addEventListener("touchstart", (e) => {
        if (!this.playing) return;
        e.preventDefault();
        t.on = true;
        for (const p of e.changedTouches) {
          if (p.clientX < innerWidth * 0.42 && !t.stick) t.stick = { id: p.identifier, x: p.clientX, y: p.clientY };
          else if (!t.look) t.look = { id: p.identifier, x: p.clientX, y: p.clientY, t: performance.now(), moved: 0 };
        }
      }, { passive: false });
      c.addEventListener("touchmove", (e) => {
        if (!this.playing) return;
        e.preventDefault();
        for (const p of e.changedTouches) {
          if (t.stick && p.identifier === t.stick.id) {
            t.x = LL.clamp((p.clientX - t.stick.x) / 56, -1, 1);
            t.y = LL.clamp((p.clientY - t.stick.y) / 56, -1, 1);
          } else if (t.look && p.identifier === t.look.id) {
            this.dx += (p.clientX - t.look.x) * 2.4;
            this.dy += (p.clientY - t.look.y) * 2.4;
            t.look.moved += Math.abs(p.clientX - t.look.x) + Math.abs(p.clientY - t.look.y);
            t.look.x = p.clientX;
            t.look.y = p.clientY;
          }
        }
      }, { passive: false });
      const end = (e) => {
        for (const p of e.changedTouches) {
          if (t.stick && p.identifier === t.stick.id) { t.stick = null; t.x = t.y = 0; }
          else if (t.look && p.identifier === t.look.id) {
            if (t.look.moved < 12 && performance.now() - t.look.t < 260) this.clicks.push(2);
            t.look = null;
          }
        }
      };
      c.addEventListener("touchend", end);
      c.addEventListener("touchcancel", end);
    }
    pad() {
      const list = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of list) if (p && p.connected && p.axes.length >= 4) return p;
      return null;
    }
    // read everything once per frame
    poll(dt) {
      const k = this.keys, o = { x: 0, z: 0, up: false, down: false, run: false, dx: 0, dy: 0, wheel: this.wheel, pressed: this.pressed, clicks: this.clicks, left: this.left, right: this.right };
      if (k.has("KeyW") || k.has("ArrowUp")) o.z += 1;
      if (k.has("KeyS") || k.has("ArrowDown")) o.z -= 1;
      if (k.has("KeyD") || k.has("ArrowRight")) o.x += 1;
      if (k.has("KeyA") || k.has("ArrowLeft")) o.x -= 1;
      o.up = k.has("Space");
      o.down = k.has("KeyC") || k.has("ControlLeft");
      o.run = k.has("ShiftLeft") || k.has("ShiftRight");
      const s = 0.0021 * this.sens;
      o.dx = this.dx * s;
      o.dy = this.dy * s;
      const t = this.touch;
      if (t.on) {
        o.x += t.x;
        o.z -= t.y;
        if (Math.hypot(t.x, t.y) > 0.95) o.run = true;
        o.up = o.up || t.jump;
        if (t.take) o.left = true;
        if (t.use) o.right = true;
      }
      const p = this.pad();
      if (p) {
        const dz = (v) => (Math.abs(v) < 0.14 ? 0 : v);
        o.x += dz(p.axes[0]);
        o.z -= dz(p.axes[1]);
        o.dx += dz(p.axes[2]) * dt * 2.6 * this.sens;
        o.dy += dz(p.axes[3]) * dt * 2.0 * this.sens;
        const b = (i) => p.buttons[i] && p.buttons[i].pressed, old = this.padOld || [];
        o.up = o.up || b(0);
        o.down = o.down || b(1);
        o.run = o.run || b(10);
        o.left = o.left || b(7);
        o.right = o.right || b(6);
        const map = { 4: "slotL", 5: "slotR", 0: "Space", 2: "KeyE", 3: "KeyM", 9: "Escape", 12: "BracketRight", 13: "BracketLeft", 14: "KeyG", 15: "KeyL" };
        for (const i in map) if (b(i) && !old[i]) {
          if (map[i] === "slotL") o.wheel--;
          else if (map[i] === "slotR") o.wheel++;
          else o.pressed.add(map[i]);
        }
        if (b(7) && !old[7]) o.clicks.push(0);
        if (b(6) && !old[6]) o.clicks.push(2);
        this.padOld = p.buttons.map((q) => q.pressed);
      }
      if (this.invert) o.dy = -o.dy;
      const l = Math.hypot(o.x, o.z);
      if (l > 1) { o.x /= l; o.z /= l; }
      this.dx = this.dy = this.wheel = 0;
      this.pressed = new Set();
      this.clicks = [];
      return o;
    }
  }
  LL.Input = Input;
})(window.LL);
