// Theme ideas: ten candidate looks for the game, each with its own tower (the Pulse Turret's slot), enemy
// (the Drone's slot), floor, path, effects, sounds and a short music loop. Mechanics stay the same; only the
// skin changes. Pick the ones you like and they become real themes in content/themes/.
'use strict';
(function () {
  const TAU = Math.PI * 2;
  const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const rgba = (h, a) => { const n = parseInt(h.replace('#', ''), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const mix = (a, b, k) => ART.mix(a, b, k);
  const C = (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, Math.max(0, r), 0, TAU); x.fill(); };
  const E = (x, cx, cy, rx, ry, rot) => { x.beginPath(); x.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU); x.fill(); };
  const RR = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  const P = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
  const L = (x, a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
  function glow(x, cx, cy, r, col, a) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, rgba(col, a == null ? 0.5 : a)); g.addColorStop(1, rgba(col, 0)); x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
  function gear(x, r, n, rot) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n; x.arc(0, 0, i % 2 ? r * 0.8 : r, a, a + Math.PI / n); } x.closePath(); x.fill(); }
  function jag(x, x0, y0, x1, y1, n, amp) { // a lightning line: re-rolled every frame so it flickers
    x.beginPath(); x.moveTo(x0, y0);
    for (let i = 1; i < n; i++) { const k = i / n; x.lineTo(x0 + (x1 - x0) * k + (Math.random() - 0.5) * amp, y0 + (y1 - y0) * k + (Math.random() - 0.5) * amp); }
    x.lineTo(x1, y1); x.stroke();
  }
  const shadow = (x, s, w) => { x.fillStyle = 'rgba(0,0,0,.28)'; E(x, 0.05 * s, 0.38 * s, (w || 0.4) * s, 0.12 * s); };

  // ---------- sound: tiny synth on the game's own audio graph (follows the lab's volume and mute) ----------
  let G = null;
  function au() { if (!SFX.on) return null; if (!G) G = SFX.graph(); return G.ac.state === 'running' ? G : null; }
  function route(g, node, pan, wet) {
    const p = g.ac.createStereoPanner(); p.pan.value = pan || 0; node.connect(p); p.connect(g.master);
    if (wet) { const w = g.ac.createGain(); w.gain.value = wet; p.connect(w); w.connect(g.wet); }
  }
  function env(g, t, vol, att, dur) { const n = g.ac.createGain(); n.gain.setValueAtTime(0.0001, t); n.gain.linearRampToValueAtTime(vol, t + (att || 0.003)); n.gain.exponentialRampToValueAtTime(0.0001, t + dur); return n; }
  function tone(g, type, f0, f1, t, dur, vol, pan, o = {}) {
    const os = g.ac.createOscillator(); os.type = type; os.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) os.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const n = env(g, t, vol, o.att, dur); let src = os;
    if (o.lp) { const f = g.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; os.connect(f); src = f; }
    src.connect(n); route(g, n, pan, o.wet); os.start(t); os.stop(t + dur + 0.05);
  }
  function noise(g, type, f0, f1, q, t, dur, vol, pan, o = {}) {
    const src = g.ac.createBufferSource(); src.buffer = g.noise; src.loop = true;
    const f = g.ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const n = env(g, t, vol, o.att, dur); src.connect(f); f.connect(n); route(g, n, pan, o.wet);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  const R = Math.random;

  // ---------- particles ----------
  function burst(ps, x, y, n, cols, kind, speed, size, life, grav) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, v = speed * (0.3 + R() * 0.7);
      ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: cols[i % cols.length], kind, size: size * (0.6 + R() * 0.8), life: life * (0.6 + R() * 0.6), max: life, grav: grav || 0, rot: R() * TAU, spin: (R() - 0.5) * 12 });
    }
  }
  function drawParts(x, s, ps) {
    for (const p of ps) {
      const k = Math.max(0, p.life / p.max), px = p.x * s, py = p.y * s, r = p.size * s;
      x.globalAlpha = Math.min(1, k * 1.5);
      if (p.kind === 'sq') { x.save(); x.translate(px, py); x.rotate(p.rot); x.fillStyle = p.col; x.fillRect(-r, -r * 0.5, r * 2, r); x.restore(); }
      else if (p.kind === 'puff') { x.globalAlpha = 0.45 * k; x.fillStyle = p.col; C(x, px, py, r * (1 + (1 - k) * 2)); }
      else if (p.kind === 'bub') { x.strokeStyle = p.col; x.lineWidth = Math.max(1, r * 0.25); x.beginPath(); x.arc(px, py, r, 0, TAU); x.stroke(); }
      else if (p.kind === 'mote') { glow(x, px, py, r * 3, p.col, 0.5 * k); x.fillStyle = p.col; C(x, px, py, r * 0.6); }
      else { x.fillStyle = p.col; C(x, px, py, r); }
    }
    x.globalAlpha = 1;
  }

  const song = (bpm, scale, tracks, beats) => ({ bpm, scale, beats, tracks, moods: Object.fromEntries(['calm', 'wave', 'danger', 'boss'].map((m) => [m, Object.keys(tracks)])) });

  // =====================================================================================================
  const THEMES = [
    // ---------------------------------------------------------------- 1. Clockwork Citadel
    {
      id: 'clockwork', name: 'Clockwork Citadel', tagline: 'Keep the great clock ticking.', font: 'Georgia, "Times New Roman", serif', bg: '#1a1410',
      pal: { floor: '#2b2118', floor2: '#33281d', path: '#1d1610', edge: '#b8863b', accent: '#e0a54a', text: '#f1dfc0', enemy: '#b9c2c9', core: '#ffcf6b' },
      words: { cores: 'mainsprings', credits: 'cogs', wave: 'shift', vault: 'clock tower' },
      towerTxt: { name: 'Brass Bombard', desc: 'A cannon on a turning gear. Extra gears at level 2, twin barrels and a glowing furnace at level 3.' },
      enemyTxt: { name: 'Tin Mouse', desc: 'A wind-up mouse on wheels; the key on its back spins as it rolls.' },
      soundTxt: 'Cannon clank with a hiss of steam, a metal ting on hit, a sprung-spring boing on death.',
      musicTxt: 'Music-box bells over a ticking wood-block clock, oompah bass and organ. 100 bpm, D minor.',
      song: song(100, 'd:minor', {
        tick: { s: 'wood*4', vel: '1 0.5 0.7 0.5', gain: 0.55 },
        rim: { s: '~ rim ~ [rim rim]', gain: 0.4, rev: 0.2 },
        kick: { s: 'kick ~ kick ~', gain: 0.7 },
        bass: { inst: 'bass', n: '[0 ~ 4 ~]*2', add: ['<0 3 4 0>', '-7'], gain: 0.55 },
        organ: { inst: 'organ', n: '~ [0,2,4] ~ [0,2,4]', add: ['<0 3 4 0>'], gain: 0.25, rev: 0.3 },
        box: { inst: 'bell', n: '[0 2 4 7 4 2 4 6]', add: ['<0 3 4 0>'], oct: 1, gain: 0.3, delay: 0.25, rev: 0.4 },
      }),
      floor(x, s, W, H) {
        x.fillStyle = '#1f1811'; x.fillRect(0, 0, W * s, H * s);
        for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
          x.fillStyle = hash(i * 7 + j * 13) > 0.5 ? this.pal.floor2 : this.pal.floor; x.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
          x.fillStyle = '#4a3a28'; for (const [a, b] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) C(x, (i + a) * s, (j + b) * s, s * 0.035);
        }
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        x.fillStyle = '#3a2a1a'; for (let i = 0; i < W * 3; i++) x.fillRect((i / 3 + 0.05) * s, (y0 + 0.1) * s, s * 0.17, (y1 - y0 - 0.2) * s);
        x.strokeStyle = this.pal.edge; x.lineWidth = s * 0.06; for (const y of [y0 + 0.27, y1 - 0.27]) L(x, 0, y * s, W * s, y * s);
      },
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.45);
        x.fillStyle = '#3a2c1f'; x.strokeStyle = '#8a6a3a'; x.lineWidth = s * 0.04; RR(x, -0.42 * s, -0.42 * s, 0.84 * s, 0.84 * s, 0.1 * s); x.fill(); x.stroke();
        x.save(); x.fillStyle = '#9c6f2e'; gear(x, 0.38 * s, 10, now / 1600); x.fillStyle = '#5a3f1c'; C(x, 0, 0, 0.24 * s); x.restore();
        if (lvl >= 1) for (const [gx, gy, r, n, sp] of [[0.3, 0.3, 0.13, 7, -700], [-0.3, 0.3, 0.1, 6, 500]]) { x.save(); x.translate(gx * s, gy * s); x.fillStyle = '#c89445'; gear(x, r * s, n, now / sp); x.restore(); }
        x.save(); x.rotate(ang);
        if (lvl >= 1) { x.fillStyle = '#6b6b6b'; x.fillRect(-0.38 * s, -0.05 * s, 0.22 * s, 0.1 * s); }
        const n = lvl >= 2 ? 2 : 1, len = (0.5 + lvl * 0.04) * s, w = 0.15 * s;
        for (let i = 0; i < n; i++) {
          const oy = n > 1 ? (i - 0.5) * 0.17 * s : 0;
          x.fillStyle = '#d6a24e'; RR(x, 0, oy - w / 2, len, w, w * 0.3); x.fill();
          x.fillStyle = '#7a5424'; x.fillRect(len * 0.45, oy - w / 2, s * 0.04, w); x.fillRect(len - s * 0.06, oy - w / 2 - s * 0.015, s * 0.06, w + s * 0.03);
        }
        x.restore();
        x.fillStyle = '#e8b85c'; C(x, 0, 0, 0.16 * s); x.fillStyle = '#7a5424'; C(x, 0, 0, 0.07 * s);
        if (lvl >= 2) { glow(x, 0, 0, 0.38 * s, '#ff8a2a', 0.65); x.fillStyle = '#ffb35a'; C(x, 0, 0, 0.07 * s); }
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 3, ['#e8e0d0'], 'puff', 0.6, 0.1, 0.7, -0.4); burst(ps, mx, my, 5, ['#ffb35a', '#ffe08a'], 'dot', 3, 0.025, 0.25); },
      shot(x, s, sh) {
        x.fillStyle = '#ff9a3a'; C(x, -Math.cos(sh.a) * 0.09 * s, -Math.sin(sh.a) * 0.09 * s, 0.045 * s);
        x.fillStyle = '#2a2522'; C(x, 0, 0, 0.085 * s); x.fillStyle = '#8a8580'; C(x, -0.025 * s, -0.025 * s, 0.03 * s);
      },
      hit: [['#ffcf6b', '#d6a24e', '#ffffff'], 'dot'], die: [['#b9c2c9', '#d6a24e', '#7a5424', '#ffcf6b'], 'sq'],
      enemy(x, s, now) {
        const r = 0.3 * s; x.translate(0, Math.sin(now / 60) * 0.03 * r);
        x.strokeStyle = '#7d868e'; x.lineWidth = r * 0.12; x.lineCap = 'round';
        x.beginPath(); x.moveTo(-1.0 * r, 0); x.quadraticCurveTo(-1.6 * r, -0.1 * r + Math.sin(now / 150) * 0.3 * r, -1.9 * r, -0.4 * r); x.stroke();
        x.fillStyle = '#2b2b2b'; for (const wx of [-0.5, 0.45]) C(x, wx * r, 0.62 * r, 0.2 * r);
        x.fillStyle = '#b9c2c9'; x.strokeStyle = '#6f7880'; x.lineWidth = r * 0.08;
        x.beginPath(); x.ellipse(0, 0, 1.05 * r, 0.68 * r, 0, 0, TAU); x.fill(); x.stroke();
        P(x, [[0.7 * r, -0.48 * r], [1.55 * r, 0.05 * r], [0.7 * r, 0.48 * r]]); x.fill();
        x.fillStyle = '#e07a8a'; C(x, 1.55 * r, 0.05 * r, 0.1 * r);
        x.strokeStyle = '#8f989f'; x.lineWidth = r * 0.05; L(x, -0.2 * r, -0.66 * r, -0.2 * r, 0.66 * r);
        x.fillStyle = '#9aa3ab'; C(x, 0.45 * r, -0.62 * r, 0.3 * r); x.fillStyle = '#e8a0a8'; C(x, 0.45 * r, -0.62 * r, 0.16 * r);
        glow(x, 0.95 * r, -0.12 * r, 0.35 * r, '#ff4a3a', 0.6); x.fillStyle = '#ff4a3a'; C(x, 0.95 * r, -0.12 * r, 0.08 * r);
        x.save(); x.translate(-0.35 * r, -0.65 * r); x.fillStyle = '#d6a24e'; x.fillRect(-0.05 * r, -0.4 * r, 0.1 * r, 0.4 * r);
        x.translate(0, -0.45 * r); x.scale(Math.cos(now / 120), 1); C(x, -0.2 * r, 0, 0.17 * r); C(x, 0.2 * r, 0, 0.17 * r);
        x.fillStyle = '#7a5424'; C(x, -0.2 * r, 0, 0.06 * r); C(x, 0.2 * r, 0, 0.06 * r); x.restore();
      },
      sfx: {
        fire(g, t, lvl, p) { noise(g, 'bandpass', 900, 500, 3, t, 0.1, 0.5, p); tone(g, 'square', 170 - lvl * 25, 55, t, 0.15, 0.2, p, { lp: 900 }); noise(g, 'highpass', 3500, 3000, 1, t + 0.04, 0.35, 0.07, p, { att: 0.06 }); },
        hit(g, t, p) { tone(g, 'sine', 2400, 2350, t, 0.18, 0.1, p); tone(g, 'sine', 3650, 3600, t, 0.12, 0.05, p); },
        die(g, t, p) { tone(g, 'sine', 300, 1400, t, 0.3, 0.12, p, { lp: 2500 }); for (let i = 0; i < 5; i++) tone(g, 'triangle', 1200 + i * 300 + R() * 200, 900, t + i * 0.04, 0.08, 0.06, p); },
      },
    },

    // ---------------------------------------------------------------- 2. Deep Reef
    {
      id: 'reef', name: 'Deep Reef', tagline: 'Guard the pearls of the tide.', font: '"Trebuchet MS", sans-serif', bg: '#021a26',
      pal: { floor: '#06324a', floor2: '#0a4060', path: '#8c7a52', edge: '#c9b27a', accent: '#4af0d0', text: '#d8fbff', enemy: '#ff7ad9', core: '#fff0f8' },
      words: { cores: 'pearls', credits: 'shells', wave: 'tide', vault: 'giant clam' },
      towerTxt: { name: 'Anemone Spire', desc: 'A coral rock topped with a waving anemone that spits bubbles. More tentacles each level, coral branches at level 2, glowing tips at level 3.' },
      enemyTxt: { name: 'Lantern Jelly', desc: 'A glowing jellyfish that pulses along with its tentacles trailing.' },
      soundTxt: 'A bubbly blip to fire, a wet plop on hit, a fizz of bubbles on death.',
      musicTxt: 'Slow, echoing dub: soft kick, marimba drips in a long echo, a warm pad and deep sub. 88 bpm, F lydian.',
      song: song(88, 'f:lydian', {
        kick: { s: 'kick ~ ~ ~ ~ ~ kick ~', pump: 0.25, gain: 0.75 },
        rim: { s: '~ ~ rim ~', gain: 0.4, delay: 0.5, rev: 0.4 },
        shaker: { s: 'shaker*8', vel: '[0.3 0.7]*4', gain: 0.25 },
        sub: { inst: 'sub', n: '<0 0 4 3>', add: ['-7'], gain: 0.55, duck: true },
        pad: { inst: 'pad', n: '<[0,2,4,6] [0,2,4,6] [4,6,8,10] [3,5,7,9]>', lpf: 0.4, gain: 0.4, rev: 0.7, duck: true },
        drip: { inst: 'marimba', n: '[0 ~ 4 ~ 7 ~ 4 2]', add: ['<0 0 4 3>'], oct: 1, gain: 0.38, delay: 0.5, rev: 0.4, pan: 'rand' },
      }),
      floor(x, s, W, H, now) {
        x.fillStyle = this.pal.floor; x.fillRect(0, 0, W * s, H * s);
        x.lineWidth = s * 0.07;
        for (let k = 0; k < 7; k++) {
          x.strokeStyle = `rgba(140,235,255,${0.05 + 0.03 * Math.sin(now / 700 + k)})`; x.beginPath();
          for (let i = 0; i <= W * 4; i++) { const xx = i / 4, y = k * 0.62 + 0.2 + Math.sin(xx * 1.4 + now / 900 + k * 2) * 0.18; i ? x.lineTo(xx * s, y * s) : x.moveTo(xx * s, y * s); }
          x.stroke();
        }
        x.strokeStyle = 'rgba(220,250,255,.35)'; x.lineWidth = 1;
        for (let i = 0; i < 14; i++) {
          const bx = hash(i) * W, sp = 0.3 + hash(i + 50) * 0.4, by = H - ((now / 1000 * sp + hash(i + 9) * H) % (H + 0.5));
          x.beginPath(); x.arc((bx + Math.sin(now / 500 + i) * 0.08) * s, by * s, s * (0.02 + hash(i + 3) * 0.03), 0, TAU); x.stroke();
        }
      },
      path(x, s, W, y0, y1, now) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        x.strokeStyle = 'rgba(255,240,200,.25)'; x.lineWidth = s * 0.03;
        for (let k = 1; k < 4; k++) { const yy = y0 + k * (y1 - y0) / 4; x.beginPath(); for (let i = 0; i <= W * 4; i++) { const xx = i / 4, y = yy + Math.sin(xx * 3 + k) * 0.04; i ? x.lineTo(xx * s, y * s) : x.moveTo(xx * s, y * s); } x.stroke(); }
        for (let i = 0; i < 20; i++) { x.fillStyle = hash(i + 70) > 0.5 ? '#a89670' : '#6e6044'; C(x, hash(i + 40) * W * s, (y0 + 0.1 + hash(i + 80) * (y1 - y0 - 0.2)) * s, s * (0.02 + hash(i + 90) * 0.03)); }
        x.lineWidth = s * 0.05; x.lineCap = 'round';
        for (let i = 0; i < 16; i++) {
          const top = i % 2 === 0, bx = hash(i + 120) * W * s, by = (top ? y0 : y1) * s; x.strokeStyle = hash(i + 130) > 0.5 ? '#2f9a5a' : '#4fbf6a';
          for (let b = 0; b < 3; b++) {
            const h = (0.22 + hash(i * 3 + b) * 0.2) * s * (top ? -1 : 1), sw = Math.sin(now / 600 + i + b) * 0.08 * s, ox = bx + b * 0.05 * s;
            x.beginPath(); x.moveTo(ox, by); x.quadraticCurveTo(ox + sw, by + h * 0.5, ox + sw * 2, by + h); x.stroke();
          }
        }
      },
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.42);
        const rock = [[-0.25, 0.18, 0.2], [0.2, 0.2, 0.19], [0, 0.25, 0.17], [-0.22, -0.15, 0.17], [0.22, -0.12, 0.16], [0, 0, 0.3]];
        x.fillStyle = '#8e3a50'; for (const [a, b, r] of rock) C(x, a * s, b * s, r * s * 1.08);
        x.fillStyle = '#c4566e'; for (const [a, b, r] of rock) C(x, (a - 0.02) * s, (b - 0.02) * s, r * s);
        x.fillStyle = '#e07890'; for (let i = 0; i < 8; i++) C(x, (hash(i) - 0.5) * 0.6 * s, (hash(i + 5) - 0.5) * 0.6 * s, 0.025 * s);
        x.lineCap = 'round';
        if (lvl >= 1) {
          x.strokeStyle = '#ff8a5a'; x.lineWidth = 0.06 * s;
          for (const g of [-1, 1]) { x.beginPath(); x.moveTo(g * 0.3 * s, 0.3 * s); x.lineTo(g * 0.44 * s, 0.1 * s); x.lineTo(g * 0.38 * s, -0.08 * s); x.moveTo(g * 0.44 * s, 0.1 * s); x.lineTo(g * 0.52 * s, 0.03 * s); x.stroke(); }
        }
        const n = 8 + lvl * 3;
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU, sw = Math.sin(now / 350 + i * 1.7) * 0.35, len = (0.3 + 0.04 * lvl) * s * (1 + 0.12 * Math.sin(now / 280 + i));
          const ex = Math.cos(a + sw * 0.3) * len, ey = Math.sin(a + sw * 0.3) * len;
          x.strokeStyle = '#ff9ec4'; x.lineWidth = 0.06 * s; x.beginPath(); x.moveTo(0, 0);
          x.quadraticCurveTo(Math.cos(a) * len * 0.6 - Math.sin(a) * sw * 0.1 * s, Math.sin(a) * len * 0.6 + Math.cos(a) * sw * 0.1 * s, ex, ey); x.stroke();
          if (lvl >= 2) { glow(x, ex, ey, 0.1 * s, '#6ff6ff', 0.8); x.fillStyle = '#bffcff'; } else x.fillStyle = '#ffd1e3';
          C(x, ex, ey, 0.035 * s);
        }
        x.fillStyle = '#ffd1e3'; C(x, 0, 0, 0.14 * s);
        x.fillStyle = '#7a2a48'; E(x, Math.cos(ang) * 0.06 * s, Math.sin(ang) * 0.06 * s, 0.06 * s, 0.04 * s, ang);
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 4, ['#e0ffff'], 'bub', 0.8, 0.035, 0.6, -0.8); },
      shot(x, s, sh, now) {
        const w = 1 + Math.sin(now / 60 + sh.n) * 0.12;
        x.strokeStyle = 'rgba(230,255,255,.9)'; x.lineWidth = 0.025 * s; x.beginPath(); x.ellipse(0, 0, 0.09 * s * w, 0.09 * s / w, 0, 0, TAU); x.stroke();
        x.fillStyle = 'rgba(200,250,255,.2)'; x.fill(); x.fillStyle = '#fff'; C(x, -0.03 * s, -0.03 * s, 0.022 * s);
      },
      hit: [['#e0ffff', '#9ff4ff'], 'bub'], die: [['#ff7ad9', '#ffd6f5', '#e0ffff'], 'bub'],
      enemy(x, s, now, o) {
        const r = 0.3 * s, p = Math.sin(now / 260 + o.id);
        x.translate(0, Math.sin(now / 400) * 0.08 * r - 0.2 * r);
        glow(x, 0, 0, r * 1.8, '#ff7ad9', 0.35);
        x.strokeStyle = 'rgba(255,160,230,.75)'; x.lineWidth = r * 0.09; x.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const bx = (i - 2) * 0.32 * r; x.beginPath(); x.moveTo(bx, 0.1 * r);
          for (let k = 1; k <= 6; k++) x.lineTo(bx - k * 0.09 * r + Math.sin(now / 200 + i + k * 0.8) * 0.12 * r, 0.1 * r + k * 0.26 * r);
          x.stroke();
        }
        x.fillStyle = 'rgba(255,122,217,.7)'; x.beginPath(); x.ellipse(0, 0.1 * r, r * (1 + 0.08 * p), r * (0.85 - 0.07 * p), 0, Math.PI, 0); x.closePath(); x.fill();
        glow(x, 0, -0.2 * r, 0.6 * r, '#ffffff', 0.5);
        x.fillStyle = 'rgba(255,214,245,.8)'; E(x, -0.35 * r, -0.4 * r, 0.28 * r, 0.14 * r, -0.4);
        x.fillStyle = '#4a1a40'; C(x, 0.25 * r, -0.12 * r, 0.07 * r); C(x, 0.55 * r, -0.12 * r, 0.07 * r);
      },
      sfx: {
        fire(g, t, lvl, p) { tone(g, 'sine', 260, 1100, t, 0.09, 0.22, p, { lp: 2500 }); tone(g, 'sine', 420, 1500, t + 0.05, 0.07, 0.1, p); },
        hit(g, t, p) { tone(g, 'sine', 700, 170, t, 0.14, 0.25, p); noise(g, 'lowpass', 900, 300, 1, t, 0.1, 0.12, p); },
        die(g, t, p) { for (let i = 0; i < 7; i++) { const f = 400 + R() * 900; tone(g, 'sine', f, f * 2, t + i * 0.03, 0.06, 0.07, p, { wet: 0.3 }); } },
      },
    },

    // ---------------------------------------------------------------- 3. Haunted Hollow
    {
      id: 'hollow', name: 'Haunted Hollow', tagline: 'Keep the lost souls in their lanterns.', font: '"Palatino Linotype", Georgia, serif', bg: '#0c0a14',
      pal: { floor: '#1b1726', floor2: '#221d30', path: '#3a3346', edge: '#6b5f80', accent: '#9dff8a', text: '#e6dcff', enemy: '#ecebff', core: '#b8ffb0' },
      words: { cores: 'souls', credits: 'candles', wave: 'haunting', vault: 'crypt' },
      towerTxt: { name: 'Wisp Lantern', desc: 'A stone post with an iron lantern; an eye in the green flame watches its target. Candles at level 2, a skull and a bigger flame at level 3.' },
      enemyTxt: { name: 'Sheetling', desc: 'A small sheet ghost that bobs along, its hem rippling.' },
      soundTxt: 'A breathy whoosh with a ghostly tone, a soft chime on hit, a fading sigh on death.',
      musicTxt: 'A spooky waltz in 3/4: wheezy organ, low toms, a sine-wave ghost melody in a long echo. 96 bpm, E harmonic minor.',
      song: song(96, 'e:harmonic', {
        kick: { s: 'kick ~ ~', gain: 0.7 },
        tom: { s: '~ tom tom', note: 'e2', gain: 0.4, rev: 0.3 },
        bass: { inst: 'organ', n: '<0 3 4 0>', add: ['-7'], gain: 0.35 },
        chord: { inst: 'organ', n: '~ [0,2,4] [0,2,4]', add: ['<0 3 4 0>'], gain: 0.22, rev: 0.4 },
        ghost: { inst: 'sine', n: '<[4@2 3] [5@2 4] [6@2 2] 4>', oct: 1, gain: 0.3, delay: 0.45, rev: 0.7 },
      }, 3),
      floor(x, s, W, H, now) {
        x.fillStyle = this.pal.floor; x.fillRect(0, 0, W * s, H * s);
        x.strokeStyle = '#2c2640'; x.lineWidth = 0.025 * s;
        for (let i = 0; i < 40; i++) { const tx = hash(i) * W * s, ty = hash(i + 200) * H * s; for (const d of [-0.04, 0, 0.04]) L(x, tx, ty, tx + d * s * 1.5, ty - 0.08 * s); }
        for (const [gx, gy] of [[1.1, 0.65], [7.7, 0.8], [2.2, 3.62], [6.8, 3.58]]) {
          x.fillStyle = 'rgba(0,0,0,.3)'; E(x, gx * s, (gy + 0.17) * s, 0.2 * s, 0.05 * s);
          x.fillStyle = '#4a4458'; RR(x, (gx - 0.15) * s, (gy - 0.25) * s, 0.3 * s, 0.42 * s, [0.15 * s, 0.15 * s, 0, 0]); x.fill();
          x.fillStyle = '#2e2a38'; x.fillRect((gx - 0.02) * s, (gy - 0.18) * s, 0.04 * s, 0.2 * s); x.fillRect((gx - 0.08) * s, (gy - 0.12) * s, 0.16 * s, 0.04 * s);
        }
        x.fillStyle = 'rgba(190,180,240,.06)';
        for (let k = 0; k < 5; k++) { const fx = ((hash(k) * W + now / 4000 * (0.3 + hash(k + 1) * 0.4) * W) % (W + 3)) - 1.5; E(x, fx * s, hash(k + 2) * H * s, 1.6 * s, 0.45 * s); }
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = '#241f2e'; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        const h = (y1 - y0) / 2;
        for (let r = 0; r < 2; r++) {
          let xx = r ? -0.2 : 0, i = 0;
          while (xx < W) {
            const w = 0.35 + hash(i + r * 40) * 0.35; x.fillStyle = mix(this.pal.path, '#000000', hash(i * 3 + r * 17) * 0.35);
            RR(x, (xx + 0.03) * s, (y0 + r * h + 0.03) * s, (w - 0.06) * s, (h - 0.06) * s, 0.05 * s); x.fill(); xx += w; i++;
          }
        }
      },
      origin: (a) => [Math.cos(a) * 0.12, -0.15 + Math.sin(a) * 0.08],
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.38);
        x.fillStyle = '#4a4458'; x.strokeStyle = '#6b5f80'; x.lineWidth = 0.03 * s; RR(x, -0.3 * s, -0.28 * s, 0.6 * s, 0.62 * s, 0.06 * s); x.fill(); x.stroke();
        x.strokeStyle = '#2e2a38'; x.lineWidth = 0.02 * s; x.beginPath(); x.moveTo(-0.2 * s, -0.22 * s); x.lineTo(-0.12 * s, -0.08 * s); x.lineTo(-0.18 * s, 0.06 * s); x.moveTo(0.15 * s, 0.12 * s); x.lineTo(0.22 * s, 0.26 * s); x.stroke();
        const fl = 1 + Math.sin(now / 90) * 0.08 + Math.sin(now / 37) * 0.05;
        glow(x, 0, -0.15 * s, (0.6 + lvl * 0.2) * s * fl, '#9dff8a', 0.45);
        if (lvl >= 1) for (const cx of [-0.24, 0.24]) { x.fillStyle = '#e8e0c8'; x.fillRect((cx - 0.035) * s, 0.1 * s, 0.07 * s, 0.16 * s); x.fillStyle = '#ffd27a'; E(x, cx * s, 0.06 * s, 0.025 * s, 0.05 * s * fl); }
        if (lvl >= 2) { x.fillStyle = '#e8e4d8'; C(x, 0, 0.2 * s, 0.1 * s); x.fillRect(-0.06 * s, 0.24 * s, 0.12 * s, 0.07 * s); x.fillStyle = '#1b1726'; C(x, -0.04 * s, 0.19 * s, 0.025 * s); C(x, 0.04 * s, 0.19 * s, 0.025 * s); }
        x.strokeStyle = '#22202a'; x.lineWidth = 0.025 * s; x.beginPath(); x.arc(0, -0.5 * s, 0.05 * s, 0, TAU); x.stroke();
        x.fillStyle = '#22202a'; P(x, [[-0.2 * s, -0.36 * s], [0.2 * s, -0.36 * s], [0, -0.46 * s]]); x.fill();
        RR(x, -0.17 * s, -0.36 * s, 0.34 * s, 0.38 * s, 0.05 * s); x.fill();
        x.fillStyle = `rgba(157,255,138,${0.55 + 0.2 * Math.sin(now / 70)})`; x.fillRect(-0.12 * s, -0.3 * s, 0.24 * s, 0.27 * s);
        const k = lvl >= 2 ? 1.3 : 1, fx = Math.cos(ang) * 0.03 * s, fy = -0.12 * s;
        x.fillStyle = '#e8ffe0'; x.beginPath(); x.moveTo(fx, fy - 0.15 * s * fl * k); x.quadraticCurveTo(0.09 * s * k, fy + 0.02 * s, 0, fy + 0.08 * s); x.quadraticCurveTo(-0.09 * s * k, fy + 0.02 * s, fx, fy - 0.15 * s * fl * k); x.fill();
        x.strokeStyle = '#22202a'; L(x, 0, -0.3 * s, 0, -0.03 * s);
        x.fillStyle = '#1b3a12'; C(x, Math.cos(ang) * 0.04 * s, fy + Math.sin(ang) * 0.03 * s, 0.025 * s);
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 4, ['#9dff8a', '#e8ffe0'], 'mote', 0.5, 0.03, 0.6, -0.4); },
      shot(x, s, sh, now) {
        for (let k = 5; k >= 1; k--) { x.fillStyle = `rgba(157,255,138,${0.14 * (6 - k) / 5})`; C(x, -Math.cos(sh.a) * k * 0.06 * s + Math.sin(now / 60 + k) * 0.015 * s, -Math.sin(sh.a) * k * 0.06 * s, (0.08 - k * 0.01) * s); }
        glow(x, 0, 0, 0.22 * s, '#9dff8a', 0.6); x.fillStyle = '#f0ffe8'; C(x, 0, 0, 0.05 * s);
      },
      hit: [['#9dff8a', '#e8ffe0'], 'mote'], die: [['#ffffff', '#d8d0ff', '#9dff8a'], 'mote', -0.6],
      enemy(x, s, now, o) {
        const r = 0.3 * s, bob = Math.sin(now / 300 + o.id) * 0.15 * r;
        x.fillStyle = 'rgba(0,0,0,.25)'; E(x, 0, 1.0 * r, 0.7 * r, 0.18 * r);
        x.translate(0, bob - 0.25 * r);
        x.fillStyle = 'rgba(236,234,255,.9)'; x.beginPath(); x.moveTo(-r, 0); x.arc(0, 0, r, Math.PI, 0); x.lineTo(r, 0.9 * r);
        for (let i = 0; i < 4; i++) { const x1 = r - (i + 1) * r / 2, ph = Math.sin(now / 150 + i) * 0.12 * r; x.quadraticCurveTo(x1 + r / 4, (i % 2 ? 0.7 : 1.15) * r + ph, x1, 0.9 * r); }
        x.closePath(); x.fill();
        x.fillStyle = 'rgba(200,190,255,.5)'; E(x, -0.4 * r, -0.4 * r, 0.25 * r, 0.14 * r, -0.5);
        x.fillStyle = '#1b1726'; E(x, 0.12 * r, -0.12 * r, 0.13 * r, 0.2 * r); E(x, 0.52 * r, -0.12 * r, 0.11 * r, 0.18 * r); E(x, 0.35 * r, 0.32 * r, 0.09 * r, 0.12 * r);
      },
      sfx: {
        fire(g, t, lvl, p) { noise(g, 'bandpass', 300, 1800, 4, t, 0.28, 0.3, p, { att: 0.06, wet: 0.3 }); tone(g, 'sine', 660, 990, t, 0.35, 0.06, p, { att: 0.05, wet: 0.6 }); },
        hit(g, t, p) { tone(g, 'triangle', 1320, 1320, t, 0.3, 0.08, p, { wet: 0.5 }); tone(g, 'sine', 1980, 1980, t, 0.25, 0.04, p, { wet: 0.5 }); },
        die(g, t, p) { tone(g, 'sine', 700, 250, t, 0.6, 0.1, p, { att: 0.05, wet: 0.6 }); noise(g, 'bandpass', 1200, 400, 3, t, 0.5, 0.12, p, { att: 0.1, wet: 0.4 }); },
      },
    },

    // ---------------------------------------------------------------- 4. Frost Bastion
    {
      id: 'frost', name: 'Frost Bastion', tagline: 'Keep the last embers burning.', font: '"Segoe UI", system-ui, sans-serif', bg: '#0e1a26',
      pal: { floor: '#d6e2ec', floor2: '#cbd9e5', path: '#a8c4dc', edge: '#f4fbff', accent: '#3aa0ff', text: '#eaf6ff', enemy: '#6f8fc8', core: '#ff8a3d' },
      words: { cores: 'embers', credits: 'timber', wave: 'blizzard', vault: 'hearth' },
      towerTxt: { name: 'Rime Ballista', desc: 'A stone bow-gun that looses ice bolts; you see the bolt loaded between shots. Frost runes at level 2, a second bow and an ice-crystal crown at level 3.' },
      enemyTxt: { name: 'Frostgnaw', desc: 'A hopping blue furball with icicle teeth, out to snuff the fire.' },
      soundTxt: 'A wooden twang and a crystal tick to fire, glass tinkles on hit, an icy shatter on death.',
      musicTxt: 'Sparse and cold: celesta bells, a breathy flute, a deep drum and a soft shaker. 84 bpm, A dorian.',
      song: song(84, 'a:dorian', {
        drum: { s: 'kick ~ ~ ~ [~ kick] ~ ~ ~', gain: 0.7, rev: 0.4 },
        shaker: { s: '~ shaker ~ shaker', gain: 0.3 },
        pad: { inst: 'pad', n: '<[0,2,4] [3,5,7] [5,7,9] [4,6,8]>', lpf: 0.4, gain: 0.35, rev: 0.7 },
        celesta: { inst: 'bell', n: '[0 4 7 9 7 4 2 4]', add: ['<0 3 5 4>'], oct: 1, gain: 0.28, delay: 0.4, rev: 0.6, pan: 'rand' },
        flute: { inst: 'flute', n: '<[4@3 ~] [2@2 3 4] [5@3 4] 2>', gain: 0.35, rev: 0.5 },
      }),
      floor(x, s, W, H, now) {
        x.fillStyle = this.pal.floor; x.fillRect(0, 0, W * s, H * s);
        x.fillStyle = '#e6eff6'; for (let i = 0; i < 10; i++) E(x, hash(i) * W * s, hash(i + 20) * H * s, (0.5 + hash(i + 40) * 0.6) * s, (0.18 + hash(i + 60) * 0.12) * s);
        for (let i = 0; i < 30; i++) {
          const a = Math.sin(now / 400 + i * 2.3); if (a < 0.3) continue;
          x.fillStyle = `rgba(255,255,255,${a})`; const px = hash(i + 100) * W * s, py = hash(i + 130) * H * s, k = 0.05 * s * a;
          x.fillRect(px - k, py - 0.6, 2 * k, 1.2); x.fillRect(px - 0.6, py - k, 1.2, 2 * k);
        }
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 0.02 * s; for (let i = 0; i < 14; i++) { const px = hash(i + 200) * W; L(x, px * s, (y0 + 0.15) * s, (px + 0.5) * s, (y1 - 0.15) * s); }
        x.strokeStyle = 'rgba(40,80,130,.45)'; x.lineWidth = 1.2;
        for (let i = 0; i < 5; i++) {
          let px = hash(i + 300) * W, py = y0 + 0.25 + hash(i + 310) * (y1 - y0 - 0.5); x.beginPath(); x.moveTo(px * s, py * s);
          for (let k = 0; k < 4; k++) { px += 0.15 + hash(i * 9 + k) * 0.15; py += (hash(i * 7 + k) - 0.5) * 0.25; x.lineTo(px * s, py * s); }
          x.stroke();
        }
        x.fillStyle = this.pal.edge; for (let i = 0; i <= W * 3; i++) { C(x, (i / 3) * s, y0 * s, (0.1 + hash(i + 400) * 0.06) * s); C(x, (i / 3 + 0.15) * s, y1 * s, (0.1 + hash(i + 500) * 0.06) * s); }
      },
      tower(x, s, lvl, ang, now, ready) {
        shadow(x, s, 0.42);
        x.fillStyle = '#7d8a99'; x.strokeStyle = '#56616e'; x.lineWidth = 0.03 * s; P(x, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * 0.42 * s, Math.sin(i * TAU / 6) * 0.42 * s])); x.fill(); x.stroke();
        x.fillStyle = '#f4fbff'; E(x, -0.12 * s, -0.22 * s, 0.22 * s, 0.1 * s, -0.3);
        if (lvl >= 1) {
          x.strokeStyle = `rgba(90,190,255,${0.6 + 0.3 * Math.sin(now / 300)})`; x.lineWidth = 0.025 * s;
          for (let i = 0; i < 6; i++) { const px = Math.cos(i * TAU / 6 + 0.52) * 0.3 * s, py = Math.sin(i * TAU / 6 + 0.52) * 0.3 * s; L(x, px - 0.04 * s, py, px + 0.04 * s, py); L(x, px, py - 0.04 * s, px, py + 0.04 * s); }
        }
        x.save(); x.rotate(ang);
        x.fillStyle = '#7a5230'; x.fillRect(-0.3 * s, -0.05 * s, 0.62 * s, 0.1 * s);
        for (let b = 0; b < (lvl >= 2 ? 2 : 1); b++) {
          const bx = (0.12 - b * 0.16) * s, cx = bx - 0.25 * s, ex = cx + Math.cos(0.95) * 0.38 * s, ey = Math.sin(0.95) * 0.38 * s;
          x.strokeStyle = '#5e3c22'; x.lineWidth = 0.07 * s; x.beginPath(); x.arc(cx, 0, 0.38 * s, -0.95, 0.95); x.stroke();
          x.strokeStyle = '#e8f4ff'; x.lineWidth = 0.015 * s; x.beginPath(); x.moveTo(ex, -ey); x.lineTo(ready ? cx - 0.05 * s : ex - 0.02 * s, 0); x.lineTo(ex, ey); x.stroke();
        }
        if (ready) { x.fillStyle = '#d8f2ff'; x.strokeStyle = '#3aa0ff'; x.lineWidth = 0.015 * s; P(x, [[-0.25 * s, 0], [0, -0.045 * s], [0.44 * s, 0], [0, 0.045 * s]]); x.fill(); x.stroke(); }
        x.restore();
        if (lvl >= 2) for (let i = 0; i < 3; i++) {
          x.save(); x.rotate(-Math.PI / 2 + i * TAU / 3 + 0.5); x.translate(0.3 * s, 0); glow(x, 0.08 * s, 0, 0.2 * s, '#7fd0ff', 0.5);
          x.fillStyle = '#bfe6ff'; x.strokeStyle = '#3aa0ff'; x.lineWidth = 0.015 * s; P(x, [[0, -0.05 * s], [0.22 * s, 0], [0, 0.05 * s], [-0.03 * s, 0]]); x.fill(); x.stroke(); x.restore();
        }
        x.fillStyle = '#56616e'; C(x, 0, 0, 0.07 * s);
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 3, ['#ffffff'], 'puff', 0.5, 0.06, 0.5, 0); burst(ps, mx, my, 4, ['#bfe6ff'], 'sq', 1.5, 0.02, 0.3); },
      shot(x, s, sh) {
        x.rotate(sh.a); x.fillStyle = '#d8f2ff'; x.strokeStyle = '#3aa0ff'; x.lineWidth = 0.015 * s;
        P(x, [[-0.2 * s, 0], [0, -0.045 * s], [0.14 * s, 0], [0, 0.045 * s]]); x.fill(); x.stroke();
        x.fillStyle = '#fff'; x.fillRect(-0.12 * s, -0.008 * s, 0.18 * s, 0.016 * s);
      },
      hit: [['#ffffff', '#bfe6ff', '#3aa0ff'], 'sq'], die: [['#6f8fc8', '#ffffff', '#bfe6ff'], 'sq'],
      enemy(x, s, now, o) {
        const r = 0.3 * s, hop = Math.abs(Math.sin(now / 170 + o.id)), sq = 1 + 0.12 * (1 - hop);
        x.fillStyle = 'rgba(30,60,100,.25)'; E(x, 0, 0.95 * r, (0.8 - 0.2 * hop) * r, 0.2 * r);
        x.translate(0, -hop * 0.45 * r); x.scale(sq, 1 / sq);
        x.fillStyle = '#5b7fc4'; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; C(x, Math.cos(a) * 0.9 * r, Math.sin(a) * 0.9 * r, 0.2 * r); }
        x.fillStyle = '#6f8fc8'; C(x, 0, 0, 0.95 * r);
        x.fillStyle = '#a8c0ea'; E(x, 0.1 * r, 0.35 * r, 0.5 * r, 0.38 * r);
        x.fillStyle = '#f4fbff'; P(x, [[-0.45 * r, -0.7 * r], [-0.6 * r, -1.25 * r], [-0.2 * r, -0.82 * r]]); x.fill(); P(x, [[0.25 * r, -0.82 * r], [0.45 * r, -1.3 * r], [0.55 * r, -0.65 * r]]); x.fill();
        x.fillStyle = '#fff'; C(x, 0.15 * r, -0.2 * r, 0.2 * r); C(x, 0.6 * r, -0.2 * r, 0.17 * r);
        x.fillStyle = '#10202e'; C(x, 0.22 * r, -0.18 * r, 0.09 * r); C(x, 0.66 * r, -0.18 * r, 0.08 * r);
        x.strokeStyle = '#2a3e66'; x.lineWidth = 0.06 * r; L(x, 0.18 * r, 0.15 * r, 0.72 * r, 0.12 * r);
        x.fillStyle = '#fff'; P(x, [[0.25 * r, 0.15 * r], [0.33 * r, 0.45 * r], [0.42 * r, 0.14 * r]]); x.fill(); P(x, [[0.5 * r, 0.14 * r], [0.58 * r, 0.4 * r], [0.65 * r, 0.13 * r]]); x.fill();
      },
      sfx: {
        fire(g, t, lvl, p) { tone(g, 'triangle', 200, 175, t, 0.22, 0.24, p, { lp: 1400 }); noise(g, 'highpass', 4000, 4000, 1, t, 0.03, 0.12, p); tone(g, 'sine', 3200, 3200, t + 0.01, 0.08, 0.04, p); },
        hit(g, t, p) { for (let i = 0; i < 4; i++) { const f = 2500 + R() * 1700; tone(g, 'sine', f, f, t + i * 0.025, 0.12, 0.045, p, { wet: 0.3 }); } },
        die(g, t, p) { noise(g, 'highpass', 2500, 6000, 1, t, 0.3, 0.15, p); for (let i = 0; i < 6; i++) { const f = 3000 + R() * 2000; tone(g, 'sine', f, f, t + i * 0.03, 0.1, 0.04, p, { wet: 0.3 }); } },
      },
    },

    // ---------------------------------------------------------------- 5. Sugar Rush
    {
      id: 'sugar', name: 'Sugar Rush', tagline: 'Not one gem drop leaves the jar!', font: '"Comic Sans MS", "Chalkboard SE", cursive', bg: '#2a1030',
      pal: { floor: '#ffd3e6', floor2: '#ffe6f1', path: '#f3cf8a', edge: '#d9a55a', accent: '#ff4f9a', text: '#ffe6f4', enemy: '#6ee678', core: '#5ef0ff' },
      words: { cores: 'gem drops', credits: 'sprinkles', wave: 'rush', vault: 'candy jar' },
      towerTxt: { name: 'Gumball Popper', desc: 'A gumball machine that fires gumballs from its chute. A candy stripe at level 2, a bigger dome with a cherry on top at level 3.' },
      enemyTxt: { name: 'Jelly Nibbler', desc: 'A wobbly green jelly with tiny teeth that squashes and stretches as it bounces.' },
      soundTxt: 'A bright pop to fire, a squish on hit, a candy-crunch burst on death.',
      musicTxt: 'Bouncy chiptune: square-wave lead and bass, a four-on-the-floor kick with claps. 128 bpm, C major.',
      song: song(128, 'c:major', {
        kick: { s: 'kick*4', pump: 0.3, gain: 0.85 },
        clap: { s: '~ clap ~ clap', gain: 0.5 },
        hat: { s: '[~ hat]*4', gain: 0.35 },
        bass: { inst: 'square', n: '[0 0 7 0]*2', add: ['<0 3 4 4>', '-14'], lpf: 0.5, gain: 0.32, duck: true },
        lead: { inst: 'square', n: '<[4 4 5 4 2 ~ 0 ~] [3 3 4 3 1 ~ 4 ~] [4 5 7 5 4 2 0 2] [1 2 3 4 ~ 4 7 ~]>', oct: 1, lpf: 0.7, gain: 0.25, delay: 0.2 },
      }),
      floor(x, s, W, H) {
        for (let i = 0; i < W * 2; i++) for (let j = 0; j < H * 2; j++) { x.fillStyle = (i + j) % 2 ? this.pal.floor : this.pal.floor2; x.fillRect(i * s / 2, j * s / 2, s / 2 + 1, s / 2 + 1); }
        const cols = ['#ff4f9a', '#4fc3ff', '#ffd23b', '#7dff8a', '#b47dff'];
        for (let i = 0; i < 50; i++) { x.save(); x.translate(hash(i) * W * s, hash(i + 11) * H * s); x.rotate(hash(i + 22) * TAU); x.fillStyle = cols[i % 5]; RR(x, -0.05 * s, -0.015 * s, 0.1 * s, 0.03 * s, 0.015 * s); x.fill(); x.restore(); }
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        x.save(); x.beginPath(); x.rect(0, y0 * s, W * s, (y1 - y0) * s); x.clip();
        x.strokeStyle = 'rgba(180,120,50,.45)'; x.lineWidth = 0.025 * s;
        for (let i = -4; i < W * 4 + 4; i++) { L(x, i * 0.25 * s, y0 * s, (i * 0.25 + 1) * s, y1 * s); L(x, (i * 0.25 + 1) * s, y0 * s, i * 0.25 * s, y1 * s); }
        x.restore();
        x.fillStyle = '#fff7fb'; x.fillRect(0, (y0 - 0.06) * s, W * s, 0.12 * s); for (let i = 0; i < W * 2; i++) if (hash(i + 600) > 0.4) C(x, (i / 2 + 0.25) * s, (y0 + 0.06) * s, (0.04 + hash(i + 610) * 0.05) * s);
        x.fillStyle = '#ff9fc8'; x.fillRect(0, (y1 - 0.06) * s, W * s, 0.12 * s); for (let i = 0; i < W * 2; i++) if (hash(i + 700) > 0.4) C(x, (i / 2 + 0.1) * s, (y1 + 0.06) * s, (0.04 + hash(i + 710) * 0.05) * s);
      },
      origin: (a) => [Math.cos(a) * 0.42, 0.14 + Math.sin(a) * 0.42],
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.38);
        x.save(); x.translate(0, 0.14 * s); x.rotate(ang); x.fillStyle = '#c0c6cc'; RR(x, 0, -0.06 * s, 0.42 * s, 0.12 * s, 0.03 * s); x.fill(); x.fillStyle = '#4a4f55'; x.fillRect(0.36 * s, -0.045 * s, 0.06 * s, 0.09 * s); x.restore();
        x.fillStyle = '#e8344e'; RR(x, -0.3 * s, 0.03 * s, 0.6 * s, 0.37 * s, 0.08 * s); x.fill();
        if (lvl >= 1) { x.save(); RR(x, -0.3 * s, 0.03 * s, 0.6 * s, 0.37 * s, 0.08 * s); x.clip(); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 0.05 * s; for (let i = -4; i < 5; i++) L(x, (i * 0.15 - 0.2) * s, 0.45 * s, (i * 0.15 + 0.2) * s, 0); x.restore(); }
        x.fillStyle = 'rgba(255,140,160,.8)'; x.fillRect(-0.26 * s, 0.08 * s, 0.05 * s, 0.25 * s);
        x.fillStyle = '#c0c6cc'; C(x, 0, 0.24 * s, 0.07 * s); x.fillStyle = '#7a8088'; x.fillRect(-0.05 * s, 0.22 * s, 0.1 * s, 0.03 * s);
        const R2 = (0.26 + (lvl >= 2 ? 0.05 : 0)) * s, cy = (-0.12 - (lvl >= 2 ? 0.04 : 0)) * s;
        x.save(); x.beginPath(); x.arc(0, cy, R2, 0, TAU); x.clip();
        x.fillStyle = 'rgba(230,248,255,.9)'; x.fillRect(-R2, cy - R2, 2 * R2, 2 * R2);
        const cols = ['#ff4f9a', '#4fc3ff', '#ffd23b', '#7dff8a', '#b47dff'];
        for (let i = 0; i < 16; i++) { x.fillStyle = cols[i % 5]; C(x, (hash(i) - 0.5) * 1.7 * R2, cy + (hash(i + 7) - 0.25) * 1.4 * R2, 0.075 * s); }
        x.restore();
        x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 0.02 * s; x.beginPath(); x.arc(0, cy, R2, 0, TAU); x.stroke();
        x.lineWidth = 0.035 * s; x.beginPath(); x.arc(0, cy, R2 * 0.75, 3.6, 4.4); x.stroke();
        x.fillStyle = '#c0c6cc'; x.fillRect(-0.22 * s, cy + R2 * 0.85, 0.44 * s, 0.06 * s);
        if (lvl >= 2) { x.strokeStyle = '#3c8a3c'; x.lineWidth = 0.025 * s; x.beginPath(); x.moveTo(0.03 * s, cy - R2 - 0.05 * s); x.quadraticCurveTo(0.08 * s, cy - R2 - 0.18 * s, 0.14 * s, cy - R2 - 0.2 * s); x.stroke(); x.fillStyle = '#e8203e'; C(x, 0.02 * s, cy - R2 - 0.04 * s, 0.075 * s); x.fillStyle = '#fff'; C(x, -0.01 * s, cy - R2 - 0.07 * s, 0.02 * s); }
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 5, ['#ff4f9a', '#4fc3ff', '#ffd23b', '#7dff8a'], 'sq', 2, 0.025, 0.35); },
      shot(x, s, sh) { x.fillStyle = ['#ff4f9a', '#4fc3ff', '#ffd23b', '#7dff8a', '#b47dff'][sh.n % 5]; C(x, 0, 0, 0.09 * s); x.fillStyle = 'rgba(255,255,255,.8)'; C(x, -0.03 * s, -0.03 * s, 0.03 * s); },
      hit: [['#ff4f9a', '#4fc3ff', '#ffd23b', '#7dff8a', '#b47dff'], 'sq'], die: [['#6ee678', '#b8ffb0', '#ffffff', '#ff4f9a'], 'sq'],
      enemy(x, s, now, o) {
        const r = 0.3 * s, k = Math.sin(now / 110 + o.id), sx = 1 + 0.13 * k, sy = 1 / sx;
        x.fillStyle = 'rgba(80,20,60,.2)'; E(x, 0, 0.95 * r, 0.85 * r * sx, 0.18 * r);
        x.translate(0, 0.9 * r); x.scale(sx, sy); x.translate(0, -0.9 * r);
        x.fillStyle = 'rgba(70,190,90,.95)'; E(x, -0.45 * r, 0.82 * r, 0.28 * r, 0.15 * r); E(x, 0.45 * r, 0.82 * r, 0.28 * r, 0.15 * r);
        x.fillStyle = 'rgba(110,230,120,.9)'; RR(x, -r, -0.95 * r, 2 * r, 1.8 * r, 0.75 * r); x.fill();
        x.fillStyle = 'rgba(60,180,80,.35)'; E(x, 0.1 * r, 0.2 * r, 0.6 * r, 0.45 * r);
        x.fillStyle = 'rgba(255,255,255,.6)'; E(x, -0.45 * r, -0.5 * r, 0.25 * r, 0.14 * r, -0.5); C(x, -0.15 * r, -0.72 * r, 0.06 * r);
        x.fillStyle = '#111'; C(x, 0.15 * r, -0.25 * r, 0.12 * r); C(x, 0.6 * r, -0.25 * r, 0.12 * r);
        x.fillStyle = '#fff'; C(x, 0.19 * r, -0.3 * r, 0.04 * r); C(x, 0.64 * r, -0.3 * r, 0.04 * r);
        x.fillStyle = '#2a5a2a'; E(x, 0.38 * r, 0.15 * r, 0.22 * r, 0.12 * r);
        x.fillStyle = '#fff'; x.fillRect(0.25 * r, 0.04 * r, 0.09 * r, 0.09 * r); x.fillRect(0.42 * r, 0.04 * r, 0.09 * r, 0.09 * r);
      },
      sfx: {
        fire(g, t, lvl, p) { tone(g, 'sine', 1300, 380, t, 0.07, 0.3, p); noise(g, 'highpass', 2500, 2500, 1, t, 0.025, 0.14, p); },
        hit(g, t, p) { noise(g, 'lowpass', 700, 200, 1, t, 0.13, 0.28, p); tone(g, 'sine', 260, 110, t, 0.11, 0.2, p); },
        die(g, t, p) { for (let i = 0; i < 5; i++) noise(g, 'bandpass', 1500 + R() * 2500, 1500, 6, t + i * 0.035, 0.05, 0.18, p); tone(g, 'square', 1047, 1047, t + 0.05, 0.12, 0.05, p, { lp: 3000 }); tone(g, 'square', 1568, 1568, t + 0.12, 0.15, 0.05, p, { lp: 3000 }); },
      },
    },

    // ---------------------------------------------------------------- 6. Sun Temple
    {
      id: 'temple', name: 'Sun Temple', tagline: 'The sun guards what the sands would steal.', font: '"Palatino Linotype", "Book Antiqua", serif', bg: '#1e1208',
      pal: { floor: '#d2a564', floor2: '#c79957', path: '#9a7a4f', edge: '#e8c27a', accent: '#ffcc33', text: '#fff0d0', enemy: '#2fb3a6', core: '#2fd3c0' },
      words: { cores: 'relics', credits: 'gold', wave: 'swarm', vault: 'sanctum' },
      towerTxt: { name: 'Sun Obelisk', desc: 'A stepped stone pyramid with a golden mirror that swings round to focus a sunbeam, so it hits instantly. A jewel tip at level 2, a turning sun ring at level 3.' },
      enemyTxt: { name: 'Sand Scarab', desc: 'A turquoise-shelled beetle that scuttles in on six legs.' },
      soundTxt: 'A bright shimmering beam, a sizzle on hit, a dry crack and hiss of sand on death.',
      musicTxt: 'Hand drums (toms and shaker), a low drone and a winding flute. 104 bpm, E phrygian.',
      beam: true,
      song: song(104, 'e:phrygian', {
        kick: { s: '[kick ~ ~ kick] ~', gain: 0.7 },
        tom: { s: '[tom ~ tom tom] [~ tom ~ tom]', note: 'e2', gain: 0.45, rev: 0.2 },
        shaker: { s: 'shaker*8', vel: '[0.4 1]*4', gain: 0.32 },
        drone: { inst: 'pad', n: '[0,4]', add: ['-7'], lpf: 0.35, gain: 0.35, rev: 0.5 },
        flute: { inst: 'flute', n: '<[0@2 1 3 4@4] [5 4 3 1 0@4] [1@2 3 4 6@2 5 4] [3@2 1 0@4 ~ ~]>', oct: 1, gain: 0.36, delay: 0.3, rev: 0.4 },
      }),
      floor(x, s, W, H) {
        x.fillStyle = this.pal.floor; x.fillRect(0, 0, W * s, H * s); x.lineWidth = 0.03 * s;
        for (const [col, dy] of [['rgba(150,100,50,.25)', 0.04], ['rgba(240,205,140,.6)', 0]]) {
          x.strokeStyle = col;
          for (let i = 0; i < 22; i++) { const cx = hash(i) * W, cy = hash(i + 33) * H + dy, w = 0.4 + hash(i + 66) * 0.5; x.beginPath(); x.moveTo((cx - w) * s, cy * s); x.quadraticCurveTo(cx * s, (cy - 0.12) * s, (cx + w) * s, cy * s); x.stroke(); }
        }
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = '#6e5434'; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        const h = (y1 - y0) / 2;
        for (let r = 0; r < 2; r++) {
          let xx = r ? -0.3 : 0, i = 0;
          while (xx < W) {
            const w = 0.6 + hash(r * 50 + i) * 0.3, gx = (xx + w / 2) * s, gy = (y0 + r * h + h / 2) * s;
            x.fillStyle = mix('#b08e60', '#8a6c44', hash(r * 70 + i)); x.fillRect((xx + 0.025) * s, (y0 + r * h + 0.025) * s, (w - 0.05) * s, (h - 0.05) * s);
            if (hash(r * 90 + i) > 0.55) {
              x.strokeStyle = 'rgba(70,45,20,.6)'; x.lineWidth = 0.025 * s; const kind = Math.floor(hash(r * 95 + i) * 3);
              if (kind === 0) { x.beginPath(); x.arc(gx, gy, 0.08 * s, 0, TAU); x.stroke(); x.fillStyle = 'rgba(70,45,20,.6)'; C(x, gx, gy, 0.02 * s); }
              else if (kind === 1) { x.beginPath(); for (let k = 0; k < 5; k++) x.lineTo(gx + (k - 2) * 0.05 * s, gy + (k % 2 ? -0.06 : 0.06) * s); x.stroke(); }
              else for (let k = -1; k <= 1; k++) L(x, gx + k * 0.06 * s, gy - 0.08 * s, gx + k * 0.06 * s, gy + 0.08 * s);
            }
            xx += w; i++;
          }
        }
        x.strokeStyle = this.pal.edge; x.lineWidth = 0.04 * s; L(x, 0, y0 * s, W * s, y0 * s); L(x, 0, y1 * s, W * s, y1 * s);
      },
      origin: (a) => [Math.cos(a) * 0.32, Math.sin(a) * 0.32],
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.46);
        for (const [w, c] of [[0.42, '#a8814e'], [0.32, '#c79a5e'], [0.22, '#ddb276']]) { x.fillStyle = c; RR(x, -w * s, -w * s, 2 * w * s, 2 * w * s, 0.03 * s); x.fill(); }
        const q = 0.16 * s;
        for (const [pts, c] of [[[[-q, -q], [q, -q]], '#f0d08a'], [[[q, -q], [q, q]], '#d4ae62'], [[[q, q], [-q, q]], '#b88f48'], [[[-q, q], [-q, -q]], '#e2bf74']]) { x.fillStyle = c; P(x, [...pts, [0, 0]]); x.fill(); }
        if (lvl >= 1) { x.strokeStyle = 'rgba(110,70,30,.6)'; x.lineWidth = 0.02 * s; x.strokeRect(-0.27 * s, -0.27 * s, 0.54 * s, 0.54 * s); glow(x, 0, 0, 0.18 * s, '#2fd3c0', 0.7); x.fillStyle = '#2fd3c0'; C(x, 0, 0, 0.05 * s); }
        else { x.fillStyle = '#ffcc33'; C(x, 0, 0, 0.04 * s); }
        if (lvl >= 2) { x.save(); x.rotate(now / 1200); x.strokeStyle = 'rgba(255,204,51,.85)'; x.lineWidth = 0.03 * s; x.setLineDash([0.08 * s, 0.06 * s]); x.beginPath(); x.arc(0, 0, 0.5 * s, 0, TAU); x.stroke(); x.restore(); }
        x.save(); x.rotate(ang);
        x.strokeStyle = '#c9a032'; x.lineWidth = 0.05 * s; L(x, 0.05 * s, 0, 0.3 * s, 0);
        glow(x, 0.32 * s, 0, 0.28 * s, '#ffcc33', 0.5);
        x.fillStyle = '#ffcc33'; C(x, 0.32 * s, 0, 0.1 * s); x.fillStyle = '#fff3c0'; C(x, 0.3 * s, -0.02 * s, 0.045 * s);
        x.restore();
      },
      beamDraw(x, s, x0, y0, x1, y1, k) {
        x.lineCap = 'round'; x.strokeStyle = `rgba(255,204,51,${0.5 * k})`; x.lineWidth = 0.22 * s * k; L(x, x0, y0, x1, y1);
        x.strokeStyle = `rgba(255,250,220,${k})`; x.lineWidth = 0.07 * s * k; L(x, x0, y0, x1, y1); glow(x, x1, y1, 0.4 * s, '#ffe9a0', k);
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 3, ['#ffcc33', '#fff3c0'], 'mote', 0.8, 0.03, 0.4); },
      hit: [['#ffcc33', '#fff3c0', '#e8c27a'], 'dot'], die: [['#2fd3c0', '#1d3b38', '#e8c27a', '#ffcc33'], 'sq'],
      enemy(x, s, now, o) {
        const r = 0.3 * s, w = Math.sin(now / 70 + o.id);
        x.fillStyle = 'rgba(80,50,20,.3)'; E(x, 0.1 * r, 0.18 * r, 1.05 * r, 0.82 * r);
        x.strokeStyle = '#1d2f2c'; x.lineWidth = 0.1 * r; x.lineCap = 'round';
        for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
          const bx = (i - 1) * 0.45 * r, sw = (i % 2 ? w : -w) * sd * 0.25;
          x.beginPath(); x.moveTo(bx, sd * 0.4 * r); x.lineTo(bx + (sw * 0.8 + 0.1) * r, sd * 1.0 * r); x.lineTo(bx + (sw + 0.25) * r, sd * 1.18 * r); x.stroke();
        }
        x.fillStyle = '#1d3b38'; E(x, 0.85 * r, 0, 0.35 * r, 0.4 * r);
        x.strokeStyle = '#e8c27a'; x.lineWidth = 0.08 * r;
        for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(1.1 * r, sd * 0.15 * r); x.quadraticCurveTo(1.45 * r, sd * 0.2 * r, 1.35 * r, 0); x.stroke(); }
        x.fillStyle = '#2fb3a6'; x.strokeStyle = '#e8c27a'; x.lineWidth = 0.07 * r; x.beginPath(); x.ellipse(-0.1 * r, 0, 0.95 * r, 0.75 * r, 0, 0, TAU); x.fill(); x.stroke();
        x.strokeStyle = '#1d5a54'; x.lineWidth = 0.06 * r; L(x, -1.0 * r, 0, 0.8 * r, 0);
        x.fillStyle = 'rgba(200,255,245,.5)'; E(x, -0.3 * r, -0.38 * r, 0.32 * r, 0.1 * r, -0.1);
        x.fillStyle = '#e8c27a'; for (const [a, b] of [[-0.5, -0.3], [-0.5, 0.3], [0.1, -0.4], [0.1, 0.4]]) C(x, a * r, b * r, 0.06 * r);
      },
      sfx: {
        fire(g, t, lvl, p) { tone(g, 'sine', 1760, 1500, t, 0.28, 0.07, p, { wet: 0.3 }); tone(g, 'sine', 2640, 2250, t, 0.22, 0.04, p); noise(g, 'bandpass', 5000, 5000, 8, t, 0.2, 0.08, p); },
        hit(g, t, p) { noise(g, 'highpass', 3000, 5000, 1, t, 0.18, 0.12, p); },
        die(g, t, p) { tone(g, 'square', 300, 60, t, 0.1, 0.08, p, { lp: 1200 }); noise(g, 'lowpass', 1500, 300, 1, t, 0.35, 0.2, p); },
      },
    },

    // ---------------------------------------------------------------- 7. Iron Armada (space gunship)
    {
      id: 'armada', name: 'Iron Armada', tagline: 'Hold the deck. Repel all boarders.', font: 'Bahnschrift, "Segoe UI", sans-serif', bg: '#0b0e12',
      pal: { floor: '#3a4048', floor2: '#323840', path: '#22262c', edge: '#f2b400', accent: '#ff8a1e', text: '#e4ecf4', enemy: '#9aa6b2', core: '#4ad8ff' },
      words: { cores: 'fuel cells', credits: 'scrap', wave: 'boarding wave', vault: 'reactor' },
      towerTxt: { name: 'Rail Battery', desc: 'An armoured gun turret bolted to the hull, with twin rail barrels. Missile pods at level 2; a third barrel, glowing heat vents and a spinning radar dish at level 3.' },
      enemyTxt: { name: 'Boarding Pod', desc: 'A small armoured pod with clamp claws and a sputtering thruster, here to cut its way in.' },
      soundTxt: 'A heavy metal chunk-and-boom with a rail zip to fire, a hard clang on hit, a crunching metal blast on death.',
      musicTxt: 'Industrial and driving: pounding kick, hard snare, a squelchy acid bassline and a saw-wave alarm melody. 132 bpm, E minor.',
      song: song(132, 'e:minor', {
        kick: { s: 'kick*4', pump: 0.3, gain: 0.9 },
        snare: { s: '~ snare ~ snare', gain: 0.5, rev: 0.2 },
        hat: { s: 'hat*8', vel: '[0.4 1]*4', gain: 0.3 },
        bass: { inst: 'acid', n: '[0 0 7 0 0 4 0 6]', add: ['<0 0 -2 3>', '-14'], lpf: [0.25, 0.6, 4], q: 8, gain: 0.4, duck: true },
        alarm: { inst: 'saw', n: '<[7@3 ~] [6@3 ~] [7@2 9 7] [10@3 ~]>', lpf: 0.5, gain: 0.2, delay: 0.25, rev: 0.3 },
      }),
      floor(x, s, W, H, now) {
        x.fillStyle = '#1c2026'; x.fillRect(0, 0, W * s, H * s);
        for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
          const h = hash(i * 5 + j * 17);
          x.fillStyle = h > 0.5 ? this.pal.floor : this.pal.floor2; x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
          x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, 0.05 * s);
          x.fillStyle = '#5a626c'; for (const [a, b] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9], [0.5, 0.1], [0.5, 0.9]]) C(x, (i + a) * s, (j + b) * s, 0.025 * s);
          if (h > 0.8) { x.fillStyle = '#20242a'; for (let k = 0; k < 4; k++) { RR(x, (i + 0.25) * s, (j + 0.25 + k * 0.14) * s, 0.5 * s, 0.07 * s, 0.03 * s); x.fill(); } }
          else if (h < 0.15) { const on = Math.sin(now / 300 + i * 3 + j) > 0, c = on ? '#ff4a3a' : '#4aff7a'; glow(x, (i + 0.8) * s, (j + 0.8) * s, 0.12 * s, c, 0.6); x.fillStyle = c; C(x, (i + 0.8) * s, (j + 0.8) * s, 0.03 * s); }
        }
      },
      path(x, s, W, y0, y1, now) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        for (const yy of [y0, y1 - 0.12]) {
          x.save(); x.beginPath(); x.rect(0, yy * s, W * s, 0.12 * s); x.clip();
          x.fillStyle = '#f2b400'; x.fillRect(0, yy * s, W * s, 0.12 * s); x.fillStyle = '#1a1a1a';
          for (let i = -1; i < W * 5; i++) { P(x, [[i * 0.2 * s, (yy + 0.12) * s], [(i * 0.2 + 0.1) * s, yy * s], [(i * 0.2 + 0.2) * s, yy * s], [(i * 0.2 + 0.1) * s, (yy + 0.12) * s]]); x.fill(); }
          x.restore();
        }
        const m = (y0 + y1) / 2; x.fillStyle = 'rgba(255,138,30,.2)';
        for (let i = 0; i < W * 2; i++) { const cx = i * 0.5 + 0.25; P(x, [[(cx - 0.1) * s, (m - 0.15) * s], [(cx + 0.05) * s, m * s], [(cx - 0.1) * s, (m + 0.15) * s], [(cx - 0.03) * s, m * s]]); x.fill(); }
        for (let i = 0; i < W * 2; i++) for (const yy of [y0 + 0.22, y1 - 0.22]) {
          const a = Math.max(0, Math.sin(i * 0.7 - now / 120)); glow(x, (i * 0.5 + 0.25) * s, yy * s, 0.1 * s, '#4ad8ff', 0.15 + 0.6 * a);
          x.fillStyle = a > 0.5 ? '#bff2ff' : '#2a5a6a'; C(x, (i * 0.5 + 0.25) * s, yy * s, 0.022 * s);
        }
      },
      origin: (a) => [Math.cos(a) * 0.62, Math.sin(a) * 0.62],
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.48);
        const oct = (r) => P(x, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * TAU / 8 + TAU / 16) * r, Math.sin(i * TAU / 8 + TAU / 16) * r]));
        x.fillStyle = '#4a525c'; x.strokeStyle = '#1a1e22'; x.lineWidth = 0.03 * s; oct(0.47 * s); x.fill(); x.stroke();
        x.fillStyle = '#5c6570'; oct(0.39 * s); x.fill();
        x.fillStyle = '#2a2f36'; for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; C(x, Math.cos(a) * 0.42 * s, Math.sin(a) * 0.42 * s, 0.025 * s); }
        if (lvl >= 2) for (const [vx, vy] of [[-0.3, 0.3], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3]]) {
          glow(x, vx * s, vy * s, 0.16 * s, '#ff6a1a', 0.45 + 0.2 * Math.sin(now / 200)); x.fillStyle = '#ff9a4a';
          for (let k = 0; k < 3; k++) x.fillRect((vx - 0.06) * s, (vy - 0.05 + k * 0.04) * s, 0.12 * s, 0.018 * s);
        }
        x.save(); x.rotate(ang);
        const nb = lvl >= 2 ? 3 : 2, len = (0.56 + lvl * 0.04) * s;
        for (let i = 0; i < nb; i++) {
          const oy = (i - (nb - 1) / 2) * 0.12 * s;
          x.fillStyle = '#23272d'; x.fillRect(0.05 * s, oy - 0.045 * s, len, 0.09 * s);
          x.fillStyle = '#8a949e'; x.fillRect(0.05 * s, oy - 0.045 * s, len, 0.018 * s); x.fillRect(0.05 * s, oy + 0.027 * s, len, 0.018 * s);
          x.fillStyle = rgba('#4ad8ff', 0.55 + 0.35 * Math.sin(now / 90 + i)); x.fillRect(0.12 * s, oy - 0.008 * s, len - 0.1 * s, 0.016 * s);
          x.fillStyle = '#4a525c'; x.fillRect(len - 0.02 * s, oy - 0.06 * s, 0.07 * s, 0.12 * s); x.fillRect(len * 0.55, oy - 0.055 * s, 0.04 * s, 0.11 * s);
        }
        if (lvl >= 1) for (const sd of [-1, 1]) {
          x.fillStyle = '#3a4148'; RR(x, -0.2 * s, sd * 0.3 * s - 0.08 * s, 0.32 * s, 0.16 * s, 0.03 * s); x.fill();
          for (let k = 0; k < 3; k++) { x.fillStyle = '#1a1e22'; C(x, (-0.12 + k * 0.09) * s, sd * 0.3 * s, 0.035 * s); x.fillStyle = '#e83a2a'; C(x, (-0.12 + k * 0.09) * s, sd * 0.3 * s, 0.02 * s); }
        }
        x.fillStyle = '#6b7580'; x.strokeStyle = '#1a1e22'; x.lineWidth = 0.025 * s;
        P(x, [[-0.27 * s, -0.2 * s], [0.12 * s, -0.24 * s], [0.25 * s, -0.11 * s], [0.25 * s, 0.11 * s], [0.12 * s, 0.24 * s], [-0.27 * s, 0.2 * s]]); x.fill(); x.stroke();
        x.fillStyle = '#58616b'; x.fillRect(-0.2 * s, -0.13 * s, 0.32 * s, 0.26 * s);
        x.fillStyle = '#f2b400'; x.fillRect(-0.25 * s, -0.17 * s, 0.05 * s, 0.34 * s);
        x.restore();
        if (lvl >= 2) { x.save(); x.rotate(now / 450); x.fillStyle = '#c0c8d0'; E(x, 0, 0, 0.14 * s, 0.05 * s); x.fillStyle = '#8a949e'; E(x, 0, 0, 0.1 * s, 0.025 * s); x.restore(); x.fillStyle = Math.sin(now / 150) > 0 ? '#ff3a2a' : '#5a1a14'; C(x, 0, 0, 0.025 * s); }
        else { x.fillStyle = '#3a4148'; C(x, 0, 0, 0.08 * s); x.fillStyle = '#6b7580'; C(x, -0.015 * s, -0.015 * s, 0.04 * s); }
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 8, ['#ffffff', '#ffcf6b', '#ff8a1e'], 'dot', 4, 0.03, 0.2); burst(ps, mx, my, 3, ['#8a949e'], 'puff', 0.6, 0.08, 0.6); },
      shot(x, s, sh) {
        x.rotate(sh.a); glow(x, 0, 0, 0.16 * s, '#4ad8ff', 0.6);
        x.fillStyle = 'rgba(74,216,255,.35)'; x.fillRect(-0.4 * s, -0.025 * s, 0.4 * s, 0.05 * s);
        x.fillStyle = '#e8fbff'; RR(x, -0.13 * s, -0.025 * s, 0.19 * s, 0.05 * s, 0.025 * s); x.fill();
      },
      hit: [['#ffffff', '#ffcf6b', '#ff8a1e'], 'dot'], die: [['#9aa6b2', '#5c6570', '#ff8a1e', '#ffcf6b'], 'sq'],
      enemy(x, s, now, o) {
        const r = 0.3 * s, fl = 0.6 + 0.25 * Math.sin(now / 30) + 0.15 * Math.sin(now / 17);
        x.translate(Math.sin(now / 40 + o.id) * 0.03 * r, 0);
        glow(x, -1.1 * r, 0, 0.7 * r, '#4ad8ff', 0.6);
        x.fillStyle = 'rgba(120,220,255,.9)'; P(x, [[-0.75 * r, -0.22 * r], [(-0.75 - 0.7 * fl) * r, 0], [-0.75 * r, 0.22 * r]]); x.fill();
        x.fillStyle = '#fff'; P(x, [[-0.75 * r, -0.1 * r], [(-0.75 - 0.35 * fl) * r, 0], [-0.75 * r, 0.1 * r]]); x.fill();
        const cl = Math.sin(now / 150 + o.id) * 0.15;
        x.strokeStyle = '#3a4148'; x.lineWidth = 0.12 * r; x.lineCap = 'round'; x.lineJoin = 'round';
        for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(0.6 * r, sd * 0.35 * r); x.lineTo(1.05 * r, sd * (0.55 + cl) * r); x.lineTo(1.32 * r, sd * (0.2 + cl * 0.5) * r); x.stroke(); }
        x.fillStyle = '#9aa6b2'; x.strokeStyle = '#4a525c'; x.lineWidth = 0.07 * r;
        P(x, [[-0.8 * r, -0.45 * r], [0.4 * r, -0.65 * r], [0.9 * r, -0.3 * r], [0.9 * r, 0.3 * r], [0.4 * r, 0.65 * r], [-0.8 * r, 0.45 * r]]); x.fill(); x.stroke();
        x.fillStyle = '#7a8692'; x.fillRect(-0.55 * r, -0.3 * r, 0.85 * r, 0.6 * r);
        x.fillStyle = '#f2b400'; x.fillRect(-0.75 * r, -0.42 * r, 0.12 * r, 0.84 * r);
        x.fillStyle = '#4a525c'; for (const [a, b] of [[-0.45, -0.2], [-0.45, 0.2], [0.15, -0.2], [0.15, 0.2]]) C(x, a * r, b * r, 0.05 * r);
        glow(x, 0.6 * r, 0, 0.45 * r, '#ff2a1a', 0.7); x.fillStyle = '#ff4a3a'; C(x, 0.6 * r, 0, 0.12 * r); x.fillStyle = '#fff'; C(x, 0.63 * r, -0.03 * r, 0.04 * r);
      },
      sfx: {
        fire(g, t, lvl, p) { noise(g, 'lowpass', 1400, 150, 1, t, 0.3, 0.55, p); tone(g, 'square', 120 - lvl * 15, 38, t, 0.22, 0.25, p, { lp: 600 }); tone(g, 'sawtooth', 2600, 300, t, 0.1, 0.05, p, { lp: 5000 }); },
        hit(g, t, p) { for (const [f, v] of [[523, 0.07], [1407, 0.05], [2350, 0.03]]) tone(g, 'triangle', f, f * 0.97, t, 0.2, v, p); noise(g, 'bandpass', 2500, 2500, 4, t, 0.05, 0.2, p); },
        die(g, t, p) { noise(g, 'lowpass', 2500, 100, 1, t, 0.55, 0.45, p); tone(g, 'sine', 130, 35, t, 0.45, 0.35, p); for (let i = 0; i < 4; i++) { const f = 1500 + R() * 2500; tone(g, 'triangle', f, f, t + 0.1 + i * 0.06, 0.08, 0.03, p); } },
      },
    },

    // ---------------------------------------------------------------- 8. Aether Foundry (steampunk)
    {
      id: 'aether', name: 'Aether Foundry', tagline: 'Full steam ahead, and mind the voltage.', font: 'Rockwell, "Courier New", serif', bg: '#14110e',
      pal: { floor: '#4a423a', floor2: '#3a332c', path: '#3a2c22', edge: '#c87533', accent: '#7fe0c8', text: '#f0e2c8', enemy: '#b8704a', core: '#a0ffe8' },
      words: { cores: 'aether vials', credits: 'sovereigns', wave: 'raid', vault: 'foundry vault' },
      towerTxt: { name: 'Tesla Coilgun', desc: 'A copper boiler with a pressure gauge and a coil-wound gun crackling with blue-green aether. Pipes, a chimney and a second gauge at level 2; twin tesla spires arcing at level 3.' },
      enemyTxt: { name: 'Dirigibot', desc: 'A little gas-bag drone with goggles, tail fins and a buzzing propeller.' },
      soundTxt: 'An electric zap with a hiss of steam to fire, a spark crackle on hit, a balloon pop and a falling whistle on death.',
      musicTxt: 'A shuffling music-hall march: swung hats, oompah bass, a squeezebox-style lead and the odd anvil clank. 110 bpm, F major.',
      song: song(110, 'f:major', {
        kick: { s: '[kick ~ ~] [~ ~ kick] [kick ~ ~] ~', gain: 0.8 },
        snare: { s: '~ snare ~ snare', gain: 0.45, rev: 0.2 },
        shuffle: { s: '[hat ~ hat]*4', gain: 0.3 },
        anvil: { s: '<~ ~ ~ [~ ~ rim rim]>', gain: 0.5, rev: 0.3 },
        bass: { inst: 'bass', n: '[0 ~ 4] [7 ~ 4] [0 ~ 4] [6 ~ 4]', add: ['<0 3 4 0>', '-7'], gain: 0.55 },
        squeeze: { inst: 'saw', n: '<[4 ~ 5 4 ~ 2] [3 ~ 4 3 ~ 1] [4 ~ 6 7 ~ 4] [2 ~ 1 0 ~ ~]>', oct: 1, lpf: 0.4, gain: 0.22, rev: 0.3 },
      }),
      floor(x, s, W, H, now) {
        x.fillStyle = '#24201c'; x.fillRect(0, 0, W * s, H * s);
        for (let j = 0; j < H * 3; j++) for (let i = 0; i < W * 3 + 1; i++) {
          const cx = (i + (j % 2) * 0.5) / 3, cy = (j + 0.5) / 3;
          x.fillStyle = mix(this.pal.floor, this.pal.floor2, hash(i * 13 + j * 7)); RR(x, (cx - 0.15) * s, (cy - 0.14) * s, 0.3 * s, 0.28 * s, 0.08 * s); x.fill();
          x.fillStyle = 'rgba(255,240,210,.06)'; x.fillRect((cx - 0.1) * s, (cy - 0.12) * s, 0.2 * s, 0.04 * s);
        }
        for (const [gx, gy] of [[1.2, 0.8], [7.6, 1.0], [2.6, 3.6], [6.4, 3.6]]) {
          x.fillStyle = '#6a4a2a'; RR(x, (gx - 0.25) * s, (gy - 0.18) * s, 0.5 * s, 0.36 * s, 0.04 * s); x.fill();
          x.fillStyle = '#1a1410'; for (let k = 0; k < 4; k++) x.fillRect((gx - 0.2 + k * 0.11) * s, (gy - 0.13) * s, 0.06 * s, 0.26 * s);
          for (let k = 0; k < 3; k++) { const t = (now / 1600 + k / 3 + gx) % 1; x.fillStyle = `rgba(230,230,220,${0.25 * (1 - t)})`; C(x, (gx + Math.sin(t * 6 + k) * 0.1) * s, (gy - t * 0.7) * s, (0.08 + t * 0.18) * s); }
        }
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.02 * s; for (let i = 0; i < W * 2; i++) L(x, i * 0.5 * s, (y0 + 0.15) * s, i * 0.5 * s, (y1 - 0.15) * s);
        for (const py of [y0 + 0.06, y1 - 0.06]) {
          x.fillStyle = '#8a4a22'; x.fillRect(0, (py - 0.07) * s, W * s, 0.14 * s);
          x.fillStyle = '#d88a4a'; x.fillRect(0, (py - 0.05) * s, W * s, 0.03 * s);
          for (let i = 0; i < W; i++) { x.fillStyle = '#b8682e'; x.fillRect((i + 0.45) * s, (py - 0.1) * s, 0.1 * s, 0.2 * s); x.fillStyle = '#5a9a80'; C(x, (i + 0.5) * s, py * s, 0.025 * s); }
        }
      },
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.44);
        x.fillStyle = '#7a4220'; C(x, 0, 0, 0.42 * s);
        const g = x.createRadialGradient(-0.12 * s, -0.12 * s, 0.02 * s, 0, 0, 0.4 * s); g.addColorStop(0, '#f0a060'); g.addColorStop(1, '#a0521e'); x.fillStyle = g; C(x, 0, 0, 0.38 * s);
        x.fillStyle = '#5a2e14'; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; C(x, Math.cos(a) * 0.34 * s, Math.sin(a) * 0.34 * s, 0.022 * s); }
        if (lvl >= 1) {
          x.strokeStyle = '#c8a050'; x.lineWidth = 0.06 * s; x.lineCap = 'round'; x.lineJoin = 'round';
          x.beginPath(); x.moveTo(-0.36 * s, 0.2 * s); x.lineTo(-0.5 * s, 0.2 * s); x.lineTo(-0.5 * s, -0.25 * s); x.lineTo(-0.3 * s, -0.25 * s); x.stroke();
          x.fillStyle = '#2a2420'; C(x, 0.3 * s, 0.28 * s, 0.08 * s); x.fillStyle = '#c8a050'; x.beginPath(); x.arc(0.3 * s, 0.28 * s, 0.08 * s, 0, TAU); x.lineWidth = 0.02 * s; x.stroke();
        }
        const gauge = (gx, gy, ph) => {
          x.fillStyle = '#c8a050'; C(x, gx * s, gy * s, 0.09 * s); x.fillStyle = '#f4ead0'; C(x, gx * s, gy * s, 0.07 * s);
          const na = -2.6 + (0.5 + 0.5 * Math.sin(now / 400 + ph)) * 2.2; x.strokeStyle = '#a02010'; x.lineWidth = 0.015 * s;
          L(x, gx * s, gy * s, (gx + Math.cos(na) * 0.06) * s, (gy + Math.sin(na) * 0.06) * s);
        };
        gauge(-0.2, 0.25, 0); if (lvl >= 1) gauge(0.05, 0.32, 2);
        x.save(); x.rotate(ang);
        const len = (0.55 + lvl * 0.04) * s, nc = 5 + lvl;
        x.fillStyle = '#3a2a1e'; x.fillRect(0, -0.07 * s, len, 0.14 * s);
        x.fillStyle = rgba('#7fe0c8', 0.6 + 0.3 * Math.sin(now / 60)); x.fillRect(0.05 * s, -0.02 * s, len - 0.05 * s, 0.04 * s);
        x.fillStyle = '#d88a4a'; for (let k = 0; k < nc; k++) x.fillRect(0.1 * s + k * (len - 0.16 * s) / nc, -0.09 * s, 0.035 * s, 0.18 * s);
        x.fillStyle = '#c8a050'; x.fillRect(len - 0.04 * s, -0.1 * s, 0.06 * s, 0.2 * s);
        x.restore();
        glow(x, 0, 0, 0.3 * s, '#7fe0c8', 0.5); x.fillStyle = 'rgba(180,255,240,.55)'; C(x, 0, 0, 0.13 * s);
        x.strokeStyle = '#e8fff8'; x.lineWidth = 0.012 * s; for (let k = 0; k < 2; k++) { const a = Math.random() * TAU; jag(x, 0, 0, Math.cos(a) * 0.12 * s, Math.sin(a) * 0.12 * s, 4, 0.04 * s); }
        x.strokeStyle = '#c8a050'; x.lineWidth = 0.025 * s; x.beginPath(); x.arc(0, 0, 0.13 * s, 0, TAU); x.stroke();
        if (lvl >= 2) {
          const sp = [[-0.3, -0.32], [0.3, -0.32]];
          for (const [px, py] of sp) { x.fillStyle = '#3a2a1e'; x.fillRect((px - 0.025) * s, py * s, 0.05 * s, 0.14 * s); glow(x, px * s, py * s, 0.12 * s, '#7fe0c8', 0.6); x.fillStyle = '#d88a4a'; C(x, px * s, py * s, 0.055 * s); }
          if (Math.sin(now / 45) > -0.4) { x.strokeStyle = 'rgba(200,255,245,.95)'; x.lineWidth = 0.015 * s; jag(x, -0.3 * s, -0.32 * s, 0.3 * s, -0.32 * s, 8, 0.12 * s); }
        }
        if (lvl >= 1) for (let k = 0; k < 3; k++) { const t = (now / 1200 + k / 3) % 1; x.fillStyle = `rgba(235,235,225,${0.35 * (1 - t)})`; C(x, (0.3 + t * 0.15) * s, (0.25 - t * 0.6) * s, (0.05 + t * 0.12) * s); }
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 6, ['#7fe0c8', '#ffffff'], 'dot', 3, 0.02, 0.25); burst(ps, mx, my, 2, ['#e8e8e0'], 'puff', 0.5, 0.08, 0.6, -0.3); },
      shot(x, s, sh) {
        glow(x, 0, 0, 0.22 * s, '#7fe0c8', 0.7); x.fillStyle = '#ffffff'; C(x, 0, 0, 0.05 * s);
        x.strokeStyle = 'rgba(200,255,245,.9)'; x.lineWidth = 0.012 * s;
        for (let k = 0; k < 3; k++) { const a = Math.random() * TAU; jag(x, 0, 0, Math.cos(a) * 0.16 * s, Math.sin(a) * 0.16 * s, 4, 0.05 * s); }
      },
      hit: [['#7fe0c8', '#ffffff', '#c8a050'], 'dot'], die: [['#b8704a', '#c8a050', '#7fe0c8', '#8a4a22'], 'sq'],
      enemy(x, s, now, o) {
        const r = 0.3 * s, bob = Math.sin(now / 350 + o.id) * 0.1 * r;
        x.fillStyle = 'rgba(0,0,0,.25)'; E(x, 0, 1.0 * r, 0.7 * r, 0.15 * r);
        x.translate(0, bob - 0.3 * r);
        x.strokeStyle = '#5a4030'; x.lineWidth = 0.04 * r; L(x, -0.4 * r, 0.4 * r, -0.3 * r, 0.75 * r); L(x, 0.4 * r, 0.4 * r, 0.3 * r, 0.75 * r);
        x.fillStyle = '#c8a050'; RR(x, -0.4 * r, 0.7 * r, 0.8 * r, 0.3 * r, 0.08 * r); x.fill();
        glow(x, 0.1 * r, 0.85 * r, 0.25 * r, '#7fe0c8', 0.6); x.fillStyle = '#7fe0c8'; C(x, 0.1 * r, 0.85 * r, 0.07 * r);
        x.save(); x.translate(-0.5 * r, 0.85 * r); x.scale(1, Math.sin(now / 25)); x.fillStyle = 'rgba(230,230,230,.8)'; E(x, 0, 0, 0.06 * r, 0.32 * r); x.restore();
        x.fillStyle = '#8a4a2a';
        P(x, [[-0.85 * r, -0.1 * r], [-1.35 * r, -0.55 * r], [-1.2 * r, 0]]); x.fill(); P(x, [[-0.85 * r, 0.1 * r], [-1.35 * r, 0.5 * r], [-1.2 * r, 0]]); x.fill();
        x.fillStyle = '#b8704a'; E(x, 0, 0, 1.05 * r, 0.6 * r);
        x.strokeStyle = '#8a4a2a'; x.lineWidth = 0.05 * r; x.beginPath(); x.ellipse(0, 0, 0.5 * r, 0.6 * r, 0, 0, TAU); x.stroke(); L(x, -1.05 * r, 0, 1.05 * r, 0);
        x.fillStyle = 'rgba(255,230,200,.35)'; E(x, -0.3 * r, -0.32 * r, 0.4 * r, 0.13 * r, -0.2);
        x.fillStyle = '#3a2a1e'; x.fillRect(0.45 * r, -0.17 * r, 0.55 * r, 0.1 * r);
        x.fillStyle = '#c8a050'; C(x, 0.75 * r, -0.12 * r, 0.21 * r); x.fillStyle = '#7fe0c8'; C(x, 0.75 * r, -0.12 * r, 0.14 * r);
        x.fillStyle = '#fff'; C(x, 0.7 * r, -0.17 * r, 0.04 * r);
      },
      sfx: {
        fire(g, t, lvl, p) { tone(g, 'sawtooth', 95, 60, t, 0.18, 0.12, p, { lp: 2200 }); noise(g, 'highpass', 6000, 6000, 1, t, 0.05, 0.15, p); tone(g, 'square', 1400, 300, t, 0.1, 0.04, p, { lp: 3000 }); noise(g, 'bandpass', 3000, 2000, 1, t + 0.05, 0.3, 0.06, p, { att: 0.05 }); },
        hit(g, t, p) { for (let i = 0; i < 4; i++) noise(g, 'highpass', 4000 + R() * 3000, 5000, 1, t + R() * 0.06, 0.02, 0.18, p); },
        die(g, t, p) { noise(g, 'lowpass', 3000, 500, 1, t, 0.08, 0.45, p); tone(g, 'sine', 1800, 400, t + 0.05, 0.5, 0.06, p, { wet: 0.3 }); },
      },
    },

    // ---------------------------------------------------------------- 9. Elderwood Realm (fantasy)
    {
      id: 'elder', name: 'Elderwood Realm', tagline: 'The goblins march on the keep. Hold the crystals.', font: 'Constantia, "Palatino Linotype", serif', bg: '#101a0c',
      pal: { floor: '#3f6a2c', floor2: '#477634', path: '#8a6a44', edge: '#5a4a30', accent: '#b98cff', text: '#f4ecd8', enemy: '#6aa040', core: '#8ad8ff' },
      words: { cores: 'crystals', credits: 'crowns', wave: 'horde', vault: 'keep' },
      towerTxt: { name: 'Arcane Spire', desc: 'A little stone wizard tower with a blue cone roof and a floating orb that turns to face its foe. A glowing rune circle at level 2; crystals orbiting the orb at level 3.' },
      enemyTxt: { name: 'Goblin Raider', desc: 'A big-eared goblin running in with a rusty dagger and a nasty grin.' },
      soundTxt: 'A shimmering magic chime to fire, sparkles on hit, a goblin yelp and a puff of smoke on death.',
      musicTxt: 'A folk jig: frame-drum toms, harp arpeggios, a warm pad and a lilting flute. 92 bpm, G mixolydian.',
      song: song(92, 'g:mixolydian', {
        drum: { s: '[tom ~ tom] [tom ~ ~] [tom ~ tom] [tom tom tom]', note: 'g2', gain: 0.45, rev: 0.2 },
        kick: { s: 'kick ~ kick ~', gain: 0.6 },
        shaker: { s: '[shaker ~ shaker]*4', gain: 0.25 },
        harp: { inst: 'pluck', n: '[0 2 4]*4', add: ['<0 3 6 4>'], gain: 0.35, delay: 0.2, rev: 0.4, pan: 'sine' },
        pad: { inst: 'pad', n: '<[0,2,4] [3,5,7] [6,8,10] [4,6,8]>', lpf: 0.4, gain: 0.3, rev: 0.6 },
        flute: { inst: 'flute', n: '<[4 5 4 2 1 0] [3 4 5 7 5 3] [6 5 6 8 7 6] [4 2 1 0@3]>', oct: 1, gain: 0.35, delay: 0.2, rev: 0.4 },
      }),
      floor(x, s, W, H, now) {
        x.fillStyle = this.pal.floor; x.fillRect(0, 0, W * s, H * s);
        for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(100,150,60,.35)'; E(x, hash(i + 800) * W * s, hash(i + 810) * H * s, (0.5 + hash(i + 820) * 0.6) * s, (0.25 + hash(i + 830) * 0.2) * s); }
        x.strokeStyle = '#5a9a40'; x.lineWidth = 0.02 * s;
        for (let i = 0; i < 60; i++) { const gx = hash(i + 900) * W * s, gy = hash(i + 950) * H * s, sw = Math.sin(now / 700 + i) * 0.02 * s; for (const d of [-0.04, 0, 0.04]) L(x, gx, gy, gx + d * s + sw, gy - 0.09 * s); }
        const fc = ['#ffffff', '#ffd84a', '#ff8ac0', '#b98cff'];
        for (let i = 0; i < 18; i++) { x.fillStyle = fc[i % 4]; const fx = hash(i + 1000) * W * s, fy = hash(i + 1050) * H * s; for (let k = 0; k < 5; k++) C(x, fx + Math.cos(k * TAU / 5) * 0.035 * s, fy + Math.sin(k * TAU / 5) * 0.035 * s, 0.025 * s); x.fillStyle = '#ffcc33'; C(x, fx, fy, 0.02 * s); }
        for (const [mx, my] of [[0.7, 0.6], [8.2, 1.3], [3.0, 3.65], [7.4, 3.55]]) {
          x.fillStyle = '#efe4cc'; x.fillRect((mx - 0.03) * s, (my - 0.05) * s, 0.06 * s, 0.12 * s);
          x.fillStyle = '#d83a3a'; x.beginPath(); x.arc(mx * s, (my - 0.04) * s, 0.1 * s, Math.PI, 0); x.fill();
          x.fillStyle = '#fff'; C(x, (mx - 0.04) * s, (my - 0.08) * s, 0.018 * s); C(x, (mx + 0.03) * s, (my - 0.1) * s, 0.015 * s);
        }
        const t = now / 1000;
        for (let i = 0; i < 8; i++) { const a = 0.5 + 0.5 * Math.sin(t * 3 + i * 2); glow(x, (hash(i + 1100) * W + Math.sin(t * 0.5 + i) * 0.4) * s, (hash(i + 1150) * 2 + Math.cos(t * 0.4 + i) * 0.2) * s, 0.1 * s, '#e8ff8a', 0.7 * a); }
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        x.fillStyle = 'rgba(60,40,20,.25)'; for (const yy of [y0 + 0.3, y1 - 0.3]) x.fillRect(0, (yy - 0.05) * s, W * s, 0.1 * s);
        for (let i = 0; i < 20; i++) { x.fillStyle = hash(i + 1270) > 0.5 ? '#a8885e' : '#6e5436'; C(x, hash(i + 1240) * W * s, (y0 + 0.1 + hash(i + 1280) * (y1 - y0 - 0.2)) * s, s * (0.02 + hash(i + 1290) * 0.03)); }
        x.fillStyle = this.pal.floor;
        for (let i = 0; i < W * 6; i++) for (const [yy, d] of [[y0, 1], [y1, -1]]) { const bx = i / 6 * s; P(x, [[bx, yy * s], [bx + 0.08 * s, (yy + d * (0.06 + hash(i + d * 7 + 1200) * 0.08)) * s], [bx + 0.17 * s, yy * s]]); x.fill(); }
      },
      origin: (a) => [Math.cos(a) * 0.1, -0.6 + Math.sin(a) * 0.05],
      tower(x, s, lvl, ang, now) {
        shadow(x, s, 0.36);
        if (lvl >= 1) {
          x.save(); x.translate(0, 0.3 * s); x.scale(1, 0.4); x.rotate(now / 2000);
          x.strokeStyle = rgba('#b98cff', 0.55 + 0.3 * Math.sin(now / 300)); x.lineWidth = 0.035 * s; x.beginPath(); x.arc(0, 0, 0.5 * s, 0, TAU); x.stroke();
          for (let k = 0; k < 8; k++) { x.save(); x.rotate(k * TAU / 8); x.translate(0.5 * s, 0); L(x, -0.05 * s, -0.07 * s, 0.05 * s, 0.07 * s); L(x, -0.05 * s, 0.07 * s, 0.05 * s, -0.07 * s); x.restore(); }
          x.restore();
        }
        const bw = 0.24 * s, top = -0.12 * s, bot = 0.3 * s, rh = (bot - top) / 4;
        x.fillStyle = '#8a8478'; x.fillRect(-bw, top, 2 * bw, bot - top); x.beginPath(); x.ellipse(0, bot, bw, 0.07 * s, 0, 0, Math.PI); x.fill();
        x.strokeStyle = 'rgba(40,35,30,.45)'; x.lineWidth = 0.015 * s;
        for (let r = 0; r < 4; r++) { const yy = top + r * rh; L(x, -bw, yy, bw, yy); for (let k = 0; k < 3; k++) { const xx = -bw + ((k + (r % 2) * 0.5 + 0.25) / 3) * 2 * bw; L(x, xx, yy, xx, yy + rh); } }
        const g = x.createLinearGradient(-bw, 0, bw, 0); g.addColorStop(0, 'rgba(255,255,255,.15)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = g; x.fillRect(-bw, top, 2 * bw, bot - top);
        glow(x, 0, 0.05 * s, 0.14 * s, '#ffd27a', 0.6); x.fillStyle = '#ffd27a';
        x.beginPath(); x.moveTo(-0.045 * s, 0.1 * s); x.lineTo(-0.045 * s, 0.03 * s); x.arc(0, 0.03 * s, 0.045 * s, Math.PI, 0); x.lineTo(0.045 * s, 0.1 * s); x.closePath(); x.fill();
        x.fillStyle = '#3a4aa8'; P(x, [[-bw - 0.06 * s, top + 0.02 * s], [0, top - 0.34 * s], [bw + 0.06 * s, top + 0.02 * s]]); x.fill();
        x.fillStyle = '#2a3480'; P(x, [[0, top - 0.34 * s], [bw + 0.06 * s, top + 0.02 * s], [0.06 * s, top + 0.02 * s]]); x.fill();
        x.fillStyle = '#ffd84a'; C(x, -0.08 * s, top - 0.08 * s, 0.015 * s); C(x, 0.02 * s, top - 0.18 * s, 0.015 * s); C(x, 0.1 * s, top - 0.05 * s, 0.012 * s);
        const ox = Math.cos(ang) * 0.1 * s, oy = -0.6 * s + Math.sin(ang) * 0.05 * s + Math.sin(now / 400) * 0.025 * s;
        glow(x, ox, oy, 0.25 * s, '#b98cff', 0.7); x.fillStyle = '#e8d8ff'; C(x, ox, oy, 0.07 * s); x.fillStyle = '#fff'; C(x, ox - 0.02 * s, oy - 0.02 * s, 0.025 * s);
        if (lvl >= 2) for (let k = 0; k < 3; k++) {
          const a = now / 600 + k * TAU / 3, cx = ox + Math.cos(a) * 0.18 * s, cy = oy + Math.sin(a) * 0.08 * s;
          glow(x, cx, cy, 0.08 * s, '#8ad8ff', 0.6); x.fillStyle = '#bfeaff'; P(x, [[cx, cy - 0.05 * s], [cx + 0.025 * s, cy], [cx, cy + 0.05 * s], [cx - 0.025 * s, cy]]); x.fill();
        }
      },
      muzzle(ps, mx, my) { burst(ps, mx, my, 5, ['#b98cff', '#ffffff', '#8ad8ff'], 'mote', 0.8, 0.03, 0.5); },
      shot(x, s, sh, now) {
        for (let k = 4; k >= 1; k--) { x.fillStyle = `rgba(185,140,255,${0.12 * (5 - k) / 4})`; C(x, -Math.cos(sh.a) * k * 0.07 * s, -Math.sin(sh.a) * k * 0.07 * s, (0.07 - k * 0.01) * s); }
        glow(x, 0, 0, 0.22 * s, '#b98cff', 0.7); x.rotate(now / 90); x.fillStyle = '#f4ecff';
        P(x, [...Array(10)].map((_, i) => { const rr = (i % 2 ? 0.04 : 0.1) * s, a = i * Math.PI / 5; return [Math.cos(a) * rr, Math.sin(a) * rr]; })); x.fill();
      },
      hit: [['#e8d8ff', '#b98cff', '#ffd84a'], 'mote'], die: [['#dddddd', '#bbbbbb', '#6aa040'], 'puff', -0.5],
      enemy(x, s, now, o) {
        const r = 0.3 * s, t = now / 90 + o.id, b = Math.abs(Math.sin(t)) * 0.12 * r;
        x.fillStyle = 'rgba(0,0,0,.25)'; E(x, 0, 0.95 * r, 0.6 * r, 0.15 * r);
        x.translate(0, -b);
        x.strokeStyle = '#4a7a2c'; x.lineWidth = 0.18 * r; x.lineCap = 'round';
        for (const ph of [0, Math.PI]) { const k = Math.sin(t + ph); L(x, 0, 0.4 * r, k * 0.35 * r, 0.92 * r + b); }
        x.fillStyle = '#7a5a3a'; RR(x, -0.35 * r, -0.05 * r, 0.7 * r, 0.55 * r, 0.15 * r); x.fill();
        x.fillStyle = '#3a2a1a'; x.fillRect(-0.35 * r, 0.25 * r, 0.7 * r, 0.08 * r);
        x.fillStyle = '#6aa040';
        P(x, [[-0.05 * r, -0.65 * r], [-0.65 * r, -1.0 * r + Math.sin(t) * 0.05 * r], [-0.1 * r, -0.42 * r]]); x.fill();
        C(x, 0.1 * r, -0.4 * r, 0.38 * r);
        x.fillStyle = '#5a9035'; P(x, [[0.4 * r, -0.47 * r], [0.75 * r, -0.3 * r], [0.4 * r, -0.28 * r]]); x.fill();
        x.fillStyle = '#ffe84a'; C(x, 0.27 * r, -0.52 * r, 0.09 * r); x.fillStyle = '#111'; C(x, 0.3 * r, -0.52 * r, 0.04 * r);
        x.strokeStyle = '#2a4a1a'; x.lineWidth = 0.04 * r; L(x, 0.18 * r, -0.18 * r, 0.42 * r, -0.21 * r);
        x.fillStyle = '#fff'; x.fillRect(0.3 * r, -0.21 * r, 0.05 * r, 0.06 * r);
        x.save(); x.translate(0.15 * r, 0.1 * r); x.rotate(-0.6 + Math.sin(t) * 0.3);
        x.strokeStyle = '#6aa040'; x.lineWidth = 0.14 * r; L(x, 0, 0, 0.4 * r, 0);
        x.fillStyle = '#5a3a1e'; x.fillRect(0.38 * r, -0.06 * r, 0.1 * r, 0.12 * r); x.fillStyle = '#a0a8b0'; P(x, [[0.48 * r, -0.05 * r], [0.9 * r, 0], [0.48 * r, 0.05 * r]]); x.fill();
        x.restore();
      },
      sfx: {
        fire(g, t, lvl, p) { [0, 4, 7].forEach((st, i) => { const f = 880 * 2 ** (st / 12); tone(g, 'triangle', f, f, t + i * 0.03, 0.25, 0.07, p, { wet: 0.4 }); }); tone(g, 'sine', 600, 1800, t, 0.15, 0.05, p, { wet: 0.3 }); },
        hit(g, t, p) { for (let i = 0; i < 3; i++) { const f = 2000 + R() * 2000; tone(g, 'sine', f, f, t + i * 0.03, 0.15, 0.05, p, { wet: 0.4 }); } },
        die(g, t, p) { tone(g, 'square', 700, 250, t, 0.15, 0.08, p, { lp: 1800 }); noise(g, 'lowpass', 2500, 300, 1, t + 0.05, 0.35, 0.25, p, { wet: 0.3 }); },
      },
    },
    // ---------------------------------------------------------------- 10. Firebase Kestrel (realistic modern military)
    {
      id: 'kestrel', name: 'Firebase Kestrel', tagline: 'Hold the ridge. Nothing crosses the wire.', font: '"Bahnschrift SemiBold Condensed", Bahnschrift, "Arial Narrow", sans-serif', bg: '#121310',
      pal: { floor: '#5a5040', floor2: '#4e4638', path: '#2e2e2c', edge: '#8a7a58', accent: '#d8a84a', text: '#e0ddd0', enemy: '#5a5d44', core: '#ff5a3a' },
      words: { cores: 'warheads', credits: 'supply', wave: 'assault', vault: 'bunker' },
      towerTxt: { name: 'Sentry Emplacement', desc: 'Level 1: a belt-fed heavy machine gun on a tripod behind sandbags, with a gunner\'s shield. Level 2: a remote 30 mm autocannon turret on a concrete plinth, with a sight and smoke dischargers. Level 3: adds a twin anti-tank missile pod and a radar panel. Light stays fixed as it turns, and it fires tracers and throws out brass.' },
      enemyTxt: { name: 'Armoured Carrier', desc: 'A tracked infantry carrier in worn olive paint, caked with mud, with armour blocks, hatches, a turning cannon turret, a whip antenna and diesel exhaust.' },
      soundTxt: 'A sharp gunshot crack with a low thump and an echo off the hills (short bursts at level 1); a ricochet ping on hit; a heavy explosion with crackling debris on death.',
      musicTxt: 'A grim film score: taiko-like war drums, a military snare cadence, a low string ostinato, a sub drone and a muted horn line. 84 bpm, D minor.',
      song: song(84, 'd:minor', {
        taiko: { s: '[tom ~ ~ tom] [~ ~ tom ~] [tom ~ tom ~] [~ tom tom tom]', note: 'd2', gain: 0.55, rev: 0.35 },
        kick: { s: 'kick ~ [~ kick] ~', gain: 0.7 },
        snare: { s: '[~ snare] [~ snare snare] [~ snare] [snare snare snare snare]', gain: 0.2, rev: 0.3 },
        strings: { inst: 'saw', n: '[0 0 0 0 0 0 1 0]*2', add: ['<0 0 -2 -3>', '-7'], lpf: 0.3, gain: 0.22, rev: 0.4 },
        drone: { inst: 'sub', n: '<0 0 -2 -3>', add: ['-7'], gain: 0.4 },
        pad: { inst: 'pad', n: '<[0,2,4] [0,2,4] [-2,0,2] [-3,-1,1]>', lpf: 0.35, gain: 0.28, rev: 0.6 },
        horn: { inst: 'square', n: '<[4@3 3] [2@2 1 0] [-1@3 0] [1@4]>', lpf: 0.3, gain: 0.13, rev: 0.5 },
      }),
      floor(x, s, W, H, now) {
        x.fillStyle = this.pal.floor; x.fillRect(0, 0, W * s, H * s);
        for (let i = 0; i < 260; i++) { const gx = hash(i + 2000) * W * s, gy = hash(i + 2100) * H * s, gr = (0.1 + hash(i + 2200) * 0.35) * s, g = x.createRadialGradient(gx, gy, 0, gx, gy, gr), c = i % 3 ? '40,35,26' : '120,108,82'; g.addColorStop(0, `rgba(${c},.16)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(gx - gr, gy - gr, 2 * gr, 2 * gr); }
        for (let i = 0; i < 320; i++) { x.fillStyle = hash(i + 2500) > 0.5 ? 'rgba(160,150,128,.5)' : 'rgba(30,27,22,.5)'; C(x, hash(i + 2600) * W * s, hash(i + 2700) * H * s, (0.008 + hash(i + 2800) * 0.012) * s); }
        x.strokeStyle = 'rgba(35,32,25,.35)'; x.lineWidth = 0.05 * s; // old tyre ruts
        for (const oy of [0, 0.22]) { x.beginPath(); x.moveTo(0, (1.75 + oy) * s); x.bezierCurveTo(3 * s, (1.3 + oy) * s, 6 * s, (1.95 + oy) * s, W * s, (1.5 + oy) * s); x.stroke(); }
        for (const [cx, cy, cr] of [[1.4, 0.9, 0.42], [7.7, 3.55, 0.36]]) { // shell craters
          const g = x.createRadialGradient(cx * s, cy * s, 0, cx * s, cy * s, cr * s); g.addColorStop(0, 'rgba(20,18,14,.75)'); g.addColorStop(0.6, 'rgba(40,36,28,.5)'); g.addColorStop(0.85, 'rgba(140,128,100,.35)'); g.addColorStop(1, 'rgba(140,128,100,0)');
          x.fillStyle = g; C(x, cx * s, cy * s, cr * s);
          for (let k = 0; k < 10; k++) { const a = hash(k + cx * 10) * TAU, d = (cr + hash(k + 50) * 0.3) * s; x.fillStyle = '#3a342a'; C(x, cx * s + Math.cos(a) * d, cy * s + Math.sin(a) * d, (0.015 + hash(k + 70) * 0.02) * s); }
        }
        x.strokeStyle = '#7a7444'; x.lineWidth = 0.012 * s; // dry grass
        for (let i = 0; i < 26; i++) { const gx = hash(i + 2900) * W * s, gy = hash(i + 2950) * H * s, sw = Math.sin(now / 900 + i) * 0.015 * s; for (const d of [-0.05, -0.02, 0, 0.03, 0.05]) L(x, gx, gy, gx + d * s + sw, gy - (0.07 + Math.abs(d)) * s); }
        // razor wire along the top: posts and coils
        x.strokeStyle = '#2a2620'; x.lineWidth = 0.03 * s; for (let i = 0; i <= W; i += 1.5) L(x, i * s, 0.12 * s, i * s, 0.42 * s);
        x.strokeStyle = 'rgba(170,170,160,.75)'; x.lineWidth = 0.01 * s;
        for (let i = 0; i < W * 6; i++) { x.beginPath(); x.ellipse((i / 6 + 0.08) * s, 0.27 * s, 0.11 * s, 0.13 * s, 0.3, 0, TAU); x.stroke(); }
        x.strokeStyle = 'rgba(0,0,0,.1)'; x.lineWidth = 1; for (let i = 1; i < W; i++) L(x, i * s, 0, i * s, H * s); for (let j = 1; j < H; j++) L(x, 0, j * s, W * s, j * s);
      },
      path(x, s, W, y0, y1) {
        x.fillStyle = this.pal.path; x.fillRect(0, y0 * s, W * s, (y1 - y0) * s);
        for (let i = 0; i < 500; i++) { x.fillStyle = hash(i + 3000) > 0.5 ? 'rgba(90,90,86,.45)' : 'rgba(18,18,17,.45)'; C(x, hash(i + 3100) * W * s, (y0 + hash(i + 3200) * (y1 - y0)) * s, 0.008 * s); }
        x.fillStyle = 'rgba(15,15,14,.35)'; for (const yy of [y0 + 0.28, y1 - 0.28]) x.fillRect(0, (yy - 0.07) * s, W * s, 0.14 * s); // worn wheel tracks
        x.fillStyle = 'rgba(200,180,110,.45)'; for (let i = 0; i < W * 2; i++) if (hash(i + 3300) > 0.25) x.fillRect((i * 0.5 + 0.1) * s, ((y0 + y1) / 2 - 0.025) * s, 0.28 * s, 0.05 * s); // faded centre line
        x.strokeStyle = 'rgba(10,10,9,.7)'; x.lineWidth = 0.012 * s; // cracks
        for (let k = 0; k < 7; k++) { let cx = hash(k + 3400) * W, cy = y0 + 0.15 + hash(k + 3450) * (y1 - y0 - 0.3); x.beginPath(); x.moveTo(cx * s, cy * s); for (let m = 0; m < 5; m++) { cx += (hash(k * 9 + m) - 0.3) * 0.25; cy += (hash(k * 7 + m + 40) - 0.5) * 0.18; x.lineTo(cx * s, cy * s); } x.stroke(); }
        const g = x.createRadialGradient(5.6 * s, (y0 + 0.65) * s, 0, 5.6 * s, (y0 + 0.65) * s, 0.2 * s); g.addColorStop(0, 'rgba(10,10,9,.85)'); g.addColorStop(1, 'rgba(10,10,9,0)'); x.fillStyle = g; E(x, 5.6 * s, (y0 + 0.65) * s, 0.22 * s, 0.13 * s); // pothole
        x.fillStyle = this.pal.floor; // crumbling edges
        for (const [yy, d] of [[y0, 1], [y1, -1]]) { x.beginPath(); x.moveTo(0, (yy - d * 0.05) * s); for (let i = 0; i <= W * 12; i++) { const k = hash(i * 3.1 + d * 50 + 3500), dep = k > 0.85 ? 0.05 + hash(i + 3600) * 0.06 : k * 0.025; x.lineTo(i / 12 * s, (yy + d * dep) * s); } x.lineTo(W * s, (yy - d * 0.05) * s); x.closePath(); x.fill(); }
      },
      origin: (a) => [Math.cos(a) * 0.74, Math.sin(a) * 0.74],
      tower(x, s, lvl, ang, now) {
        // light comes from the top left of the world, so gradients are turned against the gun's own rotation
        const lit = (rot, r, hi, lo) => { const a = -2.356 - rot, g = x.createLinearGradient(Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a) * r, -Math.sin(a) * r); g.addColorStop(0, hi); g.addColorStop(1, lo); return g; };
        const sg = x.createRadialGradient(0.05 * s, 0.07 * s, 0.25 * s, 0.05 * s, 0.07 * s, 0.6 * s); sg.addColorStop(0, 'rgba(0,0,0,.5)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sg; C(x, 0.05 * s, 0.07 * s, 0.6 * s);
        if (lvl >= 1) { // concrete plinth, stained
          const oct = (r) => P(x, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * TAU / 8 + TAU / 16) * r, Math.sin(i * TAU / 8 + TAU / 16) * r]));
          x.fillStyle = lit(0, 0.5 * s, '#8a877c', '#4e4c44'); oct(0.5 * s); x.fill(); x.strokeStyle = '#2a2924'; x.lineWidth = 0.012 * s; x.stroke();
          for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(40,36,28,.25)'; E(x, (hash(k + 60) - 0.5) * 0.7 * s, (hash(k + 61) - 0.5) * 0.7 * s, (0.05 + hash(k + 62) * 0.1) * s, (0.03 + hash(k + 63) * 0.05) * s, hash(k + 64) * 3); }
        }
        const fl = x.createRadialGradient(0, 0, 0, 0, 0, 0.34 * s); fl.addColorStop(0, '#3e3a30'); fl.addColorStop(1, '#24211b'); x.fillStyle = fl; C(x, 0, 0, 0.34 * s);
        const N = 16; // sandbags
        for (let i = 0; i < N; i++) {
          const a = i * TAU / N + 0.1, rr = 0.4 * s, w = 0.17 * s, h = 0.105 * s, tone = hash(i + 80);
          x.save(); x.translate(Math.cos(a) * rr, Math.sin(a) * rr); x.rotate(a + Math.PI / 2);
          x.fillStyle = lit(a + Math.PI / 2, h, tone > 0.5 ? '#b4a276' : '#a89670', tone > 0.5 ? '#5e5238' : '#564a32'); RR(x, -w / 2, -h / 2, w, h, h * 0.45); x.fill();
          x.strokeStyle = 'rgba(40,32,20,.8)'; x.lineWidth = 0.007 * s; x.stroke();
          x.strokeStyle = 'rgba(40,32,20,.35)'; L(x, -w * 0.32, 0.005 * s, w * 0.3, -0.005 * s); L(x, w * 0.4, -h * 0.35, w * 0.4, h * 0.35);
          x.restore();
        }
        x.save(); x.rotate(ang);
        const ld = (n) => lit(ang, n * s, '#6a6d66', '#1e201e'); // dark gun metal
        const od = (n) => lit(ang, n * s, '#868a6a', '#3a3c2e'); // olive drab
        const scratches = (k0, x0, x1, y0, y1) => { x.strokeStyle = 'rgba(230,225,200,.22)'; x.lineWidth = 0.005 * s; for (let k = 0; k < 6; k++) { const sx = x0 + hash(k + k0) * (x1 - x0), sy = y0 + hash(k + k0 + 9) * (y1 - y0); L(x, sx * s, sy * s, (sx + 0.03 + hash(k + k0 + 3) * 0.04) * s, (sy + (hash(k + k0 + 5) - 0.5) * 0.02) * s); } };
        const barrel = (oy, x0, x1, w) => {
          x.fillStyle = ld(w); x.fillRect(x0 * s, (oy - w / 2) * s, (x1 - x0) * s, w * s);
          x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(x0 * s, (oy - w / 2 + w * 0.15) * s, (x1 - x0) * s, w * 0.15 * s);
        };
        if (lvl === 0) {
          x.strokeStyle = '#1c1d1a'; x.lineWidth = 0.028 * s; x.lineCap = 'round';
          for (const [a, b] of [[-0.22, -0.17], [-0.22, 0.17], [0.17, 0]]) L(x, 0, 0, a * s, b * s);
          x.fillStyle = od(0.1); RR(x, -0.1 * s, -0.23 * s, 0.15 * s, 0.09 * s, 0.012 * s); x.fill(); x.strokeStyle = '#22241a'; x.lineWidth = 0.008 * s; x.stroke(); // ammo can
          x.fillStyle = '#c8c4a8'; x.font = `bold ${0.035 * s}px sans-serif`; x.fillText('.50', -0.08 * s, -0.17 * s);
          for (let k = 0; k < 6; k++) { const bx = (-0.02 + k * 0.012) * s, by = (-0.15 + k * 0.016) * s; x.fillStyle = '#c9a24a'; x.fillRect(bx, by, 0.01 * s, 0.022 * s); x.fillStyle = '#7a6a3a'; x.fillRect(bx, by + 0.018 * s, 0.01 * s, 0.004 * s); } // belt
          x.strokeStyle = od(0.2); x.lineWidth = 0.035 * s; x.lineCap = 'butt'; x.beginPath(); x.arc(-0.02 * s, 0, 0.21 * s, -0.75, 0.75); x.stroke(); // shield
          x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 0.006 * s; x.beginPath(); x.arc(-0.02 * s, 0, 0.228 * s, -0.75, 0.75); x.stroke();
          barrel(0, 0.08, 0.66, 0.026);
          x.fillStyle = ld(0.05); x.fillRect(0.08 * s, -0.025 * s, 0.2 * s, 0.05 * s); // perforated jacket
          x.fillStyle = '#0e0f0d'; for (let k = 0; k < 6; k++) C(x, (0.1 + k * 0.03) * s, 0, 0.008 * s);
          x.fillStyle = ld(0.04); x.fillRect(0.62 * s, -0.02 * s, 0.06 * s, 0.04 * s);
          x.fillStyle = ld(0.1); RR(x, -0.17 * s, -0.045 * s, 0.27 * s, 0.09 * s, 0.01 * s); x.fill(); x.strokeStyle = '#0e0f0d'; x.lineWidth = 0.006 * s; x.stroke(); // receiver
          L(x, -0.12 * s, -0.045 * s, -0.12 * s, 0.045 * s); scratches(100, -0.15, 0.08, -0.04, 0.04);
          x.fillStyle = '#1a1b18'; C(x, -0.2 * s, -0.035 * s, 0.018 * s); C(x, -0.2 * s, 0.035 * s, 0.018 * s); // spade grips
        } else {
          const len = lvl === 1 ? 0.72 : 0.76;
          x.fillStyle = ld(0.24); C(x, 0, 0, 0.24 * s); x.fillStyle = '#121310'; for (let k = 0; k < 10; k++) { const a = k * TAU / 10; C(x, Math.cos(a) * 0.215 * s, Math.sin(a) * 0.215 * s, 0.008 * s); } // traverse ring
          barrel(0, 0.14, 0.36, 0.08); barrel(0, 0.36, len, 0.042);
          x.fillStyle = ld(0.06); x.fillRect((len - 0.07) * s, -0.034 * s, 0.09 * s, 0.068 * s); x.fillStyle = '#0e0f0d'; for (const k of [0, 1]) x.fillRect((len - 0.055 + k * 0.035) * s, -0.034 * s, 0.014 * s, 0.068 * s); // muzzle brake
          if (lvl >= 2) { // missile pod on the right, radar panel at the back
            x.fillStyle = od(0.2); RR(x, -0.14 * s, 0.17 * s, 0.44 * s, 0.13 * s, 0.015 * s); x.fill(); x.strokeStyle = '#1e2018'; x.lineWidth = 0.007 * s; x.stroke();
            x.strokeStyle = 'rgba(0,0,0,.35)'; L(x, 0.08 * s, 0.17 * s, 0.08 * s, 0.3 * s); L(x, -0.14 * s, 0.235 * s, 0.3 * s, 0.235 * s);
            x.fillStyle = '#2a2c22'; x.fillRect(0.28 * s, 0.17 * s, 0.03 * s, 0.13 * s); x.fillStyle = '#c8b060'; x.fillRect(0.0 * s, 0.18 * s, 0.05 * s, 0.012 * s); x.fillRect(0.0 * s, 0.245 * s, 0.05 * s, 0.012 * s); // tube caps and yellow ID bands
            x.save(); x.translate(-0.27 * s, 0); x.rotate(Math.sin(now / 700) * 0.6); x.fillStyle = ld(0.1); x.fillRect(-0.02 * s, -0.1 * s, 0.04 * s, 0.2 * s); x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(-0.02 * s, -0.1 * s, 0.01 * s, 0.2 * s); x.restore();
            scratches(300, -0.12, 0.26, 0.18, 0.29);
          }
          x.fillStyle = od(0.22); x.strokeStyle = '#1e2018'; x.lineWidth = 0.009 * s; // turret housing
          P(x, [[-0.23 * s, -0.15 * s], [0.08 * s, -0.15 * s], [0.2 * s, -0.09 * s], [0.2 * s, 0.09 * s], [0.08 * s, 0.15 * s], [-0.23 * s, 0.15 * s]]); x.fill(); x.stroke();
          x.fillStyle = 'rgba(255,255,230,.08)'; P(x, [[0.08 * s, -0.15 * s], [0.2 * s, -0.09 * s], [0.2 * s, 0.09 * s], [0.08 * s, 0.15 * s]]); x.fill();
          x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 0.005 * s; L(x, 0.08 * s, -0.15 * s, 0.08 * s, 0.15 * s); x.strokeRect(-0.19 * s, -0.1 * s, 0.17 * s, 0.2 * s);
          x.fillStyle = '#25271e'; for (const [a, b] of [[-0.21, -0.13], [-0.21, 0.13], [0.06, -0.13], [0.06, 0.13], [-0.02, -0.08], [-0.02, 0.08]]) C(x, a * s, b * s, 0.008 * s);
          scratches(200, -0.2, 0.15, -0.13, 0.13);
          x.fillStyle = ld(0.08); RR(x, -0.04 * s, -0.25 * s, 0.17 * s, 0.08 * s, 0.01 * s); x.fill(); // sight
          x.fillStyle = '#0a141a'; x.fillRect(0.11 * s, -0.24 * s, 0.025 * s, 0.06 * s);
          x.fillStyle = `rgba(140,210,255,${0.35 + 0.3 * Math.sin(now / 500)})`; x.fillRect(0.118 * s, -0.235 * s, 0.01 * s, 0.02 * s);
          x.fillStyle = '#ff2a1a'; if (Math.sin(now / 160) > 0.6) C(x, 0.135 * s, -0.19 * s, 0.006 * s); // rangefinder blink
          for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const tx = (0.14 - k * 0.045) * s, ty = sd * (0.17 + k * 0.012) * s; x.fillStyle = '#2a2c22'; C(x, tx, ty, 0.02 * s); x.fillStyle = '#0e0f0d'; C(x, tx, ty, 0.011 * s); } // smoke dischargers
          if (lvl >= 2) { x.strokeStyle = '#1a1b18'; x.lineWidth = 0.006 * s; x.beginPath(); x.moveTo(-0.2 * s, -0.12 * s); x.quadraticCurveTo(-0.38 * s, -0.16 * s, -0.5 * s, (-0.12 + Math.sin(now / 400) * 0.03) * s); x.stroke(); }
        }
        x.restore();
      },
      muzzle(ps, mx, my, ang) {
        burst(ps, mx, my, 9, ['#fffbe0', '#ffd27a', '#ff9a3a'], 'dot', 3, 0.028, 0.1);
        burst(ps, mx, my, 4, ['#a8a496', '#86827a'], 'puff', 0.5, 0.07, 0.8);
        burst(ps, mx - Math.cos(ang) * 0.6, my - Math.sin(ang) * 0.6, 1, ['#d8a84a'], 'sq', 1.6, 0.014, 0.6, 5); // a spent casing
      },
      shot(x, s, sh) {
        x.rotate(sh.a);
        const g = x.createLinearGradient(-0.6 * s, 0, 0, 0); g.addColorStop(0, 'rgba(255,130,40,0)'); g.addColorStop(1, 'rgba(255,190,90,.9)');
        x.fillStyle = g; x.fillRect(-0.6 * s, -0.011 * s, 0.6 * s, 0.022 * s);
        glow(x, 0, 0, 0.09 * s, '#ffb040', 0.7); x.fillStyle = '#fff6d8'; RR(x, -0.09 * s, -0.012 * s, 0.11 * s, 0.024 * s, 0.012 * s); x.fill();
      },
      hit: [['#fff6c0', '#ffb040', '#ffffff', '#6a6650'], 'dot'], die: [['#1a1a18', '#4a4c3a', '#ff7a2a', '#ffc46a', '#2a2a24'], 'sq', 1.5],
      enemy(x, s, now, o) {
        const r = 0.3 * s, id = o.id || 0;
        x.scale(0.92, 0.92); // a long vehicle: keep it to about one tile
        x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 0.3 * r; x.shadowOffsetX = 0.12 * r; x.shadowOffsetY = 0.2 * r;
        x.fillStyle = '#1a1a17'; RR(x, -1.18 * r, -0.76 * r, 2.3 * r, 1.52 * r, 0.12 * r); x.fill(); x.restore();
        const off = (now / 1000 * 1.3 * s / 0.92) % (0.13 * r);
        for (const sd of [-1, 1]) { // tracks
          x.fillStyle = '#20201c'; x.fillRect(-1.18 * r, (sd * 0.6 - 0.16) * r, 2.3 * r, 0.32 * r);
          x.strokeStyle = '#3e3d36'; x.lineWidth = 0.045 * r; for (let k = -1; k < 19; k++) { const tx = -1.18 * r + k * 0.13 * r - off; if (tx > -1.18 * r && tx < 1.12 * r) L(x, tx, (sd * 0.6 - 0.15) * r, tx, (sd * 0.6 + 0.15) * r); }
          x.fillStyle = 'rgba(90,72,48,.45)'; x.fillRect(-1.18 * r, (sd * 0.6 - 0.16) * r, 2.3 * r, 0.32 * r); // mud
        }
        const hull = () => P(x, [[-1.12 * r, -0.48 * r], [0.72 * r, -0.48 * r], [1.14 * r, -0.26 * r], [1.14 * r, 0.26 * r], [0.72 * r, 0.48 * r], [-1.12 * r, 0.48 * r]]);
        const hg = x.createLinearGradient(-r, -r, r, r); hg.addColorStop(0, '#73765a'); hg.addColorStop(1, '#3a3c2c'); x.fillStyle = hg; hull(); x.fill();
        x.save(); hull(); x.clip();
        for (let k = 0; k < 14; k++) { const mx = (hash(k + id * 0 + 500) * 2.3 - 1.15) * r, my = (hash(k + 520) > 0.5 ? 1 : -1) * (0.3 + hash(k + 540) * 0.2) * r, g = x.createRadialGradient(mx, my, 0, mx, my, 0.3 * r); g.addColorStop(0, 'rgba(92,74,48,.55)'); g.addColorStop(1, 'rgba(92,74,48,0)'); x.fillStyle = g; x.fillRect(mx - 0.3 * r, my - 0.3 * r, 0.6 * r, 0.6 * r); }
        x.fillStyle = 'rgba(255,255,230,.07)'; P(x, [[0.72 * r, -0.48 * r], [1.14 * r, -0.26 * r], [1.14 * r, 0.26 * r], [0.72 * r, 0.48 * r]]); x.fill(); // glacis catches the light
        x.restore();
        x.strokeStyle = '#1e2016'; x.lineWidth = 0.025 * r; hull(); x.stroke();
        x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.015 * r; L(x, 0.72 * r, -0.48 * r, 0.72 * r, 0.48 * r); L(x, -0.55 * r, -0.48 * r, -0.55 * r, 0.48 * r);
        for (let k = 0; k < 6; k++) L(x, (-1.05 + k * 0.08) * r, -0.3 * r, (-1.05 + k * 0.08) * r, 0.3 * r); // engine grille
        for (const sd of [-1, 1]) for (let k = 0; k < 7; k++) { x.fillStyle = k % 2 ? '#5e6148' : '#55583f'; x.fillRect((-0.5 + k * 0.17) * r, (sd * 0.4 - 0.05) * r, 0.15 * r, 0.1 * r); x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 0.01 * r; x.strokeRect((-0.5 + k * 0.17) * r, (sd * 0.4 - 0.05) * r, 0.15 * r, 0.1 * r); } // armour blocks
        for (const sd of [-1, 1]) { x.fillStyle = '#4a4d38'; C(x, -0.8 * r, sd * 0.2 * r, 0.13 * r); x.strokeStyle = '#25271c'; x.lineWidth = 0.015 * r; x.stroke(); x.fillStyle = '#d8d4b8'; x.fillRect(1.05 * r, (sd * 0.34 - 0.05) * r, 0.06 * r, 0.1 * r); }
        for (let k = 0; k < 3; k++) { const t = (now / 900 + k / 3 + id * 0.3) % 1; x.fillStyle = `rgba(60,58,52,${0.4 * (1 - t)})`; C(x, (-1.15 - t * 0.9) * r, (-0.32 - t * 0.2) * r, (0.08 + t * 0.25) * r); } // exhaust
        x.save(); x.translate(0.08 * r, 0); x.rotate(Math.sin(now / 1300 + id) * 0.25); // turret
        x.fillStyle = '#25271e'; x.fillRect(0.3 * r, -0.04 * r, 1.05 * r, 0.08 * r); x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(0.3 * r, -0.03 * r, 1.05 * r, 0.015 * r);
        x.fillStyle = '#1e201a'; x.fillRect(1.28 * r, -0.06 * r, 0.12 * r, 0.12 * r);
        x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 0.15 * r; x.shadowOffsetX = 0.06 * r; x.shadowOffsetY = 0.1 * r;
        const tg = x.createLinearGradient(-0.4 * r, -0.4 * r, 0.4 * r, 0.4 * r); tg.addColorStop(0, '#7c7f62'); tg.addColorStop(1, '#40422f'); x.fillStyle = tg;
        P(x, [[-0.42 * r, -0.32 * r], [0.15 * r, -0.34 * r], [0.4 * r, -0.17 * r], [0.4 * r, 0.17 * r], [0.15 * r, 0.34 * r], [-0.42 * r, 0.32 * r]]); x.fill(); x.restore();
        x.strokeStyle = '#1e2016'; x.lineWidth = 0.02 * r; x.stroke();
        x.fillStyle = '#4e513c'; C(x, -0.15 * r, -0.13 * r, 0.12 * r); x.strokeStyle = '#25271c'; x.stroke();
        x.fillStyle = '#0e1418'; for (const a of [-0.6, 0, 0.6]) x.fillRect((-0.15 + Math.cos(a) * 0.15) * r - 0.025 * r, (-0.13 + Math.sin(a) * 0.15) * r - 0.015 * r, 0.05 * r, 0.03 * r);
        x.fillStyle = '#2e3024'; x.fillRect(0.05 * r, 0.14 * r, 0.16 * r, 0.1 * r); x.fillStyle = '#16303a'; x.fillRect(0.19 * r, 0.155 * r, 0.025 * r, 0.07 * r);
        x.strokeStyle = '#1a1b16'; x.lineWidth = 0.02 * r; x.beginPath(); x.moveTo(-0.36 * r, 0.24 * r); x.quadraticCurveTo(-0.8 * r, 0.32 * r, -1.25 * r, (0.36 + Math.sin(now / 260 + id) * 0.06) * r); x.stroke();
        x.restore();
      },
      sfx: {
        fire(g, t, lvl, p) {
          const n = lvl === 0 ? 3 : 2, gap = lvl === 0 ? 0.065 : 0.12;
          for (let i = 0; i < n; i++) { const tt = t + i * gap; noise(g, 'highpass', 2600, 1200, 0.7, tt, 0.05, 0.55, p); noise(g, 'lowpass', 1800, 260, 0.8, tt, 0.2, 0.55, p); tone(g, 'sine', lvl ? 95 : 140, 38, tt, 0.18, lvl ? 0.5 : 0.32, p); }
          noise(g, 'lowpass', 900, 380, 1, t + 0.2, 0.7, 0.08, p, { wet: 0.7, att: 0.03 }); // the echo off the hills
          tone(g, 'triangle', 2400, 2250, t + 0.3, 0.04, 0.03, p); tone(g, 'triangle', 2900, 2800, t + 0.38, 0.03, 0.02, p); // brass on the ground
        },
        hit(g, t, p) { noise(g, 'bandpass', 3500, 3500, 3, t, 0.04, 0.3, p); tone(g, 'sine', 3000, 1600, t + 0.01, 0.28, 0.05, p, { wet: 0.3 }); },
        die(g, t, p) {
          noise(g, 'lowpass', 3200, 70, 0.8, t, 1.3, 0.75, p, { wet: 0.4, att: 0.004 }); tone(g, 'sine', 75, 24, t, 1.0, 0.65, p);
          for (let i = 0; i < 8; i++) noise(g, 'highpass', 3000 + R() * 3000, 3000, 1, t + 0.15 + R() * 0.8, 0.03, 0.12, p);
        },
      },
    },
  ];

  // =====================================================================================================
  // scene: 9 x 4 tiles with a path, one tower and one enemy walking through its range; a strip below shows
  // the tower at levels 1-3 and the enemy up close.
  const W = 9, H = 4, Y0 = 2.1, Y1 = 3.1, PY = 2.6, TX = 4.5, TY = 1.0, RANGE = 3, HP = 4;
  const cards = [];
  let playingId = null;

  function card(T) {
    const el = document.createElement('div'); el.className = 'thcard';
    el.style.cssText = `--tbg:${T.bg};--tfg:${T.pal.text};--tac:${T.pal.accent}`;
    const sw = ['floor', 'path', 'edge', 'accent', 'enemy', 'core'].map((k) => `<i title="${k}: ${T.pal[k]}" style="background:${T.pal[k]}"></i>`).join('');
    el.innerHTML = `<div class="thhead"><div><h2 style="font-family:${T.font}">${T.name}</h2><div class="tag" style="font-family:${T.font}">${T.tagline}</div></div>
        <div class="sw">${sw}</div></div>
      <canvas></canvas>
      <div class="thbody">
        <div class="lv">Scene tower: ${[0, 1, 2].map((l) => `<button data-l="${l}">Level ${l + 1}</button>`).join('')}<span class="grow"></span><button class="listen">&#9834; Listen</button></div>
        <p><b>${T.towerTxt.name}</b> (tower): ${T.towerTxt.desc}</p>
        <p><b>${T.enemyTxt.name}</b> (enemy): ${T.enemyTxt.desc}</p>
        <p class="words">${Object.entries(T.words).map(([k, v]) => `${k} &rarr; <b>${v}</b>`).join(' &middot; ')}</p>
        <p><b>Sound:</b> ${T.soundTxt}</p>
        <p><b>Music:</b> ${T.musicTxt}</p>
      </div>`;
    const c = { T, el, cv: el.querySelector('canvas'), lvl: 2, e: { x: -0.6, hp: HP, flash: 0, dead: 0, id: 0 }, shots: [], beams: [], ps: [], cd: 0.5, ang: -1.2, n: 0, hot: false };
    el.onmouseenter = () => { c.hot = true; }; el.onmouseleave = () => { c.hot = false; };
    const lvBtns = el.querySelectorAll('.lv [data-l]');
    const markLv = () => lvBtns.forEach((b) => b.classList.toggle('on', +b.dataset.l === c.lvl));
    lvBtns.forEach((b) => { b.onclick = () => { c.lvl = +b.dataset.l; markLv(); }; }); markLv();
    el.querySelector('.listen').onclick = () => listen(T.id);
    cards.push(c); return el;
  }

  function listen(id) {
    SFX.unlock();
    if (playingId === id) { MUSIC.stop(0.5); playingId = null; }
    else { const T = THEMES.find((t) => t.id === id); MUSIC.use(T.song, 'idea-' + id); MUSIC.setMood('wave'); MUSIC.start(); playingId = id; }
    for (const c of cards) { const b = c.el.querySelector('.listen'); b.classList.toggle('on', c.T.id === playingId); b.innerHTML = c.T.id === playingId ? '&#9632; Stop' : '&#9834; Listen'; }
  }

  function sound(c, kind, ...a) { if (!c.hot) return; const g = au(); if (g) c.T.sfx[kind](g, g.ac.currentTime + 0.01, ...a); }
  const panOf = (c, tx) => { const b = c.cv.getBoundingClientRect(); return LAB.panAt(b.left + tx / W * b.width); };

  function hitEnemy(c) {
    const e = c.e, T = c.T; if (e.dead > 0) return;
    e.hp--; e.flash = 0.1; burst(c.ps, e.x, PY, 6, T.hit[0], T.hit[1], 1.6, 0.035, 0.4, T.hit[2] || 0);
    sound(c, 'hit', panOf(c, e.x));
    if (e.hp <= 0) { e.dead = 1.0; burst(c.ps, e.x, PY, 18, T.die[0], T.die[1], 2.4, 0.05, 0.8, T.die[2] == null ? 1.5 : T.die[2]); sound(c, 'die', panOf(c, e.x)); }
  }

  function step(c, dt, now) {
    const e = c.e, T = c.T;
    e.flash = Math.max(0, e.flash - dt);
    if (e.dead > 0) { e.dead -= dt; if (e.dead <= 0) { e.x = -0.6; e.hp = HP; e.id++; } }
    else { e.x += 1.3 * dt; if (e.x > W + 0.6) { e.x = -0.6; e.hp = HP; } }
    const [ox, oy] = T.origin ? T.origin(c.ang) : [Math.cos(c.ang) * 0.45, Math.sin(c.ang) * 0.45];
    const dx = e.x - TX, dy = PY - TY, inRange = e.dead <= 0 && Math.hypot(dx, dy) <= RANGE && e.x > -0.3;
    const want = inRange ? Math.atan2(dy - (T.origin ? T.origin(0)[1] : 0), dx) : -1.2 + 0.5 * Math.sin(now / 1400);
    let d = want - c.ang; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
    c.ang += d * Math.min(1, dt * 9);
    c.cd -= dt;
    if (inRange && c.cd <= 0 && Math.abs(d) < 0.35) {
      c.cd = 0.6 - c.lvl * 0.08;
      const mx = TX + ox, my = TY + oy; T.muzzle(c.ps, mx, my, c.ang);
      sound(c, 'fire', c.lvl, panOf(c, TX));
      if (T.beam) { c.beams.push({ x0: mx, y0: my, t: 0.18 }); hitEnemy(c); }
      else c.shots.push({ x: mx, y: my, a: c.ang, n: c.n++, t: 0 });
    }
    for (const sh of c.shots) {
      sh.t += dt;
      if (e.dead <= 0) { sh.a = Math.atan2(PY - sh.y, e.x - sh.x); if (Math.hypot(e.x - sh.x, PY - sh.y) < 0.25) { sh.done = true; hitEnemy(c); } }
      sh.x += Math.cos(sh.a) * 8 * dt; sh.y += Math.sin(sh.a) * 8 * dt; if (sh.t > 1) sh.done = true;
    }
    c.shots = c.shots.filter((sh) => !sh.done);
    for (const b of c.beams) b.t -= dt; c.beams = c.beams.filter((b) => b.t > 0);
    for (const p of c.ps) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; p.vx *= 0.97; p.rot += p.spin * dt; p.life -= dt; }
    c.ps = c.ps.filter((p) => p.life > 0);
  }

  function draw(c, now) {
    const cv = c.cv, T = c.T, dpr = devicePixelRatio || 1, cw = cv.clientWidth;
    const s = cw / W, sh = 2.2 * s, ch = Math.round(H * s + sh);
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.height = ch + 'px'; }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const call = (fn) => { x.save(); fn(); x.restore(); };
    call(() => T.floor(x, s, W, H, now));
    call(() => T.path(x, s, W, Y0, Y1, now));
    call(() => { x.fillStyle = rgba(T.pal.accent, 0.06); x.strokeStyle = rgba(T.pal.accent, 0.45); x.lineWidth = 1.5; x.setLineDash([5, 6]); x.beginPath(); x.arc(TX * s, TY * s, RANGE * s, 0, TAU); x.fill(); x.stroke(); });
    if (c.e.dead <= 0) call(() => { x.translate(c.e.x * s, PY * s); if (c.e.flash > 0) x.filter = 'brightness(2.2)'; T.enemy(x, s, now, c.e); });
    call(() => { x.translate(TX * s, TY * s); T.tower(x, s, c.lvl, c.ang, now, c.cd < 0.25); });
    for (const b of c.shots) call(() => { x.translate(b.x * s, b.y * s); T.shot(x, s, b, now); });
    for (const b of c.beams) call(() => T.beamDraw(x, s, b.x0 * s, b.y0 * s, c.e.x * s, PY * s, b.t / 0.18));
    call(() => drawParts(x, s, c.ps));
    // showcase strip
    const y0 = H * s;
    x.fillStyle = mix(T.bg, T.pal.floor, 0.18); x.fillRect(0, y0, cw, sh);
    x.fillStyle = rgba(T.pal.accent, 0.5); x.fillRect(0, y0, cw, 1);
    const slot = cw / 4;
    x.font = `${Math.round(s * 0.2)}px ${T.font}`; x.textAlign = 'center'; x.fillStyle = T.pal.text;
    for (let l = 0; l < 3; l++) {
      call(() => { x.translate(slot * (l + 0.5), y0 + sh * 0.44); x.scale(1.3, 1.3); T.tower(x, s, l, -0.7 + 0.35 * Math.sin(now / 1300 + l), now, true); });
      x.fillText(`Level ${l + 1}`, slot * (l + 0.5), y0 + sh - s * 0.12);
    }
    call(() => { x.translate(slot * 3.5, y0 + sh * 0.44); x.scale(2, 2); T.enemy(x, s, now, { id: 0, flash: 0 }); });
    x.fillStyle = T.pal.text; x.fillText(T.enemyTxt.name, slot * 3.5, y0 + sh - s * 0.12);
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const c of cards) {
      const b = c.cv.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) continue; // only animate what's on screen
      step(c, dt, now); draw(c, now);
    }
  }

  LAB.start('Theme ideas', () => {
    if (cards.length) return; // the lab's theme picker doesn't apply here
    const lbl = document.getElementById('labTheme'); if (lbl) lbl.parentElement.style.display = 'none';
    const box = document.getElementById('ideas'); for (const T of THEMES) box.append(card(T));
    requestAnimationFrame(frame);
  });
  window.LABDBG = { themes: THEMES, cards };
})();
