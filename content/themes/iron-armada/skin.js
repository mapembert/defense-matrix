// Iron Armada: a space gunship. Riveted gunmetal turrets on the deck, boarding craft coming in.
// Towers: draw(x, s, lvl, ang, now, K) at the tile centre (s = tile size, aim = ang).
// Enemies: draw(x, r, now, o, K), top-down, facing +x (the game turns them to their heading).
'use strict';
(function () {
  const K = ART.kit, { TAU, C, E, RR, P, L, glow, rgba, hash } = K;
  const GUN = '#4a525c', GUN2 = '#5c6570', DARK = '#1a1e22', STEEL = '#8a949e', PLATE = '#6b7580', YEL = '#f2b400', CY = '#4ad8ff', ORG = '#ff8a1e', RED = '#ff3a2a';

  // ---------- shared tower parts ----------
  const oct = (x, r) => P(x, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * TAU / 8 + TAU / 16) * r, Math.sin(i * TAU / 8 + TAU / 16) * r]));
  function mount(x, s, lvl, now) { // the bolted octagonal deck mount every tower stands on; vents glow from level 3
    K.shadow(x, s, 0.48);
    x.fillStyle = GUN; x.strokeStyle = DARK; x.lineWidth = 0.03 * s; oct(x, 0.47 * s); x.fill(); x.stroke();
    x.fillStyle = GUN2; oct(x, 0.39 * s); x.fill();
    x.fillStyle = '#2a2f36'; for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; C(x, Math.cos(a) * 0.42 * s, Math.sin(a) * 0.42 * s, 0.025 * s); }
    for (let i = 0; i < lvl; i++) { x.fillStyle = YEL; x.fillRect((-0.36 + i * 0.09) * s, 0.36 * s, 0.06 * s, 0.035 * s); } // level pips
    if (lvl >= 2) for (const [vx, vy] of [[-0.3, 0.3], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3]]) {
      glow(x, vx * s, vy * s, 0.16 * s, '#ff6a1a', 0.4 + 0.2 * Math.sin(now / 200)); x.fillStyle = '#ff9a4a';
      for (let k = 0; k < 3; k++) x.fillRect((vx - 0.06) * s, (vy - 0.05 + k * 0.04) * s, 0.12 * s, 0.018 * s);
    }
  }
  function housing(x, s, w, h) { // an armoured turret body, pointing +x
    x.fillStyle = PLATE; x.strokeStyle = DARK; x.lineWidth = 0.025 * s;
    P(x, [[-w * 0.9 * s, -h * s], [w * 0.4 * s, -h * 1.15 * s], [w * s, -h * 0.5 * s], [w * s, h * 0.5 * s], [w * 0.4 * s, h * 1.15 * s], [-w * 0.9 * s, h * s]]); x.fill(); x.stroke();
    x.fillStyle = '#58616b'; x.fillRect(-w * 0.65 * s, -h * 0.62 * s, w * 1.1 * s, h * 1.24 * s);
    x.fillStyle = YEL; x.fillRect(-w * 0.85 * s, -h * 0.8 * s, 0.05 * s, h * 1.6 * s);
  }
  function barrel(x, s, oy, len, w, now, i) {
    x.fillStyle = '#23272d'; x.fillRect(0.05 * s, oy - w / 2, len, w);
    x.fillStyle = STEEL; x.fillRect(0.05 * s, oy - w / 2, len, w * 0.2); x.fillRect(0.05 * s, oy + w * 0.3, len, w * 0.2);
    if (now != null) { x.fillStyle = rgba(CY, 0.55 + 0.35 * Math.sin(now / 90 + i)); x.fillRect(0.12 * s, oy - w * 0.09, len - 0.1 * s, w * 0.18); }
    x.fillStyle = GUN; x.fillRect(len - 0.02 * s, oy - w * 0.67, 0.07 * s, w * 1.33);
  }
  const radar = (x, s, now, r) => { x.save(); x.rotate(now / 450); x.fillStyle = '#c0c8d0'; E(x, 0, 0, r * s, r * 0.36 * s); x.fillStyle = STEEL; E(x, 0, 0, r * 0.7 * s, r * 0.18 * s); x.restore(); x.fillStyle = Math.sin(now / 150) > 0 ? RED : '#5a1a14'; C(x, 0, 0, 0.025 * s); };

  const towers = {
    // Rail Battery: twin rail barrels, missile pods at level 2, a third barrel + radar at level 3
    pulse: { reach: 0.62, draw(x, s, lvl, ang, now) {
      mount(x, s, lvl, now);
      x.save(); x.rotate(ang);
      const nb = lvl >= 2 ? 3 : 2, len = (0.56 + lvl * 0.04) * s;
      for (let i = 0; i < nb; i++) barrel(x, s, (i - (nb - 1) / 2) * 0.12 * s, len, 0.09 * s, now, i);
      if (lvl >= 1) for (const sd of [-1, 1]) {
        x.fillStyle = '#3a4148'; RR(x, -0.2 * s, sd * 0.3 * s - 0.08 * s, 0.32 * s, 0.16 * s, 0.03 * s); x.fill();
        for (let k = 0; k < 3; k++) { x.fillStyle = DARK; C(x, (-0.12 + k * 0.09) * s, sd * 0.3 * s, 0.035 * s); x.fillStyle = '#e83a2a'; C(x, (-0.12 + k * 0.09) * s, sd * 0.3 * s, 0.02 * s); }
      }
      housing(x, s, 0.25, 0.2);
      x.restore();
      if (lvl >= 2) radar(x, s, now, 0.14); else { x.fillStyle = '#3a4148'; C(x, 0, 0, 0.08 * s); x.fillStyle = PLATE; C(x, -0.015 * s, -0.015 * s, 0.04 * s); }
    } },

    // Arc Projector: a forked emitter on stacked insulators; current jumps between the prongs. More prongs and capacitor cells per level.
    arc: { reach: 0.55, draw(x, s, lvl, ang, now) {
      mount(x, s, lvl, now);
      const cells = 2 + lvl * 2;
      for (let i = 0; i < cells; i++) { // capacitor cells around the ring, charging in turn
        const a = i * TAU / cells + 0.3, on = (Math.floor(now / 120) % cells) === i;
        x.save(); x.rotate(a); x.fillStyle = '#2a3038'; RR(x, 0.26 * s, -0.045 * s, 0.1 * s, 0.09 * s, 0.02 * s); x.fill();
        x.fillStyle = on ? '#e0f8ff' : '#3a7a9a'; x.fillRect(0.28 * s, -0.025 * s, 0.06 * s, 0.05 * s); x.restore();
      }
      x.save(); x.rotate(ang);
      const np = 2 + Math.min(lvl, 1), len = (0.42 + lvl * 0.05) * s, tips = [];
      for (let i = 0; i < np; i++) {
        const oy = (i - (np - 1) / 2) * 0.17 * s;
        x.strokeStyle = '#3a4148'; x.lineWidth = 0.07 * s; x.lineCap = 'round'; L(x, 0, oy * 0.5, len, oy);
        x.strokeStyle = '#c87533'; x.lineWidth = 0.025 * s; L(x, 0.1 * s, oy * 0.6, len, oy);
        x.fillStyle = '#d8e0e8'; C(x, len, oy, 0.045 * s); tips.push([len, oy]);
      }
      x.strokeStyle = 'rgba(200,240,255,.9)'; x.lineWidth = 0.015 * s;
      for (let i = 0; i + 1 < tips.length; i++) if (Math.random() < 0.7) K.jag(x, tips[i][0], tips[i][1], tips[i + 1][0], tips[i + 1][1], 5, 0.06 * s);
      x.restore();
      for (let k = 3; k >= 0; k--) { x.fillStyle = k % 2 ? '#b8c4cc' : '#e4ecf0'; C(x, 0, 0, (0.08 + k * 0.035) * s); } // insulator stack seen from above
      glow(x, 0, 0, 0.2 * s, '#9fe0ff', 0.5 + 0.3 * Math.sin(now / 70)); x.fillStyle = '#ffffff'; C(x, 0, 0, 0.04 * s);
    } },

    // Gravity Clamp: a field dish ringed by emitter pylons (3, 4, 6); the field rings breathe outward
    stasis: { draw(x, s, lvl, ang, now) {
      mount(x, s, lvl, now);
      const np = [3, 4, 6][lvl];
      for (let i = 0; i < np; i++) {
        const a = i * TAU / np + now / 3000, px = Math.cos(a) * 0.3 * s, py = Math.sin(a) * 0.3 * s;
        x.fillStyle = '#3a4148'; C(x, px, py, 0.06 * s); x.fillStyle = '#b98cff'; C(x, px, py, 0.03 * s); glow(x, px, py, 0.08 * s, '#b98cff', 0.5);
      }
      x.fillStyle = '#2a2f36'; C(x, 0, 0, 0.24 * s); x.fillStyle = '#7a8692'; C(x, 0, 0, 0.2 * s); x.fillStyle = '#3a4148'; C(x, 0, 0, 0.16 * s);
      x.lineWidth = 0.02 * s;
      for (let k = 0; k < 3; k++) { const t = (now / 1400 + k / 3) % 1; x.strokeStyle = rgba('#c9a8ff', 0.8 * (1 - t)); x.beginPath(); x.arc(0, 0, (0.06 + t * 0.34) * s, 0, TAU); x.stroke(); }
      glow(x, 0, 0, 0.18 * s, '#b98cff', 0.7); x.fillStyle = '#efe4ff'; C(x, 0, 0, 0.05 * s);
    } },

    // Torpedo Bay: an armoured launcher box with 2, 4, then 6 tubes and a turning sensor mast
    mortar: { draw(x, s, lvl, ang, now) {
      mount(x, s, lvl, now);
      x.save(); x.rotate(ang);
      const cols = lvl + 1, w = 0.2 + cols * 0.08;
      x.fillStyle = PLATE; x.strokeStyle = DARK; x.lineWidth = 0.025 * s; RR(x, -w * s, -0.24 * s, 2 * w * s, 0.48 * s, 0.05 * s); x.fill(); x.stroke();
      x.save(); x.beginPath(); x.rect(-w * s, 0.18 * s, 2 * w * s, 0.06 * s); x.clip(); x.fillStyle = YEL; x.fillRect(-w * s, 0.18 * s, 2 * w * s, 0.06 * s); x.fillStyle = DARK;
      for (let i = -8; i < 8; i++) { P(x, [[i * 0.08 * s, 0.24 * s], [(i * 0.08 + 0.04) * s, 0.18 * s], [(i * 0.08 + 0.08) * s, 0.18 * s], [(i * 0.08 + 0.04) * s, 0.24 * s]]); x.fill(); } x.restore();
      for (let c = 0; c < cols; c++) for (const r of [-1, 1]) {
        const tx = (c - (cols - 1) / 2) * 0.16 * s, ty = (r * 0.08 - 0.02) * s;
        x.fillStyle = DARK; C(x, tx, ty, 0.062 * s); x.fillStyle = '#c0c8d0'; C(x, tx, ty, 0.045 * s); x.fillStyle = '#e83a2a'; C(x, tx, ty, 0.028 * s);
      }
      x.restore();
      x.save(); x.rotate(now / 700); x.fillStyle = '#c0c8d0'; x.fillRect(-0.02 * s, -0.12 * s, 0.04 * s, 0.24 * s); x.restore();
      x.fillStyle = Math.sin(now / 200) > 0 ? '#4aff7a' : '#1a5a2a'; C(x, 0, 0, 0.025 * s);
    } },

    // Spinal Lance: a long mass driver with magnetic coil rings that charge in sequence; more coils and capacitor banks per level
    lance: { reach: 0.82, draw(x, s, lvl, ang, now) {
      mount(x, s, lvl, now);
      x.save(); x.rotate(ang);
      const len = (0.74 + lvl * 0.06) * s;
      x.fillStyle = '#23272d'; x.fillRect(-0.1 * s, -0.07 * s, len + 0.1 * s, 0.14 * s);
      x.fillStyle = rgba('#ff5ad1', 0.5 + 0.4 * Math.sin(now / 60)); x.fillRect(0, -0.02 * s, len, 0.04 * s);
      const coils = 4 + lvl * 2;
      for (let i = 0; i < coils; i++) {
        const cx = 0.08 * s + i * (len - 0.12 * s) / coils, hot = (Math.floor(now / 70) % coils) === i;
        x.fillStyle = hot ? '#ffb0ec' : '#8a949e'; x.fillRect(cx, -0.1 * s, 0.035 * s, 0.2 * s);
      }
      x.fillStyle = GUN; x.fillRect(len - 0.03 * s, -0.11 * s, 0.07 * s, 0.22 * s);
      if (lvl >= 1) for (const sd of [-1, 1]) { x.fillStyle = '#3a4148'; RR(x, -0.28 * s, sd * 0.2 * s - 0.06 * s, 0.26 * s, 0.12 * s, 0.03 * s); x.fill(); x.fillStyle = rgba('#ff5ad1', 0.7); x.fillRect(-0.25 * s, sd * 0.2 * s - 0.015 * s, 0.2 * s, 0.03 * s); }
      housing(x, s, 0.22, 0.16);
      x.restore();
      if (lvl >= 2) radar(x, s, now, 0.12); else { x.fillStyle = '#3a4148'; C(x, 0, 0, 0.07 * s); }
    } },

    // Point Defense: a dome with spinning gatling clusters (2, 3, then 4) that hunt aircraft
    flak: { reach: 0.5, draw(x, s, lvl, ang, now) {
      mount(x, s, lvl, now);
      x.save(); x.rotate(ang);
      const ng = lvl + 2;
      for (let i = 0; i < ng; i++) {
        const oy = (i - (ng - 1) / 2) * 0.13 * s;
        x.fillStyle = '#2a2f36'; x.fillRect(0, oy - 0.045 * s, 0.44 * s, 0.09 * s);
        const sp = now / 30 + i;
        for (let b = 0; b < 3; b++) { const o = Math.sin(sp + b * TAU / 3) * 0.025 * s; x.fillStyle = Math.cos(sp + b * TAU / 3) > 0 ? '#b0bac4' : '#6b7580'; x.fillRect(0.12 * s, oy + o - 0.01 * s, 0.34 * s, 0.02 * s); }
        x.fillStyle = GUN; x.fillRect(0.43 * s, oy - 0.05 * s, 0.04 * s, 0.1 * s);
      }
      x.restore();
      const g = x.createRadialGradient(-0.06 * s, -0.06 * s, 0.02 * s, 0, 0, 0.22 * s); g.addColorStop(0, '#a8b2bc'); g.addColorStop(1, '#4a525c');
      x.fillStyle = g; C(x, 0, 0, 0.22 * s); x.strokeStyle = DARK; x.lineWidth = 0.02 * s; x.beginPath(); x.arc(0, 0, 0.22 * s, 0, TAU); x.stroke();
      x.fillStyle = '#c8ff5a'; for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + now / 900; C(x, Math.cos(a) * 0.13 * s, Math.sin(a) * 0.13 * s, 0.02 * s); }
      if (lvl >= 2) radar(x, s, now, 0.1);
    } },
  };

  // ---------- enemies (top-down, facing +x) ----------
  const thruster = (x, r, now, ox, w, col) => {
    const fl = 0.6 + 0.25 * Math.sin(now / 30) + 0.15 * Math.sin(now / 17);
    glow(x, ox - 0.35 * r, 0, w * 2.6 * r, col || CY, 0.6);
    x.fillStyle = 'rgba(120,220,255,.9)'; P(x, [[ox, -w * r], [ox - w * 3 * fl * r, 0], [ox, w * r]]); x.fill();
    x.fillStyle = '#fff'; P(x, [[ox, -w * 0.45 * r], [ox - w * 1.5 * fl * r, 0], [ox, w * 0.45 * r]]); x.fill();
  };
  const eye = (x, r, ex, er) => { glow(x, ex * r, 0, er * 3.5 * r, '#ff2a1a', 0.7); x.fillStyle = '#ff4a3a'; C(x, ex * r, 0, er * r); x.fillStyle = '#fff'; C(x, (ex + er * 0.25) * r, -er * 0.25 * r, er * 0.35 * r); };

  const enemies = {
    // Boarding Pod: armoured hull, clamp claws, red sensor eye, blue thruster
    drone: { draw(x, r, now, o) {
      x.translate(Math.sin(now / 40 + o.id) * 0.03 * r, 0);
      thruster(x, r, now, -0.75, 0.22);
      const cl = Math.sin(now / 150 + o.id) * 0.15;
      x.strokeStyle = '#3a4148'; x.lineWidth = 0.12 * r; x.lineCap = 'round'; x.lineJoin = 'round';
      for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(0.6 * r, sd * 0.35 * r); x.lineTo(1.05 * r, sd * (0.55 + cl) * r); x.lineTo(1.32 * r, sd * (0.2 + cl * 0.5) * r); x.stroke(); }
      x.fillStyle = '#9aa6b2'; x.strokeStyle = GUN; x.lineWidth = 0.07 * r;
      P(x, [[-0.8 * r, -0.45 * r], [0.4 * r, -0.65 * r], [0.9 * r, -0.3 * r], [0.9 * r, 0.3 * r], [0.4 * r, 0.65 * r], [-0.8 * r, 0.45 * r]]); x.fill(); x.stroke();
      x.fillStyle = '#7a8692'; x.fillRect(-0.55 * r, -0.3 * r, 0.85 * r, 0.6 * r);
      x.fillStyle = YEL; x.fillRect(-0.75 * r, -0.42 * r, 0.12 * r, 0.84 * r);
      x.fillStyle = GUN; for (const [a, b] of [[-0.45, -0.2], [-0.45, 0.2], [0.15, -0.2], [0.15, 0.2]]) C(x, a * r, b * r, 0.05 * r);
      eye(x, r, 0.6, 0.12);
    } },

    // Hull Rat: a fast six-legged crawler with a cutting torch
    skitter: { draw(x, r, now, o) {
      const t = now / 45 + o.id;
      x.strokeStyle = '#3a4148'; x.lineWidth = 0.1 * r; x.lineCap = 'round';
      for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
        const k = Math.sin(t + i * 2.1 + (sd > 0 ? Math.PI : 0)) * 0.22, bx = (-0.4 + i * 0.4) * r;
        x.beginPath(); x.moveTo(bx, sd * 0.25 * r); x.lineTo(bx + k * r, sd * 0.75 * r); x.lineTo(bx + (k + 0.1) * r, sd * 1.0 * r); x.stroke();
      }
      x.fillStyle = '#8a949e'; E(x, -0.15 * r, 0, 0.75 * r, 0.42 * r);
      x.fillStyle = '#6b7580'; E(x, -0.25 * r, 0, 0.45 * r, 0.28 * r);
      x.fillStyle = YEL; for (const d of [-0.5, -0.25, 0]) x.fillRect(d * r, -0.32 * r, 0.08 * r, 0.64 * r);
      x.fillStyle = '#4a525c'; E(x, 0.6 * r, 0, 0.3 * r, 0.26 * r);
      x.strokeStyle = '#3a4148'; x.lineWidth = 0.08 * r; L(x, 0.8 * r, 0, 1.15 * r, 0);
      glow(x, 1.2 * r, 0, 0.35 * r, ORG, 0.8); x.fillStyle = '#fff6c0'; C(x, 1.2 * r, 0, 0.07 * r);
      if (Math.random() < 0.5) { x.fillStyle = '#ffcf6b'; for (let k = 0; k < 3; k++) C(x, (1.2 + Math.random() * 0.4) * r, (Math.random() - 0.5) * 0.6 * r, 0.03 * r); }
      eye(x, r, 0.65, 0.08);
    } },

    // Siege Walker: a heavy armoured chassis on two stomping feet, with a shoulder cannon
    brute: { draw(x, r, now, o) {
      const t = now / 260 + o.id;
      for (const sd of [-1, 1]) {
        const st = Math.sin(t + (sd > 0 ? Math.PI : 0)) * 0.35;
        x.fillStyle = '#3a4148'; x.fillRect((-0.2 + st) * r, sd * 0.55 * r - 0.12 * r, 0.5 * r, 0.24 * r);
        x.fillStyle = '#2a2f36'; RR(x, (-0.35 + st) * r, sd * 0.78 * r - 0.17 * r, 0.75 * r, 0.34 * r, 0.06 * r); x.fill();
        x.fillStyle = YEL; x.fillRect((0.3 + st) * r, sd * 0.78 * r - 0.17 * r, 0.08 * r, 0.34 * r);
      }
      x.fillStyle = '#7a8692'; x.strokeStyle = GUN; x.lineWidth = 0.06 * r;
      P(x, [[-0.75 * r, -0.55 * r], [0.55 * r, -0.6 * r], [0.8 * r, -0.3 * r], [0.8 * r, 0.3 * r], [0.55 * r, 0.6 * r], [-0.75 * r, 0.55 * r]]); x.fill(); x.stroke();
      x.fillStyle = '#5c6570'; x.fillRect(-0.55 * r, -0.4 * r, 0.9 * r, 0.8 * r);
      x.fillStyle = '#9aa6b2'; for (const sd of [-1, 1]) { RR(x, -0.6 * r, sd * 0.45 * r - 0.16 * r, 0.7 * r, 0.32 * r, 0.08 * r); x.fill(); }
      x.save(); x.beginPath(); x.rect(-0.75 * r, -0.12 * r, 0.25 * r, 0.24 * r); x.clip(); x.fillStyle = YEL; x.fillRect(-0.75 * r, -0.12 * r, 0.25 * r, 0.24 * r);
      x.fillStyle = DARK; for (let i = -3; i < 3; i++) { P(x, [[-0.75 * r, (i * 0.1) * r], [-0.5 * r, (i * 0.1 + 0.08) * r], [-0.5 * r, (i * 0.1 + 0.13) * r], [-0.75 * r, (i * 0.1 + 0.05) * r]]); x.fill(); } x.restore();
      x.fillStyle = '#23272d'; x.fillRect(0.1 * r, 0.32 * r, 0.85 * r, 0.14 * r); x.fillStyle = STEEL; x.fillRect(0.1 * r, 0.32 * r, 0.85 * r, 0.04 * r);
      x.fillStyle = GUN; C(x, 0.1 * r, 0.39 * r, 0.14 * r);
      eye(x, r, 0.55, 0.1);
    } },

    // Bulwark Drone: a hex hull behind a curved deflector plate, with a shield emitter core
    warden: { draw(x, r, now, o) {
      thruster(x, r, now, -0.7, 0.16);
      x.fillStyle = '#8a949e'; x.strokeStyle = GUN; x.lineWidth = 0.06 * r;
      P(x, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * 0.72 * r, Math.sin(i * TAU / 6) * 0.72 * r])); x.fill(); x.stroke();
      x.fillStyle = '#6b7580'; P(x, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * 0.48 * r, Math.sin(i * TAU / 6) * 0.48 * r])); x.fill();
      const pulse = 0.5 + 0.5 * Math.sin(now / 200 + o.id);
      glow(x, 0, 0, 0.6 * r, '#9fd8ff', 0.4 + pulse * 0.4); x.fillStyle = '#d8f4ff'; C(x, 0, 0, 0.16 * r);
      x.strokeStyle = '#4a525c'; x.lineWidth = 0.26 * r; x.lineCap = 'butt'; x.beginPath(); x.arc(0.2 * r, 0, 0.85 * r, -0.95, 0.95); x.stroke();
      x.strokeStyle = '#b0bac4'; x.lineWidth = 0.08 * r; x.beginPath(); x.arc(0.2 * r, 0, 0.95 * r, -0.9, 0.9); x.stroke();
      x.strokeStyle = rgba('#9fd8ff', 0.5 + pulse * 0.4); x.lineWidth = 0.05 * r; x.beginPath(); x.arc(0.2 * r, 0, 1.08 * r, -0.85, 0.85); x.stroke();
      x.fillStyle = YEL; x.fillRect(-0.62 * r, -0.08 * r, 0.14 * r, 0.16 * r);
    } },

    // Strike Fighter: delta wings, a cockpit canopy and twin engines
    glider: { draw(x, r, now, o) {
      const bank = Math.sin(now / 400 + o.id) * 0.08;
      x.scale(1, 1 - Math.abs(bank));
      for (const sd of [-0.25, 0.25]) { x.save(); x.translate(0, sd * r); thruster(x, r, now, -0.65, 0.1, ORG); x.restore(); }
      x.fillStyle = '#7a8692'; x.strokeStyle = GUN; x.lineWidth = 0.05 * r;
      P(x, [[1.1 * r, 0], [-0.2 * r, -1.05 * r], [-0.55 * r, -1.0 * r], [-0.4 * r, -0.25 * r], [-0.7 * r, -0.2 * r], [-0.7 * r, 0.2 * r], [-0.4 * r, 0.25 * r], [-0.55 * r, 1.0 * r], [-0.2 * r, 1.05 * r]]); x.fill(); x.stroke();
      x.fillStyle = '#9aa6b2'; P(x, [[1.1 * r, 0], [-0.1 * r, -0.22 * r], [-0.6 * r, -0.18 * r], [-0.6 * r, 0.18 * r], [-0.1 * r, 0.22 * r]]); x.fill();
      x.fillStyle = YEL; for (const sd of [-1, 1]) { P(x, [[-0.25 * r, sd * 0.85 * r], [-0.5 * r, sd * 0.85 * r], [-0.52 * r, sd * 0.98 * r], [-0.22 * r, sd * 1.0 * r]]); x.fill(); }
      x.fillStyle = '#e83a2a'; for (const sd of [-1, 1]) C(x, -0.35 * r, sd * 0.95 * r, 0.05 * r);
      const g = x.createLinearGradient(0.2 * r, -0.1 * r, 0.6 * r, 0.1 * r); g.addColorStop(0, '#2a5a7a'); g.addColorStop(1, '#9fe8ff');
      x.fillStyle = g; E(x, 0.35 * r, 0, 0.28 * r, 0.11 * r);
    } },

    // Dreadnought: the boss, a long armoured hull with an engine bank, turrets and a bridge
    colossus: { draw(x, r, now, o) {
      for (const oy of [-0.35, 0, 0.35]) { x.save(); x.translate(0, oy * r); thruster(x, r, now, -1.05, 0.13); x.restore(); }
      x.fillStyle = '#6b7580'; x.strokeStyle = '#2a2f36'; x.lineWidth = 0.04 * r;
      P(x, [[1.25 * r, 0], [0.8 * r, -0.4 * r], [-0.2 * r, -0.55 * r], [-1.05 * r, -0.5 * r], [-1.05 * r, 0.5 * r], [-0.2 * r, 0.55 * r], [0.8 * r, 0.4 * r]]); x.fill(); x.stroke();
      x.fillStyle = '#58616b'; P(x, [[1.0 * r, 0], [0.7 * r, -0.25 * r], [-0.9 * r, -0.3 * r], [-0.9 * r, 0.3 * r], [0.7 * r, 0.25 * r]]); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 0.02 * r; for (let i = -0.7; i < 0.8; i += 0.25) L(x, i * r, -0.28 * r, i * r, 0.28 * r);
      x.fillStyle = YEL; x.fillRect(-1.0 * r, -0.45 * r, 0.08 * r, 0.9 * r);
      for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { const on = Math.sin(now / 200 + i + sd) > 0.3; x.fillStyle = on ? '#bff2ff' : '#2a5a6a'; C(x, (-0.8 + i * 0.28) * r, sd * 0.47 * r, 0.025 * r); }
      const tg = Math.sin(now / 900 + o.id) * 0.6;
      for (const [tx, ty] of [[0.45, -0.22], [0.45, 0.22], [-0.45, -0.2], [-0.45, 0.2]]) {
        x.save(); x.translate(tx * r, ty * r); x.rotate(tg * (ty > 0 ? 1 : -1));
        x.fillStyle = '#23272d'; x.fillRect(0, -0.04 * r, 0.3 * r, 0.03 * r); x.fillRect(0, 0.01 * r, 0.3 * r, 0.03 * r);
        x.fillStyle = '#8a949e'; C(x, 0, 0, 0.1 * r); x.fillStyle = '#4a525c'; C(x, 0, 0, 0.05 * r); x.restore();
      }
      x.fillStyle = '#9aa6b2'; RR(x, -0.25 * r, -0.14 * r, 0.4 * r, 0.28 * r, 0.06 * r); x.fill();
      x.fillStyle = '#4ad8ff'; x.fillRect(0.05 * r, -0.08 * r, 0.06 * r, 0.16 * r);
      eye(x, r, 1.0, 0.07);
    } },
  };

  // ---------- map tiles: riveted deck plates, bulkhead walls, hazard-marked pads ----------
  function tile(x, c, px, py, s, i, j) {
    const h = hash(i * 31 + j * 17);
    if (c === '#') {
      // a dark armoured bulkhead with diagonal plating, clearly not floor
      x.fillStyle = '#0c0e11'; x.fillRect(px, py, s, s);
      x.fillStyle = h > 0.5 ? '#1a1e23' : '#181b20'; x.fillRect(px + 1, py + 1, s - 2, s - 2);
      x.save(); x.beginPath(); x.rect(px + 1, py + 1, s - 2, s - 2); x.clip();
      x.strokeStyle = '#22272d'; x.lineWidth = Math.max(1, s * 0.07); for (let k = -1; k < 3; k++) L(x, px + k * s * 0.5, py + s, px + k * s * 0.5 + s, py);
      x.restore();
      x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(px + 1, py + 1, s - 2, s * 0.06);
      x.fillStyle = '#3a4048'; for (const [a, b] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) C(x, px + a * s, py + b * s, s * 0.035);
      return;
    }
    const base = c === '-' ? '#22262c' : c === 'o' ? '#3a3f46' : c === 'C' ? '#1e2e38' : c === 'S' ? '#3a2226' : (h > 0.5 ? '#3a4048' : '#353b43');
    x.fillStyle = '#1c2026'; x.fillRect(px, py, s, s);
    x.fillStyle = base; x.fillRect(px + 1, py + 1, s - 2, s - 2);
    x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(px + 1, py + 1, s - 2, s * 0.05);
    x.fillStyle = '#5a626c'; for (const [a, b] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) C(x, px + a * s, py + b * s, s * 0.025);
    if (c === '.' && h > 0.9) { x.strokeStyle = '#2a2f36'; x.lineWidth = Math.max(1, s * 0.03); x.beginPath(); x.arc(px + s / 2, py + s / 2, s * 0.14, 0, TAU); x.stroke(); } // a small floor hatch
    if (c === '-') { x.fillStyle = 'rgba(255,138,30,.18)'; P(x, [[px + s * 0.35, py + s * 0.3], [px + s * 0.6, py + s * 0.5], [px + s * 0.35, py + s * 0.7], [px + s * 0.45, py + s * 0.5]]); x.fill(); }
    if (c === 'o') { x.strokeStyle = YEL; x.lineWidth = Math.max(1, s * 0.05); const m = s * 0.14, n = s * 0.22;
      for (const [a, b, dx, dy] of [[m, m, 1, 1], [s - m, m, -1, 1], [m, s - m, 1, -1], [s - m, s - m, -1, -1]]) { x.beginPath(); x.moveTo(px + a + dx * n, py + b); x.lineTo(px + a, py + b); x.lineTo(px + a, py + b + dy * n); x.stroke(); } }
    if (c === 'C') { K.glow(x, px + s / 2, py + s / 2, s * 0.5, CY, 0.25); x.strokeStyle = rgba(CY, 0.35); x.lineWidth = 1; x.strokeRect(px + s * 0.2, py + s * 0.2, s * 0.6, s * 0.6); }
    if (c === 'S') { x.fillStyle = 'rgba(255,58,42,.35)'; for (let k = 0; k < 4; k++) x.fillRect(px + s * 0.15, py + s * (0.2 + k * 0.17), s * 0.7, s * 0.06); }
  }

  // ---------- sounds: heavy metal ----------
  const sfx = {
    'tower:pulse'(o, t, v, k) { k.nz(o, 'lowpass', 1400, 150, 1, t, 0.25, 0.5); k.osc(o, 'square', 120 - v.L * 15, 38, t, 0.2, 0.22, { lp: 600 }); k.osc(o, 'sawtooth', 2600, 300, t, 0.09, 0.05, { lp: 5000 }); return 0.15; },
    'tower:arc'(o, t, v, k) { k.fm(o, 'sawtooth', 180, 90, 63, 300, t, 0.22, 0.12, 0.002); k.nz(o, 'highpass', 5000, 5000, 1, t, 0.12, 0.2); for (let i = 0; i < 3; i++) k.nz(o, 'bandpass', 3000 + Math.random() * 3000, 4000, 3, t + Math.random() * 0.1, 0.02, 0.25); return 0.2; },
    'tower:stasis'(o, t, v, k) { k.osc(o, 'sine', 90, 45, t, 0.6, 0.25, { att: 0.04 }); k.fm(o, 'triangle', 300, 150, 7, 30, t, 0.5, 0.08, 0.05); return 0.4; },
    'tower:mortar'(o, t, v, k) { k.nz(o, 'lowpass', 900, 200, 1, t, 0.3, 0.45); k.osc(o, 'square', 70, 40, t, 0.15, 0.2, { lp: 400 }); k.nz(o, 'bandpass', 800, 2400, 2, t + 0.05, 0.5, 0.12, 0.05); return 0.25; },
    'tower:lance'(o, t, v, k) { k.osc(o, 'sawtooth', 200, 2400, t, 0.18, 0.08, { lp: 4000 }); k.osc(o, 'sine', 80, 30, t + 0.18, 0.6, 0.45); k.nz(o, 'lowpass', 3000, 100, 1, t + 0.18, 0.7, 0.5); for (const f of [523, 1407]) k.osc(o, 'triangle', f, f * 0.97, t + 0.18, 0.5, 0.05); return 0.35; },
    'tower:flak'(o, t, v, k) { for (let i = 0; i < 4 + v.L; i++) { k.nz(o, 'bandpass', 1800, 900, 1.5, t + i * 0.035, 0.05, 0.35); k.osc(o, 'square', 140, 60, t + i * 0.035, 0.04, 0.08, { lp: 900 }); } return 0.1; },
    boom(o, t, v, k) { const z = v.L || 0; k.osc(o, 'sine', 90 - z * 15, 25, t, 0.9 + z * 0.3, 0.6); k.nz(o, 'lowpass', 2500, 80, 1, t, 1.0 + z * 0.3, 0.7); for (let i = 0; i < 5; i++) { const f = 1200 + Math.random() * 2500; k.osc(o, 'triangle', f, f, t + 0.1 + i * 0.07, 0.1, 0.03); } return 0.4; },
    die(o, t, v, k) { const z = v.size || 0.3; k.nz(o, 'lowpass', 2500, 100, 1, t, 0.45, 0.4); k.osc(o, 'sine', 160 - z * 100, 35, t, 0.4, 0.3); for (let i = 0; i < 3; i++) { const f = 1500 + Math.random() * 2500; k.osc(o, 'triangle', f, f, t + 0.08 + i * 0.06, 0.08, 0.03); } return 0.25; },
  };

  ART.skin('iron-armada', { towers, enemies, tile, sfx });
})();
