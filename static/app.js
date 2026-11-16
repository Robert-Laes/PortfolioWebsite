(function () {
  "use strict";

  function $(id) { return document.getElementById(id); }
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- mobile nav ---------- */
  // named navLinks, not links: the skill map further down declares its own `links`, and `var` is
  // function-scoped, so a shared name once let other code overwrite the menu (clicks threw errors)
  var burger = $("burger"), navLinks = $("links");
  function closeMenu() {
    navLinks.classList.remove("open");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Open menu");
  }
  if (burger && navLinks) {
    burger.addEventListener("click", function () {
      var open = navLinks.classList.toggle("open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
  }

  /* ---------- highlight the section in view ----------
     A section is "current" once its top passes a reading line just under the bar.
     On wide screens the skill map sits beside the projects inside Work, so Skills lights up
     only when you choose it from the menu, and stays lit until you scroll out of Work.
     At the very bottom of the page the last link (Contact) lights up, since it can't reach the line. */
  var spy = [], chosen = null, settling = false, settleTimer = null;
  // after a menu click the page smooth-scrolls past other sections; hold the chosen link until it comes to rest
  function startSettling() {
    settling = true; clearTimeout(settleTimer);
    settleTimer = setTimeout(function () { settling = false; paintSpy(); }, 1200);
  }
  if (navLinks) {
    navLinks.querySelectorAll('a[href^="#"]').forEach(function (a) {
      var el = document.querySelector(a.getAttribute("href"));
      if (el) { spy.push({ link: a, el: el, id: el.id }); }
    });
  }
  function onScreen(el) {
    if (!el) { return false; }
    var r = el.getBoundingClientRect(), navH = document.querySelector(".nav").getBoundingClientRect().bottom;
    return r.bottom > navH && r.top < window.innerHeight;
  }
  function skillsBeside() { var m = $("skills"), w = $("work"); return m && w && window.innerWidth > 1100; }

  // Wide screens: projects and the skill map share one card, so Work and Skills land on the same spot,
  // with the whole card in view; Skills then makes the list glow briefly so the eye finds it.
  // Returns true when it handled the jump (phones keep the normal anchor scroll).
  function jumpToCard(id) {
    if ((id !== "work" && id !== "skills") || !skillsBeside()) { return false; }
    var card = $("curtain"), navH = document.querySelector(".nav").getBoundingClientRect().bottom;
    var room = window.innerHeight - navH, h = card.getBoundingClientRect().height;
    var gap = Math.max(4, Math.min(20, (room - h) / 2));       // centre the card in the space below the bar
    var y = card.getBoundingClientRect().top + window.scrollY - navH - gap;
    window.scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" });
    if (history.replaceState) { history.replaceState(null, "", "#" + id); }
    if (id === "skills") {
      var sk = $("skills");
      if (sk) { sk.classList.remove("flash"); void sk.offsetWidth; sk.classList.add("flash"); }
    }
    return true;
  }
  function currentSection() {
    var navH = document.querySelector(".nav").getBoundingClientRect().bottom;
    var line = navH + Math.min(160, window.innerHeight * 0.25);
    // At the very bottom, the last section can't reach the reading line, so credit it there, but only
    // once it has actually come into view. Contact sits inside About, so without this check, landing on
    // About (which bottoms the page out) would light up Contact instead.
    var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atBottom && spy.length) {
      var last = spy[spy.length - 1];
      if (last.el.getBoundingClientRect().top <= line) { return last.id; }
    }
    var cur = null;
    spy.forEach(function (t) {
      if (t.id === "skills" && skillsBeside()) { return; }      // skills share Work's row on wide screens
      if (t.el.getBoundingClientRect().top <= line) { cur = t.id; }
    });
    return cur;
  }
  function paintSpy() {
    var cur = currentSection();
    if (settling && chosen) { cur = chosen; }
    // Two links point inside a section they share: Skills at the list inside Work, Contact at the band
    // inside About. Neither can reach the reading line, so once chosen they stay lit while on screen.
    else if (chosen === "skills" && skillsBeside() && cur === "work") { cur = "skills"; }
    else if (chosen === "contact" && onScreen($("contact"))) { cur = "contact"; }
    else if (chosen && cur !== chosen) { chosen = null; }
    spy.forEach(function (t) {
      var on = t.id === cur;
      t.link.classList.toggle("active", on);
      if (on) { t.link.setAttribute("aria-current", "true"); } else { t.link.removeAttribute("aria-current"); }
    });
  }
  if (navLinks) {
    navLinks.addEventListener("click", function (e) {
      var a = e.target.closest("a"); if (!a) { return; }
      var h = a.getAttribute("href");
      if (h.charAt(0) === "#") { chosen = h.slice(1); startSettling(); if (jumpToCard(chosen)) { e.preventDefault(); } }
      closeMenu();
      requestAnimationFrame(paintSpy);
    });
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) { return; } ticking = true;
      requestAnimationFrame(function () { ticking = false; paintSpy(); });
      if (settling) { clearTimeout(settleTimer); settleTimer = setTimeout(function () { settling = false; paintSpy(); }, 160); }
    }, { passive: true });
    window.addEventListener("resize", paintSpy);
    paintSpy();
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
    // (switching to ARIEL used to collapse the readout here; it's compact now, so it stays as you left it)
    function onScroll() {
      var away = window.scrollY > window.innerHeight * 0.6;
      if (away && !pinnedOpen) { setCollapsed(true); }
      hud.classList.toggle("away", away && !pinnedOpen);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    setCollapsed(true);
    onScroll();
  }
  document.querySelectorAll('.page a[href^="#"], .hero a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      chosen = a.getAttribute("href").slice(1); startSettling();
      if (jumpToCard(chosen)) { e.preventDefault(); }
      requestAnimationFrame(paintSpy);
    });
  });
  // "Track Ex-Alta 3": back to the top, and the orbit view follows that spacecraft
  document.querySelectorAll("[data-track]").forEach(function (b) {
    b.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      window.dispatchEvent(new CustomEvent("orbittrack", { detail: b.getAttribute("data-track") }));
    });
  });
  document.querySelectorAll("[data-zoom]").forEach(function (b) {
    b.addEventListener("click", function () {
      window.dispatchEvent(new CustomEvent("orbitview", { detail: b.getAttribute("data-zoom") }));
    });
  });

  var openSlug = null;   // which project is open; the only state the strip needs

  /* ---------- full-screen photo viewer ---------- */
  var lb = $("lightbox"), lbState = null;
  function lbShow() {
    var sh = lbState.shots[lbState.i], img = lb.querySelector(".lb-img");
    img.src = sh.src; img.alt = sh.alt;
    lb.querySelector(".lb-text").textContent = sh.cap;
    lb.querySelector(".lb-count").textContent = lbState.shots.length > 1 ? (lbState.i + 1) + " / " + lbState.shots.length : "";
    lb.querySelector(".lb-prev").hidden = lb.querySelector(".lb-next").hidden = lbState.shots.length < 2;
  }
  function lbStep(d) {
    if (!lbState || lbState.shots.length < 2) { return; }
    lbState.i = (lbState.i + d + lbState.shots.length) % lbState.shots.length;
    lbShow(); lbState.sync(lbState.i);     // keep the project's own gallery on the same photo
  }
  function openLightbox(shots, i, sync, opener) {
    if (!lb) { return; }
    lbState = { shots: shots, i: i, sync: sync, opener: opener };
    lbShow(); lb.hidden = false;
    document.documentElement.style.overflow = "hidden";   // no page scrolling behind the viewer
    lb.querySelector(".lb-close").focus();
  }
  function closeLightbox() {
    if (!lb || lb.hidden) { return; }
    lb.hidden = true; document.documentElement.style.overflow = "";
    if (lbState && lbState.opener) { lbState.opener.focus(); }
    lbState = null;
  }
  if (lb) {
    lb.querySelector(".lb-close").addEventListener("click", closeLightbox);
    lb.querySelector(".lb-prev").addEventListener("click", function () { lbStep(-1); });
    lb.querySelector(".lb-next").addEventListener("click", function () { lbStep(1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) { closeLightbox(); } });   // click the dark backdrop
    document.addEventListener("keydown", function (e) {
      if (lb.hidden) { return; }
      if (e.key === "Escape") { closeLightbox(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); lbStep(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); lbStep(-1); }
      else if (e.key === "Tab") {                       // keep keyboard focus inside the viewer
        var f = Array.prototype.filter.call(lb.querySelectorAll("button"), function (b) { return !b.hidden; });
        var k = f.indexOf(document.activeElement);
        e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    });
    var lbX = null;
    lb.addEventListener("touchstart", function (e) { lbX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener("touchend", function (e) {
      if (lbX === null) { return; } var dx = e.changedTouches[0].clientX - lbX; lbX = null;
      if (Math.abs(dx) > 50) { lbStep(dx < 0 ? 1 : -1); }
    });
  }

  /* ---------- image slider inside each project ---------- */
  function makeGallery(root) {
    var slides = Array.prototype.slice.call(root.querySelectorAll(".slide"));
    var dotsBox = root.querySelector(".dots");
    var prev = root.querySelector(".prev"), next = root.querySelector(".next"), count = root.querySelector(".g-count");
    var i = 0, dots = [];
    if (slides.length < 2) { prev.hidden = true; next.hidden = true; dotsBox.hidden = true; }
    var shots = slides.map(function (s) {
      var img = s.querySelector("img"), cap = s.querySelector("figcaption");
      return img ? { src: img.currentSrc || img.src, alt: img.alt, cap: cap ? cap.textContent : "" } : null;
    });
    slides.forEach(function (s, k) {
      var z = s.querySelector(".zoom");
      if (z) { z.addEventListener("click", function () { openLightbox(shots.filter(Boolean), k, go, z); }); }
    });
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
      if (count) { count.textContent = slides.length > 1 ? (i + 1) + " / " + slides.length : ""; }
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

  /* ---------- projects: a strip of tabs over one wide panel ---------- */
  var curtain = $("curtain");
  var tabs = curtain ? Array.prototype.slice.call(curtain.querySelectorAll(".tab")) : [];
  var tabBox = curtain ? curtain.querySelector(".tabs") : null;
  var slugs = tabs.map(function (t) { return t.getAttribute("data-slug"); });
  var galleries = {};

  function panelFor(slug) { return document.getElementById("p-" + slug); }

  // fade the bottom of a project's text only while more of it is hidden below
  // "more below" fade. Reading scrollHeight forces a layout, so measure once per panel (on open, resize
  // and after fonts load) and compare only scrollTop while scrolling.
  function measureMore(info) { info._max = info.scrollHeight - info.clientHeight; }
  function markMore(info) {
    if (info._max === undefined) { measureMore(info); }
    var host = info.closest(".panel-inner") || info;     // the fade lives on the panel, not the scrolling box
    host.classList.toggle("more", info._max - info.scrollTop > 8);
  }
  function markOpen() {
    var info = curtain && curtain.querySelector(".panel.open .info"); if (info) { measureMore(info); markMore(info); }
  }

  // keep the chosen tab in view without scrolling the whole page
  function centerTab(tab, smooth) {
    if (!tabBox) { return; }
    var left = tab.offsetLeft - (tabBox.clientWidth - tab.offsetWidth) / 2;
    tabBox.scrollTo({ left: Math.max(0, left), behavior: smooth && !reduceMotion ? "smooth" : "auto" });
  }

  function openSlat(slug, animate) {
    var from = slugs.indexOf(openSlug), to = slugs.indexOf(slug);
    if (to < 0) { return; }
    tabs.forEach(function (t, k) {
      var on = k === to;
      t.classList.toggle("open", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.setAttribute("tabindex", on ? "0" : "-1");
    });
    slugs.forEach(function (sl, k) {
      var panel = panelFor(sl), on = k === to;
      panel.classList.toggle("open", on);
      panel.hidden = !on;
      if (!on) { return; }
      var gal = panel.querySelector(".gallery");
      if (gal && !galleries[sl]) { galleries[sl] = makeGallery(gal); }
      if (animate && !reduceMotion) {
        // a short slide from the side you moved toward
        panel.style.setProperty("--from", (from > -1 && to < from ? -1 : 1) * 14 + "px");
        panel.classList.remove("reveal");
        void panel.offsetWidth; // restart the animation
        panel.classList.add("reveal");
      }
      var info = panel.querySelector(".info"); if (info) { info.scrollTop = 0; measureMore(info); markMore(info); }
    });
    centerTab(tabs[to], animate);
    openSlug = slug;
  }

  function step(d, focusTab) {
    var k = (slugs.indexOf(openSlug) + d + slugs.length) % slugs.length;
    openSlat(slugs[k], true);
    if (focusTab) { tabs[k].focus(); }
  }

  if (curtain && tabs.length) {
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        var slug = t.getAttribute("data-slug");
        if (openSlug !== slug) { openSlat(slug, true); }
      });
    });
    // tab list keys: arrows move and open, Home and End jump to the ends
    tabBox.addEventListener("keydown", function (e) {
      if (!e.target.classList.contains("tab")) { return; }
      var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (keys[e.key]) { e.preventDefault(); step(keys[e.key], true); }
      else if (e.key === "Home") { e.preventDefault(); openSlat(slugs[0], true); tabs[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); openSlat(slugs[slugs.length - 1], true); tabs[tabs.length - 1].focus(); }
    });
    curtain.querySelector(".strip-btn.prev").addEventListener("click", function () { step(-1); });
    curtain.querySelector(".strip-btn.next").addEventListener("click", function () { step(1); });

    // arrow keys inside an open project page through its pictures
    document.addEventListener("keydown", function (e) {
      var open = curtain.querySelector(".panel.open");
      if (!open || !open.contains(document.activeElement) || (lb && !lb.hidden)) { return; }
      var g = galleries[open.getAttribute("data-slug")];
      if (!g) { return; }
      if (e.key === "ArrowRight") { g.step(1); }
      if (e.key === "ArrowLeft") { g.step(-1); }
    });
    curtain.querySelectorAll(".info").forEach(function (info) {
      var queued = false;
      info.addEventListener("scroll", function () {
        if (queued) { return; }
        queued = true;
        requestAnimationFrame(function () { queued = false; markMore(info); });
      }, { passive: true });
    });
    window.addEventListener("resize", markOpen);

    var hash = location.hash.replace("#", "").replace(/^p-/, "");
    var start = slugs.indexOf(hash) > -1 ? hash : slugs[0];
    openSlat(start, false);
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(markOpen); }
    if (start !== slugs[0]) { setTimeout(function () { curtain.scrollIntoView({ block: "center" }); }, 50); }
  }

})();
