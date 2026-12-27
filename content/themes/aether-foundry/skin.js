// Aether Foundry: steampunk. Copper boilers, brass gauges, blue-green aether lightning; clockwork raiders.
// Towers: draw(x, s, lvl, ang, now, K) at the tile centre (s = tile size, aim = ang).
// Enemies are side views facing +x (side: true): the game mirrors them when they walk left.
'use strict';
(function () {
  const K = ART.kit, { TAU, C, E, RR, P, L, glow, rgba, hash } = K;
  const CU = '#b8682e', CU2 = '#d88a4a', CUD = '#7a4220', BR = '#c8a050', BRD = '#8a6a2a', IRON = '#3a2a1e', AE = '#7fe0c8', AEL = '#e8fff8', STEAM = '235,235,225';

  // ---------- shared tower parts ----------
  function boiler(x, s, lvl, now, r) { // a riveted copper boiler plate every tower stands on
    r = r || 0.42;
    K.shadow(x, s, r + 0.02);
    x.fillStyle = CUD; C(x, 0, 0, r * s);
    const g = x.createRadialGradient(-0.12 * s, -0.12 * s, 0.02 * s, 0, 0, r * s); g.addColorStop(0, '#f0a060'); g.addColorStop(1, '#a0521e');
    x.fillStyle = g; C(x, 0, 0, (r - 0.04) * s);
    x.fillStyle = '#5a2e14'; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; C(x, Math.cos(a) * (r - 0.08) * s, Math.sin(a) * (r - 0.08) * s, 0.022 * s); }
    for (let i = 0; i < lvl; i++) { x.fillStyle = BR; C(x, (-0.08 + i * 0.08) * s, (r - 0.08) * s, 0.03 * s); } // brass level studs
  }
  function gauge(x, s, gx, gy, now, ph) {
    x.fillStyle = BR; C(x, gx * s, gy * s, 0.09 * s); x.fillStyle = '#f4ead0'; C(x, gx * s, gy * s, 0.07 * s);
    const na = -2.6 + (0.5 + 0.5 * Math.sin(now / 400 + ph)) * 2.2; x.strokeStyle = '#a02010'; x.lineWidth = 0.015 * s;
    L(x, gx * s, gy * s, (gx + Math.cos(na) * 0.06) * s, (gy + Math.sin(na) * 0.06) * s);
  }
  function steam(x, s, sx, sy, now, n, rate) {
    for (let k = 0; k < n; k++) { const t = (now / (rate || 1200) + k / n) % 1; x.fillStyle = `rgba(${STEAM},${0.35 * (1 - t)})`; C(x, (sx + t * 0.12) * s, (sy - t * 0.55) * s, (0.05 + t * 0.12) * s); }
  }
  function chimney(x, s, cx, cy, now) { x.fillStyle = IRON; C(x, cx * s, cy * s, 0.07 * s); x.fillStyle = '#1a1410'; C(x, cx * s, cy * s, 0.045 * s); steam(x, s, cx, cy, now, 3); }
  const bands = (x, s, x0, x1, n, h, col) => { x.fillStyle = col || CU2; for (let k = 0; k < n; k++) x.fillRect((x0 + k * (x1 - x0) / n) * s, -h * s, 0.035 * s, 2 * h * s); };

  const towers = {
    // Brass Repeater: a hand-cranked gatling with a drum magazine; 3, 4 then 6 barrels, and a steam boiler at level 3
    pulse: { reach: 0.6, draw(x, s, lvl, ang, now) {
      boiler(x, s, lvl, now);
      gauge(x, s, -0.22, 0.24, now, 0);
      x.save(); x.rotate(ang);
      const nb = [3, 4, 6][lvl], len = (0.52 + lvl * 0.04) * s, sp = now / 40;
      const hw = 0.1 + lvl * 0.025;
      x.fillStyle = IRON; x.fillRect(0.05 * s, -hw * s, len, 2 * hw * s);
      for (let b = 0; b < nb; b++) { const a = sp + b * TAU / nb, oy = Math.sin(a) * (hw - 0.03) * s; if (Math.cos(a) < 0) continue; x.fillStyle = Math.cos(a) > 0.6 ? '#e8c070' : BRD; x.fillRect(0.1 * s, oy - 0.018 * s, len - 0.04 * s, 0.036 * s); }
      x.fillStyle = BR; x.fillRect(0.12 * s, -(hw + 0.01) * s, 0.05 * s, 2 * (hw + 0.01) * s); x.fillRect(len - 0.02 * s, -(hw + 0.01) * s, 0.06 * s, 2 * (hw + 0.01) * s);
      if (lvl >= 2) { x.fillStyle = BRD; C(x, -0.02 * s, 0.2 * s, 0.1 * s); x.fillStyle = BR; C(x, -0.02 * s, 0.2 * s, 0.075 * s); x.fillStyle = BRD; C(x, -0.02 * s, 0.2 * s, 0.028 * s); }
      x.fillStyle = BRD; C(x, -0.02 * s, -0.2 * s, 0.11 * s); x.fillStyle = BR; C(x, -0.02 * s, -0.2 * s, 0.085 * s); x.fillStyle = BRD; C(x, -0.02 * s, -0.2 * s, 0.03 * s); // drum magazine
      if (lvl < 2) { x.strokeStyle = IRON; x.lineWidth = 0.03 * s; L(x, -0.1 * s, 0.1 * s, -0.24 * s, 0.18 * s); x.fillStyle = '#5a3a1e'; C(x, -0.24 * s, 0.18 * s, 0.035 * s); } // crank, replaced by a second drum
      x.restore();
      x.fillStyle = BR; C(x, 0, 0, 0.08 * s); x.fillStyle = BRD; C(x, 0, 0, 0.04 * s);
      if (lvl >= 1) chimney(x, s, 0.24, 0.2, now);
      if (lvl >= 2) gauge(x, s, 0.04, 0.3, now, 2);
    } },

    // Tesla Coilgun: coil-wound barrel, aether dome with arcs; pipes + second gauge at level 2, twin arcing spires at level 3
    arc: { reach: 0.6, draw(x, s, lvl, ang, now) {
      boiler(x, s, lvl, now);
      if (lvl >= 1) {
        x.strokeStyle = BR; x.lineWidth = 0.06 * s; x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath(); x.moveTo(-0.36 * s, 0.2 * s); x.lineTo(-0.5 * s, 0.2 * s); x.lineTo(-0.5 * s, -0.25 * s); x.lineTo(-0.3 * s, -0.25 * s); x.stroke();
      }
      gauge(x, s, -0.2, 0.25, now, 0); if (lvl >= 1) gauge(x, s, 0.05, 0.32, now, 2);
      x.save(); x.rotate(ang);
      const len = (0.55 + lvl * 0.04) * s, nc = 5 + lvl;
      x.fillStyle = IRON; x.fillRect(0, -0.07 * s, len, 0.14 * s);
      x.fillStyle = rgba(AE, 0.6 + 0.3 * Math.sin(now / 60)); x.fillRect(0.05 * s, -0.02 * s, len - 0.05 * s, 0.04 * s);
      x.fillStyle = CU2; for (let k = 0; k < nc; k++) x.fillRect(0.1 * s + k * (len - 0.16 * s) / nc, -0.09 * s, 0.035 * s, 0.18 * s);
      x.fillStyle = BR; x.fillRect(len - 0.04 * s, -0.1 * s, 0.06 * s, 0.2 * s);
      x.restore();
      glow(x, 0, 0, 0.3 * s, AE, 0.5); x.fillStyle = 'rgba(180,255,240,.55)'; C(x, 0, 0, 0.13 * s);
      x.strokeStyle = AEL; x.lineWidth = 0.012 * s; for (let k = 0; k < 2; k++) { const a = Math.random() * TAU; K.jag(x, 0, 0, Math.cos(a) * 0.12 * s, Math.sin(a) * 0.12 * s, 4, 0.04 * s); }
      x.strokeStyle = BR; x.lineWidth = 0.025 * s; x.beginPath(); x.arc(0, 0, 0.13 * s, 0, TAU); x.stroke();
      if (lvl >= 2) {
        for (const px of [-0.3, 0.3]) { x.fillStyle = IRON; x.fillRect((px - 0.025) * s, -0.32 * s, 0.05 * s, 0.14 * s); glow(x, px * s, -0.32 * s, 0.12 * s, AE, 0.6); x.fillStyle = CU2; C(x, px * s, -0.32 * s, 0.055 * s); }
        if (Math.sin(now / 45) > -0.4) { x.strokeStyle = 'rgba(200,255,245,.95)'; x.lineWidth = 0.015 * s; K.jag(x, -0.3 * s, -0.32 * s, 0.3 * s, -0.32 * s, 8, 0.12 * s); }
      }
      if (lvl >= 1) steam(x, s, 0.3, 0.25, now, 3);
    } },

    // Chrono Regulator: a great clock face whose ticking slows the world; 1, 2 then 3 driving gears
    stasis: { draw(x, s, lvl, ang, now) {
      boiler(x, s, lvl, now);
      const gears = [[0.3, -0.24, 0.14], [-0.3, -0.24, 0.12], [0.3, 0.25, 0.12]];
      for (let i = 0; i <= lvl; i++) { const [gx, gy, gr] = gears[i]; x.save(); x.translate(gx * s, gy * s); x.fillStyle = i % 2 ? BR : CU2; K.gear(x, gr * s, 8, (i % 2 ? -1 : 1) * now / 800); x.fillStyle = IRON; C(x, 0, 0, gr * 0.3 * s); x.restore(); }
      x.fillStyle = BR; C(x, 0, 0, 0.25 * s); x.fillStyle = '#f4ead0'; C(x, 0, 0, 0.21 * s);
      x.strokeStyle = IRON; x.lineWidth = 0.012 * s; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; L(x, Math.cos(a) * 0.17 * s, Math.sin(a) * 0.17 * s, Math.cos(a) * 0.2 * s, Math.sin(a) * 0.2 * s); }
      const tick = Math.floor(now / 500);
      x.lineWidth = 0.025 * s; x.lineCap = 'round'; L(x, 0, 0, Math.cos(tick * TAU / 60 - TAU / 4) * 0.17 * s, Math.sin(tick * TAU / 60 - TAU / 4) * 0.17 * s);
      x.lineWidth = 0.035 * s; L(x, 0, 0, Math.cos(now / 6000) * 0.11 * s, Math.sin(now / 6000) * 0.11 * s);
      x.fillStyle = BRD; C(x, 0, 0, 0.025 * s);
      x.lineWidth = 0.02 * s; for (let k = 0; k < 2; k++) { const t = (now / 1600 + k / 2) % 1; x.strokeStyle = rgba(AE, 0.7 * (1 - t)); x.beginPath(); x.arc(0, 0, (0.22 + t * 0.2) * s, 0, TAU); x.stroke(); }
    } },

    // Boiler Mortar: a squat bronze tube over a glowing firebox; more bands, then a second stack
    mortar: { reach: 0.4, draw(x, s, lvl, ang, now) {
      boiler(x, s, lvl, now);
      const fire = 0.6 + 0.3 * Math.sin(now / 90) + 0.1 * Math.sin(now / 37);
      x.save(); x.rotate(ang);
      x.fillStyle = IRON; RR(x, -0.34 * s, -0.12 * s, 0.16 * s, 0.24 * s, 0.03 * s); x.fill();
      glow(x, -0.3 * s, 0, 0.2 * s, '#ff7a2a', 0.7 * fire); x.fillStyle = `rgba(255,${120 + fire * 80 | 0},40,1)`; x.fillRect(-0.31 * s, -0.07 * s, 0.08 * s, 0.14 * s);
      const w = (0.17 + lvl * 0.025) * s;
      x.fillStyle = '#8a5a2a'; RR(x, -0.18 * s, -w, 0.52 * s, 2 * w, w * 0.6); x.fill();
      const g = x.createLinearGradient(0, -w, 0, w); g.addColorStop(0, 'rgba(255,220,160,.45)'); g.addColorStop(0.5, 'rgba(255,220,160,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = g; RR(x, -0.18 * s, -w, 0.52 * s, 2 * w, w * 0.6); x.fill();
      bands(x, s, -0.1, 0.25, 2 + lvl, w / s + 0.01, BR);
      x.fillStyle = BR; C(x, 0.34 * s, 0, w * 0.95); x.fillStyle = '#1a1008'; C(x, 0.34 * s, 0, w * 0.7);
      x.restore();
      chimney(x, s, -0.26, -0.26, now); if (lvl >= 2) chimney(x, s, 0.27, -0.25, now + 400);
    } },

    // Brass Longgun: a long rifled barrel with a telescopic sight; cooling fins, then an aether capacitor
    lance: { reach: 0.85, draw(x, s, lvl, ang, now) {
      boiler(x, s, lvl, now, 0.38);
      x.save(); x.rotate(ang);
      const len = (0.8 + lvl * 0.05) * s;
      x.fillStyle = '#5a3a1e'; RR(x, -0.32 * s, -0.07 * s, 0.4 * s, 0.14 * s, 0.05 * s); x.fill(); // stock
      x.fillStyle = IRON; x.fillRect(0, -0.04 * s, len, 0.08 * s);
      x.fillStyle = BRD; x.fillRect(0, -0.04 * s, len, 0.015 * s);
      if (lvl >= 1) { x.fillStyle = CU2; for (let k = 0; k < 6; k++) x.fillRect((0.25 + k * 0.06) * s, -0.07 * s, 0.025 * s, 0.14 * s); }
      x.fillStyle = BR; x.fillRect(len - 0.06 * s, -0.055 * s, 0.08 * s, 0.11 * s);
      x.fillStyle = BRD; x.fillRect(-0.05 * s, -0.13 * s, 0.34 * s, 0.05 * s); x.fillStyle = BR; x.fillRect(-0.07 * s, -0.14 * s, 0.05 * s, 0.07 * s); x.fillRect(0.27 * s, -0.145 * s, 0.05 * s, 0.08 * s); // scope
      if (Math.sin(now / 700) > 0.9) { x.fillStyle = '#ffffff'; C(x, 0.32 * s, -0.105 * s, 0.02 * s); }
      if (lvl >= 2) { glow(x, -0.12 * s, 0.12 * s, 0.14 * s, AE, 0.6); x.fillStyle = 'rgba(180,255,240,.7)'; RR(x, -0.2 * s, 0.07 * s, 0.16 * s, 0.1 * s, 0.03 * s); x.fill(); x.strokeStyle = AEL; x.lineWidth = 0.01 * s; K.jag(x, -0.18 * s, 0.12 * s, -0.06 * s, 0.12 * s, 4, 0.04 * s); }
      x.restore();
      gauge(x, s, -0.2, 0.22, now, 1);
    } },

    // Pepperbox Battery: a revolving ring of short barrels that throws shot into the sky; a second ring at level 3
    flak: { reach: 0.42, draw(x, s, lvl, ang, now) {
      boiler(x, s, lvl, now);
      x.save(); x.rotate(ang);
      x.fillStyle = IRON; x.fillRect(0, -0.16 * s, 0.38 * s, 0.32 * s);
      x.fillStyle = BR; x.fillRect(0.32 * s, -0.17 * s, 0.06 * s, 0.34 * s);
      x.restore();
      const rings = lvl >= 2 ? 2 : 1, n = 6 + lvl * 2;
      for (let rg = 0; rg < rings; rg++) {
        const rr = (0.2 - rg * 0.09) * s, rot = (rg ? -1 : 1) * now / 300;
        for (let i = 0; i < n - rg * 3; i++) { const a = rot + i * TAU / (n - rg * 3), bx = Math.cos(a) * rr, by = Math.sin(a) * rr; x.fillStyle = BRD; C(x, bx, by, 0.055 * s); x.fillStyle = '#1a1008'; C(x, bx, by, 0.032 * s); }
      }
      x.fillStyle = CU2; C(x, 0, 0, 0.06 * s); x.fillStyle = BR; C(x, 0, 0, 0.03 * s);
      if (lvl >= 1) steam(x, s, -0.25, 0.2, now, 3, 900);
    } },
  };

  // ---------- enemies (side views, facing +x) ----------
  const ground = (x, r, w, y) => { x.fillStyle = 'rgba(0,0,0,.25)'; E(x, 0, (y || 0.85) * r, (w || 0.7) * r, 0.14 * r); };
  const goggle = (x, r, gx, gy, gr) => { x.fillStyle = BR; C(x, gx * r, gy * r, gr * r); x.fillStyle = AE; C(x, gx * r, gy * r, gr * 0.66 * r); glow(x, gx * r, gy * r, gr * 2 * r, AE, 0.4); x.fillStyle = '#fff'; C(x, (gx - gr * 0.25) * r, (gy - gr * 0.25) * r, gr * 0.2 * r); };
  const puff = (x, r, sx, sy, now, n) => { for (let k = 0; k < n; k++) { const t = (now / 700 + k / n) % 1; x.fillStyle = `rgba(${STEAM},${0.4 * (1 - t)})`; C(x, (sx - t * 0.5) * r, (sy - t * 0.8) * r, (0.1 + t * 0.25) * r); } };

  const enemies = {
    // Dirigibot: a copper gas-bag with tail fins, a brass gondola and a buzzing propeller
    drone: { side: true, draw(x, r, now, o) {
      const bob = Math.sin(now / 350 + o.id) * 0.1 * r;
      ground(x, r, 0.7, 1.0);
      x.translate(0, bob - 0.3 * r);
      x.strokeStyle = '#5a4030'; x.lineWidth = 0.04 * r; L(x, -0.4 * r, 0.4 * r, -0.3 * r, 0.75 * r); L(x, 0.4 * r, 0.4 * r, 0.3 * r, 0.75 * r);
      x.fillStyle = BR; RR(x, -0.4 * r, 0.7 * r, 0.8 * r, 0.3 * r, 0.08 * r); x.fill();
      glow(x, 0.1 * r, 0.85 * r, 0.25 * r, AE, 0.6); x.fillStyle = AE; C(x, 0.1 * r, 0.85 * r, 0.07 * r);
      x.save(); x.translate(-0.5 * r, 0.85 * r); x.scale(1, Math.sin(now / 25)); x.fillStyle = 'rgba(230,230,230,.8)'; E(x, 0, 0, 0.06 * r, 0.32 * r); x.restore();
      x.fillStyle = '#8a4a2a'; P(x, [[-0.85 * r, -0.1 * r], [-1.35 * r, -0.55 * r], [-1.2 * r, 0]]); x.fill(); P(x, [[-0.85 * r, 0.1 * r], [-1.35 * r, 0.5 * r], [-1.2 * r, 0]]); x.fill();
      x.fillStyle = '#b8704a'; E(x, 0, 0, 1.05 * r, 0.6 * r);
      x.strokeStyle = '#8a4a2a'; x.lineWidth = 0.05 * r; x.beginPath(); x.ellipse(0, 0, 0.5 * r, 0.6 * r, 0, 0, TAU); x.stroke(); L(x, -1.05 * r, 0, 1.05 * r, 0);
      x.fillStyle = 'rgba(255,230,200,.35)'; E(x, -0.3 * r, -0.32 * r, 0.4 * r, 0.13 * r, -0.2);
      x.fillStyle = IRON; x.fillRect(0.45 * r, -0.17 * r, 0.55 * r, 0.1 * r);
      goggle(x, r, 0.75, -0.12, 0.21);
    } },

    // Clockwork Scuttler: a wind-up brass beetle on six clicking legs, key turning on its back
    skitter: { side: true, draw(x, r, now, o) {
      const t = now / 50 + o.id;
      ground(x, r, 0.8, 0.75);
      x.strokeStyle = IRON; x.lineWidth = 0.09 * r; x.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const k = Math.sin(t + i * 2.1) * 0.18, bx = (-0.45 + i * 0.45) * r; x.beginPath(); x.moveTo(bx, 0.1 * r); x.lineTo(bx + (k + 0.15) * r, 0.4 * r); x.lineTo(bx + k * r, 0.72 * r); x.stroke(); }
      x.fillStyle = CU; x.beginPath(); x.ellipse(0, 0.1 * r, 0.8 * r, 0.6 * r, 0, Math.PI, 0); x.fill();
      x.fillStyle = BRD; x.fillRect(-0.82 * r, 0.05 * r, 1.64 * r, 0.12 * r);
      x.strokeStyle = BRD; x.lineWidth = 0.04 * r; for (const a of [-0.35, 0, 0.35]) L(x, a * r, 0.05 * r, a * 1.2 * r, -0.45 * r);
      x.fillStyle = 'rgba(255,220,160,.35)'; E(x, -0.25 * r, -0.3 * r, 0.3 * r, 0.1 * r, -0.3);
      x.fillStyle = BR; C(x, 0.85 * r, 0, 0.25 * r); goggle(x, r, 0.92, -0.03, 0.12);
      x.save(); x.translate(-0.05 * r, -0.55 * r); x.scale(Math.cos(now / 120 + o.id), 1); x.strokeStyle = BR; x.lineWidth = 0.07 * r;
      x.beginPath(); x.ellipse(-0.18 * r, -0.12 * r, 0.14 * r, 0.1 * r, 0, 0, TAU); x.stroke(); x.beginPath(); x.ellipse(0.18 * r, -0.12 * r, 0.14 * r, 0.1 * r, 0, 0, TAU); x.stroke(); x.restore();
      x.strokeStyle = BR; x.lineWidth = 0.06 * r; L(x, -0.05 * r, -0.4 * r, -0.05 * r, -0.62 * r);
    } },

    // Steam Juggernaut: a riveted boiler tank on treads with a ram and a smoking stack
    brute: { side: true, draw(x, r, now, o) {
      ground(x, r, 1.0, 0.85);
      const jig = Math.sin(now / 60 + o.id) * 0.02 * r; x.translate(0, jig);
      x.fillStyle = '#2a2018'; RR(x, -0.95 * r, 0.35 * r, 1.9 * r, 0.45 * r, 0.22 * r); x.fill();
      x.fillStyle = '#4a3a2a'; for (let i = 0; i < 5; i++) C(x, (-0.72 + i * 0.36) * r, 0.58 * r, 0.14 * r);
      x.fillStyle = '#6a5a4a'; const tr = (now / 80) % 1; for (let i = 0; i < 10; i++) x.fillRect((-0.9 + (i + tr) * 0.18) * r, 0.33 * r, 0.06 * r, 0.06 * r);
      x.fillStyle = CU; RR(x, -0.85 * r, -0.4 * r, 1.45 * r, 0.8 * r, 0.25 * r); x.fill();
      x.fillStyle = 'rgba(255,220,160,.3)'; x.fillRect(-0.7 * r, -0.33 * r, 1.15 * r, 0.1 * r);
      x.fillStyle = BRD; for (const bx of [-0.5, -0.1, 0.3]) x.fillRect(bx * r, -0.4 * r, 0.07 * r, 0.8 * r);
      x.fillStyle = '#5a2e14'; for (let i = 0; i < 7; i++) C(x, (-0.7 + i * 0.2) * r, 0.25 * r, 0.03 * r);
      x.fillStyle = '#5a5048'; P(x, [[0.6 * r, -0.3 * r], [1.15 * r, 0.2 * r], [1.15 * r, 0.5 * r], [0.6 * r, 0.4 * r]]); x.fill();
      x.strokeStyle = '#8a8078'; x.lineWidth = 0.04 * r; for (const d of [0, 0.15, 0.3]) L(x, 0.65 * r, (-0.15 + d) * r, 1.1 * r, (0.3 + d * 0.5) * r);
      x.fillStyle = IRON; x.fillRect(-0.6 * r, -0.85 * r, 0.2 * r, 0.47 * r); x.fillRect(-0.65 * r, -0.9 * r, 0.3 * r, 0.08 * r);
      puff(x, r, -0.5, -0.95, now, 4);
      goggle(x, r, 0.45, -0.12, 0.16);
    } },

    // Bell Warden: a brass bell-shaped automaton behind an aether shield, on two short legs
    warden: { side: true, draw(x, r, now, o) {
      const t = now / 160 + o.id;
      ground(x, r, 0.6, 0.95);
      x.strokeStyle = IRON; x.lineWidth = 0.14 * r; x.lineCap = 'round';
      for (const ph of [0, Math.PI]) L(x, 0, 0.5 * r, Math.sin(t + ph) * 0.25 * r, 0.92 * r);
      x.fillStyle = BR; x.beginPath(); x.moveTo(-0.55 * r, 0.55 * r); x.quadraticCurveTo(-0.5 * r, -0.75 * r, 0, -0.8 * r); x.quadraticCurveTo(0.5 * r, -0.75 * r, 0.55 * r, 0.55 * r); x.closePath(); x.fill();
      x.fillStyle = BRD; x.fillRect(-0.6 * r, 0.45 * r, 1.2 * r, 0.12 * r); x.fillRect(-0.4 * r, -0.2 * r, 0.8 * r, 0.06 * r);
      x.fillStyle = 'rgba(255,240,200,.35)'; E(x, -0.22 * r, -0.3 * r, 0.1 * r, 0.3 * r);
      x.fillStyle = BRD; C(x, 0, -0.85 * r, 0.1 * r);
      goggle(x, r, 0.25, -0.42, 0.14);
      const p = 0.5 + 0.5 * Math.sin(now / 200 + o.id);
      x.strokeStyle = rgba(AE, 0.45 + p * 0.4); x.lineWidth = 0.07 * r; x.beginPath(); x.arc(0.1 * r, -0.05 * r, 1.0 * r, -1.0, 1.0); x.stroke();
      x.strokeStyle = rgba(AEL, 0.5 * p); x.lineWidth = 0.025 * r; x.beginPath(); x.arc(0.1 * r, -0.05 * r, 1.08 * r, -0.9, 0.9); x.stroke();
    } },

    // Ornithopter: a flying machine with flapping canvas wings and a spinning tail rotor
    glider: { side: true, draw(x, r, now, o) {
      const f = Math.sin(now / 70 + o.id), up = (0.35 + 0.65 * (0.5 + 0.5 * f)) * r;
      x.translate(0, 0.1 * r);
      const wing = (near) => { // a canvas wing on bamboo ribs, hinged at the body's top
        x.fillStyle = near ? '#efe2c2' : '#bcae8c'; x.strokeStyle = BRD; x.lineWidth = 0.05 * r;
        const tip = near ? -1.15 : -1.0;
        P(x, [[-0.45 * r, -0.12 * r], [-0.75 * r, -up * 0.8 - 0.1 * r], [(tip + 1.2) * r, -up - 0.15 * r], [0.45 * r, -0.12 * r]]); x.fill(); x.stroke();
        x.lineWidth = 0.025 * r; for (const t of [-0.2, 0.1]) L(x, t * r, -0.12 * r, (t * 1.2 - 0.25) * r, -up * 0.9 - 0.1 * r);
      };
      wing(false);
      x.fillStyle = BRD; P(x, [[-0.75 * r, -0.05 * r], [-1.4 * r, -0.4 * r], [-1.3 * r, 0.2 * r]]); x.fill();
      x.fillStyle = CU; E(x, -0.05 * r, 0, 0.95 * r, 0.3 * r);
      x.fillStyle = 'rgba(255,220,160,.35)'; E(x, -0.1 * r, -0.12 * r, 0.6 * r, 0.07 * r);
      x.fillStyle = BR; x.fillRect(-0.55 * r, -0.04 * r, 1.0 * r, 0.08 * r);
      x.save(); x.translate(0.95 * r, 0); x.scale(1, Math.sin(now / 18)); x.fillStyle = 'rgba(230,230,230,.75)'; E(x, 0, 0, 0.05 * r, 0.38 * r); x.restore();
      x.fillStyle = IRON; C(x, 0.92 * r, 0, 0.07 * r);
      goggle(x, r, 0.55, -0.05, 0.13);
      wing(true);
    } },

    // Iron Leviathan: the boss, a walking furnace engine with four stomping legs and three stacks
    colossus: { side: true, draw(x, r, now, o) {
      const t = now / 300 + o.id;
      ground(x, r, 1.1, 0.95);
      for (let i = 0; i < 4; i++) {
        const lx = (-0.65 + i * 0.42) * r, st = Math.sin(t + i * Math.PI / 2) * 0.12 * r, lift = Math.max(0, Math.cos(t + i * Math.PI / 2)) * 0.1 * r;
        x.strokeStyle = '#2a2018'; x.lineWidth = 0.16 * r; x.lineCap = 'round'; x.beginPath(); x.moveTo(lx, 0.2 * r); x.lineTo(lx + st, 0.55 * r - lift * 0.5); x.lineTo(lx + st * 1.5, 0.88 * r - lift); x.stroke();
        x.fillStyle = IRON; RR(x, lx + st * 1.5 - 0.12 * r, 0.84 * r - lift, 0.24 * r, 0.09 * r, 0.03 * r); x.fill();
      }
      x.fillStyle = CUD; RR(x, -1.0 * r, -0.45 * r, 2.0 * r, 0.75 * r, 0.3 * r); x.fill();
      const g = x.createLinearGradient(0, -0.45 * r, 0, 0.3 * r); g.addColorStop(0, '#e89860'); g.addColorStop(1, '#8a4a20'); x.fillStyle = g; RR(x, -0.95 * r, -0.42 * r, 1.9 * r, 0.68 * r, 0.28 * r); x.fill();
      x.fillStyle = BRD; for (const bx of [-0.6, -0.2, 0.2]) x.fillRect(bx * r, -0.42 * r, 0.06 * r, 0.68 * r);
      x.fillStyle = '#5a2e14'; for (let i = 0; i < 9; i++) C(x, (-0.8 + i * 0.2) * r, 0.2 * r, 0.025 * r);
      for (const [sx, h] of [[-0.7, 0.6], [-0.4, 0.75], [-0.1, 0.55]]) { x.fillStyle = IRON; x.fillRect(sx * r, (-0.4 - h) * r, 0.14 * r, h * r); x.fillRect((sx - 0.03) * r, (-0.44 - h) * r, 0.2 * r, 0.07 * r); puff(x, r, sx + 0.07, -0.5 - h, now + sx * 500, 2); }
      const fire = 0.6 + 0.4 * Math.sin(now / 80);
      x.fillStyle = IRON; RR(x, 0.55 * r, -0.2 * r, 0.42 * r, 0.36 * r, 0.06 * r); x.fill();
      glow(x, 0.85 * r, 0, 0.45 * r, '#ff7a2a', 0.7 * fire); x.fillStyle = `rgba(255,${130 + fire * 90 | 0},40,1)`;
      for (let k = 0; k < 3; k++) x.fillRect((0.62 + k * 0.11) * r, -0.12 * r, 0.07 * r, 0.24 * r);
      gaugeE(x, r, -0.35, -0.1, now);
      goggle(x, r, 0.4, -0.3, 0.12);
    } },
  };
  function gaugeE(x, r, gx, gy, now) { x.fillStyle = BR; C(x, gx * r, gy * r, 0.14 * r); x.fillStyle = '#f4ead0'; C(x, gx * r, gy * r, 0.11 * r); const na = -2.6 + (0.5 + 0.5 * Math.sin(now / 300)) * 2.2; x.strokeStyle = '#a02010'; x.lineWidth = 0.025 * r; L(x, gx * r, gy * r, (gx + Math.cos(na) * 0.09) * r, (gy + Math.sin(na) * 0.09) * r); }

  // ---------- map tiles: cobblestones, brick walls, brass grates ----------
  function tile(x, c, px, py, s, i, j) {
    const h = hash(i * 31 + j * 17);
    if (c === '#') {
      x.fillStyle = '#2a1a14'; x.fillRect(px, py, s, s);
      const bh = s / 4;
      for (let r = 0; r < 4; r++) for (let b = -1; b < 3; b++) {
        const bx = px + (b + (r % 2) * 0.5) * s / 2, w = s / 2;
        const x0 = Math.max(px, bx + 1), x1 = Math.min(px + s, bx + w - 1); if (x1 <= x0) continue;
        x.fillStyle = hash(i * 7 + j * 13 + r * 5 + b) > 0.5 ? '#6a3424' : '#5a2c20'; x.fillRect(x0, py + r * bh + 1, x1 - x0, bh - 2);
      }
      x.fillStyle = 'rgba(255,200,160,.08)'; x.fillRect(px, py, s, s * 0.06);
      return;
    }
    x.fillStyle = c === '-' ? '#241a12' : '#2a241e'; x.fillRect(px, py, s, s);
    if (c === '-') { // a planked road
      for (let k = 0; k < 3; k++) { x.fillStyle = hash(i * 3 + j * 11 + k) > 0.5 ? '#4a3626' : '#42301f'; x.fillRect(px + 1, py + k * s / 3 + 1, s - 2, s / 3 - 2); }
      x.fillStyle = '#7a5a3a'; for (let k = 0; k < 3; k++) { C(x, px + s * 0.15, py + (k + 0.5) * s / 3, s * 0.02); C(x, px + s * 0.85, py + (k + 0.5) * s / 3, s * 0.02); }
      return;
    }
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { // cobbles
      const k = hash(i * 9 + j * 5 + a * 3 + b), cx = px + (a + 0.5 + (b % 2) * 0.15) * s / 3, cy = py + (b + 0.5) * s / 3;
      x.fillStyle = k > 0.66 ? '#4e463e' : k > 0.33 ? '#463e36' : '#3e3630'; RR(x, cx - s * 0.14, cy - s * 0.13, s * 0.28, s * 0.26, s * 0.08); x.fill();
      x.fillStyle = 'rgba(255,240,210,.06)'; x.fillRect(cx - s * 0.09, cy - s * 0.11, s * 0.18, s * 0.035);
    }
    if (c === 'o') { x.fillStyle = BRD; RR(x, px + s * 0.12, py + s * 0.12, s * 0.76, s * 0.76, s * 0.08); x.fill(); x.fillStyle = '#1a1410'; for (let k = 0; k < 4; k++) x.fillRect(px + s * (0.2 + k * 0.16), py + s * 0.2, s * 0.09, s * 0.6); }
    if (c === 'C') { K.glow(x, px + s / 2, py + s / 2, s * 0.55, AE, 0.3); x.strokeStyle = rgba(BR, 0.6); x.lineWidth = 1; x.strokeRect(px + s * 0.15, py + s * 0.15, s * 0.7, s * 0.7); }
    if (c === 'S') { x.strokeStyle = '#1a1410'; x.lineWidth = Math.max(1, s * 0.08); for (let k = 0; k < 4; k++) L(x, px + s * (0.2 + k * 0.2), py + s * 0.1, px + s * (0.2 + k * 0.2), py + s * 0.9); }
    if (c === '.' && h > 0.93) { x.fillStyle = 'rgba(20,14,10,.55)'; C(x, px + s / 2, py + s / 2, s * 0.16); x.strokeStyle = 'rgba(138,106,42,.45)'; x.lineWidth = Math.max(1, s * 0.025); x.beginPath(); x.arc(px + s / 2, py + s / 2, s * 0.16, 0, TAU); x.stroke(); } // a faint drain cover
  }

  // ---------- sounds: zaps, steam and clanks ----------
  const sfx = {
    'tower:pulse'(o, t, v, k) { for (let i = 0; i < 3 + v.L; i++) { k.nz(o, 'bandpass', 2200, 1200, 2, t + i * 0.04, 0.04, 0.3); k.osc(o, 'square', 220, 90, t + i * 0.04, 0.03, 0.06, { lp: 1500 }); } k.nz(o, 'highpass', 5000, 5000, 1, t + 0.1, 0.25, 0.05, 0.05); return 0.15; },
    'tower:arc'(o, t, v, k) { k.osc(o, 'sawtooth', 95, 60, t, 0.18, 0.12, { lp: 2200 }); k.nz(o, 'highpass', 6000, 6000, 1, t, 0.05, 0.15); k.osc(o, 'square', 1400, 300, t, 0.1, 0.04, { lp: 3000 }); k.nz(o, 'bandpass', 3000, 2000, 1, t + 0.05, 0.3, 0.06, 0.05); return 0.25; },
    'tower:stasis'(o, t, v, k) { k.osc(o, 'triangle', 1760, 1760, t, 0.06, 0.08); k.osc(o, 'triangle', 1320, 1320, t + 0.25, 0.06, 0.06); k.osc(o, 'sine', 220, 110, t, 0.7, 0.12, { att: 0.05 }); return 0.5; },
    'tower:mortar'(o, t, v, k) { k.osc(o, 'sine', 110 - v.L * 15, 40, t, 0.3, 0.4); k.nz(o, 'lowpass', 1200, 200, 1, t, 0.3, 0.45); k.nz(o, 'highpass', 3000, 2000, 1, t + 0.08, 0.6, 0.1, 0.08); return 0.3; },
    'tower:lance'(o, t, v, k) { k.nz(o, 'lowpass', 4000, 300, 1, t, 0.35, 0.6); k.osc(o, 'sine', 150, 45, t, 0.3, 0.3); k.osc(o, 'triangle', 2600, 2600, t + 0.35, 0.05, 0.05); k.osc(o, 'triangle', 2000, 2000, t + 0.45, 0.05, 0.04); return 0.4; },
    'tower:flak'(o, t, v, k) { for (let i = 0; i < 3; i++) { k.nz(o, 'lowpass', 1500, 300, 1, t + i * 0.06, 0.12, 0.35); k.osc(o, 'sine', 120, 60, t + i * 0.06, 0.1, 0.15); } return 0.2; },
    boom(o, t, v, k) { const z = v.L || 0; k.osc(o, 'sine', 100 - z * 15, 28, t, 0.8 + z * 0.3, 0.55); k.nz(o, 'lowpass', 2000, 90, 1, t, 0.9 + z * 0.3, 0.6); k.nz(o, 'highpass', 3000, 1500, 1, t + 0.15, 0.8, 0.12, 0.1); return 0.4; },
    die(o, t, v, k) { k.nz(o, 'lowpass', 3000, 500, 1, t, 0.08, 0.4); k.osc(o, 'sine', 1800, 400, t + 0.05, 0.45, 0.06); for (let i = 0; i < 3; i++) { const f = 900 + Math.random() * 1500; k.osc(o, 'triangle', f, f, t + 0.06 + i * 0.07, 0.07, 0.03); } return 0.3; },
  };

  ART.skin('aether-foundry', { towers, enemies, tile, sfx });
})();
