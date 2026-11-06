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
  var MASS_RATIO = 3.0404e-6;      // (Earth + Moon) / (Sun + Earth + Moon)
  var HALO = { ax: 250000, ay: 860000, az: 500000, period: 180 * 86400 }; // illustrative; sized so the Sun–craft–Earth angle peaks near 30°
  var NEAR_KM = 13500, FAR_KM = 980000; // near view frames a low orbit; far view reaches past L2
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
    var o = [HALO.ax * c, HALO.ay * s, HALO.az * c];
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

  // Sun-synchronous tilt: the inclination where J2 turns the node once per tropical year
  function ssoInclination(a, e) {
    var n = Math.sqrt(MU / Math.pow(a, 3)), p = a * (1 - e * e);
    return Math.acos(-(TAU / TROPICAL_YEAR) / (1.5 * n * J2 * Math.pow(RE / p, 2)));
  }
  // 515 km: the lower drop-off shell on recent Falcon 9 Transporter rideshares
  var aEX3 = RE + 515, eEX3 = 0.001, iEX3 = ssoInclination(aEX3, eEX3);
  var exalta3 = orbit({
    id: "ex3", name: "Ex-Alta 3", labelRank: 1, kind: "orbit",
    url: "https://albertasat.ca/ex-alta-3/", urlText: "Ex-Alta 3 at AlbertaSat",
    desc: "AlbertaSat's student-built 3U CubeSat, planned for a Falcon 9 rideshare into a sun-synchronous orbit. I lead its thermal team.",
    a: aEX3, e: eEX3, i: iEX3, raan: sunRA0 + (12 - 12) * 15 * DEG, argp: 90 * DEG, m0: 4.2  // noon-midnight plane: ascending node at 12:00 local time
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

  function betaAngle(s, el, sun) {
    var si = Math.sin(s.i);
    var h = [Math.sin(el.raan) * si, -Math.cos(el.raan) * si, Math.cos(s.i)];
    return Math.asin(Math.max(-1, Math.min(1, dot(h, sun))));
  }

  /* ---------- view ---------- */
  var W = 0, H = 0, dpr = 1;
  var cx = 0, cy = 0, scale = 1, dim = 1, sceneR = 1;
  var focus = [0, 0, 0];
  var zoom = 0, zoomTarget = 0;
  var view = "near", sunMix = 0;   // "near", "far" (L2) or "sun" (Sun, Earth and L2 together)
  var camAz = sunRA0 + 0.3 - Math.PI, camEl = 0.42;
  var pointerX = 0, pointerY = 0;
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

  function layout(ze, F) {
    var desk = W > 900;
    var p = heroProgress();
    var heroX = desk ? 0.7 * W : 0.5 * W;
    var heroY = desk ? 0.5 * H : 0.235 * H;
    var heroR = desk ? Math.min(0.25 * W, 0.41 * H) : Math.min(0.44 * W, 0.175 * H);
    // scrolling down slides the scene off to the left and fades it out by the end of the hero
    cx = heroX - smoothstep(p) * (heroX + heroR * 0.4);
    // on phones the globe sits above the text, so it also rides up with the page instead of sliding under the name
    cy = desk ? heroY : heroY - window.scrollY * 0.85;
    sceneR = heroR;
    var km = Math.exp(lerp(Math.log(NEAR_KM), Math.log(FAR_KM), ze));
    scale = sceneR / km;
    focus = [F.L2.x * 0.5 * ze, F.L2.y * 0.5 * ze, F.L2.z * 0.5 * ze];
    dim = 1 - smoothstep(Math.min(1, p / 0.9));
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
  var stars = [];
  (function () {
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var k = 0; k < 1400; k++) {
      var z = 2 * rnd() - 1, phi = TAU * rnd(), rr = Math.sqrt(1 - z * z);
      stars.push({ v: [rr * Math.cos(phi), rr * Math.sin(phi), z], b: Math.pow(rnd(), 3.2), warm: rnd() < 0.25 });
    }
  })();

  function skyProject(v) {
    var fwd = -dot(v, D);
    if (fwd < 0.06) { return null; }
    var f = 0.8 * Math.max(W, H);
    return { x: cx + f * dot(v, R) / fwd, y: cy - f * dot(v, U) / fwd, fwd: fwd, f: f };
  }

  function drawStars() {
    var styles = [["rgba(200,210,230,0.3)", 0.9], ["rgba(220,228,240,0.55)", 1.2], ["rgba(240,244,250,0.9)", 1.7]];
    for (var k = 0; k < stars.length; k++) {
      var s = stars[k], p = skyProject(s.v);
      if (!p || p.x < -2 || p.y < -2 || p.x > W + 2 || p.y > H + 2) { continue; }
      var q = s.b > 0.55 ? 2 : s.b > 0.18 ? 1 : 0, size = styles[q][1];
      ctx.fillStyle = s.warm && q === 2 ? "rgba(255,226,180,0.9)" : styles[q][0];
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
  }

  function drawSun(sunDir) {
    var p = skyProject(sunDir);
    if (p && p.x > -400 && p.x < W + 400 && p.y > -400 && p.y < H + 400) {
      var glare = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(W, H) * 0.42);
      glare.addColorStop(0, "rgba(255,214,150,0.16)");
      glare.addColorStop(0.35, "rgba(255,196,120,0.05)");
      glare.addColorStop(1, "rgba(255,196,120,0)");
      ctx.fillStyle = glare; ctx.fillRect(0, 0, W, H);
      var rDisc = Math.max(3, p.f * Math.tan(SUN_ANG_R) / p.fwd);
      var corona = ctx.createRadialGradient(p.x, p.y, rDisc * 0.6, p.x, p.y, rDisc * 9);
      corona.addColorStop(0, "rgba(255,240,210,0.95)");
      corona.addColorStop(0.18, "rgba(255,206,130,0.45)");
      corona.addColorStop(1, "rgba(255,190,110,0)");
      ctx.fillStyle = corona;
      ctx.beginPath(); ctx.arc(p.x, p.y, rDisc * 9, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fffaf0";
      ctx.beginPath(); ctx.arc(p.x, p.y, rDisc, 0, TAU); ctx.fill();
      return { x: p.x, y: p.y, r: rDisc };
    }
    // Sun out of view: light spills in from the edge it's beyond
    var sx = dot(sunDir, R), sy = -dot(sunDir, U), l = Math.hypot(sx, sy) || 1;
    sx /= l; sy /= l;
    var t = Math.min(Math.abs(sx) > 1e-6 ? (sx > 0 ? W - cx : cx) / Math.abs(sx) : 1e9,
                     Math.abs(sy) > 1e-6 ? (sy > 0 ? H - cy : cy) / Math.abs(sy) : 1e9);
    var ex = cx + sx * t, ey = cy + sy * t;
    var spill = ctx.createRadialGradient(ex, ey, 0, ex, ey, Math.max(W, H) * 0.55);
    spill.addColorStop(0, "rgba(255,206,140,0.13)");
    spill.addColorStop(1, "rgba(255,206,140,0)");
    ctx.fillStyle = spill; ctx.fillRect(0, 0, W, H);
    return null;
  }

  /* ---------- Earth ---------- */
  var globe = document.createElement("canvas");
  var gctx = globe.getContext("2d");
  var gImage = null, gSize = 0;

  function sm(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  function renderGlobe(ex, ey, rpx, sun, theta) {
    var size = Math.max(12, Math.min(440, Math.round(2 * rpx * dpr)));
    // shading barely changes between frames, so the per-pixel pass runs every other frame; the image is reused in between
    if (size === gSize && frame % 2 === 1) {
      ctx.drawImage(globe, ex - rpx, ey - rpx, 2 * rpx, 2 * rpx);
      drawAtmosphere(ex, ey, rpx, sun);
      return;
    }
    if (size !== gSize) { gSize = size; globe.width = globe.height = size; gImage = gctx.createImageData(size, size); }
    var data = gImage.data, half = size / 2, lineDeg = 0.9 * 114.6 / size;
    var grid = rpx > 12;
    for (var py = 0; py < size; py++) {
      var y = 1 - (py + 0.5) / half;
      for (var px = 0; px < size; px++) {
        var x = (px + 0.5) / half - 1, idx = (py * size + px) * 4, rr = x * x + y * y;
        if (rr > 1) { data[idx + 3] = 0; continue; }
        var z = Math.sqrt(1 - rr);
        var nx = x * R[0] + y * U[0] + z * D[0], ny = x * R[1] + y * U[1] + z * D[1], nz = x * R[2] + y * U[2] + z * D[2];
        var light = nx * sun[0] + ny * sun[1] + nz * sun[2];
        var day = sm(-0.09, 0.14, light), lit = 0.42 + 0.58 * Math.max(0, light), limb = 0.55 + 0.45 * z;
        var r = lerp(6, 34 * lit, day) * limb, g = lerp(10, 70 * lit, day) * limb, b = lerp(24, 112 * lit, day) * limb;
        if (light > -0.09 && light < 0.09) { var tw = 1 - Math.abs(light) / 0.09; r += 46 * tw; g += 22 * tw; }
        if (grid) {
          var lat = Math.asin(nz) / DEG, lon = (Math.atan2(ny, nx) - theta) / DEG;
          var latFrac = Math.abs(lat / 30 - Math.round(lat / 30)) * 30;
          var lonM = lon / 30, lonRound = Math.round(lonM);
          var lonFrac = Math.abs(lonM - lonRound) * 30 * Math.cos(lat * DEG);
          var onLat = latFrac < lineDeg, onLon = lonFrac < lineDeg && Math.abs(lat) < 82;
          if (onLat || onLon) {
            var strength = lerp(0.12, 0.3, day);
            if (onLon && ((lonRound % 12) + 12) % 12 === 0) { r += 120; g += 90; b += 36; }
            else { var k = onLat && Math.round(lat / 30) === 0 ? strength * 1.6 : strength; r += 150 * k; g += 180 * k; b += 215 * k; }
          }
        }
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b;
        data[idx + 3] = Math.min(1, (1 - Math.sqrt(rr)) * half * 1.5) * 255;
      }
    }
    gctx.putImageData(gImage, 0, 0);
    ctx.drawImage(globe, ex - rpx, ey - rpx, 2 * rpx, 2 * rpx);
    drawAtmosphere(ex, ey, rpx, sun);
  }

  function drawAtmosphere(ex, ey, rpx, sun) {
    // atmosphere, brighter on the side facing the Sun (and brighter still when backlit)
    var sx = dot(sun, R), sy = -dot(sun, U), sl = Math.hypot(sx, sy);
    var back = Math.max(0, -dot(sun, D));
    var glow = ctx.createRadialGradient(ex, ey, rpx * 0.98, ex, ey, rpx * 1.2);
    glow.addColorStop(0, "rgba(134,184,222," + (0.18 + 0.1 * back) + ")");
    glow.addColorStop(1, "rgba(134,184,222,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(ex, ey, rpx * 1.2, 0, TAU); ctx.fill();
    if (sl > 0.05) {
      var ang = Math.atan2(sy, sx);
      ctx.strokeStyle = "rgba(255,226,180," + (0.35 + 0.5 * back) + ")";
      ctx.lineWidth = Math.max(1, Math.min(2.5, rpx * 0.035));
      ctx.beginPath(); ctx.arc(ex, ey, rpx + ctx.lineWidth * 0.4, ang - 1.1 * sl, ang + 1.1 * sl); ctx.stroke();
    }
  }

  /* ---------- drawing helpers ---------- */
  var GOLD = "#d9a441", FROST = "#86b8de", INK = "#e3e7ef";
  var FONT = "500 11px Archivo, system-ui, sans-serif";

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
    ctx.lineWidth = isSel ? 1.7 : isHov ? 1.4 : 1;
    ctx.globalAlpha = alpha * (front ? (isSel ? 0.95 : 0.7) : (isSel ? 0.4 : 0.24));
    ctx.strokeStyle = GOLD; ctx.stroke(front ? paths.frontSun : paths.backSun);
    ctx.strokeStyle = FROST; ctx.stroke(front ? paths.frontShade : paths.backShade);
  }

  function marker(x, y, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color; ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
    ctx.strokeStyle = "rgba(6,9,20,0.9)"; ctx.lineWidth = 1; ctx.strokeRect(x - 3, y - 3, 6, 6);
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

  /* ---------- Sun view: Sun, Earth and ARIEL in one frame ---------- */
  // At true scale L2 sits only 1% of the way from Earth to the Sun, so the Sun-Earth line is drawn
  // to scale and a magnified circle shows the neighbourhood of Earth: the Moon's orbit, L2 and ARIEL.
  function drawSunView(a, S, F, jd, labels) {
    var y0 = cy + 0.3 * sceneR;
    var sx = cx - 0.95 * sceneR, ex = cx + 0.72 * sceneR;
    var k = (ex - sx) / S.km;                       // pixels per km, true scale
    var lx = ex + GAMMA * S.km * k;
    ctx.save();

    // Earth's orbit around the Sun, and the Sun-Earth-L2 line
    ctx.globalAlpha = a * 0.3; ctx.strokeStyle = INK; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(sx, y0, ex - sx, -0.32, 0.32); ctx.stroke();
    ctx.setLineDash([3, 5]); ctx.globalAlpha = a * 0.35;
    ctx.beginPath(); ctx.moveTo(sx, y0); ctx.lineTo(lx + 8, y0); ctx.stroke(); ctx.setLineDash([]);

    // the Sun: true-size disc (a few pixels at this scale) inside its glow
    var rs = Math.max(2.5, 695700 * k);
    var glow = ctx.createRadialGradient(sx, y0, 0, sx, y0, sceneR * 0.3);
    glow.addColorStop(0, "rgba(255,226,170,0.55)"); glow.addColorStop(0.25, "rgba(255,200,120,0.14)"); glow.addColorStop(1, "rgba(255,190,110,0)");
    ctx.globalAlpha = a; ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, y0, sceneR * 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.arc(sx, y0, rs, 0, TAU); ctx.fill();
    labels.push({ text: "Sun", x: sx, y: y0, alpha: a, color: INK, rank: 1, gap: 14 });

    // Earth and L2: only a few pixels apart at true scale
    ctx.fillStyle = FROST; ctx.beginPath(); ctx.arc(ex, y0, 2.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(lx - 3, y0); ctx.lineTo(lx + 3, y0); ctx.moveTo(lx, y0 - 3); ctx.lineTo(lx, y0 + 3); ctx.stroke();
    labels.push({ text: "Earth and L2", x: (ex + lx) / 2, y: y0 + 4, alpha: a, color: INK, rank: 2, gap: 14 });
    targets.push({ x: ex, y: y0, id: "earth" });

    // the magnified circle above Earth, linked to a small box around Earth and L2
    var ir = 0.38 * sceneR, ix = ex - 0.1 * sceneR, iy = y0 - 0.66 * sceneR;
    var bx0 = ex - 6, bx1 = lx + 6, by0 = y0 - 7, by1 = y0 + 7;
    ctx.globalAlpha = a * 0.7; ctx.strokeStyle = GOLD; ctx.lineWidth = 1;
    ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.globalAlpha = a * 0.35;
    ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(ix - ir * 0.7, iy + ir * 0.7); ctx.moveTo(bx1, by0); ctx.lineTo(ix + ir * 0.7, iy + ir * 0.7); ctx.stroke();

    var xc = 0.75e6, ki = ir * 0.9 / 1.25e6;           // inset frame: from the Moon's orbit out past ARIEL's halo
    function P(dx, dy) { return { x: ix + (dx - xc) * ki, y: iy - dy * ki }; }
    function proj(p) { var v = v3(p); return P(dot(v, F.x), dot(v, F.y)); }
    ctx.globalAlpha = a; ctx.fillStyle = "rgba(6,9,20,0.9)";
    ctx.beginPath(); ctx.arc(ix, iy, ir, 0, TAU); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.globalAlpha = a * 0.8; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(ix, iy, ir - 1, 0, TAU); ctx.clip();

    // Moon's orbit and the Moon
    ctx.globalAlpha = a * 0.4; ctx.strokeStyle = INK; ctx.beginPath();
    for (var m = 0; m <= 72; m++) { var mp = proj(moonAt(jd + m / 72 * 27.3217)); if (m === 0) { ctx.moveTo(mp.x, mp.y); } else { ctx.lineTo(mp.x, mp.y); } }
    ctx.stroke();
    var mo = proj(moonAt(jd)); ctx.globalAlpha = a * 0.85; ctx.fillStyle = "rgb(220,220,214)"; ctx.beginPath(); ctx.arc(mo.x, mo.y, 2, 0, TAU); ctx.fill();
    // Earth-L2 line, Earth, L2
    var e0 = P(0, 0), l2 = P(F.dist, 0);
    ctx.globalAlpha = a * 0.4; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(e0.x, e0.y); ctx.lineTo(l2.x, l2.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = a; ctx.fillStyle = FROST; ctx.beginPath(); ctx.arc(e0.x, e0.y, 3.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(l2.x - 4, l2.y); ctx.lineTo(l2.x + 4, l2.y); ctx.moveTo(l2.x, l2.y - 4); ctx.lineTo(l2.x, l2.y + 4); ctx.stroke();
    // ARIEL's halo, seen from above: x along the Sun line, y in the plane of Earth's orbit
    ctx.globalAlpha = a * 0.85; ctx.strokeStyle = GOLD; ctx.lineWidth = selected === ariel ? 1.5 : 1.1; ctx.beginPath();
    for (var h = 0; h <= 120; h++) { var ph = h / 120 * TAU, hp = P(F.dist + HALO.ax * Math.cos(ph), HALO.ay * Math.sin(ph)); if (h === 0) { ctx.moveTo(hp.x, hp.y); } else { ctx.lineTo(hp.x, hp.y); } }
    ctx.stroke();
    var ph0 = arielPhase(simT), ap = P(F.dist + HALO.ax * Math.cos(ph0), HALO.ay * Math.sin(ph0));
    marker(ap.x, ap.y, GOLD, a);
    if (selected === ariel) { brackets(ap.x, ap.y, a); }
    targets.push({ x: ap.x, y: ap.y, obj: ariel });
    targets.push({ x: e0.x, y: e0.y, id: "earth" });

    // names and scale, inside the circle (a small circle on phones keeps only the essentials)
    var small = ir < 90;
    ctx.globalAlpha = a; ctx.font = small ? "500 10px Archivo, system-ui, sans-serif" : FONT; ctx.textBaseline = "middle";
    ctx.fillStyle = INK; ctx.textAlign = "right";
    ctx.fillText("ARIEL", ap.x - 15, ap.y);   // inward side, so it never runs off the circle
    ctx.fillText("L2", l2.x + 7, l2.y + 9);
    ctx.textAlign = "center"; ctx.fillText("Earth", e0.x, e0.y + 13);
    if (!small) {
      ctx.globalAlpha = a * 0.7; ctx.fillText("Moon's orbit", e0.x, e0.y - 0.39e6 * ki - 9);
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = GOLD; ctx.textAlign = "left";
      ctx.fillText("← to the Sun", ix - ir * 0.86, iy - ir * 0.55);
    }
    var sb = 500000 * ki, sbx = ix - sb / 2, sby = iy + ir * (small ? 0.78 : 0.62);
    ctx.globalAlpha = a * 0.75; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.textAlign = "center";
    ctx.beginPath(); ctx.moveTo(sbx, sby - 3); ctx.lineTo(sbx, sby); ctx.lineTo(sbx + sb, sby); ctx.lineTo(sbx + sb, sby - 3); ctx.stroke();
    ctx.fillText("500,000 km", ix, sby - 9);
    ctx.restore();

    // what the circle is, and the true-scale bar for the main line
    ctx.globalAlpha = a * 0.85; ctx.fillStyle = GOLD; ctx.font = FONT; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText("Around Earth, enlarged " + Math.round(ki / k) + "×", ix, iy - ir - 6);
    var bar = 50e6 * k, barx = cx - bar / 2, bary = Math.min(H - 24, y0 + 0.42 * sceneR);
    ctx.globalAlpha = a * 0.8; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(barx, bary - 4); ctx.lineTo(barx, bary); ctx.lineTo(barx + bar, bary); ctx.lineTo(barx + bar, bary - 4); ctx.stroke();
    ctx.fillText("50 million km, true scale", barx + bar / 2, bary - 7);
    ctx.restore();
  }

  /* ---------- interaction ---------- */
  var BLOCKING = "a, button, input, textarea, select, dialog, .hud, .nav, .page, .hero-text";
  var pointer = { x: -1, y: -1, free: false };
  var hovered = null, selected = exalta3, lastNear = exalta3;
  var warp = reduceMotion ? 1 : 600, live = reduceMotion;
  var targets = [];

  window.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "touch") { pointerX = e.clientX / W - 0.5; pointerY = e.clientY / H - 0.5; }
    pointer.x = e.clientX; pointer.y = e.clientY;
    pointer.free = !(e.target.closest && e.target.closest(BLOCKING));
  }, { passive: true });

  window.addEventListener("click", function (e) {
    if (!hovered || (e.target.closest && e.target.closest(BLOCKING))) { return; }
    if (hovered.id === "l2link") { select(ariel, true); }
    else if (hovered.id === "earth") { select(lastNear, true); }
    else { select(hovered, true); }   // hovered is already the spacecraft (pickHover unwraps target.obj)
  });

  function pickHover() {
    var best = null, bestD = 22 * 22;
    if (pointer.free) {
      targets.forEach(function (t) {
        var dx = t.x - pointer.x, dy = t.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < bestD) { bestD = d2; best = t; }
      });
    }
    var h = best ? (best.obj || best) : null;
    if ((h && h.id) !== (hovered && hovered.id)) {
      hovered = h;
      document.documentElement.style.cursor = hovered ? "pointer" : "";
    }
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
  function signed(v, digits) { var t = Math.abs(v).toFixed(digits); return Number(t) === 0 ? t : (v < 0 ? "−" : "+") + t; }
  function deg(r, d) { return (r / DEG).toFixed(d === undefined ? 2 : d) + "°"; }
  function perDay(s, rate) {
    if (s.i === 0 && s.e === 0) { return "Undefined at i = 0"; }
    return signed(rate * 86400 / DEG, 3) + "° per day";
  }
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
    view = obj.kind === "l2" ? (view === "sun" ? "sun" : "far") : "near";
    zoomTarget = obj.kind === "l2" ? 1 : 0;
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
    if (obj.kind === "l2") { window.dispatchEvent(new CustomEvent("orbitfar")); }
  }

  function setWarpButtons() {
    if (!hud) { return; }
    hud.querySelectorAll("[data-warp]").forEach(function (b) {
      var w = b.getAttribute("data-warp");
      b.setAttribute("aria-pressed", (w === "live" ? live : !live && Number(w) === warp) ? "true" : "false");
    });
  }

  if (hud) {
    $("hudPrev").addEventListener("click", function () { select(tracked[(tracked.indexOf(selected) + tracked.length - 1) % tracked.length]); });
    $("hudNext").addEventListener("click", function () { select(tracked[(tracked.indexOf(selected) + 1) % tracked.length]); });
    hud.querySelectorAll("[data-warp]").forEach(function (b) {
      b.addEventListener("click", function () {
        var w = b.getAttribute("data-warp");
        if (w === "live") { live = true; warp = 1; simT = (Date.now() - startMs) / 1000; }
        else { live = false; warp = Number(w); }
        setWarpButtons();
      });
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
    view = e.detail === "sun" ? "sun" : e.detail === "far" ? "far" : "near";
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
      setText("hudMini", millions(dE) + " from Earth · " + (live ? "live" : warp + "× speed"));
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

  // Sun-spacecraft-Earth angle over one full halo, for the spec card on the orbits page
  function sseRange() {
    var F = l2Frame(sun0), lo = 180, hi = 0;
    for (var k = 0; k < 360; k++) {
      var p = haloPoint(F, k / 360 * TAU), pv = v3(p);
      var toSun = [sun0.dir[0] * sun0.km - pv[0], sun0.dir[1] * sun0.km - pv[1], sun0.dir[2] * sun0.km - pv[2]];
      var a = Math.acos(dot(norm(toSun), norm([-pv[0], -pv[1], -pv[2]]))) / DEG;
      lo = Math.min(lo, a); hi = Math.max(hi, a);
    }
    return [lo, hi];
  }

  function fillTable() {
    function fill(sel, text) { var c = document.querySelector(sel); if (c) { c.textContent = text; } }
    sats.forEach(function (s) {
      function f(key, text) { fill('[data-orb="' + s.id + '"][data-f="' + key + '"]', text); }
      var el = elementsAt(s, 0);
      f("alt", s.e > 0.01 ? km(s.perigee).replace(" km", "") + " to " + km(s.apogee) : km((s.perigee + s.apogee) / 2));
      f("a", km(s.a));
      f("inc", deg(s.i));
      f("per", period(s.T));
      f("node", perDay(s, s.dRaan));
      f("year", (s.dRaan * TROPICAL_YEAR / DEG).toFixed(1) + "° per year");
      f("apse", perDay(s, s.dArgp));
      f("beta", signed(betaAngle(s, el, sun0.dir) / DEG, 1) + "° today");
      f("ecl", Math.round(eclipseFraction(s, el, sun0.dir) * 100) + "% of each orbit today");
    });
    var sse = sseRange();
    fill('[data-l2="dist"]', millions(GAMMA * sun0.km));
    fill('[data-l2="gamma"]', GAMMA.toFixed(6));
    fill('[data-l2="halo"]', km(HALO.ax).replace(" km", "") + " × " + km(HALO.ay).replace(" km", "") + " × " + km(HALO.az));
    fill('[data-l2="period"]', Math.round(HALO.period / 86400) + " days");
    fill('[data-l2="sse"]', sse[0].toFixed(1) + "° to " + sse[1].toFixed(1) + "°");
  }
  fillTable();

  /* ---------- labels with overlap avoidance ---------- */
  function placeLabels(labels, obstacles, ex, ey) {
    ctx.font = FONT; ctx.textBaseline = "middle";
    var placed = obstacles.slice();
    function fits(box, extra) {
      if (box.l < 4 || box.r > W - 4 || box.t < 64 || box.b > H - 4) { return false; }
      // extra keep-out circles, such as the globe: test the box point nearest each centre
      for (var e = 0; extra && e < extra.length; e++) {
        var c = extra[e];
        var nx = Math.max(box.l, Math.min(c.x, box.r)), ny = Math.max(box.t, Math.min(c.y, box.b));
        if ((nx - c.x) * (nx - c.x) + (ny - c.y) * (ny - c.y) < c.r * c.r) { return false; }
      }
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
      for (var n = 0; n < tries.length; n++) {
        var tx = tries[n][0], ty = tries[n][1];
        var ax = l.x + tx * gap, ay = l.y + ty * gap;
        var left = tx === 0 ? ax - w / 2 : tx > 0 ? ax : ax - w;
        var box = { l: left - 3, r: left + w + 3, t: ay - 8, b: ay + 8 };
        if (fits(box, l.avoid)) {
          placed.push(box);
          ctx.globalAlpha = l.alpha; ctx.fillStyle = l.color; ctx.textAlign = tx === 0 ? "center" : tx > 0 ? "left" : "right";
          ctx.fillText(l.text, ax, ay);
          return;
        }
      }
    });
  }

  /* ---------- main loop ---------- */
  var simT = 0, last = performance.now(), frame = 0;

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

    zoom += (zoomTarget - zoom) * Math.min(1, dt * 1.6);
    if (Math.abs(zoomTarget - zoom) < 0.0005) { zoom = zoomTarget; }
    var ze = smoothstep(zoom);
    sunMix += ((view === "sun" ? 1 : 0) - sunMix) * Math.min(1, dt * 3);
    if (Math.abs((view === "sun" ? 1 : 0) - sunMix) < 0.002) { sunMix = view === "sun" ? 1 : 0; }
    var keep = 1 - smoothstep(sunMix);   // how much of the 3D scene still shows while the Sun view fades in

    // camera: near view looks a little to one side of the Sun, far view looks across the Sun-Earth line
    var sunAz = Math.atan2(sun[1], sun[0]);
    var baseNear = sunAz + 1.05 - Math.PI, baseFar = sunAz - Math.PI / 2 + 0.25;
    var base = baseNear + wrapPi(baseFar - baseNear) * ze;
    if (!reduceMotion) { base += 0.08 * Math.sin(now * 0.00004); }
    var tAz = base + pointerX * 0.9;
    var tEl = Math.max(0.03, Math.min(1.25, lerp(0.42, 0.5, ze) - pointerY * 0.8));
    var ease = Math.min(1, dt * 2.5);
    camAz += wrapPi(tAz - camAz) * ease;
    camEl += (tEl - camEl) * ease;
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
    ctx.globalAlpha = dim * keep;
    if (keep > 0.01) { drawSun(sun); }

    var earth = project({ x: 0, y: 0, z: 0 });
    var rpx = Math.max(RE * scale, 3);
    var nearA = dim * (1 - ze) * keep, farA = dim * ze * keep;
    var labels = [], obstacles = [];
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

    // far scene behind Earth: Moon orbit, Sun-Earth line, halo
    if (farA > 0.02) {
      ctx.globalAlpha = farA * 0.5; ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var k = 0; k <= 120; k++) {
        var mp = project(moonAt(jd + k / 120 * 27.3217));
        if (k === 0) { ctx.moveTo(mp.x, mp.y); } else { ctx.lineTo(mp.x, mp.y); }
      }
      ctx.stroke();

      var l2p = project(F.L2);
      ctx.globalAlpha = farA * 0.4; ctx.setLineDash([3, 5]);
      ctx.beginPath(); ctx.moveTo(earth.x, earth.y); ctx.lineTo(l2p.x, l2p.y); ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = farA * 0.85; ctx.strokeStyle = GOLD; ctx.lineWidth = selected === ariel ? 1.6 : 1.1;
      ctx.beginPath();
      for (var h = 0; h <= 180; h++) {
        var hp = project(haloPoint(F, h / 180 * TAU));
        if (h === 0) { ctx.moveTo(hp.x, hp.y); } else { ctx.lineTo(hp.x, hp.y); }
      }
      ctx.stroke();

      ctx.globalAlpha = farA; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(l2p.x - 5, l2p.y); ctx.lineTo(l2p.x + 5, l2p.y); ctx.moveTo(l2p.x, l2p.y - 5); ctx.lineTo(l2p.x, l2p.y + 5); ctx.stroke();
      labels.push({ text: "Sun–Earth L2", x: l2p.x, y: l2p.y, alpha: farA * 0.85, color: INK, rank: 3, gap: 10 });

      var moon = moonAt(jd), mpp = project(moon), mr = Math.max(MOON_R * scale, 2.2);
      var mlit = dot(norm(v3(moon)), sun) < 0 ? 0.9 : 0.75;
      ctx.globalAlpha = farA; ctx.fillStyle = "rgba(220,220,214," + mlit + ")";
      ctx.beginPath(); ctx.arc(mpp.x, mpp.y, mr, 0, TAU); ctx.fill();
      labels.push({ text: "Moon", x: mpp.x, y: mpp.y, alpha: farA * 0.8, color: INK, rank: 4 });

      var ap = project(haloPoint(F, arielPhase(simT)));
      marker(ap.x, ap.y, GOLD, farA);
      if (selected === ariel) { brackets(ap.x, ap.y, farA); }
      labels.push({ text: "ARIEL, planned for 2031", x: ap.x, y: ap.y, alpha: farA, color: selected === ariel || hovered === ariel ? INK : "rgba(227,231,239,0.75)", rank: selected === ariel ? 0 : 2 });
      if (ze > 0.5) { targets.push({ x: ap.x, y: ap.y, obj: ariel }); targets.push({ x: earth.x, y: earth.y, id: "earth" }); }
      labels.push({ text: "Earth", x: earth.x, y: earth.y, alpha: farA * 0.85, color: INK, rank: 1, gap: rpx + 8 });
    }

    ctx.globalAlpha = dim * keep;
    if (keep > 0.01) { renderGlobe(earth.x, earth.y, rpx, sun, theta); }

    if (nearA > 0.02) {
      // Edmonton turns with the Earth
      var lonE = theta + EDMONTON.lon, cl = Math.cos(EDMONTON.lat);
      var ed = project({ x: RE * cl * Math.cos(lonE), y: RE * cl * Math.sin(lonE), z: RE * Math.sin(EDMONTON.lat) });
      if (ed.depth > 0) {
        ctx.globalAlpha = nearA; ctx.fillStyle = GOLD;
        ctx.beginPath(); ctx.arc(ed.x, ed.y, 2.2, 0, TAU); ctx.fill();
        labels.push({ text: "Edmonton, Canada", x: ed.x, y: ed.y, alpha: nearA, color: INK, rank: 9, gap: 7 });
      }

      sats.forEach(function (s, k) { strokeOrbit(paths[k], true, s === selected, s === hovered, nearA); });

      sats.forEach(function (s) {
        var p3 = stateAt(s, simT), p = project(p3);
        if (p.depth < 0 && Math.hypot(p.x - earth.x, p.y - earth.y) < rpx) { return; }
        var dark = inShadow(p3, sun), isSel = s === selected, isHov = s === hovered;
        marker(p.x, p.y, dark ? FROST : GOLD, nearA * (p.depth < 0 ? 0.6 : 1));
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
        labels.push({ text: s.name, x: p.x, y: p.y, alpha: nearA * (p.depth < 0 ? 0.6 : 1), color: isSel || isHov ? INK : "rgba(227,231,239,0.62)", rank: isSel ? 0 : isHov ? 1 : s.labelRank });
      });

      // pointer toward L2, which is far off this scale, roughly behind or in front of Earth from this angle
      var ax = -dot(sun, R), ay = dot(sun, U), am = Math.hypot(ax, ay);
      if (am < 0.12) { ax = -0.7; ay = 0.7; am = 1; }
      ax /= am; ay /= am;
      var len = rpx + sceneR * 0.32;
      var x0 = earth.x + ax * (rpx + 6), y0 = earth.y + ay * (rpx + 6), x1 = earth.x + ax * len, y1 = earth.y + ay * len;
      var isL2Hov = hovered && hovered.id === "l2link";
      ctx.globalAlpha = nearA * (isL2Hov ? 0.9 : 0.5); ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = nearA; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x1, y1, 2.5, 0, TAU); ctx.fill();
      // this label must stay off the globe; if it can't, the dotted pointer alone is enough
      var globeDisc = { x: earth.x, y: earth.y, r: rpx * 1.06 };
      labels.push({ text: "To ARIEL at L2", x: x1, y: y1, alpha: nearA * (isL2Hov ? 1 : 0.75), color: GOLD, rank: 6, gap: 9, avoid: [globeDisc] });
      if (ze < 0.5) { targets.push({ x: x1, y: y1, id: "l2link" }); }
    }

    if (sunMix > 0.5) { targets = []; }   // the Sun view has its own click targets
    if (sunMix > 0.01) { drawSunView(dim * smoothstep(sunMix), S, F, jd, labels); }

    // labels fade out once the page content scrolls over the sky
    var labelFade = Math.max(0, (dim - 0.35) / 0.65);
    if (labelFade > 0.02) {
      labels.forEach(function (l) { l.alpha *= labelFade; });
      placeLabels(labels, obstacles, earth.x, earth.y);
    }

    // true-scale bar (desktop hero, zoomed-out view only: up close the globe speaks for itself)
    if (dim > 0.9 && W > 900 && keep > 0.5 && ze > 0.5) {
      var barKm = ze > 0.5 ? 500000 : 5000, blen = barKm * scale;
      var bx = cx - blen / 2, by = Math.min(H - 24, cy + sceneR * 1.02);
      ctx.globalAlpha = dim * 0.8; ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + blen, by); ctx.lineTo(bx + blen, by - 4); ctx.stroke();
      ctx.fillStyle = INK; ctx.font = FONT; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText(barKm.toLocaleString("en-CA") + " km, true scale", bx + blen / 2, by - 7);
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
    view: function () { return view; },
    targets: function () { return targets.map(function (t) { return { x: t.x, y: t.y, id: (t.obj || t).id }; }); }
  };
})();
