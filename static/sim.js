/*
 * Orbit simulation behind the page.
 *
 * Two spacecraft I've worked on. Near view: true-scale Earth with AlbertaSat's
 * Ex-Alta 3 on its planned sun-synchronous orbit, propagated with Kepler's
 * equation plus J2 secular drift. Far view: the Moon's orbit, Sun-Earth L2 and
 * an illustrative halo orbit for ESA's ARIEL.
 * The Sun (Astronomical Almanac low-precision formula) is drawn where it really
 * is and lights everything. Earth turns with Greenwich mean sidereal time.
 */
(function () {
  "use strict";

  var canvas = document.getElementById("sky");
  if (!canvas || !canvas.getContext) { return; }
  var ctx = canvas.getContext("2d");

  /* ---------- constants ---------- */
  var MU = 398600.4418;            // km^3/s^2, Earth
  var RE = 6378.137;               // km
  var J2 = 1.08262668e-3;
  var WE = 7.2921150e-5;           // rad/s
  var SIDEREAL_DAY = 86164.0905;   // s
  var TROPICAL_YEAR = 365.2422 * 86400;
  var AU = 149597870.7;            // km
  var MOON_R = 1737.4;             // km
  var SUN_ANG_R = 0.2666 * Math.PI / 180;
  var SOLAR_CONSTANT = 1361;       // W/m^2 at 1 AU (total solar irradiance, Kopp & Lean 2011)
  function solarFlux(km) { return SOLAR_CONSTANT * (AU / km) * (AU / km); }   // inverse square with distance
  var MASS_RATIO = 3.0404e-6;      // (Earth + Moon) / (Sun + Earth + Moon)
  // ARIEL's halo, illustrative but built to linearised Sun-Earth L2 theory (Richardson 1980): in-plane
  // amplitude ratio ay/ax = k = 3.187, period 2π/λ = 177.6 days (λ = 2.057 per year/2π). ay is sized so
  // the Sun-spacecraft-Earth angle peaks near 30°; ESA hasn't published the flight orbit's amplitudes.
  var HALO = { ax: 270000, ay: 860000, az: 500000, period: 177.6 * 86400 };
  var NEAR_KM = 13500, FAR_KM = 1680000; // near view frames a low orbit; far view reaches past L2
  var DEG = Math.PI / 180, TAU = Math.PI * 2;

  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EDMONTON = { lat: 53.5461 * DEG, lon: -113.4938 * DEG };

  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }
  function v3(p) { return [p.x, p.y, p.z]; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(t) { return t * t * (3 - 2 * t); }
  function wrapPi(a) { while (a > Math.PI) { a -= TAU; } while (a < -Math.PI) { a += TAU; } return a; }

  /* ---------- time, Sun, Moon, Earth orientation ---------- */
  function julian(ms) { return ms / 86400000 + 2440587.5; }

  function gmst(jd) {
    var g = (280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360;
    return (g < 0 ? g + 360 : g) * DEG;
  }

  function sunAt(jd) {
    var n = jd - 2451545.0;
    var L = (280.460 + 0.9856474 * n) * DEG;
    var g = (357.528 + 0.9856003 * n) * DEG;
    var lam = L + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
    var eps = (23.439 - 0.0000004 * n) * DEG;
    return {
      dir: [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)],
      km: (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * AU,
      eps: eps
    };
  }

  function moonAt(jd) {
    var d = jd - 2451545.0;
    var L = (218.316 + 13.176396 * d) * DEG, M = (134.963 + 13.064993 * d) * DEG, F = (93.272 + 13.229350 * d) * DEG;
    var lam = L + 6.289 * DEG * Math.sin(M), bet = 5.128 * DEG * Math.sin(F);
    var dist = 385001 - 20905 * Math.cos(M);
    var eps = (23.439 - 0.0000004 * d) * DEG;
    var x = Math.cos(bet) * Math.cos(lam), y = Math.cos(bet) * Math.sin(lam), z = Math.sin(bet);
    return { x: dist * x, y: dist * (y * Math.cos(eps) - z * Math.sin(eps)), z: dist * (y * Math.sin(eps) + z * Math.cos(eps)) };
  }

  // Collinear point L2: solve gamma^5 + (3-r)g^4 + (3-2r)g^3 - r g^2 - 2r g - r = 0 by Newton's method.
  function l2Gamma(r) {
    var g = Math.cbrt(r / 3);
    for (var k = 0; k < 30; k++) {
      var f = Math.pow(g, 5) + (3 - r) * Math.pow(g, 4) + (3 - 2 * r) * Math.pow(g, 3) - r * g * g - 2 * r * g - r;
      var df = 5 * Math.pow(g, 4) + 4 * (3 - r) * Math.pow(g, 3) + 3 * (3 - 2 * r) * g * g - 2 * r * g - 2 * r;
      var step = f / df;
      g -= step;
      if (Math.abs(step) < 1e-16) { break; }
    }
    return g;
  }
  var GAMMA = l2Gamma(MASS_RATIO);

  function l2Frame(S) {
    var x = [-S.dir[0], -S.dir[1], -S.dir[2]];             // away from the Sun
    var ecl = [0, -Math.sin(S.eps), Math.cos(S.eps)];       // ecliptic north
    var y = norm(cross(ecl, x));                            // in the ecliptic
    var z = cross(x, y);
    var d = GAMMA * S.km;
    return { x: x, y: y, z: z, dist: d, L2: { x: x[0] * d, y: x[1] * d, z: x[2] * d } };
  }

  function haloPoint(F, phi) {
    var c = Math.cos(phi), s = Math.sin(phi);
    // x = -Ax cos, y = +k Ax sin: clockwise seen from ecliptic north, as a real L2 halo moves
    var o = [-HALO.ax * c, HALO.ay * s, HALO.az * c];
    return {
      x: F.L2.x + o[0] * F.x[0] + o[1] * F.y[0] + o[2] * F.z[0],
      y: F.L2.y + o[0] * F.x[1] + o[1] * F.y[1] + o[2] * F.z[1],
      z: F.L2.z + o[0] * F.x[2] + o[1] * F.y[2] + o[2] * F.z[2]
    };
  }
  function arielPhase(t) { return TAU * t / HALO.period + 1.1; }

  /* ---------- Earth orbits ---------- */
  function orbit(o) {
    o.n = Math.sqrt(MU / (o.a * o.a * o.a));
    o.T = TAU / o.n;
    var p = o.a * (1 - o.e * o.e);
    var k = o.n * J2 * (RE / p) * (RE / p);
    var ci = Math.cos(o.i);
    o.dRaan = -1.5 * k * ci;
    o.dArgp = 0.75 * k * (5 * ci * ci - 1);
    o.perigee = o.a * (1 - o.e) - RE;
    o.apogee = o.a * (1 + o.e) - RE;
    return o;
  }

  var startMs = Date.now();
  var jd0 = julian(startMs);
  var sun0 = sunAt(jd0);
  var sunRA0 = Math.atan2(sun0.dir[1], sun0.dir[0]);
  // the MEAN Sun's right ascension (no equation of time): sun-synchronous orbits keep pace with this,
  // so a node "at 12:00 local time" is measured against it, not the true Sun
  var meanSunRA0 = (280.460 + 0.9856474 * (jd0 - 2451545.0)) * DEG;

  // Sun-synchronous tilt: the inclination where J2 turns the node once per tropical year
  function ssoInclination(a, e) {
    var n = Math.sqrt(MU / Math.pow(a, 3)), p = a * (1 - e * e);
    return Math.acos(-(TAU / TROPICAL_YEAR) / (1.5 * n * J2 * Math.pow(RE / p, 2)));
  }
  // 515 km: the lower drop-off shell on recent Falcon 9 Transporter rideshares
  var aEX3 = RE + 515, eEX3 = 0.001, iEX3 = ssoInclination(aEX3, eEX3);
  var exalta3 = orbit({
    id: "ex3", name: "Ex-Alta 3", label: "Ex-Alta 3, planned for 2027", labelRank: 1, kind: "orbit",
    url: "https://albertasat.ca/ex-alta-3/", urlText: "Ex-Alta 3 at AlbertaSat",
    desc: "AlbertaSat's student-built 3U CubeSat, planned to launch in 2027 on a Falcon 9 rideshare into a sun-synchronous orbit. I lead its thermal team.",
    a: aEX3, e: eEX3, i: iEX3, raan: meanSunRA0 + (12 - 12) * 15 * DEG, argp: 90 * DEG, m0: 4.2  // noon-midnight plane: ascending node at 12:00 local time
  });
  var sats = [exalta3];   // Earth orbits drawn in the near view
  var ariel = {
    id: "ariel", name: "ARIEL", labelRank: 2, kind: "l2",
    url: "https://www.esa.int/Science_Exploration/Space_Science/Ariel", urlText: "ARIEL at ESA",
    desc: "ESA's telescope to study the atmospheres of about a thousand exoplanets, which I built test hardware for. Its halo orbit around L2 is drawn here as an illustration.",
  };
  var tracked = sats.concat([ariel]);

  function solveKepler(M, e) {
    M = ((M % TAU) + TAU) % TAU;
    var E = e < 0.8 ? M : Math.PI;
    for (var k = 0; k < 15; k++) {
      var dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-12) { break; }
    }
    return E;
  }

  function positionFromE(s, E, raan, argp) {
    var cE = Math.cos(E), sE = Math.sin(E);
    var r = s.a * (1 - s.e * cE);
    var nu = Math.atan2(Math.sqrt(1 - s.e * s.e) * sE, cE - s.e);
    var u = argp + nu;
    var cO = Math.cos(raan), sO = Math.sin(raan), ci = Math.cos(s.i), si = Math.sin(s.i);
    var cu = Math.cos(u), su = Math.sin(u);
    return { x: r * (cO * cu - sO * su * ci), y: r * (sO * cu + cO * su * ci), z: r * su * si, r: r, nu: nu };
  }

  function elementsAt(s, t) { return { raan: s.raan + s.dRaan * t, argp: s.argp + s.dArgp * t, M: s.m0 + s.n * t }; }
  function stateAt(s, t) { var el = elementsAt(s, t); return positionFromE(s, solveKepler(el.M, s.e), el.raan, el.argp); }

  function inShadow(p, sun) {
    var d = p.x * sun[0] + p.y * sun[1] + p.z * sun[2];
    if (d >= 0) { return false; }
    var qx = p.x - d * sun[0], qy = p.y - d * sun[1], qz = p.z - d * sun[2];
    return qx * qx + qy * qy + qz * qz < RE * RE;
  }

  function eclipseFraction(s, el, sun) {
    var N = 240, dark = 0;
    for (var k = 0; k < N; k++) {
      if (inShadow(positionFromE(s, solveKepler(k / N * TAU, s.e), el.raan, el.argp), sun)) { dark++; }
    }
    return dark / N;
  }


  /* ---------- view ---------- */
  var W = 0, H = 0, dpr = 1;
  var cx = 0, cy = 0, scale = 1, dim = 1, sceneR = 1;
  var focus = [0, 0, 0];
  var zoom = 0, zoomTarget = 0, zoomFrom = 0, zoomT0 = -1e9, ZOOM_MS = 1150;
  var view = "near";   // "near" (Earth and Ex-Alta 3) or "far" (out to L2)
  var lastSun = null;   // where the Sun was drawn last frame (null when off-screen); read by the debug handle
  var camAz = sunRA0 + 0.3 - Math.PI, camEl = 0.42;
  var settled = false;   // false until the first frame has placed the camera at its resting angle
  // how far the viewer has turned the scene from its resting angle, in radians
  var dragAz = 0, dragEl = 0;
  // Reset view: while true, dragAz/dragEl decay back to zero (the angle the page opens at)
  var resetting = false, RESET_TAU = 0.16;
  var R = [1, 0, 0], U = [0, 0, 1], D = [0, -1, 0];

  function setCamera(az, el) {
    var ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    D = [ce * ca, ce * sa, se];
    R = [-sa, ca, 0];
    U = [-se * ca, -se * sa, ce];
  }

  function project(p) {
    var X = p.x - focus[0], Y = p.y - focus[1], Z = p.z - focus[2];
    return {
      x: cx + scale * (X * R[0] + Y * R[1] + Z * R[2]),
      y: cy - scale * (X * U[0] + Y * U[1] + Z * U[2]),
      depth: p.x * D[0] + p.y * D[1] + p.z * D[2]
    };
  }

  // How far the hero section has scrolled away: 0 at the top of the page, 1 once its bottom edge leaves the screen
  var heroSection = document.querySelector(".hero");
  function heroProgress() {
    var y = window.scrollY;
    var bottom = heroSection ? heroSection.getBoundingClientRect().bottom + y : H;
    return Math.min(1, Math.max(0, y / Math.max(1, bottom)));
  }

  var heroSpace = document.querySelector(".hero-space");
  function layout(ze, F) {
    var desk = W > 900;
    if (!desk && heroSpace) {
      // stacked layout: the globe lives in the block below the name and follows it as the page scrolls,
      // fading out as that block slides up under the menu bar
      var r = heroSpace.getBoundingClientRect(), navB = 64;
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      sceneR = Math.min(0.72 * r.width, 0.56 * r.height);
      var gone = Math.min(1, Math.max(0, (navB - r.top) / (r.height * 0.8)));
      dim = 1 - smoothstep(gone);
      var kmS = Math.exp(lerp(Math.log(NEAR_KM), Math.log(FAR_KM), ze));
      scale = sceneR / kmS;
      focus = [F.L2.x * 0.52 * ze, F.L2.y * 0.52 * ze, F.L2.z * 0.52 * ze];
      return;
    }
    var p = heroProgress();
    var heroX = 0.7 * W, heroY = 0.5 * H, heroR = Math.min(0.31 * W, 0.47 * H);
    // scrolling down fades the scene out in place
    cx = heroX;
    cy = heroY;
    sceneR = heroR;
    var km = Math.exp(lerp(Math.log(NEAR_KM), Math.log(FAR_KM), ze));
    scale = sceneR / km;
    focus = [F.L2.x * 0.52 * ze, F.L2.y * 0.52 * ze, F.L2.z * 0.52 * ze];   // a little past halfway to L2, so the halo stays clear of the hero text
    dim = 1 - smoothstep(Math.min(1, p / 0.75));   // gone before the hero has fully left
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = document.documentElement.clientWidth; H = document.documentElement.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  function checkSize() {
    if (document.documentElement.clientWidth !== W || document.documentElement.clientHeight !== H) { resize(); }
  }
  window.addEventListener("resize", resize);
  resize();

  /* ---------- stars and Sun, both at infinity ---------- */
  // A star chart, not a starfield: few points, drawn as small crosses in ink.
  var stars = [];
  (function () {
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var k = 0; k < 260; k++) {
      var z = 2 * rnd() - 1, phi = TAU * rnd(), rr = Math.sqrt(1 - z * z);
      stars.push({ v: [rr * Math.cos(phi), rr * Math.sin(phi), z], b: Math.pow(rnd(), 2.4) });
    }
  })();

  function skyProject(v) {
    var fwd = -dot(v, D);
    if (fwd < 0.06) { return null; }
    var f = 0.8 * Math.max(W, H);
    return { x: cx + f * dot(v, R) / fwd, y: cy - f * dot(v, U) / fwd, fwd: fwd, f: f };
  }

  function drawStars() {
    ctx.strokeStyle = "rgba(29,32,36,0.34)";
    for (var k = 0; k < stars.length; k++) {
      var st = stars[k], p = skyProject(st.v);
      if (!p || p.x < -4 || p.y < -4 || p.x > W + 4 || p.y > H + 4) { continue; }
      var r = 1.4 + st.b * 2.6;
      ctx.lineWidth = st.b > 0.6 ? 1.2 : 0.9;
      ctx.beginPath();
      ctx.moveTo(p.x - r, p.y); ctx.lineTo(p.x + r, p.y);
      ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x, p.y + r);
      ctx.stroke();
    }
  }

  function drawSun(sunDir) {
    var p = skyProject(sunDir);
    if (!p || p.x < -200 || p.x > W + 200 || p.y < -200 || p.y > H + 200) { return null; }
    var r = Math.max(9, p.f * Math.tan(SUN_ANG_R) / p.fwd);
    ctx.save();
    ctx.strokeStyle = HOT; ctx.fillStyle = "rgba(154,59,36,0.08)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.2;                       // rays, as on a drawn sun symbol
    for (var k = 0; k < 12; k++) {
      var a = k / 12 * TAU;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * r * 1.45, p.y + Math.sin(a) * r * 1.45);
      ctx.lineTo(p.x + Math.cos(a) * r * 2.1, p.y + Math.sin(a) * r * 2.1);
      ctx.stroke();
    }
    ctx.restore();
    return { x: p.x, y: p.y, r: r * 2.1 };
  }

  /* ---------- Earth ---------- */
  // Earth drawn rather than shaded: a graticule, a hard terminator, and the night side hatched,
  // the way an orbital-mechanics figure does it. No per-pixel pass, so this is cheaper than shading.
  function normalAt(x, y, z) {
    return [x * R[0] + y * U[0] + z * D[0], x * R[1] + y * U[1] + z * D[1], x * R[2] + y * U[2] + z * D[2]];
  }
  function litAt(x, y, sun) {                 // x, y in disc units; true when that point faces the Sun
    var rr = x * x + y * y;
    if (rr > 1) { return null; }
    var n = normalAt(x, y, Math.sqrt(1 - rr));
    return n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2] >= 0;
  }
  function surfacePoint(lat, lon) {
    return { x: RE * Math.cos(lat) * Math.cos(lon), y: RE * Math.cos(lat) * Math.sin(lon), z: RE * Math.sin(lat) };
  }
  function strokeArc(points) {
    var started = false;
    ctx.beginPath();
    for (var k = 0; k < points.length; k++) {
      var q = project(points[k]);
      if (q.depth > 0) { started ? ctx.lineTo(q.x, q.y) : (ctx.moveTo(q.x, q.y), started = true); }
      else { started = false; }
    }
    ctx.stroke();
  }
  function renderGlobe(ex, ey, rpx, sun, theta) {
    var a = ctx.globalAlpha;
    // fill the disc with paper first: Earth is opaque, so stars and the Sun behind it are hidden
    ctx.fillStyle = PAPER;
    ctx.beginPath(); ctx.arc(ex, ey, rpx, 0, TAU); ctx.fill();
    // night side: drafting hatch, clipped to the disc
    ctx.save();
    ctx.beginPath(); ctx.arc(ex, ey, rpx, 0, TAU); ctx.clip();
    ctx.globalAlpha = a * 0.34; ctx.strokeStyle = COLD; ctx.lineWidth = 1;
    var step = Math.max(6, rpx * 0.055), ca = Math.cos(-0.6), sa = Math.sin(-0.6);
    for (var k = -Math.ceil(rpx * 2 / step); k <= Math.ceil(rpx * 2 / step); k++) {
      var off = k * step, on = false;
      ctx.beginPath();
      for (var t2 = -rpx * 1.45; t2 <= rpx * 1.45; t2 += 3) {
        var px = ex + ca * t2 - sa * off, py = ey + sa * t2 + ca * off;
        var lit = litAt((px - ex) / rpx, -(py - ey) / rpx, sun);
        if (lit === false) { on ? ctx.lineTo(px, py) : (ctx.moveTo(px, py), on = true); }
        else { on = false; }
      }
      ctx.stroke();
    }
    ctx.restore();
    // graticule every 30 degrees, equator heavier
    ctx.globalAlpha = a * 0.55; ctx.strokeStyle = INK; ctx.lineWidth = 0.9;
    var lat, lon, pts;
    for (lat = -60; lat <= 60; lat += 30) {
      pts = []; for (lon = 0; lon <= 360; lon += 4) { pts.push(surfacePoint(lat * DEG, lon * DEG + theta)); }
      strokeArc(pts);
    }
    for (lon = 0; lon < 360; lon += 30) {
      pts = []; for (lat = -90; lat <= 90; lat += 4) { pts.push(surfacePoint(lat * DEG, lon * DEG + theta)); }
      strokeArc(pts);
    }
    ctx.globalAlpha = a * 0.8; ctx.lineWidth = 1.3;
    pts = []; for (lon = 0; lon <= 360; lon += 4) { pts.push(surfacePoint(0, lon * DEG + theta)); }
    strokeArc(pts);
    // terminator: the great circle perpendicular to the Sun
    var up = Math.abs(sun[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    var e1 = norm(cross(sun, up)), e2 = cross(sun, e1);
    ctx.globalAlpha = a; ctx.lineWidth = 1.5;
    pts = [];
    for (var ang = 0; ang <= 360; ang += 3) {
      var cA = Math.cos(ang * DEG), sA = Math.sin(ang * DEG);
      pts.push({ x: RE * (e1[0] * cA + e2[0] * sA), y: RE * (e1[1] * cA + e2[1] * sA), z: RE * (e1[2] * cA + e2[2] * sA) });
    }
    strokeArc(pts);
    // the limb last, heaviest
    ctx.lineWidth = 2; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(ex, ey, rpx, 0, TAU); ctx.stroke();
    ctx.globalAlpha = a;
  }

  /* ---------- drawing helpers ---------- */
  var HOT = "#9a3b24", COLD = "#1472ad", INK = "#1d2024", PAPER = "#f7f4ee";   // rust = sunlit, blue = in shadow
  var FONT = '500 11px "IBM Plex Mono", ui-monospace, monospace';

  function buildOrbitPaths(s, el, sun) {
    var paths = { backSun: new Path2D(), backShade: new Path2D(), frontSun: new Path2D(), frontShade: new Path2D() };
    var N = 260, prev = null, prevKey = null;
    for (var k = 0; k <= N; k++) {
      var p3 = positionFromE(s, k / N * TAU, el.raan, el.argp), p = project(p3);
      p.shade = inShadow(p3, sun);
      if (prev) {
        var key = (prev.depth < 0 ? "back" : "front") + (prev.shade ? "Shade" : "Sun");
        if (key !== prevKey) { paths[key].moveTo(prev.x, prev.y); }
        paths[key].lineTo(p.x, p.y);
        prevKey = key;
      }
      prev = p;
    }
    return paths;
  }

  function strokeOrbit(paths, front, isSel, isHov, alpha) {
    ctx.lineWidth = isSel ? 1.7 : isHov ? 1.4 : 1.2;
    ctx.globalAlpha = alpha * (isSel ? 0.95 : isHov ? 0.9 : 0.8);
    // solid all the way round: the half behind Earth is simply hidden by the globe's disc
    ctx.strokeStyle = HOT; ctx.stroke(front ? paths.frontSun : paths.backSun);
    ctx.strokeStyle = COLD; ctx.stroke(front ? paths.frontShade : paths.backShade);
  }

  function marker(x, y, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color; ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
    ctx.strokeStyle = "rgba(247,244,238,0.85)"; ctx.lineWidth = 1; ctx.strokeRect(x - 3, y - 3, 6, 6);
  }

  // dash-dot, the drawing convention for an axis or a path
  function centreLine(pts, alpha, col) {
    ctx.globalAlpha = alpha; ctx.strokeStyle = col || INK; ctx.lineWidth = 1;
    ctx.setLineDash([9, 4, 2, 4]);
    ctx.beginPath();
    for (var k = 0; k < pts.length; k++) { k ? ctx.lineTo(pts[k].x, pts[k].y) : ctx.moveTo(pts[k].x, pts[k].y); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  function brackets(x, y, alpha) {
    ctx.globalAlpha = alpha; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
    var b = 9, c = 4;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) {
      ctx.beginPath();
      ctx.moveTo(x + q[0] * b, y + q[1] * (b - c)); ctx.lineTo(x + q[0] * b, y + q[1] * b); ctx.lineTo(x + q[0] * (b - c), y + q[1] * b);
      ctx.stroke();
    });
  }

  /* ---------- interaction ---------- */
  var BLOCKING = "a, button, input, textarea, select, dialog, .hud, .nav, .page, .hero-text";
  var pointer = { x: -1, y: -1, free: false };
  var hovered = null, selected = exalta3, lastNear = exalta3;
  var warp = reduceMotion ? 1 : 600, live = reduceMotion;   // reduced motion starts at real time
  var targets = [];

  // Click and drag turns the view. A press only becomes a drag once it has moved past SLOP, so a
  // plain click still selects a spacecraft; past that the click afterwards is swallowed.
  var SLOP = 5;
  var drag = null, dragging = false, swallowClick = false;
  // vAz/vEl: how fast the last few pointer events were turning the view, in radians per SECOND
  // (per event would depend on how often the browser reports the pointer). On release it becomes
  // glideAz/glideEl, a short follow-through so the scene eases to a stop instead of stopping dead.
  var vAz = 0, vEl = 0, glideAz = 0, glideEl = 0, lastMoveT = 0;
  var GLIDE_TAU = 0.06, GLIDE_MAX = 2.2;   // seconds to decay by 1/e, and a ceiling on a hard flick

  function setCursor() {
    var c = dragging ? "grabbing" : hovered ? "pointer" : pointer.free ? "grab" : "";
    if (document.documentElement.style.cursor !== c) { document.documentElement.style.cursor = c; }
  }

  window.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || (e.target.closest && e.target.closest(BLOCKING))) { return; }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === "touch" };
    if (e.pointerType !== "touch" && e.cancelable) { e.preventDefault(); }   // no text selection from here
  });

  window.addEventListener("pointermove", function (e) {
    pointer.x = e.clientX; pointer.y = e.clientY;
    pointer.free = !(e.target.closest && e.target.closest(BLOCKING));
    if (drag && e.pointerId === drag.id) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!dragging) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) { setCursor(); return; }
        // on a touch screen a mostly-vertical swipe is the reader scrolling the page, not turning
        // the view, so let it through and give up on this gesture
        if (drag.touch && Math.abs(dy) > Math.abs(dx)) { drag = null; setCursor(); return; }
        dragging = true;
        document.documentElement.classList.add("dragging");
        if (window.getSelection) { var sel = window.getSelection(); if (sel.removeAllRanges) { sel.removeAllRanges(); } }
      }
      if (e.cancelable) { e.preventDefault(); }
      // the same gain both ways (3.0 rad per screen width), and no limit on either: the scene can be
      // turned all the way round and over the poles. Upside down, left and right swap places on screen,
      // so the horizontal step flips to keep the scene following the pointer.
      var flip = Math.cos(camEl) < 0 ? -1 : 1;
      var stepAz = -dx / W * 3.0 * flip;                            // drag right, the scene turns right
      var stepEl = -dy / W * 3.0;                                   // drag down, the view drops
      resetting = false;
      dragAz += stepAz;
      dragEl = wrapPi(dragEl + stepEl);
      var tNow = e.timeStamp || performance.now();
      var gap = Math.min(0.25, Math.max(0.008, (tNow - (lastMoveT || tNow)) / 1000));
      lastMoveT = tNow;
      vAz = vAz * 0.7 + (stepAz / gap) * 0.3;                       // running average, radians per second
      vEl = vEl * 0.7 + (stepEl / gap) * 0.3;
      glideAz = glideEl = 0;
      drag.x = e.clientX; drag.y = e.clientY;
    }
    setCursor();
  });

  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) { return; }
    swallowClick = dragging;
    if (dragging) {
      glideAz = Math.max(-GLIDE_MAX, Math.min(GLIDE_MAX, vAz));
      glideEl = Math.max(-GLIDE_MAX, Math.min(GLIDE_MAX, vEl));
    }
    vAz = vEl = 0; lastMoveT = 0;
    drag = null; dragging = false;
    document.documentElement.classList.remove("dragging");
    setCursor();
  }
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  window.addEventListener("click", function (e) {
    if (swallowClick) { swallowClick = false; return; }
    if (!hovered || (e.target.closest && e.target.closest(BLOCKING))) { return; }
    if (hovered.id === "l2link") { select(ariel, false); }     // to L2: a view change, not a read
    else if (hovered.id === "earth") { select(lastNear, false); }   // back to Earth: likewise
    else {   // hovered is already the spacecraft (pickHover unwraps target.obj)
      select(hovered, true);
      // select() opens the readout for Earth orbits; clicking ARIEL itself should open its details too
      if (hovered.kind === "l2") { window.dispatchEvent(new CustomEvent("orbitselect")); }
    }
  });

  function pickHover() {
    var best = null, bestD = 32 * 32;   // click/hover radius around a spacecraft, in px
    if (pointer.free) {
      targets.forEach(function (t) {
        var dx = t.x - pointer.x, dy = t.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < bestD) { bestD = d2; best = t; }
      });
    }
    var h = best ? (best.obj || best) : null;
    if ((h && h.id) !== (hovered && hovered.id)) { hovered = h; setCursor(); }
  }

  /* ---------- readout ---------- */
  var hud = document.getElementById("hud");
  var heroText = document.querySelector(".hero-text");
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el && el.textContent !== text) { el.textContent = text; } }
  function km(n) { return Math.round(n).toLocaleString("en-CA") + " km"; }
  function period(T) {
    if (T < 7200) { return (T / 60).toFixed(1) + " min"; }
    var h = Math.floor(T / 3600), m = Math.round((T - h * 3600) / 60);
    return h + " h " + m + " min";
  }
  function deg(r, d) { return (r / DEG).toFixed(d === undefined ? 2 : d) + "°"; }
  function millions(n) { return (n / 1e6).toFixed(2) + " million km"; }
  // a duration in the unit a person would say: 9.5 s, 10 min, 1 h, 7.2 h, 180 days
  function span(sec) {
    function trim(x) { return x < 10 ? String(Math.round(x * 10) / 10) : String(Math.round(x)); }
    if (sec < 60) { return trim(sec) + " s"; }
    if (sec < 7200 && sec % 3600 !== 0) { return trim(sec / 60) + " min"; }
    if (sec < 172800) { return trim(sec / 3600) + " h"; }
    return Math.round(sec / 86400) + " days";
  }
  // what the time speed-up means, in plain terms, for the spacecraft being tracked
  function speedNote() {
    var lap = selected.kind === "l2" ? HALO.period : selected.T;
    var what = selected.kind === "l2" ? "One halo lap" : "One orbit";
    if (live) { return "Live: real time. " + what + " takes " + span(lap) + "."; }
    return warp + "×: 1 s here = " + span(warp) + " in orbit. " + what + " ≈ " + span(lap / warp) + ".";
  }

  function select(obj, fromClick) {
    if (!obj || !obj.kind) { return; }   // never let a bad pick replace the tracked spacecraft
    selected = obj;
    if (obj.kind === "orbit") { lastNear = obj; }
    view = obj.kind === "l2" ? "far" : "near";
    var wantZoom = obj.kind === "l2" ? 1 : 0;
    if (wantZoom !== zoomTarget) { zoomFrom = zoom; zoomT0 = performance.now(); zoomTarget = wantZoom; }
    setText("hudName", obj.name);
    setText("hudDesc", obj.desc);
    var more = $("hudMore");
    if (more) { more.hidden = !obj.url; if (obj.url) { more.href = obj.url; more.textContent = obj.urlText + " ↗"; } }
    if ($("gridOrbit")) { $("gridOrbit").hidden = obj.kind === "l2"; $("gridL2").hidden = obj.kind !== "l2"; }
    if (hud) {
      hud.querySelectorAll("[data-view]").forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-view") === view ? "true" : "false");
      });
    }
    // open the readout for Earth orbits; in the far view it would cover Earth, so it stays compact
    if (fromClick && obj.kind === "orbit") { window.dispatchEvent(new CustomEvent("orbitselect")); }
  }

  // one control: run 600x faster (the default, so a whole orbit is visible), or at real time
  var FAST = 600;
  function setWarpButtons() {
    var b = $("warpToggle");
    if (!b) { return; }
    // wording comes from content.py, via data attributes on the button
    b.textContent = live ? (b.dataset.live || "Live, real time") : (b.dataset.fast || FAST + "× faster");
    b.setAttribute("aria-pressed", live ? "true" : "false");
  }

  // "Reset view": fades in once the scene has been turned, and glides back to the angle the page opens at
  var resetBtn = $("hudReset"), resetShown = false;
  // the button and the card grow together: "turned" on the card makes room for it, so there is no empty slot when it is hidden
  function showReset(on) {
    resetShown = on;
    if (resetBtn) { resetBtn.classList.toggle("on", on); }
    if (hud) { hud.classList.toggle("turned", on); }
  }
  if (resetBtn) {
    resetBtn.addEventListener("click", function () { glideAz = glideEl = 0; resetting = true; showReset(false); });
  }

  if (hud) {
    $("hudPrev").addEventListener("click", function () { select(tracked[(tracked.indexOf(selected) + tracked.length - 1) % tracked.length]); });
    $("hudNext").addEventListener("click", function () { select(tracked[(tracked.indexOf(selected) + 1) % tracked.length]); });
    $("warpToggle").addEventListener("click", function () {
      live = !live;
      if (live) { warp = 1; simT = (Date.now() - startMs) / 1000; } else { warp = FAST; }
      setWarpButtons();
    });
    hud.querySelectorAll("[data-view]").forEach(function (b) {
      b.addEventListener("click", function () {
        var v = b.getAttribute("data-view");
        view = v;
        select(v === "near" ? lastNear : ariel);
      });
    });
    setWarpButtons();
    select(selected);
  }
  window.addEventListener("orbittrack", function (e) {
    var s = tracked.filter(function (o) { return o.id === e.detail; })[0];
    if (s) { select(s, true); }
  });
  window.addEventListener("orbitview", function (e) {
    view = e.detail === "far" ? "far" : "near";
    select(view === "near" ? lastNear : ariel, true);
  });

  function updateHud(t, S, F) {
    if (!hud) { return; }
    setText("hudTime", "Sim clock " + new Date(startMs + t * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC");
    setText("hudSpeed", speedNote());
    var sun = S.dir;
    if (selected.kind === "l2") {
      var pos = haloPoint(F, arielPhase(t)), pv = v3(pos);
      var dE = Math.hypot(pv[0], pv[1], pv[2]);
      var dL = Math.hypot(pos.x - F.L2.x, pos.y - F.L2.y, pos.z - F.L2.z);
      var toSun = [sun[0] * S.km - pv[0], sun[1] * S.km - pv[1], sun[2] * S.km - pv[2]];
      var toEarth = [-pv[0], -pv[1], -pv[2]];
      var ang = Math.acos(dot(norm(toSun), norm(toEarth)));
      setText("hDist", millions(dE));
      setText("hL2", km(dL));
      setText("hSSE", (ang / DEG).toFixed(1) + "°");
      setText("hudMini", millions(dE) + " · " + (live ? "live" : warp + "× speed"));   // "from Earth" is spelled out in the open card; here it would not fit on one line
      return;
    }
    var s = selected, el = elementsAt(s, t), p = stateAt(s, t);
    var v = Math.sqrt(MU * (2 / p.r - 1 / s.a));
    var circEq = s.i === 0 && s.e === 0;
    var dark = inShadow(p, sun);
    setText("hAlt", km(p.r - RE));
    setText("hVel", v.toFixed(2) + " km/s");
    setText("hPer", period(s.T));
    setText("hI", deg(s.i));
    setText("hEcl", Math.round(eclipseFraction(s, el, sun) * 100) + "% of orbit");
    setText("hStatus", dark ? "In shadow" : "In sunlight");
    $("hStatus").className = dark ? "shade" : "sun";
    setText("hudMini", km(p.r - RE) + " · " + (dark ? "in shadow" : "in sunlight") + " · " + (live ? "live" : warp + "× speed"));
  }

  /* ---------- labels with overlap avoidance ---------- */
  // which of the candidate sides each label settled on last frame, keyed by its text
  var labelSide = {};
  function placeLabels(labels, obstacles, ex, ey) {
    ctx.font = FONT; ctx.textBaseline = "middle";
    var placed = obstacles.slice();
    function fits(box, extra, ignoreLabels) {
      if (box.l < 4 || box.r > W - 4 || box.t < 64 || box.b > H - 4) { return false; }
      // extra keep-out circles, such as the globe: test the box point nearest each centre
      for (var e = 0; extra && e < extra.length; e++) {
        var c = extra[e];
        var nx = Math.max(box.l, Math.min(c.x, box.r)), ny = Math.max(box.t, Math.min(c.y, box.b));
        if ((nx - c.x) * (nx - c.x) + (ny - c.y) * (ny - c.y) < c.r * c.r) { return false; }
      }
      if (ignoreLabels) { return true; }
      for (var k = 0; k < placed.length; k++) {
        var o = placed[k];
        if (box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t) { return false; }
      }
      return true;
    }
    labels.sort(function (a, b) { return a.rank - b.rank; }).forEach(function (l) {
      if (l.alpha < 0.05) { return; }
      var dx = l.x - ex, dy = l.y - ey, dl = Math.hypot(dx, dy) || 1;
      dx /= dl; dy /= dl;
      var gap = l.gap || 13, w = ctx.measureText(l.text).width;
      var tries = [[dx, dy], [-dx, -dy], [dx >= 0 ? -1 : 1, 0], [0, -1], [0, 1]];
      // Keep whichever side this label used last frame while it still works. Re-picking from
      // scratch every frame made labels flip from one side of their marker to the other as the
      // scene turned, which is what the jitter was.
      var was = labelSide[l.text];
      var order = [];
      if (was !== undefined && tries[was]) { order.push(was); }
      for (var q = 0; q < tries.length; q++) { if (q !== was) { order.push(q); } }

      function boxAt(n) {
        var tx = tries[n][0], ty = tries[n][1];
        var ax = l.x + tx * gap, ay = l.y + ty * gap;
        var left = tx === 0 ? ax - w / 2 : tx > 0 ? ax : ax - w;
        return { n: n, tx: tx, ax: ax, ay: ay, box: { l: left - 3, r: left + w + 3, t: ay - 8, b: ay + 8 } };
      }
      var pick = null;
      for (var i = 0; i < order.length && !pick; i++) {
        var c = boxAt(order[i]);
        if (fits(c.box, l.avoid)) { pick = c; }
      }
      // Nothing clear anywhere: keep the label rather than let it blink out, allowing it to
      // overlap another label but still respecting the screen edges and the globe.
      if (!pick) {
        for (var j = 0; j < order.length && !pick; j++) {
          var c2 = boxAt(order[j]);
          if (fits(c2.box, l.avoid, true)) { pick = c2; }
        }
      }
      if (!pick) { return; }
      labelSide[l.text] = pick.n;
      placed.push(pick.box);
      ctx.globalAlpha = l.alpha; ctx.textAlign = pick.tx === 0 ? "center" : pick.tx > 0 ? "left" : "right";
      // knock the paper out behind the text so labels stay legible over the graticule
      ctx.strokeStyle = "rgba(247,244,238,0.92)"; ctx.lineWidth = 3.5;
      ctx.lineJoin = "round"; ctx.miterLimit = 2;
      ctx.strokeText(l.text, pick.ax, pick.ay);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, pick.ax, pick.ay);
    });
  }

  /* ---------- main loop ---------- */
  var simT = 0, last = performance.now(), frame = 0;
  var fluxShow = 0;   // eased 0..1: is the Sun the flux arrow points at actually on screen?

  function draw(now) {
    // past the hero only the stars are left, and they don't need 60 fps
    if (dim < 0.005 && heroProgress() >= 1 && now - last < 48) { requestAnimationFrame(draw); return; }
    var dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now; frame++;
    checkSize();
    simT += dt * warp;

    var jd = jd0 + simT / 86400;
    var S = sunAt(jd), sun = S.dir;
    var theta = gmst(jd);
    var F = l2Frame(S);

    if (zoom !== zoomTarget) {
      var zt = Math.min(1, (now - zoomT0) / ZOOM_MS);
      zoom = zt >= 1 ? zoomTarget : zoomFrom + (zoomTarget - zoomFrom) * smoothstep(zt);
    }
    var ze = zoom;   // already eased by the tween above

    // camera: both views rest with the Sun just past the right edge of the screen (its glow spills in);
    // moving the mouse right turns the view toward it. An azimuth of sunAz + PI + d puts the Sun d radians
    // right of centre. Near: 0.5 rad, which also keeps Ex-Alta 3's noon-midnight orbit open rather than
    // edge-on. L2: 0.75 rad, so the Sun-Earth-L2 line is seen side-on and the Sun appears at far right.
    if (glideAz || glideEl) {
      dragAz += glideAz * dt;
      dragEl = wrapPi(dragEl + glideEl * dt);
      var keep = Math.exp(-dt / GLIDE_TAU);
      glideAz *= keep; glideEl *= keep;
      if (Math.abs(glideAz) < 0.002 && Math.abs(glideEl) < 0.002) { glideAz = glideEl = 0; }
    }
    if (resetting) {
      dragAz = wrapPi(dragAz); dragEl = wrapPi(dragEl);        // turn the short way home
      if (reduceMotion) { dragAz = dragEl = 0; }
      var home = Math.exp(-dt / RESET_TAU);
      dragAz *= home; dragEl *= home;
      if (Math.abs(dragAz) < 0.002 && Math.abs(dragEl) < 0.002) { dragAz = dragEl = 0; resetting = false; }
    }
    var turned = !resetting && (Math.abs(wrapPi(dragAz)) > 0.03 || Math.abs(wrapPi(dragEl)) > 0.03);
    if (turned !== resetShown) { showReset(turned); }
    var sunAz = Math.atan2(sun[1], sun[0]);
    var baseNear = sunAz + Math.PI + 0.5, baseFar = sunAz + Math.PI + 0.75;
    var base = baseNear + wrapPi(baseFar - baseNear) * ze;
    var tAz = base + dragAz;
    var tEl = wrapPi(lerp(0.28, 0.32, ze) + dragEl);
    // A light smoothing while dragging: enough to take the edge off pointer jitter and off the end
    // of a gesture, far too quick to read as lag. Tracking the pointer exactly felt mechanical;
    // the old dt*2.5 lagged visibly. The per-pixel gain is unchanged, so a steady drag still turns
    // the view at a steady rate.
    var ease = settled ? Math.min(1, dt * (dragging ? 13 : 2.5)) : 1;
    settled = true;
    camAz += wrapPi(tAz - camAz) * ease;
    camEl = wrapPi(camEl + wrapPi(tEl - camEl) * ease);
    setCamera(camAz, camEl);
    layout(ze, F);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    drawStars();
    if (dim < 0.005) {
      // scene fully faded: skip the globe, orbits and labels
      targets = []; pickHover();
      if (frame % 6 === 1) { updateHud(simT, S, F); }
      requestAnimationFrame(draw);
      return;
    }
    ctx.globalAlpha = dim;
    lastSun = drawSun(sun);

    var earth = project({ x: 0, y: 0, z: 0 });
    var rpx = Math.max(RE * scale, 3);
    var nearA = dim * (1 - ze), farA = dim * ze;
    var labels = [], obstacles = [];
    // label the Sun only when it is actually drawn: Earth is opaque, so skip it when the Sun
    // sits behind the globe from this angle
    var sunHidden = lastSun && Math.hypot(lastSun.x - earth.x, lastSun.y - earth.y) < rpx + lastSun.r;
    if (lastSun && !sunHidden && lastSun.x > 0 && lastSun.x < W && lastSun.y > 0 && lastSun.y < H) {
      labels.push({ text: "Sun, " + Math.round(S.km / 1e6) + " million km", x: lastSun.x, y: lastSun.y, alpha: dim * 0.9,
                    color: HOT, rank: 1, gap: lastSun.r * 2 + 10 });
    }
    targets = [];

    [heroText, hud].forEach(function (el) {
      if (!el || el.classList.contains("away")) { return; }
      var b = el.getBoundingClientRect();
      if (b.width) { obstacles.push({ l: b.left - 6, r: b.right + 6, t: b.top - 6, b: b.bottom + 6 }); }
    });

    // near orbits behind Earth
    var paths = null;
    if (nearA > 0.02) {
      paths = sats.map(function (s) { return buildOrbitPaths(s, elementsAt(s, simT), sun); });
      sats.forEach(function (s, k) { strokeOrbit(paths[k], false, s === selected, s === hovered, nearA); });
    }

    // far scene: the same drawing idiom as the near view — centre lines for paths,
    // outlined bodies, and the Earth-L2 distance dimensioned rather than just labelled
    if (farA > 0.02) {
      var k, pts = [];
      for (k = 0; k <= 120; k++) { pts.push(project(moonAt(jd + k / 120 * 27.3217))); }
      centreLine(pts, farA * 0.45);                      // the Moon's path

      var l2p = project(F.L2);
      centreLine([{ x: earth.x, y: earth.y }, { x: l2p.x, y: l2p.y }], farA * 0.5);   // the Sun-Earth-L2 axis

      ctx.globalAlpha = farA * 0.9; ctx.strokeStyle = HOT; ctx.lineWidth = selected === ariel ? 1.8 : 1.3;
      ctx.beginPath();
      for (var h = 0; h <= 180; h++) {
        var hp = project(haloPoint(F, h / 180 * TAU));
        if (h === 0) { ctx.moveTo(hp.x, hp.y); } else { ctx.lineTo(hp.x, hp.y); }
      }
      ctx.stroke();

      // L2 as a drawn point: a small open circle on a cross
      ctx.globalAlpha = farA; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(l2p.x, l2p.y, 3.4, 0, TAU); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(l2p.x - 8, l2p.y); ctx.lineTo(l2p.x + 8, l2p.y);
      ctx.moveTo(l2p.x, l2p.y - 8); ctx.lineTo(l2p.x, l2p.y + 8); ctx.stroke();
      labels.push({ text: "Sun–Earth L2", x: l2p.x, y: l2p.y, alpha: farA * 0.9, color: INK, rank: 3, gap: 13 });

      // the Moon, outlined rather than filled
      var moon = moonAt(jd), mpp = project(moon), mr = Math.max(MOON_R * scale, 3);
      ctx.globalAlpha = farA; ctx.fillStyle = PAPER;
      ctx.beginPath(); ctx.arc(mpp.x, mpp.y, mr, 0, TAU); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
      labels.push({ text: "Moon", x: mpp.x, y: mpp.y, alpha: farA * 0.85, color: INK, rank: 4, gap: mr + 8 });

      var ap = project(haloPoint(F, arielPhase(simT)));
      marker(ap.x, ap.y, HOT, farA);
      if (selected === ariel) { brackets(ap.x, ap.y, farA); }
      labels.push({ text: W < 600 ? "ARIEL" : "ARIEL, planned for 2031", x: ap.x, y: ap.y, alpha: farA, color: selected === ariel || hovered === ariel ? INK : "rgba(29,32,36,0.72)", rank: selected === ariel ? 0 : 2, gap: selected === ariel ? 18 : 13 });
      if (ze > 0.5) { targets.push({ x: ap.x, y: ap.y, obj: ariel }); targets.push({ x: earth.x, y: earth.y, id: "earth" }); }
      labels.push({ text: "Earth", x: earth.x, y: earth.y, alpha: farA * 0.9, color: INK, rank: 1, gap: rpx + 9 });
    }

    ctx.globalAlpha = dim;
    renderGlobe(earth.x, earth.y, rpx, sun, theta);

    if (nearA > 0.02) {
      // Edmonton turns with the Earth
      var lonE = theta + EDMONTON.lon, cl = Math.cos(EDMONTON.lat);
      var ed = project({ x: RE * cl * Math.cos(lonE), y: RE * cl * Math.sin(lonE), z: RE * Math.sin(EDMONTON.lat) });
      if (ed.depth > 0) {
        ctx.globalAlpha = nearA; ctx.fillStyle = HOT;
        ctx.beginPath(); ctx.arc(ed.x, ed.y, 2.2, 0, TAU); ctx.fill();
        labels.push({ text: "Edmonton, Canada", x: ed.x, y: ed.y, alpha: nearA, color: INK, rank: 9, gap: 7 });
      }

      sats.forEach(function (s, k) { strokeOrbit(paths[k], true, s === selected, s === hovered, nearA); });

      sats.forEach(function (s) {
        var p3 = stateAt(s, simT), p = project(p3);
        if (p.depth < 0 && Math.hypot(p.x - earth.x, p.y - earth.y) < rpx) { return; }
        var dark = inShadow(p3, sun), isSel = s === selected, isHov = s === hovered;
        marker(p.x, p.y, dark ? COLD : HOT, nearA);
        if (isSel) {
          var ahead = project(stateAt(s, simT + s.T / 400));
          var vx = ahead.x - p.x, vy = ahead.y - p.y, vl = Math.hypot(vx, vy);
          if (vl > 0.01) {
            vx /= vl; vy /= vl;
            ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(p.x + vx * 7, p.y + vy * 7); ctx.lineTo(p.x + vx * 26, p.y + vy * 26);
            ctx.lineTo(p.x + vx * 21 - vy * 3.5, p.y + vy * 21 + vx * 3.5);
            ctx.moveTo(p.x + vx * 26, p.y + vy * 26); ctx.lineTo(p.x + vx * 21 + vy * 3.5, p.y + vy * 21 - vx * 3.5);
            ctx.stroke();
          }
          brackets(p.x, p.y, nearA);
        }
        if (ze < 0.5) { targets.push({ x: p.x, y: p.y, obj: s }); }
        labels.push({ text: (W < 600 ? s.name : (s.label || s.name)), x: p.x, y: p.y, alpha: nearA * (p.depth < 0 ? 0.6 : 1), color: isSel || isHov ? INK : "rgba(29,32,36,0.62)", rank: isSel ? 0 : isHov ? 1 : s.labelRank, gap: isSel ? 18 : 13 });
      });

      // solar flux: sunlight arriving at Earth's day side from the Sun's direction, with today's value.
      // Drawn in screen space along the Sun's on-screen direction; fades out when the Sun is nearly
      // straight behind Earth or behind the camera, where that direction can't be shown.
      var fx = dot(sun, R), fy = -dot(sun, U), fl = Math.hypot(fx, fy);
      // Only draw the arrow while the Sun it points at is actually on screen and not hidden behind
      // Earth. Pointing out of an empty edge, or out of the globe the Sun sits behind, was the
      // overlap that read as clutter. Eased so it fades rather than blinks.
      var sunOnScreen = lastSun && !sunHidden &&
        lastSun.x > -30 && lastSun.x < W + 30 && lastSun.y > -30 && lastSun.y < H + 30;
      fluxShow += ((sunOnScreen ? 1 : 0) - fluxShow) * Math.min(1, dt * 4);
      var fluxA = nearA * fluxShow * Math.max(0, Math.min(1, (fl - 0.12) / 0.18));
      if (fluxA > 0.02) {
        fx /= fl; fy /= fl;
        var tip = rpx * 1.07 + 4, tail = rpx * 1.07 + Math.max(46, rpx * 0.42);
        var tx = earth.x + fx * tip, ty = earth.y + fy * tip, sx0 = earth.x + fx * tail, sy0 = earth.y + fy * tail;
        var px = -fy, py = fx;                       // perpendicular, for the two side rays
        ctx.strokeStyle = HOT; ctx.lineCap = "round";
        [-1, 0, 1].forEach(function (k) {
          var off = k * 9, short = k === 0 ? 0 : 10;
          var ax0 = sx0 + px * off - fx * short, ay0 = sy0 + py * off - fy * short, ax1 = tx + px * off, ay1 = ty + py * off;
          ctx.globalAlpha = fluxA * (k === 0 ? 0.95 : 0.45); ctx.lineWidth = k === 0 ? 1.8 : 1.1;
          ctx.beginPath(); ctx.moveTo(ax0, ay0); ctx.lineTo(ax1, ay1);
          ctx.moveTo(ax1, ay1); ctx.lineTo(ax1 + fx * 7 + px * 4, ay1 + fy * 7 + py * 4);
          ctx.moveTo(ax1, ay1); ctx.lineTo(ax1 + fx * 7 - px * 4, ay1 + fy * 7 - py * 4);
          ctx.stroke();
        });
        ctx.lineCap = "butt";
        var fluxText = Math.round(solarFlux(S.km)).toLocaleString("en-CA") + " W/m²";
        // sit the reading beyond the tail of the arrow, clear of the three rays it labels
        labels.push({ text: W < 600 ? fluxText : "Solar flux " + fluxText,
                      x: sx0 + fx * 10, y: sy0 + fy * 10,
                      alpha: fluxA, color: HOT, rank: 5, gap: 16, avoid: [{ x: earth.x, y: earth.y, r: rpx * 1.06 }] });
      }

      // pointer toward L2, which is far off this scale, roughly behind or in front of Earth from this angle
      var ax = -dot(sun, R), ay = dot(sun, U), am = Math.hypot(ax, ay);
      if (am < 0.12) { ax = -0.7; ay = 0.7; am = 1; }
      ax /= am; ay /= am;
      var len = rpx + sceneR * 0.32;
      var x0 = earth.x + ax * (rpx + 6), y0 = earth.y + ay * (rpx + 6), x1 = earth.x + ax * len, y1 = earth.y + ay * len;
      var isL2Hov = hovered && hovered.id === "l2link";
      ctx.globalAlpha = nearA * (isL2Hov ? 0.9 : 0.5); ctx.strokeStyle = HOT; ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = nearA; ctx.fillStyle = HOT; ctx.beginPath(); ctx.arc(x1, y1, 2.5, 0, TAU); ctx.fill();
      // this label must stay off the globe; if it can't, the dotted pointer alone is enough
      var globeDisc = { x: earth.x, y: earth.y, r: rpx * 1.06 };
      labels.push({ text: "To ARIEL at L2", x: x1, y: y1, alpha: nearA * (isL2Hov ? 1 : 0.75), color: HOT, rank: 6, gap: 9, avoid: [globeDisc] });
      if (ze < 0.5) { targets.push({ x: x1, y: y1, id: "l2link" }); }
    }

    // labels fade out once the page content scrolls over the sky
    var labelFade = Math.max(0, (dim - 0.35) / 0.65);
    if (labelFade > 0.02) {
      labels.forEach(function (l) { l.alpha *= labelFade; });
      placeLabels(labels, obstacles, earth.x, earth.y);
    }

    // true-scale bar (desktop hero, zoomed-out view only: up close the globe speaks for itself)
    if (dim > 0.9 && W > 900 && ze > 0.5) {
      var barKm = ze > 0.5 ? 500000 : 5000, blen = barKm * scale;
      var bx = cx - blen / 2, by = Math.min(H - 24, cy + sceneR * 1.02);
      // keep the bar and its label clear of the readout card: if they share a row with it, slide left of its edge
      var barLabel = barKm.toLocaleString("en-CA") + " km, true scale";
      ctx.font = FONT;
      var barExt = Math.max(blen, ctx.measureText(barLabel).width);
      var hr = hud ? hud.getBoundingClientRect() : null;
      if (hr && hr.width && hr.top < by + 6 && hr.bottom > by - 24) {
        var barRight = bx + blen / 2 + barExt / 2, limit = hr.left - 16;
        if (barRight > limit) { bx -= barRight - limit; }
      }
      ctx.globalAlpha = dim * 0.8; ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + blen, by); ctx.lineTo(bx + blen, by - 4); ctx.stroke();
      ctx.fillStyle = INK; ctx.font = FONT; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText(barLabel, bx + blen / 2, by - 7);
    }
    ctx.globalAlpha = 1;

    pickHover();
    if (frame % 6 === 1) { updateHud(simT, S, F); }
    requestAnimationFrame(draw);
  }

  requestAnimationFrame(draw);

  // read-only handle for checking the numbers in the browser console
  window.orbitSim = {
    sats: sats, exalta3: exalta3,
    l2DistanceKm: function () { return GAMMA * sunAt(jd0 + simT / 86400).km; },
    moonDistanceKm: function () { var m = moonAt(jd0 + simT / 86400); return Math.hypot(m.x, m.y, m.z); },
    gamma: GAMMA,
    time: function () { return simT; },
    zoom: function () { return zoom; },
    solarFlux: function () { return solarFlux(sunAt(jd0 + simT / 86400).km); },
    view: function () { return view; },
    sunOnScreen: function () { return lastSun && lastSun.x > 0 && lastSun.x < W && lastSun.y > 0 && lastSun.y < H ? { x: Math.round(lastSun.x), y: Math.round(lastSun.y) } : null; },
    targets: function () { return targets.map(function (t) { return { x: t.x, y: t.y, id: (t.obj || t).id }; }); },
    camera: function () { return { az: camAz, el: camEl, dragging: dragging, dragAz: dragAz, dragEl: dragEl, resetShown: resetShown }; }
  };
})();
