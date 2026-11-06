(function () {
  "use strict";

  function $(id) { return document.getElementById(id); }
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- mobile nav ---------- */
  var burger = $("burger"), links = $("links");
  if (burger && links) {
    burger.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    links.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        links.classList.remove("open");
        burger.setAttribute("aria-expanded", "false");
        burger.setAttribute("aria-label", "Open menu");
      }
    });
  }

  /* ---------- highlight the section in view ---------- */
  var spyTargets = [];
  if (links) {
    links.querySelectorAll("a").forEach(function (a) {
      var s = document.querySelector(a.getAttribute("href"));
      if (s) { spyTargets.push({ link: a, el: s }); }
    });
  }
  if ("IntersectionObserver" in window && spyTargets.length) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { spyTargets.forEach(function (t) { t.link.classList.toggle("active", t.el === e.target); }); }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    spyTargets.forEach(function (t) { spy.observe(t.el); });
  }

  /* ---------- orbit readout ---------- */
  var hud = $("hud"), hudToggle = $("hudToggle");
  if (hud && hudToggle) {
    var pinnedOpen = false;
    function setCollapsed(c) {
      hud.classList.toggle("collapsed", c);
      hudToggle.textContent = c ? "Details" : "Hide";
      hudToggle.setAttribute("aria-expanded", c ? "false" : "true");
    }
    hudToggle.addEventListener("click", function () {
      var open = hud.classList.contains("collapsed");
      pinnedOpen = open;
      setCollapsed(!open);
    });
    window.addEventListener("orbitselect", function () { setCollapsed(false); });
    window.addEventListener("orbitfar", function () { if (window.innerWidth > 900) { pinnedOpen = false; setCollapsed(true); } });
    function onScroll() {
      var away = window.scrollY > window.innerHeight * 0.6;
      if (away && !pinnedOpen) { setCollapsed(true); }
      hud.classList.toggle("away", away && !pinnedOpen);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    setCollapsed(true);
    onScroll();
  }
  document.querySelectorAll("[data-zoom]").forEach(function (b) {
    b.addEventListener("click", function () {
      window.dispatchEvent(new CustomEvent("orbitview", { detail: b.getAttribute("data-zoom") }));
    });
  });

  /* ======================================================================
     Shared selection state between the project curtain and the skill map
     ====================================================================== */
  var state = { open: null, hover: null, pinned: null };
  var listeners = [];
  function onChange(fn) { listeners.push(fn); }
  function emit() { listeners.forEach(function (fn) { fn(state); }); }
  function activeNode() { return state.hover || state.pinned || (state.open ? "p:" + state.open : null); }
  function activeSkill() {
    var a = state.hover || state.pinned;
    return a && a.indexOf("s:") === 0 ? a.slice(2) : null;
  }
  function pin(id) { state.pinned = state.pinned === id ? null : id; emit(); }

  // hovering a skill button anywhere previews its links; leaving the button clears the preview
  function hoverFrom(root, selector) {
    root.addEventListener("mouseover", function (e) {
      var el = e.target.closest(selector);
      if (!el) { return; }
      var id = "s:" + el.getAttribute("data-skill");
      if (state.hover !== id) { state.hover = id; emit(); }
    });
    root.addEventListener("mouseout", function (e) {
      var el = e.target.closest(selector);
      if (el && !(e.relatedTarget && el.contains(e.relatedTarget)) && state.hover) { state.hover = null; emit(); }
    });
  }

  /* ---------- image slider inside each project ---------- */
  function makeGallery(root) {
    var slides = Array.prototype.slice.call(root.querySelectorAll(".slide"));
    var dotsBox = root.querySelector(".dots");
    var prev = root.querySelector(".prev"), next = root.querySelector(".next");
    var i = 0, dots = [];
    if (slides.length < 2) { prev.hidden = true; next.hidden = true; dotsBox.hidden = true; }
    slides.forEach(function (_, k) {
      var d = document.createElement("button");
      d.type = "button"; d.className = "dot"; d.setAttribute("aria-label", "Show image " + (k + 1));
      d.addEventListener("click", function () { go(k); });
      dotsBox.appendChild(d); dots.push(d);
    });
    function go(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) {
        s.classList.toggle("active", k === i);
        s.classList.toggle("before", k < i);
        s.setAttribute("aria-hidden", k === i ? "false" : "true");
      });
      dots.forEach(function (d, k) { d.classList.toggle("on", k === i); d.setAttribute("aria-current", k === i ? "true" : "false"); });
    }
    prev.addEventListener("click", function () { go(i - 1); });
    next.addEventListener("click", function () { go(i + 1); });
    var startX = null;
    root.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
    root.addEventListener("touchend", function (e) {
      if (startX === null) { return; }
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) { go(dx < 0 ? i + 1 : i - 1); }
      startX = null;
    });
    go(0);
    return { step: function (d) { go(i + d); } };
  }

  /* ---------- project curtain ---------- */
  var curtain = $("curtain");
  var slats = curtain ? Array.prototype.slice.call(curtain.querySelectorAll(".slat")) : [];
  var galleries = {};

  function sizeCurtain() {
    if (!curtain || !slats.length) { return; }
    var tab = slats[0].querySelector(".slat-tab").getBoundingClientRect().width || 58;
    curtain.style.setProperty("--panel-w", Math.max(320, curtain.clientWidth - tab * slats.length - 2) + "px");
  }

  function openSlat(slug, animate) {
    slats.forEach(function (s) {
      var on = s.getAttribute("data-slug") === slug;
      var panel = s.querySelector(".slat-panel"), tab = s.querySelector(".slat-tab");
      s.classList.toggle("open", on);
      tab.setAttribute("aria-expanded", on ? "true" : "false");
      if (on) { panel.removeAttribute("inert"); } else { panel.setAttribute("inert", ""); }
      if (on) {
        if (!galleries[slug]) { galleries[slug] = makeGallery(s.querySelector(".gallery")); }
        if (animate && !reduceMotion) {
          panel.classList.remove("reveal");
          void panel.offsetWidth; // restart the curtain animation
          panel.classList.add("reveal");
        }
        var info = s.querySelector(".info"); if (info) { info.scrollTop = 0; }
      }
    });
    state.open = slug;
    emit();
  }

  if (curtain) {
    slats.forEach(function (s, k) {
      var tab = s.querySelector(".slat-tab");
      tab.addEventListener("click", function () {
        var slug = s.getAttribute("data-slug");
        if (state.open !== slug) { openSlat(slug, true); }
      });
      tab.addEventListener("keydown", function (e) {
        var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        if (keys[e.key]) {
          e.preventDefault();
          slats[(k + keys[e.key] + slats.length) % slats.length].querySelector(".slat-tab").focus();
        } else if (e.key === "Home") { e.preventDefault(); slats[0].querySelector(".slat-tab").focus(); }
        else if (e.key === "End") { e.preventDefault(); slats[slats.length - 1].querySelector(".slat-tab").focus(); }
      });
    });
    document.addEventListener("keydown", function (e) {
      var open = curtain.querySelector(".slat.open");
      if (!open || !open.contains(document.activeElement) || e.target.classList.contains("slat-tab")) { return; }
      var g = galleries[open.getAttribute("data-slug")];
      if (!g) { return; }
      if (e.key === "ArrowRight") { g.step(1); }
      if (e.key === "ArrowLeft") { g.step(-1); }
    });
    curtain.addEventListener("click", function (e) {
      var chip = e.target.closest(".skill-chip");
      if (chip) { pin("s:" + chip.getAttribute("data-skill")); }
    });
    hoverFrom(curtain, ".skill-chip");

    window.addEventListener("resize", sizeCurtain);
    sizeCurtain();

    var hash = location.hash.replace("#", "").replace(/^p-/, "");
    var first = slats[0].getAttribute("data-slug");
    var start = slats.some(function (s) { return s.getAttribute("data-slug") === hash; }) ? hash : first;
    openSlat(start, false);
    if (start !== first) { setTimeout(function () { curtain.scrollIntoView({ block: "center" }); }, 50); }

    onChange(function () {
      var skill = activeSkill();
      slats.forEach(function (s) {
        var has = skill && (" " + s.getAttribute("data-skills") + " ").indexOf(" " + skill + " ") > -1;
        s.classList.toggle("match", !!(skill && has));
        s.classList.toggle("dim", !!(skill && !has));
      });
      curtain.querySelectorAll(".skill-chip").forEach(function (c) {
        var id = "s:" + c.getAttribute("data-skill");
        c.classList.toggle("on", id === state.pinned || id === state.hover);
        c.setAttribute("aria-pressed", id === state.pinned ? "true" : "false");
      });
    });
  }

  /* ---------- skill map: a small force-directed graph ---------- */
  var svg = $("graph"), dataEl = $("graphData");
  if (svg && dataEl) {
    var NS = "http://www.w3.org/2000/svg", VW = 1000, VH = 640;
    var data = JSON.parse(dataEl.textContent);
    var byId = {}, neighbours = {};
    var nodes = data.nodes.map(function (n) {
      var o = { id: n.id, label: n.label, title: n.title || n.label, type: n.type, slug: n.slug, group: n.group, x: 0, y: 0, vx: 0, vy: 0, deg: 0 };
      byId[n.id] = o; neighbours[n.id] = {};
      return o;
    });
    var links = data.links.map(function (l) {
      byId[l.source].deg++; byId[l.target].deg++;
      neighbours[l.source][l.target] = true; neighbours[l.target][l.source] = true;
      return { a: byId[l.source], b: byId[l.target] };
    });

    // start: projects on an ellipse, skills near the projects that use them
    var seed = 11;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var projects = nodes.filter(function (n) { return n.type === "project"; });
    projects.forEach(function (n, k) {
      var a = k / projects.length * Math.PI * 2;
      n.x = VW / 2 + Math.cos(a) * 300; n.y = VH / 2 + Math.sin(a) * 200;
    });
    nodes.forEach(function (n) {
      n.r = n.type === "project" ? 9 + n.deg * 0.8 : 4.5 + n.deg * 1.5;
      if (n.type === "project") { return; }
      var sx = 0, sy = 0, c = 0;
      Object.keys(neighbours[n.id]).forEach(function (id) { sx += byId[id].x; sy += byId[id].y; c++; });
      n.x = (c ? sx / c : VW / 2) + (rnd() - 0.5) * 60;
      n.y = (c ? sy / c : VH / 2) + (rnd() - 0.5) * 60;
    });

    var dragged = null;
    // approximate label sizes so the layout keeps text from overlapping
    nodes.forEach(function (n) {
      n.lw = n.label.length * (n.type === "project" ? 7.6 : 6.7);
    });
    function box(n) {
      if (n.type === "project") {
        var hw = Math.max(n.r, n.lw / 2);
        return { l: n.x - hw - 4, r: n.x + hw + 4, t: n.y - n.r - 4, b: n.y + n.r + 22 };
      }
      var right = n.x < VW - 170;
      return right ? { l: n.x - n.r - 3, r: n.x + n.r + 8 + n.lw, t: n.y - 10, b: n.y + 10 }
                   : { l: n.x - n.r - 8 - n.lw, r: n.x + n.r + 3, t: n.y - 10, b: n.y + 10 };
    }
    function tick(alpha) {
      var i, j, a, b, dx, dy, d2, d, f;
      for (i = 0; i < nodes.length; i++) {
        for (j = i + 1; j < nodes.length; j++) {
          a = nodes[i]; b = nodes[j];
          dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy || 0.01; d = Math.sqrt(d2);
          f = 5200 / d2 * alpha;
          dx /= d; dy /= d;
          a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f;
          // push apart overlapping node-plus-label boxes along the smaller overlap
          var A = box(a), B = box(b);
          var ox = Math.min(A.r, B.r) - Math.max(A.l, B.l), oy = Math.min(A.b, B.b) - Math.max(A.t, B.t);
          if (ox > 0 && oy > 0) {
            if (ox < oy) { var sx = (a.x < b.x ? -1 : 1) * ox * 0.12; a.vx += sx; b.vx -= sx; }
            else { var sy = (a.y < b.y ? -1 : 1) * oy * 0.12; a.vy += sy; b.vy -= sy; }
          }
        }
      }
      links.forEach(function (l) {
        dx = l.b.x - l.a.x; dy = l.b.y - l.a.y; d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        f = (d - 120) * 0.04 * alpha;
        dx /= d; dy /= d;
        l.a.vx += dx * f; l.a.vy += dy * f; l.b.vx -= dx * f; l.b.vy -= dy * f;
      });
      nodes.forEach(function (n) {
        n.vx += (VW / 2 - n.x) * 0.002 * alpha;
        n.vy += (VH / 2 - n.y) * 0.004 * alpha;
        if (n === dragged) { n.vx = n.vy = 0; return; }
        n.vx *= 0.78; n.vy *= 0.78;
        n.x = Math.max(40, Math.min(VW - 40, n.x + n.vx));
        n.y = Math.max(26, Math.min(VH - 26, n.y + n.vy));
      });
    }
    for (var k = 0; k < 600; k++) { tick(Math.max(0.05, 1 - k / 560)); }

    // build SVG
    var gLinks = document.createElementNS(NS, "g"), gNodes = document.createElementNS(NS, "g");
    gLinks.setAttribute("class", "links"); gNodes.setAttribute("class", "nodes");
    svg.appendChild(gLinks); svg.appendChild(gNodes);
    links.forEach(function (l) {
      l.el = document.createElementNS(NS, "line");
      l.el.setAttribute("class", "link");
      gLinks.appendChild(l.el);
    });
    nodes.forEach(function (n) {
      var g = document.createElementNS(NS, "g");
      g.setAttribute("class", "node " + n.type);
      var c = document.createElementNS(NS, "circle");
      c.setAttribute("r", n.r);
      var t = document.createElementNS(NS, "text");
      t.textContent = n.label;
      g.appendChild(c); g.appendChild(t);
      gNodes.appendChild(g);
      n.el = g; n.text = t;
    });

    function render() {
      links.forEach(function (l) {
        l.el.setAttribute("x1", l.a.x.toFixed(1)); l.el.setAttribute("y1", l.a.y.toFixed(1));
        l.el.setAttribute("x2", l.b.x.toFixed(1)); l.el.setAttribute("y2", l.b.y.toFixed(1));
      });
      nodes.forEach(function (n) {
        n.el.setAttribute("transform", "translate(" + n.x.toFixed(1) + "," + n.y.toFixed(1) + ")");
        if (n.type === "project") {
          n.text.setAttribute("x", 0); n.text.setAttribute("y", n.r + 16); n.text.setAttribute("text-anchor", "middle");
        } else {
          var right = n.x < VW - 170;
          n.text.setAttribute("x", right ? n.r + 6 : -(n.r + 6)); n.text.setAttribute("y", 4);
          n.text.setAttribute("text-anchor", right ? "start" : "end");
        }
      });
    }
    render();

    var heat = 0, running = false;
    function animate() {
      if (heat < 0.01) { running = false; return; }
      tick(heat); heat *= 0.96; render();
      requestAnimationFrame(animate);
    }
    function reheat(h) { heat = Math.max(heat, h); if (!running) { running = true; requestAnimationFrame(animate); } }

    // pointer: hover to trace, click to pin, drag to move
    function toView(e) {
      var m = svg.getScreenCTM();
      if (!m) { return { x: 0, y: 0 }; }
      var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      p = p.matrixTransform(m.inverse());
      return { x: p.x, y: p.y };
    }
    var down = null;
    nodes.forEach(function (n) {
      n.el.addEventListener("pointerenter", function () { state.hover = n.id; emit(); });
      n.el.addEventListener("pointerleave", function () { if (state.hover === n.id && !dragged) { state.hover = null; emit(); } });
      n.el.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        n.el.setPointerCapture(e.pointerId);
        down = { n: n, x: e.clientX, y: e.clientY, moved: false };
      });
      n.el.addEventListener("pointermove", function (e) {
        if (!down || down.n !== n) { return; }
        if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) { down.moved = true; dragged = n; svg.classList.add("dragging"); }
        if (down.moved) {
          var p = toView(e);
          n.x = Math.max(30, Math.min(VW - 30, p.x)); n.y = Math.max(20, Math.min(VH - 20, p.y));
          reheat(0.25); render();
        }
      });
      n.el.addEventListener("pointerup", function () {
        if (!down || down.n !== n) { return; }
        if (!down.moved) {
          if (n.type === "project") { state.pinned = null; openSlat(n.slug, true); }
          else { pin(n.id); }
        }
        dragged = null; down = null; svg.classList.remove("dragging");
        reheat(0.15);
      });
    });
    svg.addEventListener("click", function (e) {
      if (!e.target.closest(".node") && state.pinned) { state.pinned = null; emit(); }
    });

    // side panel
    var ctxBox = $("panelContext");
    var skillNames = {};
    nodes.forEach(function (n) { if (n.type === "skill") { skillNames[n.id] = n.label; } });

    function button(cls, attr, val, text) {
      var b = document.createElement("button");
      b.type = "button"; b.className = cls; b.setAttribute(attr, val); b.textContent = text;
      return b;
    }

    function renderPanel() {
      var focusId = state.pinned || (state.open ? "p:" + state.open : null);
      ctxBox.innerHTML = "";
      if (!focusId || !byId[focusId]) { return; }
      var n = byId[focusId];
      var h = document.createElement("p"); h.className = "panel-k";
      h.textContent = n.type === "project" ? "Project" : "Skill";
      var t = document.createElement("h3"); t.className = "panel-title"; t.textContent = n.type === "project" ? n.title : n.label;
      ctxBox.appendChild(h); ctxBox.appendChild(t);
      var sub = document.createElement("p"); sub.className = "panel-g";
      var ids = Object.keys(neighbours[focusId]);
      var ul = document.createElement("ul"); ul.className = "panel-links";
      if (n.type === "project") {
        sub.textContent = "Skills used";
        ids.forEach(function (id) { var li = document.createElement("li"); li.appendChild(button("skill-link", "data-skill", id.slice(2), skillNames[id])); ul.appendChild(li); });
      } else {
        sub.textContent = ids.length === 1 ? "Used in 1 project" : "Used in " + ids.length + " projects";
        ids.forEach(function (id) { var li = document.createElement("li"); li.appendChild(button("project-link", "data-slug", byId[id].slug, byId[id].title)); ul.appendChild(li); });
      }
      ctxBox.appendChild(sub); ctxBox.appendChild(ul);
      if (state.pinned) {
        var clear = button("panel-clear", "data-clear", "1", "Clear selection");
        ctxBox.appendChild(clear);
      }
    }

    var panel = document.querySelector(".graph-panel");
    panel.addEventListener("click", function (e) {
      var s = e.target.closest("[data-skill]"), p = e.target.closest("[data-slug]"), c = e.target.closest("[data-clear]");
      if (s) { pin("s:" + s.getAttribute("data-skill")); }
      if (p) {
        state.pinned = null;
        openSlat(p.getAttribute("data-slug"), true);
        if (curtain) { curtain.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); }
      }
      if (c) { state.pinned = null; emit(); }
    });
    hoverFrom(panel, "[data-skill]");

    onChange(function () {
      var a = activeNode();
      svg.classList.toggle("has-active", !!a);
      nodes.forEach(function (n) {
        var on = n.id === a, near = a && neighbours[a] && neighbours[a][n.id];
        n.el.classList.toggle("on", !!on);
        n.el.classList.toggle("near", !!near);
        n.el.classList.toggle("pinned", n.id === state.pinned);
      });
      links.forEach(function (l) {
        l.el.classList.toggle("on", !!a && (l.a.id === a || l.b.id === a));
      });
      document.querySelectorAll(".skill-link").forEach(function (b) {
        var id = "s:" + b.getAttribute("data-skill");
        b.classList.toggle("on", id === state.pinned || id === a);
        b.setAttribute("aria-pressed", id === state.pinned ? "true" : "false");
      });
      renderPanel();
    });
  }

  emit();
})();
