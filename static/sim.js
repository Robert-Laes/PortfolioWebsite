/*
 * Orbit simulation behind the page.
 *
 * Near view: true-scale Earth with the ISS (latest CelesTrak elements) and three
 * reference orbits, propagated with Kepler's equation plus J2 secular drift.
 * Far view: the Moon's orbit, Sun-Earth L2 and an illustrative ARIEL halo orbit.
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
  var HALO = { ax: 250000, ay: 800000, az: 500000, period: 180 * 86400 }; // illustrative
  var NEAR_KM = 46500, FAR_KM = 980000;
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

  var aSSO = RE + 500, eSSO = 0.001, pSSO = aSSO * (1 - eSSO * eSSO);
  var nSSO = Math.sqrt(MU / Math.pow(aSSO, 3));
  var iSSO = Math.acos(-(TAU / TROPICAL_YEAR) / (1.5 * nSSO * J2 * Math.pow(RE / pSSO, 2)));
  var aMolniya = Math.cbrt(MU * Math.pow(SIDEREAL_DAY / 2 / TAU, 2));
  var aGEO = Math.cbrt(MU / (WE * WE));

  var iss = orbit({
    id: "iss", name: "ISS", labelRank: 2, kind: "orbit",
    desc: "Loading the latest ISS elements from CelesTrak…",
    a: RE + 415, e: 0.0004, i: 51.64 * DEG, raan: 40 * DEG, argp: 90 * DEG, m0: 0
  });
  var sats = [
    iss,
    orbit({
      id: "sso", name: "Sun-synchronous", labelRank: 5, kind: "orbit",
      desc: "Tilted just past polar so J2 turns the orbit plane once a year, keeping pace with the Sun. It crosses the equator southbound at 10:30 local time.",
      a: aSSO, e: eSSO, i: iSSO, raan: sunRA0 + (22.5 - 12) * 15 * DEG, argp: 90 * DEG, m0: 2.0
    }),
    orbit({
      id: "mol", name: "Molniya", labelRank: 3, kind: "orbit",
      desc: "A 12-hour orbit at the critical inclination, where J2 leaves the apogee parked over the northern hemisphere.",
      a: aMolniya, e: 0.74, i: Math.acos(Math.sqrt(0.2)), raan: 300 * DEG, argp: 270 * DEG, m0: Math.PI * 0.8
    }),
    orbit({
      id: "geo", name: "Geostationary", labelRank: 4, kind: "orbit",
      desc: "One orbit per sidereal day, so it hangs over Edmonton's longitude, 113.5° W.",
      a: aGEO, e: 0, i: 0, raan: 0, argp: 0, m0: gmst(jd0) + EDMONTON.lon
    })
  ];
  var ariel = {
    id: "ariel", name: "ARIEL", labelRank: 2, kind: "l2",
    desc: "ESA's exoplanet telescope, planned to launch in 2029 on Ariane 6 into a large, eclipse-free halo orbit around Sun–Earth L2. The halo drawn here is illustrative, sized so the Sun–spacecraft–Earth angle reaches about 30°, as ESA describes."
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

  /* ---------- live ISS elements (fetched by the Flask server from CelesTrak) ---------- */
  iss.live = null;
  function applyIss(rec) {
    var revPerDay = Number(rec.MEAN_MOTION);
    if (!(revPerDay > 14 && revPerDay < 17)) { throw new Error("bad elements"); }
    var n = revPerDay * TAU / 86400;
    var epochText = String(rec.EPOCH);
    var epochMs = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(epochText) ? epochText : epochText + "Z");
    if (!isFinite(epochMs)) { throw new Error("bad epoch"); }
    iss.a = Math.cbrt(MU / (n * n));
    iss.e = Number(rec.ECCENTRICITY);
    iss.i = Number(rec.INCLINATION) * DEG;
    orbit(iss);
    var dt0 = (startMs - epochMs) / 1000; // shift epoch elements to the page's start time
    iss.raan = Number(rec.RA_OF_ASC_NODE) * DEG + iss.dRaan * dt0;
    iss.argp = Number(rec.ARG_OF_PERICENTER) * DEG + iss.dArgp * dt0;
    iss.m0 = Number(rec.MEAN_ANOMALY) * DEG + iss.n * dt0;
    iss.live = { epochMs: epochMs };
    var hours = Math.max(0, Math.round((Date.now() - epochMs) / 3600000));
    iss.desc = "Latest CelesTrak elements, " + hours + " h old. This page propagates them with Kepler and J2, not SGP4, and ignores drag, so expect tens of kilometres of error, growing as the elements age.";
    fillTable();
    if (selected === iss) { select(iss); }
  }
  function issFallback() {
    iss.desc = "CelesTrak was unreachable, so this is a representative ISS orbit: 415 km, inclined 51.64°.";
    if (selected === iss) { select(iss); }
  }
  if (window.fetch) {
    fetch("/api/iss").then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
      .then(applyIss).catch(issFallback);
  } else { issFallback(); }

  /* ---------- view ---------- */
  var W = 0, H = 0, dpr = 1;
  var cx = 0, cy = 0, scale = 1, dim = 1, sceneR = 1;
  var focus = [0, 0, 0];
  var zoom = 0, zoomTarget = 0;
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

  function layout(ze, F) {
    var desk = W > 900;
    var p = Math.min(1, Math.max(0, window.scrollY / (H * 0.85)));
    var heroX = desk ? 0.7 * W : 0.5 * W;
    var heroY = desk ? 0.5 * H : 0.29 * H;
    var heroR = desk ? Math.min(0.25 * W, 0.41 * H) : Math.min(0.44 * W, 0.22 * H);
    var restR = Math.min(0.42 * W, 0.42 * H);
    cx = lerp(heroX, 0.5 * W, p);
    cy = lerp(heroY, 0.5 * H, p);
    sceneR = lerp(heroR, restR, p);
    var km = Math.exp(lerp(Math.log(NEAR_KM), Math.log(FAR_KM), ze));
    scale = sceneR / km;
    focus = [F.L2.x * 0.5 * ze, F.L2.y * 0.5 * ze, F.L2.z * 0.5 * ze];
    dim = lerp(1, 0.42, p);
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
    var size = Math.max(12, Math.min(260, Math.round(2 * rpx * dpr)));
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
      ctx.lineWidth = Math.max(1, rpx * 0.035);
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

  /* ---------- interaction ---------- */
  var BLOCKING = "a, button, input, textarea, select, dialog, .hud, .nav, .page, .hero-text";
  var pointer = { x: -1, y: -1, free: false };
  var hovered = null, selected = iss, lastNear = iss;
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
    else { select(hovered.obj, true); }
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

  function select(obj, fromClick) {
    selected = obj;
    if (obj.kind === "orbit") { lastNear = obj; }
    zoomTarget = obj.kind === "l2" ? 1 : 0;
    setText("hudName", obj.name);
    setText("hudDesc", obj.desc);
    if ($("gridOrbit")) { $("gridOrbit").hidden = obj.kind === "l2"; $("gridL2").hidden = obj.kind !== "l2"; }
    if (hud) {
      hud.querySelectorAll("[data-view]").forEach(function (b) {
        b.setAttribute("aria-pressed", (b.getAttribute("data-view") === "far") === (obj.kind === "l2") ? "true" : "false");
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
      b.addEventListener("click", function () { select(b.getAttribute("data-view") === "far" ? ariel : lastNear); });
    });
    setWarpButtons();
    select(selected);
  }
  window.addEventListener("orbitview", function (e) { select(e.detail === "far" ? ariel : lastNear, true); });

  function updateHud(t, S, F) {
    if (!hud) { return; }
    setText("hudTime", new Date(startMs + t * 1000).toISOString().slice(0, 19).replace("T", " ") + " UTC" + (live ? ", live" : ""));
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
      setText("hL2Dist", millions(F.dist));
      setText("hSSE", (ang / DEG).toFixed(1) + "°");
      setText("hudMini", millions(dE) + " from Earth, planned orbit");
      return;
    }
    var s = selected, el = elementsAt(s, t), p = stateAt(s, t);
    var v = Math.sqrt(MU * (2 / p.r - 1 / s.a));
    var circEq = s.i === 0 && s.e === 0;
    var dark = inShadow(p, sun);
    setText("hAlt", km(p.r - RE));
    setText("hVel", v.toFixed(2) + " km/s");
    setText("hPer", period(s.T));
    setText("hA", km(s.a));
    setText("hE", s.e.toFixed(4));
    setText("hI", deg(s.i));
    setText("hRaan", circEq ? "n/a" : deg(((el.raan % TAU) + TAU) % TAU, 1));
    setText("hArgp", circEq ? "n/a" : deg(((el.argp % TAU) + TAU) % TAU, 1));
    setText("hNu", deg(((p.nu % TAU) + TAU) % TAU, 1));
    setText("hNode", perDay(s, s.dRaan));
    setText("hApse", perDay(s, s.dArgp));
    setText("hBeta", signed(betaAngle(s, el, sun) / DEG, 1) + "°");
    setText("hEcl", Math.round(eclipseFraction(s, el, sun) * 100) + "% of each orbit");
    setText("hStatus", dark ? "In Earth's shadow" : "In sunlight");
    $("hStatus").className = dark ? "shade" : "sun";
    setText("hudMini", km(p.r - RE) + ", " + v.toFixed(2) + " km/s, " + (dark ? "in Earth's shadow" : "in sunlight"));
  }

  function fillTable() {
    sats.forEach(function (s) {
      function fill(f, text) { var c = document.querySelector('[data-orb="' + s.id + '"][data-f="' + f + '"]'); if (c) { c.textContent = text; } }
      fill("alt", s.e > 0.01 ? km(s.perigee).replace(" km", "") + " to " + km(s.apogee) : km((s.perigee + s.apogee) / 2));
      fill("a", km(s.a));
      fill("inc", deg(s.i));
      fill("per", period(s.T));
      fill("node", perDay(s, s.dRaan));
      fill("apse", perDay(s, s.dArgp));
    });
    var l2 = document.querySelector('[data-l2="dist"]');
    if (l2) { l2.textContent = millions(GAMMA * sun0.km); }
  }
  fillTable();

  /* ---------- labels with overlap avoidance ---------- */
  function placeLabels(labels, obstacles, ex, ey) {
    ctx.font = FONT; ctx.textBaseline = "middle";
    var placed = obstacles.slice();
    function fits(box) {
      if (box.l < 4 || box.r > W - 4 || box.t < 64 || box.b > H - 4) { return false; }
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
      var tries = [[dx, dy], [-dx, -dy], [dx >= 0 ? -1 : 1, 0], [0, -1]];
      for (var n = 0; n < tries.length; n++) {
        var tx = tries[n][0], ty = tries[n][1];
        var ax = l.x + tx * gap, ay = l.y + ty * gap;
        var left = tx >= 0 ? ax : ax - w;
        var box = { l: left - 3, r: left + w + 3, t: ay - 8, b: ay + 8 };
        if (fits(box)) {
          placed.push(box);
          ctx.globalAlpha = l.alpha; ctx.fillStyle = l.color; ctx.textAlign = tx >= 0 ? "left" : "right";
          ctx.fillText(l.text, ax, ay);
          return;
        }
      }
    });
  }

  /* ---------- main loop ---------- */
  var simT = live ? 0 : 0, last = performance.now(), frame = 0;

  function draw(now) {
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

    // camera: near view looks a little to one side of the Sun, far view looks across the Sun-Earth line
    var sunAz = Math.atan2(sun[1], sun[0]);
    var baseNear = sunAz + 0.14 - Math.PI, baseFar = sunAz - Math.PI / 2 + 0.25;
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
    ctx.globalAlpha = dim;
    drawSun(sun);

    var earth = project({ x: 0, y: 0, z: 0 });
    var rpx = Math.max(RE * scale, 3);
    var nearA = dim * (1 - ze), farA = dim * ze;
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
      labels.push({ text: "ARIEL, planned for 2029", x: ap.x, y: ap.y, alpha: farA, color: selected === ariel || hovered === ariel ? INK : "rgba(227,231,239,0.75)", rank: selected === ariel ? 0 : 2 });
      if (ze > 0.5) { targets.push({ x: ap.x, y: ap.y, obj: ariel }); targets.push({ x: earth.x, y: earth.y, id: "earth" }); }
      labels.push({ text: "Earth", x: earth.x, y: earth.y, alpha: farA * 0.85, color: INK, rank: 1, gap: rpx + 8 });
    }

    ctx.globalAlpha = dim;
    renderGlobe(earth.x, earth.y, rpx, sun, theta);

    if (nearA > 0.02) {
      // Edmonton turns with the Earth
      var lonE = theta + EDMONTON.lon, cl = Math.cos(EDMONTON.lat);
      var ed = project({ x: RE * cl * Math.cos(lonE), y: RE * cl * Math.sin(lonE), z: RE * Math.sin(EDMONTON.lat) });
      if (ed.depth > 0) {
        ctx.globalAlpha = nearA; ctx.fillStyle = GOLD;
        ctx.beginPath(); ctx.arc(ed.x, ed.y, 2.2, 0, TAU); ctx.fill();
        labels.push({ text: "Edmonton", x: ed.x, y: ed.y, alpha: nearA, color: INK, rank: 9, gap: 7 });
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
      var len = sceneR * 0.5;
      var x0 = earth.x + ax * (rpx + 6), y0 = earth.y + ay * (rpx + 6), x1 = earth.x + ax * len, y1 = earth.y + ay * len;
      var isL2Hov = hovered && hovered.id === "l2link";
      ctx.globalAlpha = nearA * (isL2Hov ? 0.9 : 0.5); ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = nearA; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x1, y1, 2.5, 0, TAU); ctx.fill();
      labels.push({ text: "To ARIEL at L2, 1.5 million km", x: x1, y: y1, alpha: nearA * (isL2Hov ? 1 : 0.75), color: GOLD, rank: 6, gap: 9 });
      if (ze < 0.5) { targets.push({ x: x1, y: y1, id: "l2link" }); }
    }

    // labels fade out once the page content scrolls over the sky
    var labelFade = Math.max(0, (dim - 0.6) / 0.4);
    if (labelFade > 0.02) {
      labels.forEach(function (l) { l.alpha *= labelFade; });
      placeLabels(labels, obstacles, earth.x, earth.y);
    }

    // true-scale bar (desktop hero only)
    if (dim > 0.9 && W > 900) {
      var barKm = ze > 0.5 ? 500000 : 10000, blen = barKm * scale;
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
    sats: sats, iss: iss,
    l2DistanceKm: function () { return GAMMA * sunAt(jd0 + simT / 86400).km; },
    moonDistanceKm: function () { var m = moonAt(jd0 + simT / 86400); return Math.hypot(m.x, m.y, m.z); },
    gamma: GAMMA,
    time: function () { return simT; },
    zoom: function () { return zoom; }
  };
})();
