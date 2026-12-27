// Self-play: twelve scripted players (tools/balance/bots.js) on one map, run here in the browser with the real rules (sim.js).
// The same map, difficulty and match number always replay the same games as the balance engine.
'use strict';
(async function () {
  const $ = (id) => document.getElementById(id), esc = LAB.esc, TICK = SH.TICK, DT = 1 / TICK;
  const load = async (url, deps) => { const src = await (await fetch(url)).text(), m = { exports: {} }; new Function('require', 'module', 'exports', src)((n) => { const k = n.split('/').pop(); if (!deps[k]) throw new Error('no module ' + n); return deps[k]; }, m, m.exports); return m.exports; };
  // sim.js needs content.js only for endless waves, which self-play never reaches
  const { Game } = await load('/engine/sim.js', { 'shared.js': SH, 'content.js': { endlessWave() { throw new Error('no endless here'); } } });
  const { Bot, rng, score } = await load('/engine/bots.js', { 'shared.js': SH });
  const D = await (await fetch('/selfplay.json')).json(), names = Object.keys(D.strategies), pct = (v) => Math.round(v * 100) + '%';

  let mapId = null, seed = 1, speed = 4, paused = false, boards = [], zoomed = null, FX = null, owed = 0, last = 0, turn = 0;
  let list = [], at = 0, from = ['', 1], totals = {}, nextAt = 0; // the series: [map, match number] in order, and each player's running totals
  let layers = new Map(), heading = new WeakMap();

  // ---------- drawing ----------
  function layer(G, s, simple) {
    const key = [mapId, LAB.themeId, s, simple].join('|'); if (layers.has(key)) return layers.get(key);
    const c = document.createElement('canvas'), x = c.getContext('2d'), p = LAB.T.palette; c.width = G.w * s; c.height = G.h * s;
    G.code.forEach((ch, i) => {
      const tx = (i % G.w) * s, ty = Math.floor(i / G.w) * s;
      if (ART.lookTile(x, D.maps[mapId], ch, tx, ty, s, i % G.w, Math.floor(i / G.w))) return;
      if (!simple && ART.drawTile(x, ch, tx, ty, s, i % G.w, Math.floor(i / G.w))) return;
      x.fillStyle = ch === '#' ? p.wall : ch === '-' ? p.path : ch === 'o' ? p.pad : p.floor; x.fillRect(tx, ty, s, s);
      if (!simple && G.build[i]) { x.strokeStyle = p.line; x.lineWidth = 1; x.strokeRect(tx + 0.5, ty + 0.5, s - 1, s - 1); }
    });
    if (layers.size > 12) layers.clear();
    layers.set(key, c); return c;
  }
  function gates(x, G, s) {
    const p = LAB.T.palette, w = Math.max(1.5, s * 0.08);
    for (const q of G.spawns) ART.ring(x, (q.x + 0.5) * s, (q.y + 0.5) * s, s * 0.36, p.spawn, w);
    if (G.oneWay) for (const q of G.exits) ART.ring(x, (q.x + 0.5) * s, (q.y + 0.5) * s, s * 0.36, p.credits, w);
  }
  function vault(x, g, s, now) {
    const p = LAB.T.palette, v = g.g.vaultCenter, r = Math.max(1, Math.sqrt(g.g.vault.length)) * s * 0.55;
    ART.ring(x, v.x * s, v.y * s, r, p.vault, Math.max(1.5, s * 0.06));
    for (let i = 0; i < g.vault; i++) { const a = i / g.vault * 6.283 + now / 1800, q = r * (0.55 + 0.125 * (i % 3)); ART.orb(x, v.x * s + Math.cos(a) * q, v.y * s + Math.sin(a) * q, Math.max(1, s * 0.09), p.core); }
  }
  function radars(x, g, s) { // where flyers are exposed
    for (const t of g.towers) if (g.C.towers[t.k].kind === 'radar') ART.radarSweep(x, (t.x + 0.5) * s, (t.y + 0.5) * s, t.st.range * t.bR * s, s, ART.tColor(t.k), performance.now(), t.id);
  }
  function flights(x, g, s, now) {
    const col = LAB.T.palette.air || '#c58bff', a = 0.45;
    for (const f of g.g.flight) { ART.flightPath(x, f.in, s, col, now, a); ART.flightPath(x, f.out, s, col, now, a, true); }
  }
  function drawSmall(b, now) { // flat colours: towers are squares (white dots = level), enemies are dots, thieves are ringed
    const g = b.g, G = g.g, c = b.cv, want = Math.max(4, Math.round(c.clientWidth * devicePixelRatio / G.w)), x = c.getContext('2d'), p = LAB.T.palette;
    if (c.width !== want * G.w) { c.width = want * G.w; c.height = want * G.h; }
    const s = want; x.drawImage(layer(G, s, true), 0, 0); gates(x, G, s); vault(x, g, s, now);
    radars(x, g, s);
    for (const t of g.towers) {
      x.fillStyle = ART.tColor(t.k); x.fillRect(t.x * s + 1, t.y * s + 1, s - 2, s - 2);
      x.fillStyle = '#fff'; for (let l = 0; l < t.lvl; l++) x.fillRect(t.x * s + s * (0.2 + l * 0.25), t.y * s + s * 0.62, Math.max(1, s * 0.16), Math.max(1, s * 0.16));
    }
    for (const e of g.enemies) {
      const r = s * Math.max(0.28, e.d.size); ART.orb(x, e.x * s, e.y * s, r, ART.eColor(e.k)); if (e.carry) ART.ring(x, e.x * s, e.y * s, r + 1.5, p.core, 2);
    }
    for (const q of g.floating) ART.orb(x, q.x * s, q.y * s, s * 0.2, p.core);
  }
  function drawBig(b, now) {
    const c = $('zcv'), g = b.g, G = g.g, w = c.clientWidth, h = c.clientHeight, x = c.getContext('2d'), p = LAB.T.palette; if (!w || !h) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const s = Math.max(6, Math.floor(Math.min((w - 16) / G.w, (h - 12) / G.h)));
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = p.bg; x.fillRect(0, 0, w, h);
    x.setTransform(1, 0, 0, 1, Math.floor((w - s * G.w) / 2), Math.floor((h - s * G.h) / 2));
    x.drawImage(layer(G, s, false), 0, 0); gates(x, G, s); vault(x, g, s, now);
    if (b.routeVer !== g.ver) { b.routeVer = g.ver; b.routes = G.spawns.map((q) => SH.route(G, g.blocked, g.fv, q)); if (G.oneWay) b.routes.push(SH.route(G, g.blocked, g.fe, G.vault[0])); }
    const calm = paused || g.over() || g.state !== 'wave' || (!g.enemies.length && !g.spawnQ.length); // as in the game: paths only when paused or between waves
    x.save(); x.setLineDash([s * 0.2, s * 0.3]); x.strokeStyle = ART.hexA(p.route, 0.35); x.lineWidth = Math.max(1.5, s * 0.07);
    if (calm) for (const r of b.routes) { x.beginPath(); r.forEach((q, i) => (i ? x.lineTo(q.x * s, q.y * s) : x.moveTo(q.x * s, q.y * s))); x.stroke(); }
    x.restore(); if (calm) flights(x, g, s, now);
    radars(x, g, s);
    for (const t of g.towers) { x.save(); x.translate((t.x + 0.5) * s, (t.y + 0.5) * s); ART.drawTower(x, t.k, t.lvl, s, t.ang, now, t.fork); x.restore(); }
    for (const m of g.mines) ART.mine(x, m.x * s, m.y * s, s, now);
    for (const q of g.floating) { ART.glow(x, q.x * s, q.y * s, s * 0.35, p.core); ART.orb(x, q.x * s, q.y * s, s * 0.13, p.core); }
    for (const e of g.enemies) {
      const o = heading.get(e) || { x: e.x, y: e.y, a: 0 }; if (Math.hypot(e.x - o.x, e.y - o.y) > 0.01) { o.a = Math.atan2(e.y - o.y, e.x - o.x); o.x = e.x; o.y = e.y; } heading.set(e, o);
      ART.drawEnemy(x, e.k, e.x * s, e.y * s, s, { now, id: e.id, ang: o.a, slowed: e.slowT > 0 ? 1 : 0, sh: e.maxsh ? Math.round(e.sh / e.maxsh * 100) : -1, carry: e.carry, hp: Math.round(e.hp / e.maxhp * 100),
        st: (e.burnT > 0 ? 1 : 0) | (e.stunT > 0 ? 2 : 0) | (e.groundT > 0 ? 4 : 0) | (e.vulnT > 0 ? 8 : 0) | (e.seen ? 16 : 0) });
    }
    FX.draw(x, s, now);
  }
  function effects(b) { // the enlarged board gets shots, blasts and sounds, at speeds where they can be followed
    if (speed > 4) return;
    const g = b.g, pan = (v) => Math.max(-0.8, Math.min(0.8, v / g.g.w * 1.6 - 0.8));
    for (const f of g.fx) {
      const t = ['shot', 'flak', 'rail', 'pulse', 'shell', 'flame', 'scatter'].includes(f[0]) && g.towers.find((q) => q.id === f[1]);
      const fire = (o) => { if (t) ART.fire(FX, t.k, t.lvl, t.x + 0.5, t.y + 0.5, { ...o, pan: pan(t.x) }); };
      if (f[0] === 'shot') fire({ tx: f[2], ty: f[3] });
      else if (f[0] === 'flak') fire({ tx: f[2], ty: f[3], r: f[4] });
      else if (f[0] === 'rail') fire({ tx: f[2], ty: f[3], w: f[4] });
      else if (f[0] === 'pulse') fire({ r: f[2] });
      else if (f[0] === 'shell') fire({ tx: f[2], ty: f[3], flight: f[4] / speed });
      else if (f[0] === 'flame') fire({ ang: f[2] / 100, r: f[3] / 100, cone: f[4] / 100 });
      else if (f[0] === 'chain') { const q = f[1].map((v) => v / 100), tw = g.towers.find((z) => z.x + 0.5 === q[0] && z.y + 0.5 === q[1]); if (tw) ART.fire(FX, tw.k, tw.lvl, q[0], q[1], { pts: q, tx: q[2], ty: q[3], pan: pan(q[0]) }); }
      else if (f[0] === 'scatter') fire({ flight: f[2] / speed, pts: f[3] });
      else if (f[0] === 'pop') ART.pop(FX, f[1], f[2], f[3], pan(f[1]));
      else if (f[0] === 'boom') ART.boom(FX, f[1], f[2], f[3], pan(f[1]), 0);
      else if (f[0] === 'die') ART.die(FX, f[3], f[1], f[2], pan(f[1]));
      else if (f[0] === 'steal' || f[0] === 'escape') SFX.play(f[0], { pan: pan(f[1]) });
    }
  }

  // ---------- a series of matches ----------
  function start(id, n) {
    const count = +$('count').value, ids = Object.values(D.maps).sort((a, b) => a.order - b.order).map((m) => m.id), first = ids.indexOf(id);
    const tour = $('tour').checked ? [...ids.slice(first), ...ids.slice(0, first)] : [id];
    list = []; for (let k = 0; k < count; k++) for (const m of tour) list.push([m, n + k]);
    at = 0; from = [id, n]; totals = Object.fromEntries(names.map((s) => [s, { games: 0, score: 0, held: 0, cores: 0, money: 0, firsts: 0 }])); match(id, n);
  }
  function finish() { // everyone is done: add this match to the totals, then move on
    const r = boards.map((b) => ({ b, s: score(b.g) })), top = Math.max(...r.map((x) => x.s.total));
    for (const { b, s } of r) { const t = totals[b.name]; t.games++; t.score += s.total; t.money += s.money; if (b.g.state === 'won') { t.held++; t.cores += b.g.vault / b.g.coresTotal; } if (s.total === top) t.firsts++; }
    at++; nextAt = performance.now() + (speed > 16 ? 600 : 2500); scores(); tally();
  }
  function scores() {
    const n = totals[names[0]].games, w = names.map((s) => ({ s, ...totals[s] })).sort((a, b) => b.score - a.score);
    $('scores').innerHTML = `<h2>Overall score</h2><p>Per match: 100 for each core kept, 1 for each credit left in the bank (up to 500), 50 for each wave cleared. Cores and credits count only if the vault holds.</p>`
      + (n ? `<table><tr><th></th><th>Player</th><th>Score per match</th><th>Matches won outright</th><th>Vault held</th><th>Cores kept</th><th>Credits banked</th></tr>${w.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.s)}</td><td class="sc">${Math.round(t.score / n).toLocaleString()}</td><td>${t.firsts}</td><td>${t.held}/${n}</td><td>${pct(t.cores / n)}</td><td>${Math.round(t.money / n)}</td></tr>`).join('')}</table>` : '<p>The table fills in when the first match ends.</p>');
  }
  // ---------- a match ----------
  function match(id, n) {
    mapId = id; seed = n; owed = 0; const m = D.maps[id]; if (!m.proposed) $('diff').value = '';
    history.replaceState(null, '', `#${id}/${n}${$('diff').value ? '/p' : ''}`); // a trial is not kept in the link
    const total = +$('waves').value, prop = $('diff').value, own = prop ? m.proposed : m.waves, waves = !total ? own : (prop ? m.proposedLong : m.long).slice(0, total);
    const tr = D.trials[$('trial').value], C = { cards: D.cards, rules: { ...D.rules, ...(tr && tr.patch.rules) }, towers: { ...D.towers, ...Object.fromEntries(Object.entries(tr ? tr.patch.towers || {} : {}).map(([k, t]) => [k, { ...D.towers[k], ...t }])) }, enemies: D.enemies, maps: { [id]: $('diff').value ? { ...m, waves: m.proposed } : m } };
    $('pick').classList.add('hidden'); $('match').classList.remove('hidden'); $('diffBox').classList.toggle('hidden', !m.proposed);
    $('mapName').textContent = `${m.name}, match ${n}`;
    $('wall').innerHTML = '';
    boards = names.map((name, i) => {
      const g = new Game(C, id, { tech: m.tech, waves, cards: true, run: 'bot' + n }), el = document.createElement('div'); el.className = 'spb'; el.tabIndex = 0; el.setAttribute('role', 'button');
      el.innerHTML = `<div class="h"><b>${esc(name)}</b><span>${{ low: 'weak', mid: 'solid', high: 'expert' }[D.strategies[name].tier]}</span></div><div class="p">${esc(D.strategies[name].desc)}</div><canvas></canvas><div class="end"></div>
        <div class="s"><span class="w"></span><span class="cores"></span><span class="cr"></span></div>`;
      el.onclick = () => zoom(i); el.onkeydown = (e) => { if (e.key === 'Enter') zoom(i); }; $('wall').appendChild(el);
      const b = { name, g, el, cv: el.querySelector('canvas'), bot: new Bot(g, name, rng(n)), tick: 0 }; b.bot.think(); return b;
    });
    if (zoomed != null) zoom(zoomed);
    boards.forEach((b) => { drawSmall(b, 0); stats(b); }); tally(); scores();
  }
  function stepBoard(b) { // exactly the engine's loop: one tick, and the bot thinks once a second
    const g = b.g; if (g.over()) return; b.tick++; g.step(DT);
    if (b.tick % TICK === 0 && !g.over()) b.bot.think();
    if (boards[zoomed] === b) effects(b); g.fx.length = 0;
    if (g.over()) { b.el.classList.add(g.state); b.el.querySelector('.end').textContent = g.state === 'won' ? `Held, ${cap(g.medal)}` : `Lost on wave ${g.wave}`; b.el.querySelector('.end').textContent += `, ${score(g).total.toLocaleString()}`; drawSmall(b, performance.now()); stats(b); if (boards.every((q) => q.g.over())) finish(); else tally(); }
  }
  // trial towers aren't in the theme or the loaded content, so give the drawing code a look for them
  function trialArt() {
    for (const t of Object.values(D.trials)) for (const k in t.patch.towers || {}) if (!D.towers[k]) { LAB.C.towers[k] = t.patch.towers[k]; LAB.T.towers[k] = { name: (t.names || {})[k] || k, color: (t.colors || {})[k] || '#8b97a8' }; }
  }
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  function stats(b) {
    const g = b.g; b.el.querySelector('.w').textContent = `Wave ${g.wave}/${g.waves.length}`; b.el.querySelector('.cores').textContent = `${g.vault}/${g.coresTotal} cores`; b.el.querySelector('.cr').textContent = `${g.credits} cr`;
  }
  function tally() {
    const w = boards.filter((b) => b.g.state === 'won').length, l = boards.filter((b) => b.g.state === 'lost').length, left = boards.length - w - l;
    const series = list.length > 1 ? `Match ${Math.min(list.length, left ? at + 1 : at)} of ${list.length}. ` : '';
    $('tally').textContent = series + (left ? `${w} held, ${l} lost, ${left} still playing` : `Match over: ${w} of ${boards.length} held the vault`);
  }
  function zoom(i) {
    zoomed = i; $('zoom').classList.toggle('hidden', i == null); FX = ART.makeFx(); if (i == null) return;
    const b = boards[i]; $('zName').textContent = b.name; $('zDesc').textContent = D.strategies[b.name].desc; zstat();
  }
  function zstat() {
    const b = boards[zoomed], g = b.g, n = {}; for (const t of g.towers) n[t.k] = (n[t.k] || 0) + 1;
    if (b.bot.now) $('zDesc').textContent = `${D.strategies[b.name].desc}. Right now: ${{ guns: 'adding guns', maze: 'mazing', save: 'saving and upgrading' }[b.bot.now]}`;
    $('zStat').textContent = `${g.state === 'won' ? 'Held. ' : g.state === 'lost' ? 'Lost. ' : ''}Wave ${g.wave}/${g.waves.length} · ${g.vault}/${g.coresTotal} cores · ${g.credits} credits · ${g.interestPaid} interest earned · ${g.kills} kills${g.cards.length ? ' · cards: ' + g.cards.map((c) => D.cards[c].name).join(', ') : ''}`;
    $('zTowers').innerHTML = Object.keys(n).sort((a, c) => n[c] - n[a]).map((k) => `<span><i style="background:${ART.tColor(k)}"></i>${esc(ART.tName(k))} ×${n[k]}</span>`).join('') || 'No towers yet';
  }

  // ---------- the clock ----------
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!boards.length || $('match').classList.contains('hidden')) return;
    if (!paused && at > 0 && at < list.length && boards.every((b) => b.g.over()) && now > nextAt) match(...list[at]);
    if (!paused) {
      owed = Math.min(owed + dt * TICK * speed, speed * 4); const t0 = performance.now(); // boards move in step; if the PC can't keep up, all slow down together
      while (owed >= 1 && performance.now() - t0 < 13) { owed--; for (const b of boards) stepBoard(b); }
    }
    if (zoomed != null) { drawBig(boards[zoomed], now); if (++turn % 10 === 0) zstat(); return; }
    for (let k = 0; k < 3; k++) { const b = boards[turn++ % boards.length]; drawSmall(b, now); stats(b); }
  }

  // ---------- controls ----------
  function setSpeed(v) { speed = v; [...$('speeds').children].forEach((b) => b.classList.toggle('on', +b.dataset.v === v)); }
  $('speeds').innerHTML = [[1, '1x'], [4, '4x'], [16, '16x'], [64, 'Fastest']].map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('');
  $('speeds').onclick = (e) => { if (e.target.dataset.v) setSpeed(+e.target.dataset.v); };
  const pause = () => { paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; $('pause').classList.toggle('on', paused); };
  $('pause').onclick = pause; $('again').onclick = () => start(...from); $('next').onclick = () => start(from[0], from[1] + +$('count').value); $('waves').onchange = $('count').onchange = $('tour').onchange = () => start(...from);
  $('waves').innerHTML = [[0, "Map's own"], [10, '10'], [30, '30'], [40, '40'], [60, '60']].map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  $('count').innerHTML = [1, 3, 5, 10, 25].map((v) => `<option>${v}</option>`).join('');
  $('diff').onchange = $('trial').onchange = () => start(...from);
  $('trial').innerHTML += Object.entries(D.trials).map(([k, t]) => `<option value="${esc(k)}">${esc(t.name)}</option>`).join('');
  $('back').onclick = () => { boards = []; list = []; $('match').classList.add('hidden'); $('pick').classList.remove('hidden'); history.replaceState(null, '', '#'); };
  $('zClose').onclick = () => zoom(null); const turnTo = (d) => zoom((zoomed + d + boards.length) % boards.length); $('zPrev').onclick = () => turnTo(-1); $('zNext').onclick = () => turnTo(1);
  addEventListener('keydown', (e) => {
    if (!boards.length || /INPUT|SELECT/.test(e.target.tagName)) return;
    if (e.key === ' ') { e.preventDefault(); if (e.target.blur) e.target.blur(); pause(); } else if (zoomed != null && e.key === 'Escape') zoom(null); else if (zoomed != null && e.key === 'ArrowLeft') turnTo(-1); else if (zoomed != null && e.key === 'ArrowRight') turnTo(1);
  });
  addEventListener('dm-skin', () => layers.clear());

  function picker() { // also runs when the theme changes
    trialArt(); layers.clear(); const cols = (p) => ({ '.': p.floor, '-': p.path, '#': p.wall, o: p.pad, S: p.spawn, C: p.vault, X: p.credits });
    $('maps').innerHTML = '';
    for (const m of Object.values(D.maps).sort((a, b) => a.order - b.order)) {
      const el = document.createElement('button'), c = document.createElement('canvas'), x = c.getContext('2d'), s = 8; el.className = 'spcard'; el.dataset.map = m.id; c.width = m.tiles[0].length * s; c.height = m.tiles.length * s; const col = cols(ART.mapColors(m));
      m.tiles.forEach((r, j) => [...r].forEach((ch, i) => { if ('SCX'.includes(ch) || !ART.lookTile(x, m, ch, i * s, j * s, s, i, j)) { x.fillStyle = col[ch] || col['#']; x.fillRect(i * s, j * s, s, s); } }));
      el.innerHTML = `<b>${esc(m.name)}</b><div class="d">${esc(m.desc || '')}</div><div class="r">${m.win == null ? 'No engine results yet' : `Bots win <b>${pct(m.win)}</b> of ${m.games} games, target ${pct(m.target)}`}</div>`;
      el.prepend(c); el.onclick = () => start(m.id, 1); $('maps').appendChild(el);
    }
    $('legend').innerHTML = Object.keys(D.towers).map((k) => `<span><i style="background:${ART.tColor(k)}"></i>${esc(ART.tName(k))}</span>`).join('') + Object.keys(D.enemies).map((k) => `<span><i class="o" style="background:${ART.eColor(k)}"></i>${esc(ART.eName(k))}</span>`).join('') + '<span>White dots on a tower are its upgrades. A ringed enemy is carrying a core.</span>';
  }
  LAB.start('Self-play', () => {
    picker(); setSpeed(speed); const [id, n, d] = location.hash.slice(1).split('/');
    if (D.maps[id] && !boards.length) { if (d === 'p' && D.maps[id].proposed) $('diff').value = 'p'; start(id, Math.max(1, parseInt(n, 10) || 1)); }
  });
  requestAnimationFrame(frame);
  window.SELF = { get boards() { return boards; }, get series() { return { at, list, totals }; }, setSpeed, zoom, start }; // for the headless check
})();
