// Which graphics card draws the game, and how to change it.
//
// A web page may only ask for the fast card. The program showing the page decides, and on
// Windows most programs ignore the request. Started with "Play Loamlight.cmd" the game has
// a helper (play.mjs) that can really switch, by opening the window again on the other card.
(function (LL) {
  "use strict";
  const HELPER = 5179;
  const FAST = /nvidia|geforce|rtx|gtx|quadro|radeon (rx|pro)|\barc\b|apple m/i;
  const SLOW = /intel|uhd|iris|radeon\(tm\) graphics|vega|mali|adreno|powervr|swiftshader|basic render|llvmpipe/i;

  LL.Cards = {
    helper: false, // true when play.mjs opened this window
    list: [], // the cards in this computer, when the helper can name them
    now: "fast",
    wish: "fast",

    // what the page asks for before drawing starts
    power() {
      try { this.wish = JSON.parse(localStorage.getItem("loamlight.settings.v1") || "{}").card === "saving" ? "saving" : "fast"; } catch (e) { /* storage not allowed */ }
      return this.wish === "saving" ? "low-power" : "high-performance";
    },
    async meet() {
      if (location.hostname !== "localhost" || +location.port !== HELPER) return;
      try {
        const r = await (await fetch("/play/cards")).json();
        this.helper = true;
        this.list = r.cards;
        this.now = this.wish = r.now;
        this.live = new EventSource("/play/live");
      } catch (e) { /* no helper after all */ }
    },
    // a short, readable name from what the driver reports
    name(gpu) {
      // some browsers, Brave for one, keep the card's name to themselves
      if (!FAST.test(gpu) && !SLOW.test(gpu)) return (this.list.find((c) => c.id === this.now) || {}).name || "a graphics card this browser does not name";
      const m = /^ANGLE \((?:[^,]*, *)?(.*)\)$/.exec(gpu), s = (m ? m[1] : gpu).replace(/\(0x[0-9a-f]+\)/i, "").split(/ Direct3D| OpenGL|, D3D| Vulkan|, Unspecified|, Version/)[0];
      return s.replace(/ANGLE Metal Renderer: /, "").replace(/\s+/g, " ").replace(/[, (]+$/, "").trim() || "this computer's graphics";
    },
    fast(gpu) { return FAST.test(gpu) || (this.helper && !SLOW.test(gpu) && this.now === "fast"); },
    slow(gpu) { return !FAST.test(gpu) && (SLOW.test(gpu) || (this.helper && this.now === "saving")); },

    // returns false if nothing had to change
    async use(id, game) {
      const s = game.set;
      if (this.helper ? id === this.now : id === this.wish) return false;
      s.card = id;
      game.applySettings();
      game.save.write();
      if (this.helper) {
        const r = await fetch("/play/use/" + id, { method: "POST" });
        if (!r.ok) return false;
        window.close();
      } else location.reload();
      return true;
    },
    // what to tell the player about the card in use
    note(gpu) {
      const n = this.name(gpu);
      if (this.helper) return this.list.length > 1 ? "Choosing the other card closes this window and opens it again on that card. Your world is saved first." : `This computer has one graphics card, ${n}.`;
      if (this.wish === "fast" && this.slow(gpu)) return `The game asked for the fastest card, but the program showing this page picked ${n}. A page cannot overrule that. If this computer has a faster card, there are two ways to use it. Start the game with "Play Loamlight.cmd" from its folder. Or open Windows Settings, System, Display, Graphics, choose this program (Claude, or your browser), set it to High performance, then quit the program completely and open it again.`;
      if (this.wish === "saving" && this.fast(gpu)) return `The game asked for the power-saving card, but the program showing this page picked ${n}.`;
      return `Drawing with ${n}.`;
    },
  };
})(window.LL);
