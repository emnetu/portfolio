(function () {
  "use strict";
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var still = function () { return reduce.matches || root.dataset.motion === "off"; };
  var store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };

  var top = document.querySelector(".top");
  if (top) {
    var edge = function () { if (scrollY > 4) top.setAttribute("data-scrolled", ""); else top.removeAttribute("data-scrolled"); };
    addEventListener("scroll", edge, { passive: true });
    edge();
  }

  /* ───────── Pilots at work on a phone: three tiles, then the rest on request */
  var more = document.querySelector("[data-more-tiles]");
  if (more) {
    more.addEventListener("click", function () {
      var grid = document.getElementById(more.getAttribute("aria-controls"));
      grid.setAttribute("data-open", "");
      more.setAttribute("aria-expanded", "true");
      var next = grid.children[3];
      if (next) { next.setAttribute("tabindex", "-1"); next.focus({ preventScroll: false }); }
    });
  }

  /* ───────── the loop runner */
  function Cancel() {}
  var SNAP = ["data-state", "data-status", "data-act", "data-landed", "aria-current", "hidden", "data-hover", "data-faces", "data-expanded", "data-gaze", "data-focus", "data-ready", "style"];

  function Scene(el, script) {
    this.el = el;
    this.script = script;
    this.run = 0;
    this.texts = new Map();
    this.timers = [];
    // What every element looked like in the HTML (the finished frame), so each pass starts clean and Stop goes back to it.
    this.snap = [];
    // The tile's corner face sits outside the stage, but its story is the stage's.
    var tile = el.closest(".tile");
    this.corner = tile && tile.querySelector(".tile__corner");
    // So is the pilot's face in a Pilots at work tile's header: it works while its scene does.
    this.who = tile && tile.querySelector(".who");
    var all = Array.prototype.slice.call(el.querySelectorAll("*"));
    if (this.corner) all = all.concat([this.corner], Array.prototype.slice.call(this.corner.querySelectorAll("*")));
    if (this.who) all = all.concat(Array.prototype.slice.call(this.who.querySelectorAll("*")));
    for (var i = 0; i < all.length; i++) {
      var n = all[i], s = null;
      for (var j = 0; j < SNAP.length; j++) if (n.hasAttribute(SNAP[j])) { s = s || {}; s[SNAP[j]] = n.getAttribute(SNAP[j]); }
      this.snap.push([n, s]);
    }
  }
  Scene.prototype.restore = function () {
    var CLS = ["is-in", "is-out", "is-pressed", "is-hit", "is-gone", "is-settling", "is-bump", "is-fading", "is-buzz"];
    for (var i = 0; i < this.snap.length; i++) {
      var n = this.snap[i][0], s = this.snap[i][1];
      n.classList.remove.apply(n.classList, CLS);
      for (var j = 0; j < SNAP.length; j++) {
        var k = SNAP[j];
        if (s && k in s) { if (n.getAttribute(k) !== s[k]) n.setAttribute(k, s[k]); }
        else if (n.hasAttribute(k)) n.removeAttribute(k);
      }
    }
    this.texts.forEach(function (t, n) { n.textContent = t; });
    var p = this.el.querySelectorAll("[data-typing]");
    for (var q = 0; q < p.length; q++) p[q].textContent = "";
    var sc = this.el.querySelectorAll(".thread__scroll");
    for (var r = 0; r < sc.length; r++) sc[r].scrollTop = 0;
  };
  // A chat keeps its newest line in view, as the app scrolls it.
  Scene.prototype.follow = function (smooth) {
    Array.prototype.forEach.call(this.el.querySelectorAll(".thread__scroll"), function (s) {
      if (smooth) requestAnimationFrame(function () { s.scrollTo({ top: s.scrollHeight, behavior: still() ? "auto" : "smooth" }); });
      else s.scrollTop = s.scrollHeight;
    });
  };
  Scene.prototype.start = function () {
    if (this.playing) return;
    this.playing = true;
    var self = this, id = ++this.run;
    this.el.classList.add("is-live");
    (function loop() {
      if (id !== self.run) return;
      self.restore();
      self.script(self.api(id)).then(loop, function (e) { if (!(e instanceof Cancel)) throw e; });
    })();
  };
  // Off screen, a scene waits at its first frame; with motion off, it shows its finished one (the HTML's).
  Scene.prototype.stop = function () {
    if (this.playing) {
      this.playing = false;
      this.run++;
      this.timers.forEach(clearTimeout);
      this.timers = [];
    }
    this.el.classList.toggle("is-live", !still());
    this.restore();
    this.follow(false);
  };
  Scene.prototype.api = function (id) {
    var self = this, el = this.el;
    var all = function (sel) { return typeof sel === "string" ? el.querySelectorAll(sel) : sel.length !== undefined ? sel : [sel]; };
    var each = function (sel, fn) { var l = all(sel); for (var i = 0; i < l.length; i++) fn(l[i]); };
    var c = {
      q: function (sel) { return el.querySelector(sel); },
      wait: function (ms) {
        return new Promise(function (ok, no) {
          if (id !== self.run) return no(new Cancel());
          var t = setTimeout(function () { self.timers.splice(self.timers.indexOf(t), 1); id === self.run ? ok() : no(new Cancel()); }, ms);
          self.timers.push(t);
        });
      },
      on: function (sel) { each(sel, function (n) { n.classList.remove("is-out", "is-fading"); n.classList.add("is-in"); }); self.follow(true); },
      off: function (sel) { each(sel, function (n) { n.classList.remove("is-in"); n.classList.add("is-out"); }); },
      cls: function (sel, name, on) { each(sel, function (n) { n.classList.toggle(name, on !== false); }); },
      attr: function (sel, name, v) { each(sel, function (n) { if (v === null) n.removeAttribute(name); else n.setAttribute(name, v); }); },
      face: function (pilot, status) {
        var q = '[data-face="' + pilot + '"], [data-pilot="' + pilot + '"]', set = function (n) { n.setAttribute("data-status", status); };
        each(q, set);
        if (self.who) each(self.who.querySelectorAll(q), set);
      },
      // The chat's live status row (Messages.tsx ThinkingRow): the pilot acts out its step; "done" is its one hop as a
      // reply lands, after which the row goes.
      // A running step counts its seconds (" for 3s"), as Elapsed does; thinking doesn't.
      status: function (beat, words, step) {
        var token = (self.statusToken = (self.statusToken || 0) + 1);
        c.on('[data-step="status"]');
        c.attr('[data-step="status"]', "data-landed", beat === "done" ? "" : null);
        c.attr("[data-activity]", "data-act", beat);
        if (words) c.text("[data-status-text]", words);
        c.text("[data-elapsed]", "");
        if (!step) return;
        (async function count(n) {
          try {
            await c.wait(1000);
            if (token !== self.statusToken) return;
            c.text("[data-elapsed]", " for " + n + "s");
            count(n + 1);
          } catch (e) {}
        })(1);
      },
      text: function (sel, t) { each(sel, function (n) { if (!self.texts.has(n)) self.texts.set(n, n.textContent); n.textContent = t; }); },
      type: function (sel, t, ms) {
        var n = typeof sel === "string" ? el.querySelector(sel) : sel, i = 0, step = ms / t.length;
        return (function next() {
          if (i > t.length) return Promise.resolve();
          n.textContent = t.slice(0, i++);
          return c.wait(step * (0.6 + ((i * 7919) % 10) / 12)).then(next);
        })();
      },
      // A press is the button's own pressed state, as the app shows it.
      click: function (sel) {
        c.cls(sel, "is-pressed");
        return c.wait(180).then(function () { c.cls(sel, "is-pressed", false); });
      },
      fade: function (sel) { c.cls(sel, "is-fading"); return c.wait(500); },
      // The tile's corner face: its status (busy then idle is its small hop) and where it looks.
      corner: function (status, gaze) {
        var k = self.corner;
        if (!k) return;
        if (status) k.querySelector(".face").setAttribute("data-status", status);
        if (gaze !== undefined) { if (gaze === null) k.removeAttribute("data-gaze"); else k.setAttribute("data-gaze", gaze); }
      },
      // Holds the finished frame until the scene leaves view.
      hold: function () { return c.wait(36e5); },
      // The message box's placeholder while pilots work (App.tsx Composer): it offers to chime in.
      working: function (on) {
        each("[data-busy]", function (n) { c.text(n, on ? n.getAttribute("data-busy") : self.texts.get(n) || n.textContent); });
      },
    };
    return c;
  };

  /* ───────── the scenes */
  var SCENES = {
    // The hero: you ask Chief of Staff for the launch post; it hands the work on, Details in the header shows who's on it
    // and what they made (it opens once), it asks, you approve.
    hero: async function (c) {
      ["chief", "priya", "lyra", "atlas", "hr"].forEach(function (p) { c.face(p, "idle"); });
      // A reply lands: the pilot springs up to it and fades; its row keeps its space until the next step, as the app's.
      async function land(step) {
        c.on(step);
        c.status("done");
        await c.wait(1150);
      }
      await c.wait(1000);
      c.attr(".composer", "data-focus", "");
      await c.type("[data-typing]", "Great. Get the launch post ready for Thursday.", 1800);
      c.attr(".send", "data-ready", "");
      await c.wait(450);
      c.text("[data-typing]", "");
      c.attr(".send", "data-ready", null);
      c.attr(".composer", "data-focus", null);
      c.on('[data-step="ask"]');
      c.working(true);
      await c.wait(400);
      c.face("chief", "thinking");
      c.status("think", "Thinking");
      await c.wait(2300);
      await land('[data-step="plan"]');
      c.on('[data-step="handoff"]');
      await c.wait(400);
      // Details comes with the work: the faces of who's on it, in a pill with the panel icon.
      c.attr(".details-toggle", "data-faces", "2");
      c.on('[data-step="t-slot"], [data-step="t-faces"], [data-step="t-lyra"], [data-step="t-priya"]');
      c.face("chief", "idle");
      c.face("priya", "working");
      c.face("lyra", "working");
      await c.wait(2600);
      c.face("priya", "idle");
      await c.wait(400);
      // Priya is done: her face goes, and the dot says beta-numbers.csv is new.
      c.off('[data-step="t-priya"]');
      c.attr(".details-toggle", "data-faces", "1");
      c.on('[data-step="t-dot"]');
      await c.wait(1300);
      // On a computer it opens over the messages for a look (a phone's would be a sheet), then closes.
      if (!matchMedia("(max-width: 860px)").matches) {
        await c.click('[data-press="details"]');
        c.attr(".details-toggle", "data-expanded", "");
        c.attr(".details-toggle", "data-faces", null);
        c.off('[data-step="t-dot"]');
        c.on('[data-step="details"]');
        await c.wait(2800);
        await c.click('[data-press="details"]');
        c.attr(".details-toggle", "data-expanded", null);
        c.attr(".details-toggle", "data-faces", "1");
        c.off('[data-step="details"]');
        await c.wait(900);
      } else {
        await c.wait(1500);
      }
      c.face("lyra", "idle");
      await c.wait(400);
      // Lyra is done: no one's working, and launch-post.md is new.
      c.off('[data-step="t-lyra"], [data-step="t-faces"]');
      c.attr(".details-toggle", "data-faces", null);
      c.on('[data-step="t-dot"]');
      c.text(".thread-row__sub[data-text]", "Lyra: The launch post is ready");
      c.face("chief", "working");
      c.status("read", "Reading launch-post.md", true);
      await c.wait(2200);
      c.face("chief", "thinking");
      c.status("think", "Thinking");
      await c.wait(1100);
      await land('[data-step="ready"]');
      c.on('[data-step="card"]');
      c.face("chief", "needs-you");
      c.on(".needs");
      await c.wait(2300);
      await c.click('[data-press="approve"]');
      c.off('[data-step="card"]');
      c.on('[data-step="decided"]');
      c.off(".needs");
      c.face("chief", "working");
      c.status("think", "Posting to Launch team", true);
      await c.wait(1600);
      c.face("chief", "idle");
      await land('[data-step="done"]');
      c.working(false);
      await c.wait(4600);
      await c.fade(".thread__inner, .details-slot");
    },

    leaders: async function (c) {
      c.face("hr", "idle");
      c.face("chief", "idle");
      await c.wait(900);
      c.face("chief", "thinking");
      await c.wait(2200);
      c.face("chief", "idle");
      await c.wait(900);
      c.face("hr", "needs-you");
      await c.wait(600);
      c.on('[data-step="needs"]');
      await c.wait(2200);
      c.attr('[data-seat="main"] .lead-seat__btn', "aria-current", null);
      c.attr('[data-seat="right"] .lead-seat__btn', "aria-current", "page");
      await c.wait(1800);
      c.face("hr", "idle");
      c.off('[data-step="needs"]');
      await c.wait(1400);
      c.attr('[data-seat="right"] .lead-seat__btn', "aria-current", null);
      c.attr('[data-seat="main"] .lead-seat__btn', "aria-current", "page");
      await c.wait(2200);
    },

    details: async function (c) {
      c.on('[data-step="b-priya"]');
      c.face("priya", "working");
      c.face("atlas", "working");
      await c.wait(2200);
      c.face("priya", "idle");
      await c.wait(700);
      c.off('[data-step="b-priya"]');
      c.on('[data-step="b-csv"]');
      await c.wait(900);
      c.on('[data-step="b-lyra"]');
      c.face("lyra", "working");
      await c.wait(4200);
    },

    catchup: async function (c) {
      c.on('[data-step="wait"]');
      await c.wait(1800);
      c.off('[data-step="wait"]');
      c.on('[data-step="said"]');
      for (var i = 1; i <= 4; i++) { await c.wait(260); c.on('[data-step="r' + i + '"]'); }
      await c.wait(5200);
    },

    picker: async function (c) {
      var caret = c.q(".people-to__caret");
      await c.wait(1000);
      await c.type(caret, "Ly", 380);
      c.cls('[data-step="l-lyra"]', "is-hit");
      c.cls('.person:not([data-step="l-lyra"])', "is-gone");
      await c.wait(650);
      c.text(caret, "");
      c.cls(".person", "is-hit", false);
      c.cls(".person", "is-gone", false);
      c.on('[data-step="p-lyra"]');
      await c.wait(900);
      await c.type(caret, "Pr", 380);
      c.cls('[data-step="l-priya"]', "is-hit");
      c.cls('.person:not([data-step="l-priya"])', "is-gone");
      await c.wait(650);
      c.text(caret, "");
      c.cls(".person", "is-hit", false);
      c.cls(".person", "is-gone", false);
      c.on('[data-step="p-priya"]');
      await c.wait(3400);
    },

    always: async function (c) {
      var LOAD = [[46, 18], [61, 19], [38, 18], [72, 21], [55, 20], [43, 19]];
      c.attr(".sleeper", "data-state", "awake");
      ["priya", "lyra", "atlas"].forEach(function (p) { c.face(p, "working"); });
      await c.wait(1600);
      c.attr(".sleeper", "data-state", "asleep");
      for (var i = 1; i < LOAD.length; i++) {
        await c.wait(1700);
        c.q("[data-cpu]").style.width = LOAD[i][0] + "%";
        c.text("[data-cpu-v]", LOAD[i][0] + "%");
        c.q("[data-mem]").style.width = Math.round((LOAD[i][1] / 32) * 100) + "%";
        c.text("[data-mem-v]", LOAD[i][1] + " of 32 GB");
      }
      await c.wait(1700);
    },

    files: async function (c) {
      c.working(true);
      await c.wait(500);
      c.on('[data-step="card"]');
      await c.wait(2400);
      await c.click('[data-press="approve"]');
      c.off('[data-step="card"]');
      c.on('[data-step="decided"]');
      await c.wait(500);
      c.attr(".steps-line", "data-state", "wait");
      c.on('[data-step="saved"]');
      await c.wait(1100);
      c.attr(".steps-line", "data-state", "ok");
      await c.wait(700);
      c.working(false);
      await c.wait(3500);
    },

    // The ask arrives over the message box and the phone buzzes; a tap on Approve.
    phone: async function (c) {
      c.corner("working", ".phone__screen");
      c.face("milo", "working");
      c.working(true);
      await c.wait(1200);
      c.on('[data-step="card"]');
      c.corner(null, '[data-step="card"]');
      c.face("milo", "needs-you");
      c.cls(".phone", "is-buzz");
      await c.wait(2600);
      await c.click('[data-press="approve"]');
      c.off('[data-step="card"]');
      c.on('[data-step="decided"]');
      c.corner(null, '[data-step="decided"]');
      c.face("milo", "working");
      await c.wait(600);
      c.corner("idle", null);
      await c.wait(800);
      c.face("milo", "idle");
      c.working(false);
      await c.wait(1500);
      c.corner(null, ".phone__screen");
      await c.wait(3400);
    },

    // One thing at a time: a question, a stopped run, a sign-in.
    tray: async function (c) {
      function show(n) {
        for (var i = 1; i <= 3; i++) {
          c.q('[data-q="' + i + '"]').hidden = i !== n;
          c.q('[data-who="' + i + '"]').hidden = i !== n;
        }
        c.text("[data-count]", n + " of 3");
        // Only a question is answered from the message box; otherwise it's the busy group's own box.
        c.q(".to-chip").hidden = n !== 1;
        c.text(".composer__placeholder", n === 1 ? "Your answer" : "Chime in or redirect");
      }
      show(1);
      c.corner("working", ".asktray");
      await c.wait(2200);
      await c.click('[data-press="pick"]');
      c.corner("idle");
      await c.wait(300);
      c.on('[data-step="answered"]');
      show(2);
      await c.wait(2600);
      await c.click('[data-press="continue"]');
      await c.wait(300);
      show(3);
      await c.wait(3600);
      show(1);
    },

    devices: async function (c) {
      c.corner(null, null);
      await c.wait(800);
      c.on('[data-step="d1"]');
      c.corner(null, '[data-step="d1"] .devices__ok');
      await c.wait(800);
      c.on('[data-step="d2"]');
      c.corner(null, '[data-step="d2"] .devices__ok');
      await c.wait(1100);
      c.on('[data-step="d3"]');
      await c.wait(4600);
    },

    settle: async function (c) {
      c.attr('[data-step="s-row"]', "data-hover", null);
      await c.wait(1500);
      c.attr('[data-step="s-row"]', "data-hover", "");
      await c.wait(900);
      c.cls('[data-press="settle"]', "is-hit");
      await c.click('[data-press="settle"]');
      c.attr('[data-step="s-row"]', "data-hover", null);
      c.cls('[data-step="s-row"]', "is-settling");
      await c.wait(560);
      c.off('[data-step="s-row"]');
      c.text("[data-count]", "13");
      c.cls(".nav-settled", "is-bump");
      await c.wait(4200);
    },

    // Pilots at work: each plays once as its tile comes in, then holds its last frame.
    "w-chief": async function (c) {
      c.face("chief", "idle");
      await c.wait(900);
      c.face("chief", "working");
      c.on('[data-step="c1"]');
      await c.wait(1400);
      c.on('[data-step="c2"]');
      await c.wait(1500);
      c.on('[data-step="c3"]');
      c.face("chief", "idle");
      await c.hold();
    },

    "w-research": async function (c) {
      c.face("m-researcher", "working");
      for (var i = 1; i <= 3; i++) { await c.wait(i === 1 ? 900 : 1100); c.on('[data-step="r' + i + '"]'); }
      await c.wait(900);
      c.on('[data-step="r4"]');
      c.face("m-researcher", "idle");
      await c.hold();
    },

    "w-writer": async function (c) {
      c.attr(".doc", "data-state", "edit");
      c.face("m-writer", "working");
      await c.wait(2600);
      c.attr(".doc", "data-state", "done");
      await c.wait(700);
      c.on('[data-step="w2"]');
      c.face("m-writer", "idle");
      await c.hold();
    },

    "w-eng": async function (c) {
      c.face("m-engineer", "working");
      var steps = [700, 900, 1100, 900, 1000];
      for (var i = 0; i < steps.length; i++) { await c.wait(steps[i]); c.on('[data-step="e' + (i + 1) + '"]'); }
      await c.wait(800);
      c.on('[data-step="e6"]');
      c.face("m-engineer", "needs-you");
      await c.wait(2000);
      await c.click('[data-press="approve"]');
      c.off('[data-step="e6"]');
      c.on('[data-step="e7"]');
      c.face("m-engineer", "idle");
      await c.hold();
    },

    "w-data": async function (c) {
      c.attr(".chart__bars", "data-state", null);
      c.face("m-data-analyst", "working");
      await c.wait(1100);
      c.attr(".chart__bars", "data-state", "drawn");
      await c.wait(1500);
      c.on('[data-step="d2"]');
      c.face("m-data-analyst", "idle");
      await c.hold();
    },

    // The pilot makes the light poster, then the dark one; both land as files, and the dark one opens in the preview.
    "w-design": async function (c) {
      c.attr(".frame--shot", "data-state", "empty");
      c.face("m-visual-designer", "working");
      await c.wait(1300);
      c.attr(".frame--shot", "data-state", "light");
      await c.wait(1700);
      c.on('[data-step="v2"]');
      c.face("m-visual-designer", "idle");
      await c.wait(1500);
      await c.click('[data-press="dark"]');
      c.attr(".frame--shot", "data-state", "dark");
      await c.hold();
    },

    usage: async function (c) {
      c.attr('[data-sec="usage"]', "aria-current", null);
      c.attr('[data-sec="general"]', "aria-current", "page");
      await c.wait(1300);
      c.attr('[data-sec="general"]', "aria-current", null);
      c.attr('[data-sec="usage"]', "aria-current", "page");
      c.on('[data-step="pane"]');
      await c.wait(6000);
    },
  };

  /* ───────── play what's on screen, while motion is wanted */
  var scenes = [];
  if (root.hasAttribute("data-embed")) {
    still = function () { return root.dataset.motion === "off"; };
    document.addEventListener("ap-motion", function () {
      root.classList.toggle("live", !still());
      sync();
    });
    addEventListener("resize", function () {
      scenes.forEach(function (s) { s.follow(false); });
    });
    root.dataset.embed = "ready";
  }
  var els = document.querySelectorAll("[data-loop]");
  for (var i = 0; i < els.length; i++) {
    var s = SCENES[els[i].getAttribute("data-loop")];
    if (s) scenes.push(new Scene(els[i], s));
  }
  scenes.forEach(function (s) { s.follow(false); });
  var seen = new Map();
  function sync() {
    scenes.forEach(function (s) { if (!still() && seen.get(s.el)) s.start(); else s.stop(); });
  }
  if ("IntersectionObserver" in window) {
    // A scene starts just before it scrolls into view, so its first beat isn't missed.
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { seen.set(e.target, e.isIntersecting); });
      sync();
    }, { rootMargin: "0px 0px 12% 0px" });
    scenes.forEach(function (s) { io.observe(s.el); });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) scenes.forEach(function (s) { s.stop(); });
    else sync();
  });
  reduce.addEventListener("change", function () { root.classList.toggle("live", !still()); sync(); });

  var toggle = document.querySelector("[data-motion-toggle]");
  function paintToggle() { if (toggle) toggle.setAttribute("aria-pressed", String(root.dataset.motion === "off")); }
  if (toggle) {
    if (reduce.matches) toggle.hidden = true;
    reduce.addEventListener("change", function () { toggle.hidden = reduce.matches; });
    toggle.addEventListener("click", function () {
      if (root.dataset.motion === "off") { delete root.dataset.motion; store("ap-site-motion", null); }
      else { root.dataset.motion = "off"; store("ap-site-motion", "off"); }
      root.classList.toggle("live", !still());
      paintToggle();
      document.dispatchEvent(new Event("ap-motion"));
      sync();
    });
    paintToggle();
  }
})();
