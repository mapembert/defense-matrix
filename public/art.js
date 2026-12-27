// Shared drawing for the game and the labs (/towers.html, /enemies.html): towers by level, enemies,
// and the firing effects + sounds, so every page looks and sounds exactly like the real game.
'use strict';
window.ART = (function () {
  let C = null, T = null, themeId = '';
  const sprites = {};
  // Skins: a theme can ship its own drawing code ("skin": "skin.js" in its JSON, the file in content/themes/<id>/).
  // The script calls ART.skin('<id>', { towers: { pulse: { draw, reach } }, enemies: { drone: { draw, side } },
  // tile, sfx }). Anything it leaves out falls back to the shapes below. See docs/CONTENT.md.
  const skins = {}, skinLoading = {};
  let SK = null;
  function skin(id, def) {
    skins[id] = def;
    if (id === themeId) { SK = def; if (window.SFX && SFX.voices) SFX.voices(def.sfx || null); }
    dispatchEvent(new Event('dm-skin'));
  }

  function use(content, theme, id) {
    C = content; T = theme; themeId = id;
    for (const [k, file] of Object.entries(T.sprites || {})) {
      const key = id + ':' + k; if (sprites[key]) continue;
      const img = new Image(); img.src = '/content/themes/' + id + '/' + file; sprites[key] = img;
    }
    if (window.SFX) SFX.load('/content/themes/' + id + '/', T.sounds || {});
    SK = skins[id] || null;
    if (window.SFX && SFX.voices) SFX.voices(SK && SK.sfx || null);
    if (T.skin && !skins[id] && !skinLoading[id]) {
      skinLoading[id] = true;
      const sc = document.createElement('script'); sc.src = '/content/themes/' + id + '/' + T.skin;
      sc.onerror = () => console.warn('skin failed to load', sc.src);
      document.head.appendChild(sc);
    }
  }
  const skinTower = (k) => SK && SK.towers && SK.towers[k];
  const skinEnemy = (k) => SK && SK.enemies && SK.enemies[k];
  const reach = (k) => { const t = skinTower(k); return t && t.reach || 0.45; };
  // the static map tiles: a skin may draw them (c is the map character, i/j the tile)
  function drawTile(x, c, px, py, s, i, j) { return !!(SK && SK.tile && SK.tile(x, c, px, py, s, i, j, T.palette) !== false); }
  // ---------- map looks ----------
  // A map can have its own scenery: look = { wall, path, colors }. colors replace the theme's floor and wall colours on that map.
  const rnd2 = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); }; // the same tile always gets the same scatter
  const mapColors = (m) => (m && m.look ? { ...T.palette, ...m.look.colors } : T.palette);
  const WALLS = {
    ice(x, p, X, Y, s, R) { slab(x, p, X, Y, s); x.strokeStyle = hexA('#ffffff', 0.35); x.lineWidth = Math.max(1, s * 0.03); line(x, X + s * R(1), Y + s * 0.1, X + s * R(2), Y + s * 0.85); x.fillStyle = hexA('#f2fbff', 0.6); x.fillRect(X + 1, Y + 1, s - 2, s * (0.12 + R(3) * 0.12)); },
    metal(x, p, X, Y, s, R) { slab(x, p, X, Y, s); x.fillStyle = hexA('#000000', 0.35); for (const [a, b] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.76], [0.82, 0.76]]) dot(x, X + s * a, Y + s * b, s * 0.045);
      if (R(1) > 0.8) { x.fillStyle = hexA('#ff8a2a', 0.5); for (let k = 0; k < 3; k++) x.fillRect(X + s * (0.26 + k * 0.19), Y + s * 0.4, s * 0.1, s * 0.18); } },
    rock(x, p, X, Y, s, R) { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); for (let k = 0; k < 4; k++) { x.fillStyle = hexA(p.wallTop, 0.25 + R(k) * 0.5); x.fillRect(X, Y + s * k / 4, s, s * (0.1 + R(k + 5) * 0.1)); } },
    shell(x, p, X, Y, s) { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); x.strokeStyle = hexA(p.wallTop, 0.8); x.lineWidth = Math.max(1, s * 0.05); for (let k = 1; k < 4; k++) { x.beginPath(); x.arc(X + s / 2, Y + s, s * k * 0.17, Math.PI, 0); x.stroke(); } },
    water(x, p, X, Y, s, R) { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); x.strokeStyle = hexA(p.wallTop, 0.9); x.lineWidth = Math.max(1, s * 0.05); for (let k = 0; k < 2; k++) { const a = X + s * (0.1 + R(k) * 0.35), b = Y + s * (0.28 + k * 0.42); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + s * 0.12, b - s * 0.12, a + s * 0.24, b); x.quadraticCurveTo(a + s * 0.36, b + s * 0.12, a + s * 0.48, b); x.stroke(); } },
    hedge(x, p, X, Y, s, R) { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); for (let k = 0; k < 6; k++) { x.fillStyle = hexA(p.wallTop, 0.45 + R(k) * 0.5); dot(x, X + s * (0.2 + R(k + 7) * 0.6), Y + s * (0.2 + R(k + 13) * 0.6), s * (0.1 + R(k + 19) * 0.08)); } if (R(30) > 0.75) { x.fillStyle = R(31) > 0.5 ? '#ffb3d1' : '#fff2b0'; dot(x, X + s * R(32) * 0.8 + s * 0.1, Y + s * R(33) * 0.8 + s * 0.1, s * 0.07); } },
    cloud(x, p, X, Y, s, R) { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); x.save(); x.beginPath(); x.rect(X, Y, s, s); x.clip(); for (let k = 0; k < 3; k++) { x.fillStyle = hexA(p.wallTop, 0.4); dot(x, X + s * R(k), Y + s * (0.3 + R(k + 4) * 0.6), s * (0.2 + R(k + 8) * 0.2)); } x.restore(); },
    sand(x, p, X, Y, s, R) { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); x.strokeStyle = hexA(p.wallTop, 0.75); x.lineWidth = Math.max(1, s * 0.05); for (let k = 0; k < 3; k++) { const b = Y + s * (0.2 + k * 0.3); x.beginPath(); x.moveTo(X, b); x.quadraticCurveTo(X + s / 2, b - s * (0.08 + R(k) * 0.16), X + s, b); x.stroke(); } },
    lava(x, p, X, Y, s, R, i, j) { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); // cracks cross each edge at a point both tiles share, so they join up
      const top = (q) => 0.2 + rnd2(i, q, 91) * 0.6, side = (q) => 0.2 + rnd2(q, j, 92) * 0.6, b = [X + s * (0.3 + R(2) * 0.4), Y + s * (0.3 + R(3) * 0.4)], a = [X + s * top(j), Y], c = [X + s * top(j + 1), Y + s], d = [X + s, Y + s * side(i + 1)], e = [X, Y + s * side(i)];
      for (const [w, col] of [[0.16, hexA('#ff4a12', 0.4)], [0.06, '#ffb03a']]) { x.strokeStyle = col; x.lineWidth = Math.max(1, s * w); line(x, ...a, ...b); line(x, ...b, ...c); line(x, ...b, ...d); line(x, ...b, ...e); } },
  };
  const PATHS = {
    ice(x, p, X, Y, s, R) { if (R(1) < 0.5) return; x.strokeStyle = hexA('#bfeaff', 0.22); x.lineWidth = 1; line(x, X + s * R(2), Y + s * R(3), X + s * R(4), Y + s * R(5)); line(x, X + s * R(4), Y + s * R(5), X + s * R(6), Y + s * R(7)); },
    belt(x, p, X, Y, s) { x.strokeStyle = hexA('#ff9a4a', 0.22); x.lineWidth = Math.max(1, s * 0.05); for (const k of [0.25, 0.75]) line(x, X + s * k, Y + s * 0.12, X + s * k, Y + s * 0.88); },
    planks(x, p, X, Y, s) { x.strokeStyle = hexA('#000000', 0.35); x.lineWidth = Math.max(1, s * 0.05); for (const k of [0.33, 0.66, 1]) line(x, X, Y + s * k, X + s, Y + s * k); },
    metal(x, p, X, Y, s) { x.strokeStyle = hexA('#ffffff', 0.12); x.lineWidth = 1; x.strokeRect(X + s * 0.15, Y + s * 0.15, s * 0.7, s * 0.7); },
    dirt(x, p, X, Y, s, R) { x.fillStyle = hexA('#ffffff', 0.07); for (let k = 0; k < 3; k++) dot(x, X + s * R(k), Y + s * R(k + 4), s * 0.04); },
  };
  const dot = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, 6.283); x.fill(); }, line = (x, a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
  const slab = (x, p, X, Y, s) => { x.fillStyle = p.wall; x.fillRect(X, Y, s, s); x.fillStyle = p.wallTop; x.fillRect(X + 1, Y + 1, s - 2, s - Math.max(2, s * 0.12)); };
  function lookTile(x, m, c, X, Y, s, i, j) { // draws one tile of a map that has a look; false = the map has none
    if (!m || !m.look) return false;
    const p = mapColors(m), R = (k) => rnd2(i, j, k);
    if (c === '#') { x.save(); (WALLS[m.look.wall] || WALLS.rock)(x, p, X, Y, s, R, i, j); x.restore(); return true; }
    x.fillStyle = c === '-' ? p.path : c === 'o' ? p.pad : p.floor; x.fillRect(X, Y, s, s);
    if (c === '-' && PATHS[m.look.path]) PATHS[m.look.path](x, p, X, Y, s, R);
    if (c === '.' || c === 'o') { x.strokeStyle = p.line; x.lineWidth = 1; x.strokeRect(X + 0.5, Y + 0.5, s - 1, s - 1); }
    if (c === 'o') { x.fillStyle = hexA('#ffffff', 0.35); for (const [a, b] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]]) dot(x, X + s * a, Y + s * b, Math.max(1, s * 0.04)); }
    if (c === 'C') { x.fillStyle = hexA(p.vault, 0.12); x.fillRect(X, Y, s, s); }
    return true;
  }
  const sprite = (k) => { const s = sprites[themeId + ':' + k]; return s && s.complete && s.naturalWidth ? s : null; };
  const tColor = (k) => (T.towers[k] && T.towers[k].color) || T.palette.accent;
  const eColor = (k) => (T.enemies[k] && T.enemies[k].color) || T.palette.bad;
  const tName = (k) => (T.towers[k] && T.towers[k].name) || k;
  const eName = (k) => (T.enemies[k] && T.enemies[k].name) || k;

  // ---------- towers ----------
  // Base plate, level pips, and a head by weapon kind. Each level adds visible hardware and glow.
  // Level 4 (lvl 3) draws as Level 3 plus a fork badge: A orange, B blue. Skins only ever see lvl 0..2.
  function drawTower(x, k, lvl, s, ang, now, fork) {
    now = now || performance.now();
    if (lvl >= 3) { drawTower(x, k, 2, s, ang, now); forkBadge(x, s, fork || 'a', now); return; }
    const d = C.towers[k], col = tColor(k), img = sprite(k), b = s * 0.42;
    const sk = !img && skinTower(k);
    if (sk) { x.save(); sk.draw(x, s, lvl, ang, now, KIT); x.restore(); return; }
    if (lvl >= 2) glow(x, 0, 0, s * (0.75 + 0.06 * Math.sin(now / 260)), col);
    x.fillStyle = mix(col, '#000', 0.72); x.strokeStyle = mix(col, '#000', lvl >= 1 ? 0.05 : 0.3); x.lineWidth = Math.max(1, s * (0.05 + lvl * 0.015));
    roundRect(x, -b, -b, b * 2, b * 2, s * 0.12); x.fill(); x.stroke();
    if (lvl >= 1) { // corner bolts
      x.fillStyle = mix(col, '#fff', 0.2); const m = b - s * 0.09;
      for (const [a, c] of [[-m, -m], [m, -m], [-m, m], [m, m]]) circle(x, a, c, s * 0.035);
    }
    for (let i = 0; i < lvl; i++) { x.fillStyle = T.palette.credits; x.fillRect(-b + 3 + i * s * 0.14, b - s * 0.12, s * 0.09, s * 0.07); }
    if (img) { x.save(); x.rotate(ang + Math.PI / 2); x.drawImage(img, -b, -b, b * 2, b * 2); x.restore(); return; }
    x.save(); x.rotate(ang); x.fillStyle = col; x.strokeStyle = col;
    const r = s * (0.19 + lvl * 0.015);
    switch (d.kind) {
      case 'shot': { // one, two, three barrels
        const n = lvl + 1, w = s * 0.09;
        for (let i = 0; i < n; i++) x.fillRect(0, (i - (n - 1) / 2) * w * 1.25 - w / 2, s * (0.38 + lvl * 0.04), w);
        circle(x, 0, 0, r); if (lvl >= 2) { x.fillStyle = '#fff'; circle(x, 0, 0, r * 0.3); }
        break;
      }
      case 'chain': { // a coil with orbiting sparks, one more per level
        x.rotate(-ang);
        for (let i = 0; i < 3; i++) { x.globalAlpha = 0.5 + i * 0.25; circle(x, 0, 0, r * (1 - i * 0.3)); }
        x.globalAlpha = 1; x.fillStyle = '#fff'; circle(x, 0, 0, r * 0.25);
        x.fillStyle = mix(col, '#fff', 0.5);
        for (let i = 0; i < lvl + 1; i++) { const a = now / 300 + i * 6.283 / (lvl + 1); circle(x, Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35, s * 0.04); }
        break;
      }
      case 'pulse': { // concentric rings, one more per level, breathing
        x.rotate(-ang); x.lineWidth = 2; const br = 1 + 0.06 * Math.sin(now / 300);
        for (let i = 1; i <= 2 + lvl; i++) { x.globalAlpha = 1 - i * 0.18; x.beginPath(); x.arc(0, 0, r * i * 0.62 * br, 0, 6.283); x.stroke(); }
        x.globalAlpha = 1; circle(x, 0, 0, r * 0.45);
        break;
      }
      case 'shell': { // a fatter, longer tube per level
        const h = s * (0.24 + lvl * 0.05);
        x.fillRect(-s * 0.05, -h / 2, s * (0.3 + lvl * 0.04), h);
        roundRect(x, -r, -r, r * 2, r * 2, r * 0.4); x.fill();
        if (lvl >= 1) { x.fillStyle = mix(col, '#000', 0.5); x.fillRect(s * (0.18 + lvl * 0.04), -h / 2, s * 0.05, h); }
        break;
      }
      case 'rail': { // longer rails and extra coils per level
        const L = s * (0.48 + lvl * 0.06);
        x.fillRect(0, -s * 0.035, L, s * 0.07); x.fillRect(0, -s * 0.12, L * 0.62, s * 0.04); x.fillRect(0, s * 0.08, L * 0.62, s * 0.04);
        x.fillStyle = mix(col, '#fff', 0.4); for (let i = 0; i < lvl; i++) x.fillRect(L * (0.25 + i * 0.18), -s * 0.13, s * 0.04, s * 0.26);
        x.fillStyle = col; diamond(x, 0, 0, r);
        break;
      }
      case 'flak': { // two, three, four barrels
        const n = lvl + 2, w = s * 0.065;
        for (let i = 0; i < n; i++) x.fillRect(0, (i - (n - 1) / 2) * w * 1.7 - w / 2, s * 0.34, w);
        circle(x, 0, 0, r);
        break;
      }
      case 'flame': { // a fuel tank with a flared nozzle and a pilot light; more tanks per level
        x.fillStyle = mix(col, '#000', 0.35);
        for (let i = 0; i <= lvl; i++) { const yy = (i - lvl / 2) * s * 0.17; roundRect(x, -s * 0.3, yy - s * 0.07, s * 0.22, s * 0.14, s * 0.05); x.fill(); }
        x.fillStyle = col; x.fillRect(-s * 0.05, -s * 0.06, s * 0.3, s * 0.12);
        x.beginPath(); x.moveTo(s * 0.25, -s * 0.06); x.lineTo(s * 0.36, -s * 0.11); x.lineTo(s * 0.36, s * 0.11); x.lineTo(s * 0.25, s * 0.06); x.fill();
        circle(x, 0, 0, r * 0.8);
        const fl = 0.7 + 0.3 * Math.sin(now / 45) * Math.sin(now / 71);
        glow(x, s * 0.4, 0, s * 0.12 * fl, '#ff9a3a'); x.fillStyle = '#ffe2a0'; circle(x, s * 0.4, 0, s * 0.035 * fl);
        break;
      }
      case 'radar': { // a turning dish with a fading sweep behind it, one more ring per level
        x.rotate(-ang + (now / 900) % 6.283); x.lineWidth = Math.max(1, s * 0.03);
        for (let i = 0; i <= lvl; i++) { x.globalAlpha = 0.35; x.beginPath(); x.arc(0, 0, s * (0.32 - i * 0.09), 0, 6.283); x.stroke(); }
        for (let i = 0; i < 5; i++) { x.globalAlpha = 0.32 - i * 0.06; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, s * 0.32, -(i + 1) * 0.25, -i * 0.25); x.fill(); }
        x.globalAlpha = 1; x.lineWidth = Math.max(1, s * 0.05); x.beginPath(); x.moveTo(0, 0); x.lineTo(s * 0.32, 0); x.stroke();
        circle(x, 0, 0, s * 0.07); x.fillStyle = '#fff'; circle(x, 0, 0, s * 0.03);
        break;
      }
      case 'scatter': { // a drum with a ring of round charges sitting in their cups, more per level
        const n = 5 + lvl * 2, R = s * 0.27; x.rotate(-ang); x.fillStyle = mix(col, '#000', 0.55); circle(x, 0, 0, s * 0.35);
        for (let i = 0; i < n; i++) { const a = i * 6.283 / n + now / 2600; x.fillStyle = col; circle(x, Math.cos(a) * R, Math.sin(a) * R, s * 0.062); x.fillStyle = '#ff8a3a'; circle(x, Math.cos(a) * R, Math.sin(a) * R, s * 0.022); }
        x.fillStyle = mix(col, '#000', 0.2); circle(x, 0, 0, s * (0.12 + lvl * 0.015)); x.fillStyle = '#fff'; circle(x, 0, 0, s * 0.04);
        break;
      }
      case 'boost': { // a relay mast: a diamond core with rings that ripple out to its neighbours
        x.rotate(-ang); // does not aim
        const ph = (now / 900) % 1;
        x.lineWidth = Math.max(1, s * 0.03);
        for (let i = 0; i < 2 + lvl; i++) { const q = (ph + i / (2 + lvl)) % 1; x.globalAlpha = (1 - q) * 0.7; x.beginPath(); x.arc(0, 0, r * (0.8 + q * 1.6), 0, 6.283); x.stroke(); }
        x.globalAlpha = 1; x.beginPath(); x.moveTo(0, -r * 1.2); x.lineTo(r * 0.8, 0); x.lineTo(0, r * 1.2); x.lineTo(-r * 0.8, 0); x.closePath(); x.fill();
        x.fillStyle = '#fff'; circle(x, 0, 0, r * (0.22 + 0.06 * Math.sin(now / 150)));
        break;
      }
      default: circle(x, 0, 0, r);
    }
    x.restore();
  }
  function forkBadge(x, s, fork, now) {
    const c = fork === 'b' ? '#4aa8ff' : '#ff8a2a', b = s * 0.42, r = s * 0.15;
    glow(x, 0, 0, s * (0.62 + 0.05 * Math.sin(now / 200)), c);
    x.save(); x.strokeStyle = c; x.lineWidth = Math.max(1.5, s * 0.05); roundRect(x, -b - 1, -b - 1, b * 2 + 2, b * 2 + 2, s * 0.13); x.stroke();
    x.fillStyle = mix(c, '#000', 0.25); circle(x, b - r * 0.4, -b + r * 0.4, r);
    x.fillStyle = '#fff'; x.font = `bold ${Math.max(7, r * 1.4)}px Segoe UI, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(fork.toUpperCase(), b - r * 0.4, -b + r * 0.45); x.restore();
  }

  // ---------- enemies ----------
  // o: { now, id, slowed, sh (shield %, -1 for none), carry, hp (%), core colour }
  function drawEnemy(x, k, ex, ey, s, o) {
    const d = C.enemies[k], r = s * (d.size || 0.3), p = T.palette, now = o.now || performance.now();
    if (d.fly) { x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.ellipse(ex + r * 0.4, ey + r * 0.9, r * 0.8, r * 0.35, 0, 0, 6.283); x.fill(); }
    const img = sprite(k), sk = !img && skinEnemy(k);
    if (sk) {
      const ang = o.ang || 0;
      if (o.slowed) glow(x, ex, ey, r * 1.8, '#9fe8ff');
      x.save(); x.translate(ex, ey);
      if (sk.side) { if (Math.cos(ang) < -0.05) x.scale(-1, 1); } else x.rotate(ang);
      sk.draw(x, r, now, o, KIT); x.restore();
    } else if (img) x.drawImage(img, ex - r, ey - r, r * 2, r * 2);
    else shape(x, d.shape, ex, ey, r, o.slowed ? mix(eColor(k), '#9fe8ff', 0.5) : eColor(k), now / 600 + (o.id || 0));
    if (o.sh > 0) ring(x, ex, ey, r * 1.3, hexA('#9fd8ff', 0.4 + o.sh / 250), 2);
    if (o.st) { // status: 1 burning, 2 stunned/frozen, 4 grounded flyer, 8 takes extra damage, 16 seen by a radar
      if (o.st & 16) { x.setLineDash([s * 0.12, s * 0.1]); ring(x, ex, ey, s * 0.48, '#ffd23b', 2); x.setLineDash([]); }
      if (o.st & 1) { const f = 0.6 + 0.4 * Math.sin(now / 50 + (o.id || 0)); glow(x, ex, ey - r * 0.3, r * 1.4 * f, '#ff7a1a');
        x.fillStyle = hexA('#ffd060', 0.8); for (let i = 0; i < 3; i++) { const q = ((now / 400 + i / 3 + (o.id || 0) * 0.13) % 1); circle(x, ex + Math.sin(i * 2.1 + now / 200) * r * 0.5, ey - r * q * 1.6, r * 0.14 * (1 - q)); } }
      if (o.st & 2) { ring(x, ex, ey, r * 1.15, hexA('#e8fbff', 0.9), 2); glow(x, ex, ey, r * 1.3, '#bff4ff'); }
      if (o.st & 4) { x.strokeStyle = hexA('#c8ff5a', 0.9); x.lineWidth = 2; x.beginPath(); x.moveTo(ex - r * 0.5, ey + r * 1.3); x.lineTo(ex, ey + r * 1.7); x.lineTo(ex + r * 0.5, ey + r * 1.3); x.stroke(); }
      if (o.st & 8) { x.strokeStyle = hexA('#ff4a6a', 0.9); x.lineWidth = 2; const q = r * 1.35, m = r * 0.45;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.beginPath(); x.moveTo(ex + sx * q, ey + sy * (q - m)); x.lineTo(ex + sx * q, ey + sy * q); x.lineTo(ex + sx * (q - m), ey + sy * q); x.stroke(); } }
    }
    if (o.carry) { glow(x, ex, ey - r * 1.3, s * 0.25, p.core); orb(x, ex, ey - r * 1.3, s * 0.11, p.core); }
    if (o.hp != null && o.hp < 100) {
      x.fillStyle = '#000a'; x.fillRect(ex - r, ey + r + 3, r * 2, 3);
      x.fillStyle = o.hp > 50 ? p.good : o.hp > 25 ? p.credits : p.bad; x.fillRect(ex - r, ey + r + 3, r * 2 * Math.max(0, o.hp) / 100, 3);
    }
  }
  function shape(x, kind, cx, cy, r, col, spin) {
    x.fillStyle = col; x.strokeStyle = mix(col, '#fff', 0.4); x.lineWidth = 1.5; x.beginPath();
    const poly = (n, rot) => { for (let i = 0; i < n; i++) { const a = rot + i * 6.283 / n; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); };
    if (kind === 'tri') poly(3, spin); else if (kind === 'square') poly(4, Math.PI / 4); else if (kind === 'diamond') poly(4, 0); else if (kind === 'hex') poly(6, spin * 0.3); else x.arc(cx, cy, r, 0, 6.283);
    x.fill(); x.stroke();
  }
  // A flyer route: a soft line with little wings drifting along it. out = the thieves' way home (dotted and fainter).
  function flightPath(x, pts, s, col, now, a, out) {
    x.save(); x.strokeStyle = hexA(col, a * (out ? 0.55 : 1)); x.lineWidth = Math.max(1, s * (out ? 0.04 : 0.06)); x.lineCap = 'round'; x.setLineDash(out ? [s * 0.03, s * 0.28] : []);
    x.beginPath(); pts.forEach((q, i) => (i ? x.lineTo(q.x * s, q.y * s) : x.moveTo(q.x * s, q.y * s))); x.stroke(); x.setLineDash([]);
    x.strokeStyle = hexA(col, Math.min(1, a * (out ? 1.1 : 1.8))); x.lineWidth = Math.max(1, s * 0.07); const r = s * 0.16, gap = 12;
    for (let i = (now / 130) % gap; i < pts.length - 1; i += gap) {
      const k = Math.floor(i), p = pts[k], q = pts[k + 1], f = i - k;
      x.save(); x.translate((p.x + (q.x - p.x) * f) * s, (p.y + (q.y - p.y) * f) * s); x.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      x.beginPath(); x.moveTo(-r, -r); x.lineTo(r * 0.6, 0); x.lineTo(-r, r); x.stroke(); x.restore();
    }
    x.restore();
  }
  // A radar's circle, with a ring that sweeps outward from the tower and fades.
  function radarSweep(x, cx, cy, r, s, col, now, id) {
    x.fillStyle = hexA(col, 0.05); x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.fill(); ring(x, cx, cy, r, hexA(col, 0.25), 1);
    for (const lag of [0, 0.06, 0.12]) { const q = (now / 2400 + (id || 0) * 0.37) % 1 - lag; if (q > 0) ring(x, cx, cy, r * q, hexA(col, (1 - q) * (0.75 - lag * 4)), Math.max(1, s * (0.06 - lag * 0.25))); }
  }
  function rangeCircle(x, s, cx, cy, r, min, col, a) {
    a = a == null ? 1 : a;
    x.strokeStyle = hexA(col, 0.6 * a); x.fillStyle = hexA(col, 0.06 * a); x.lineWidth = 1.5;
    x.beginPath(); x.arc(cx * s, cy * s, r * s, 0, 6.283); x.fill(); x.stroke();
    if (min) { x.setLineDash([4, 4]); x.beginPath(); x.arc(cx * s, cy * s, min * s, 0, 6.283); x.stroke(); x.setLineDash([]); }
  }

  // ---------- effects ----------
  // A list of short-lived visuals in tile coordinates, plus screen shake. One per canvas.
  function makeFx() {
    const F = { list: [], shake: 0 };
    F.push = (f) => { f.t0 = f.t0 || performance.now(); F.list.push(f); };
    F.burst = (x, y, c, n, v0) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = (v0 || 1) * (1 + Math.random() * 2.5); F.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, d: 300 + Math.random() * 300 }); } };
    F.draw = (x, s, now) => {
      F.list = F.list.filter((f) => now - f.t0 < f.d);
      const X = (v) => v * s;
      for (const f of F.list) {
        const k = Math.max(0, (now - f.t0) / f.d);
        x.globalAlpha = 1 - k;
        if (f.k === 'line') { x.strokeStyle = f.c; x.lineWidth = f.w * (1 - k * 0.5); x.beginPath(); x.moveTo(X(f.x1), X(f.y1)); x.lineTo(X(f.x2), X(f.y2)); x.stroke(); }
        else if (f.k === 'ring') { x.strokeStyle = f.c; x.lineWidth = 2; x.beginPath(); x.arc(X(f.x), X(f.y), X(f.r) * (0.3 + 0.7 * k), 0, 6.283); x.stroke(); if (f.fill) { x.fillStyle = hexA(f.c, 0.15); x.fill(); } }
        else if (f.k === 'flash') { x.fillStyle = f.c; x.beginPath(); x.arc(X(f.x), X(f.y), X(f.r) * (1 - k * 0.5), 0, 6.283); x.fill(); }
        else if (f.k === 'bolt') { x.strokeStyle = f.c; x.lineWidth = 2; x.beginPath(); for (let i = 0; i + 3 < f.p.length; i += 2) { const ax = X(f.p[i]), ay = X(f.p[i + 1]), bx = X(f.p[i + 2]), by = X(f.p[i + 3]); x.moveTo(ax, ay); for (let j = 1; j < 5; j++) x.lineTo(ax + (bx - ax) * j / 5 + (Math.random() - 0.5) * s * 0.3, ay + (by - ay) * j / 5 + (Math.random() - 0.5) * s * 0.3); x.lineTo(bx, by); } x.stroke(); }
        else if (f.k === 'shell') { x.globalAlpha = 1; if (now < f.t0) continue; const xx = f.x1 + (f.x2 - f.x1) * k, yy = f.y1 + (f.y2 - f.y1) * k - Math.sin(k * Math.PI) * (f.h || 1.5); glow(x, X(xx), X(yy), s * 0.3, f.c); orb(x, X(xx), X(yy), s * 0.1, f.c); }
        else if (f.k === 'cone') { // flame spray: a soft wedge of fire
          const R = X(f.r) * (0.5 + 0.5 * Math.min(1, k * 3)), full = f.w > 3, g = x.createRadialGradient(X(f.x), X(f.y), 0, X(f.x), X(f.y), R);
          g.addColorStop(0, hexA(f.c2, 0.75)); g.addColorStop(0.55, hexA(f.c, 0.5)); g.addColorStop(1, hexA(f.c, 0));
          x.fillStyle = g; x.beginPath(); if (full) x.arc(X(f.x), X(f.y), R, 0, 6.283); else { x.moveTo(X(f.x), X(f.y)); x.arc(X(f.x), X(f.y), R, f.a - f.w, f.a + f.w); x.closePath(); } x.fill(); }
        else if (f.k === 'zone') { // burning ground: flickers until it runs out
          x.globalAlpha = Math.min(1, (1 - k) * 2) * (0.35 + 0.15 * Math.sin(now / 60));
          const g = x.createRadialGradient(X(f.x), X(f.y), 0, X(f.x), X(f.y), X(f.r));
          g.addColorStop(0, '#ffb04a'); g.addColorStop(1, 'rgba(255,80,20,0)'); x.fillStyle = g; x.beginPath(); x.arc(X(f.x), X(f.y), X(f.r), 0, 6.283); x.fill(); }
        else if (f.k === 'spark') { const t = (now - f.t0) / 1000; x.fillStyle = f.c; x.fillRect(X(f.x + f.vx * t) - 1.5, X(f.y + f.vy * t) - 1.5, 3, 3); }
      }
      x.globalAlpha = 1;
    };
    F.offset = () => { if (F.shake <= 0) return [0, 0]; const o = [(Math.random() - 0.5) * F.shake, (Math.random() - 0.5) * F.shake]; F.shake *= 0.9; if (F.shake < 0.3) F.shake = 0; return o; };
    return F;
  }

  const KIND_SFX = { shot: 'laser', chain: 'arc', pulse: 'stasis', shell: 'mortar', rail: 'rail', flak: 'flak', flame: 'flame', scatter: 'scatter' };
  // A tower firing. p: { ang, tx, ty (target), r (pulse/flak radius), pts (chain points), flight (s), pan }
  function fire(F, k, lvl, x, y, p) {
    const d = C.towers[k], col = tColor(k), now = performance.now(), ang = p.ang != null ? p.ang : Math.atan2((p.ty || y) - y, (p.tx || x) - x);
    const mx = x + Math.cos(ang) * reach(k), my = y + Math.sin(ang) * reach(k), hot = mix(col, '#fff', 0.6);
    if (lvl > 2) lvl = 2;
    switch (d.kind) {
      case 'flame': // a cone of fire: p.r reach, p.cone half-angle (a full circle for Firestorm)
        F.push({ k: 'cone', x, y, a: ang, r: p.r, w: p.cone || 0.5, c: '#ff8a2a', c2: '#ffe08a', d: 220 });
        break;
      case 'shot':
        F.push({ k: 'line', x1: mx, y1: my, x2: p.tx, y2: p.ty, c: col, w: 2 + lvl * 0.7, d: 90 });
        F.push({ k: 'flash', x: mx, y: my, r: 0.14 + lvl * 0.04, c: hot, d: 70 });
        F.burst(p.tx, p.ty, col, 2 + lvl, 0.6);
        break;
      case 'flak':
        F.push({ k: 'line', x1: mx, y1: my, x2: p.tx, y2: p.ty, c: col, w: 1, d: 80 });
        F.push({ k: 'flash', x: mx, y: my, r: 0.16, c: hot, d: 60 });
        F.push({ k: 'ring', x: p.tx, y: p.ty, r: p.r, c: col, d: 260, fill: true }); F.burst(p.tx, p.ty, col, 5 + lvl * 2, 0.7);
        break;
      case 'rail':
        F.push({ k: 'line', x1: mx, y1: my, x2: p.tx, y2: p.ty, c: col, w: (5 + lvl * 1.5) * (p.w ? Math.min(3, p.w / 0.4) : 1), d: 350 });
        F.push({ k: 'line', x1: mx, y1: my, x2: p.tx, y2: p.ty, c: '#ffffff', w: 1.5, d: 160 });
        F.push({ k: 'flash', x: mx, y: my, r: 0.3, c: hot, d: 120 }); F.burst(p.tx, p.ty, col, 8, 1);
        break;
      case 'pulse':
        F.push({ k: 'ring', x, y, r: p.r, c: col, d: 500, fill: true });
        if (lvl >= 1) F.push({ k: 'ring', x, y, r: p.r * 0.7, c: hot, d: 380 });
        break;
      case 'shell':
        F.push({ k: 'flash', x: mx, y: my, r: 0.2 + lvl * 0.04, c: hot, d: 90 }); F.burst(mx, my, '#999', 3, 0.4);
        F.push({ k: 'shell', x1: x, y1: y, x2: p.tx, y2: p.ty, c: col, d: (p.flight || 1) * 1000 });
        break;
      case 'scatter':
        F.push({ k: 'ring', x, y, r: 0.6, c: hot, d: 180 });
        for (let i = 0; i < p.pts.length; i += 2) F.push({ k: 'shell', x1: x, y1: y, x2: p.pts[i], y2: p.pts[i + 1], c: col, h: 0.7, d: (p.flight || 0.45) * 1000 });
        break;
      case 'chain': {
        const pts = p.pts; F.push({ k: 'bolt', p: pts, c: col, d: 160 }); F.push({ k: 'bolt', p: pts, c: hot, d: 90 });
        for (let i = 2; i + 1 < pts.length; i += 2) F.burst(pts[i], pts[i + 1], col, 3, 0.5);
        break;
      }
    }
    if (window.SFX) SFX.play(d.sfx || KIND_SFX[d.kind] || 'laser', { lvl, pan: p.pan, key: 'tower:' + k, flight: p.flight, gap: 0.05 });
  }
  function pop(F, x, y, r, pan) { // one small bomb
    F.push({ k: 'ring', x, y, r, c: '#ffb04a', d: 260, fill: true }); F.push({ k: 'flash', x, y, r: r * 0.45, c: '#fff3c0', d: 90 }); F.burst(x, y, '#ffb04a', 4, 0.7);
    if (window.SFX) SFX.play('pop', { pan, gap: 0.045 });
  }
  function mine(x, cx, cy, s, now) { // a mine on the ground, blinking
    x.fillStyle = '#20242c'; circle(x, cx, cy, s * 0.13); x.strokeStyle = tColor('scatter'); x.lineWidth = Math.max(1, s * 0.03); x.beginPath(); x.arc(cx, cy, s * 0.13, 0, 6.283); x.stroke();
    x.fillStyle = Math.sin(now / 180 + cx) > 0 ? '#ff5a3a' : '#5a2018'; circle(x, cx, cy, s * 0.05);
  }
  function boom(F, x, y, r, pan, lvl) {
    F.push({ k: 'ring', x, y, r, c: '#ffb04a', d: 380, fill: true }); F.push({ k: 'flash', x, y, r: r * 0.5, c: '#fff3c0', d: 120 });
    F.burst(x, y, '#ffb04a', 14 + (lvl || 0) * 8, 1 + (lvl || 0) * 0.2);
    if (window.SFX) SFX.play('boom', { pan, lvl: lvl || 0, size: r, gap: 0.06 });
  }
  function die(F, k, x, y, pan) {
    const d = C.enemies[k];
    F.burst(x, y, eColor(k), d.boss ? 40 : 10, d.boss ? 1.4 : 1);
    if (d.boss) { F.push({ k: 'ring', x, y, r: 2, c: eColor(k), d: 600, fill: true }); F.shake = Math.max(F.shake, 10); }
    if (window.SFX) SFX.play(d.boss ? 'bossdie' : 'die', { pan, size: d.size || 0.3, key: 'enemy:' + k, gap: 0.04 });
  }

  // ---------- small helpers (x = a 2D context) ----------
  function circle(x, cx, cy, r) { x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.fill(); }
  function diamond(x, cx, cy, r) { x.beginPath(); x.moveTo(cx + r, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy); x.lineTo(cx, cy - r); x.closePath(); x.fill(); }
  function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function ring(x, cx, cy, r, col, w) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.stroke(); }
  function orb(x, cx, cy, r, col) { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.fill(); }
  function glow(x, cx, cy, r, col) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, hexA(col, 0.45)); g.addColorStop(1, hexA(col, 0)); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
  function rgb(h) { if (h.startsWith('rgb')) return h.match(/\d+/g).slice(0, 3).map(Number); h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function hexA(h, a) { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; }
  function mix(a, b, k) { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`; }

  // ---------- the drawing kit handed to skins ----------
  const TAU = Math.PI * 2;
  const KIT = {
    TAU,
    hash: (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); },
    rgba: (h, a) => hexA(h, a), mix: (a, b, k) => mix(a, b, k),
    C: (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, Math.max(0, r), 0, TAU); x.fill(); },
    E: (x, cx, cy, rx, ry, rot) => { x.beginPath(); x.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU); x.fill(); },
    RR: (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); },
    P: (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); },
    L: (x, a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); },
    glow(x, cx, cy, r, col, a) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, hexA(col, a == null ? 0.5 : a)); g.addColorStop(1, hexA(col, 0)); x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); },
    gear(x, r, n, rot) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n; x.arc(0, 0, i % 2 ? r * 0.8 : r, a, a + Math.PI / n); } x.closePath(); x.fill(); },
    jag(x, x0, y0, x1, y1, n, amp) { x.beginPath(); x.moveTo(x0, y0); for (let i = 1; i < n; i++) { const k = i / n; x.lineTo(x0 + (x1 - x0) * k + (Math.random() - 0.5) * amp, y0 + (y1 - y0) * k + (Math.random() - 0.5) * amp); } x.lineTo(x1, y1); x.stroke(); },
    shadow(x, s, w) { x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(0.05 * s, 0.38 * s, (w || 0.4) * s, 0.12 * s, 0, 0, TAU); x.fill(); },
  };

  return { use, skin, drawTile, lookTile, mapColors, kit: KIT, sprite, tColor, eColor, tName, eName, drawTower, drawEnemy, shape, rangeCircle, flightPath, radarSweep, makeFx, fire, boom, pop, mine, die, KIND_SFX,
    circle, diamond, roundRect, ring, orb, glow, rgb, hexA, mix };
})();
