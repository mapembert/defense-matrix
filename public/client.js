// Defense Matrix client: connects to the server, draws snapshots, sends build/upgrade/sell commands.
'use strict';
const $ = (id) => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const URLQ = new URLSearchParams(location.search);
const TEST = URLQ.get('test');
const SNAP_MS = 1000 / 15;
const AIMS = [['first', 'First', 'closest to stealing a core'], ['last', 'Last', 'furthest behind'], ['strong', 'Strong', 'most health'],
  ['fast', 'Fast', 'quickest'], ['near', 'Near', 'nearest to the tower'], ['air', 'Air', 'flyers first']];

let ws = null, token = localStorage.dmToken || '', themeId = localStorage.dmTheme || 'neon';
let C = null, T = null, prof = null, board = {};
let mode = 'menu', mapId = null, mapDef = null, G = null, blocked = null, testRun = null;
let towers = [], tById = new Map(), snap = null, prevPos = new Map(), curPos = new Map(), snapAt = 0;
let touch = false, armed = null; // touch: the last press was a finger; armed: the tile it is previewing, a second tap builds there
let sel = null, selT = null, hover = null, routes = [], ghostRoutes = null, ghostWhy = '', ghostFor = '';
let FX = ART.makeFx(), flashes = [], layer = null, layerKey = '';
let view = { s: 32, ox: 0, oy: 0 }, W = 0, H = 0, coresTotal = 20, lastEnd = null;
let research = null, tech = new Set(); // research: the profile's tree (menu); tech: the research active in this game
const gunAng = new Map(); // tower id -> the angle its gun is drawn at
let pathA = 1; // how visible the paths are
let cards = [], mods = SH.cardMods(null, []), hold = null, coming = []; // upgrade cards picked, what they change, the question on screen, the next waves
const statsOf = (k, lvl, fork, mast) => SH.cardStats(SH.towerStats(C.towers[k], lvl, fork, mast), k, mods);

// ---------------- connection ----------------
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { $('conn').classList.add('hidden'); send({ t: 'hello', token, name: localStorage.dmName || '', theme: themeId }); };
  ws.onmessage = (ev) => onMsg(JSON.parse(ev.data));
  ws.onclose = () => { if (mode === 'game') $('conn').classList.remove('hidden'); $('mStatus').textContent = 'Disconnected, retrying…'; setTimeout(connect, 1200); };
}
function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }

function onMsg(m) {
  switch (m.t) {
    case 'welcome': {
      token = m.token; localStorage.dmToken = token; prof = m.prof; research = m.research; setContent(m.content);
      $('mStatus').textContent = 'Connected as ' + prof.name;
      if (mode === 'game' && testRun) send({ t: 'start', test: testRun });           // reconnect during a test
      else if (mode === 'game' && prof.save) send({ t: 'resume' });                  // reconnect: pick up the autosave
      else if (TEST && mode === 'menu') send({ t: 'start', test: TEST });
      else showMenu();
      break;
    }
    case 'prof': prof = m.prof; if (mode === 'menu') renderMenu(); break;
    case 'research': research = m.research; if (mode === 'menu') renderMenu(); break;
    case 'board': board[m.map] = m.list; renderBoard(); break;
    case 'start': startGame(m); break;
    case 'tw': setCards(m.cards || []); setTowers(m.towers); break;
    case 'hold': hold = m.hold; renderHold(); break;
    case 'next': coming = m.list; renderComing(); break;
    case 's': onSnap(m); break;
    case 'end': onEnd(m); break;
    case 'endless': lastEnd = null; $('end').classList.add('hidden'); startMusic(); toast(`Endless: every ${word('wave')} is bigger and tougher`, true); break;
    case 'err': toast(m.msg); SFX.play('err'); break;
  }
}

// ---------------- content and theme ----------------
function setContent(content) {
  C = content;
  if (!C.themes[themeId]) themeId = C.theme;
  applyTheme();
}
function applyTheme() {
  T = C.themes[themeId];
  const p = T.palette, r = document.documentElement.style;
  for (const k of ['bg', 'text', 'accent', 'bad', 'good', 'credits']) r.setProperty('--' + k, p[k]);
  document.title = T.title ? T.title.charAt(0) + T.title.slice(1).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : 'Defense Matrix';
  $('mTitle').textContent = T.title || 'DEFENSE MATRIX'; $('mTag').textContent = T.tagline || '';
  $('lblCredits').textContent = word('credits'); $('lblCores').textContent = word('cores'); $('lblWave').textContent = word('wave');
  ART.use(C, T, themeId); MUSIC.use(T.music || null, themeId);
  layerKey = ''; buildBar(); if (mode === 'menu') renderMenu();
}
const word = (w) => (T && T.words && T.words[w]) || w;
const { tName, tColor, eName, eColor, hexA, mix } = ART;

// ---------------- menu ----------------
function showMenu() {
  mode = 'menu'; testRun = null; G = null; snap = null; lastEnd = null; startMusic();
  $('menu').classList.remove('hidden'); $('end').classList.add('hidden');
  for (const id of ['hud', 'bar', 'panel', 'pausebox', 'hold', 'mycards']) $(id).classList.add('hidden');
  if (TEST) history.replaceState(null, '', '/');
  renderMenu();
}
function renderMenu() {
  if (!C || !prof) return;
  $('mName').value = prof.name;
  $('mTheme').innerHTML = Object.values(C.themes).map((t) => `<option value="${t.id}" ${t.id === themeId ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  const sv = prof.save, svMap = sv && C.maps.find((m) => m.id === sv.map);
  $('mResume').classList.toggle('hidden', !svMap);
  if (svMap) $('bResume').textContent = `Resume ${svMap.name}: ${word('wave')} ${sv.wave}`;
  const R = research;
  $('mResearch').innerHTML = R ? `<a class="rbtn" href="/research">Research</a> <span>${R.earned - R.spent} point${R.earned - R.spent === 1 ? '' : 's'} to spend · ${R.earned} earned`
    + ` · win medals and map challenges to earn more</span>` : '';
  const cards = $('mMaps'); cards.innerHTML = '';
  for (const m of C.maps) {
    const b = prof.best[m.id], d = document.createElement('div'); d.className = 'card';
    d.innerHTML = `<b>${esc(m.name)}</b><div class="d">${esc(m.desc || '')}</div><div class="d">${m.waves} ${word('wave')}s · ${m.cores} ${word('cores')}</div>`
      + (m.twist ? `<div class="twist"><b>${esc(m.twist.name)}:</b> ${esc(cardText(m.twist))}</div>` : '')
      + `<div class="best">${b ? `${b.medal ? `<span class="medal ${b.medal}"></span>` : ''}Best ${b.score.toLocaleString()}` : '&nbsp;'}</div>`
      + (m.challenges || []).map((c) => { const ok = ((prof.ch || {})[m.id] || []).includes(c.id); return `<div class="ch ${ok ? 'done' : ''}">${ok ? '✔' : '○'} ${esc(chName(c))}</div>`; }).join('');
    d.prepend(miniMap(m));
    let armed = 0;
    d.onclick = () => {
      SFX.unlock();
      if (prof.save && Date.now() - armed > 3000) { armed = Date.now(); toast('Click again to start: this replaces your saved game', true); return; }
      autoFull(); send({ t: 'start', map: m.id });
    };
    cards.appendChild(d);
  }
  const bm = $('mBoardMap'), cur = bm.value || (C.maps[0] && C.maps[0].id);
  bm.innerHTML = C.maps.map((m) => `<option value="${m.id}" ${m.id === cur ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  send({ t: 'board', map: bm.value });
}
function renderBoard() { const id = $('mBoardMap').value; $('mBoard').innerHTML = boardHTML(board[id]); }
// one-way maps: the thieves' way out, from the vault to the nearest exit
function outRoutes(b) {
  if (!G.oneWay) return [];
  const fe = SH.field(G, b, G.exits), at = (v) => fe[v.y * G.w + v.x];
  return [SH.route(G, b, fe, G.vault.reduce((a, v) => (at(v) < at(a) ? v : a)))];
}
const waveOf = (r) => r.waves > r.of ? `${r.waves} (+${r.waves - r.of})` : `${r.waves}/${r.of}`; // past the last wave = endless
function boardHTML(list, hi) {
  if (!list || !list.length) return '<div class="d" style="opacity:.6">No scores yet.</div>';
  return '<table>' + list.map((e, i) => `<tr class="${hi === i + 1 ? 'me' : ''}"><td>${i + 1}</td><td>${e.medal ? `<span class="medal ${e.medal}"></span>` : ''}${esc(e.name)}</td>`
    + `<td class="r">${e.score.toLocaleString()}</td><td class="r" title="Research spent">${e.r ? 'R' + e.r : ''}</td><td class="r">${e.cores}/${e.total} ${word('cores')}</td><td class="r">${waveOf(e)}</td>`
    + `<td class="r">${new Date(e.date).toLocaleDateString()}</td></tr>`).join('') + '</table>';
}
function miniMap(m) {
  const g = SH.parseMap(m), c = document.createElement('canvas'), s = 6; c.width = g.w * s; c.height = g.h * s;
  const x = c.getContext('2d'), p = ART.mapColors(m), col = { '.': p.floor, '-': p.path, '#': p.wall, o: p.pad, S: p.spawn, C: p.vault, X: p.credits };
  g.code.forEach((ch, i) => { x.fillStyle = col[ch] || p.wall; if (ch === 'S' || ch === 'C' || ch === 'X' || !ART.lookTile(x, m, ch, (i % g.w) * s, Math.floor(i / g.w) * s, s, i % g.w, Math.floor(i / g.w))) x.fillRect((i % g.w) * s, Math.floor(i / g.w) * s, s, s); });
  return c;
}
$('mName').onchange = () => { localStorage.dmName = $('mName').value; send({ t: 'name', name: $('mName').value }); };
$('mTheme').onchange = () => { themeId = $('mTheme').value; localStorage.dmTheme = themeId; send({ t: 'theme', theme: themeId }); applyTheme(); };
$('mBoardMap').onchange = () => send({ t: 'board', map: $('mBoardMap').value });
$('bResume').onclick = () => { SFX.unlock(); autoFull(); send({ t: 'resume' }); };
$('eKeep').onclick = () => { SFX.unlock(); autoFull(); send({ t: 'keep' }); };
$('eMenu').onclick = () => { send({ t: 'quit' }); showMenu(); };
$('eRetry').onclick = () => { autoFull(); send(testRun ? { t: 'start', test: testRun } : { t: 'start', map: mapId }); };

// ---------------- game setup ----------------
function startGame(m) {
  setContent(m.content); mode = 'game'; mapId = m.map; testRun = m.test || null; coresTotal = m.cores; tech = new Set(m.tech || []);
  mapDef = C.maps.find((x) => x.id === mapId); G = SH.parseMap(mapDef); blocked = new Uint8Array(G.w * G.h);
  towers = []; tById.clear(); snap = null; prevPos.clear(); curPos.clear(); heading.clear(); FX = ART.makeFx(); flashes = []; sel = null; selT = null; lastEnd = null;
  $('menu').classList.add('hidden'); $('end').classList.add('hidden');
  for (const id of ['hud', 'bar']) $(id).classList.remove('hidden');
  hold = null; cards = []; mods = SH.cardMods(C.cards, [], mapDef.twist); streak.n = 0; $('streak').classList.remove('show'); $('hold').classList.add('hidden'); renderCards();
  gunAng.clear(); layerKey = ''; resize(); buildBar(); setTowers([]); showPanel();
  startMusic();
  if (m.rewound) toast('Practice run: change something, then press Start. Not scored.', true);
  if (m.test) toast('Test game: ' + m.test + ' (not saved or scored)', true);
}
function setTowers(list) {
  towers = list.map(([id, k, x, y, lvl, aim, fork, spent, rank, kills]) => ({ id, k, x, y, lvl, aim, fork, spent, rank, kills }));
  tById = new Map(towers.map((t) => [t.id, t]));
  blocked = new Uint8Array(G.w * G.h); for (const t of towers) blocked[t.y * G.w + t.x] = 1;
  const fv = SH.field(G, blocked, G.vault); routes = G.spawns.map((s) => SH.route(G, blocked, fv, s)).concat(outRoutes(blocked));
  ghostRoutes = null; ghostFor = '';
  if (selT && !tById.has(selT)) selT = null;
  showPanel();
}

// ---------------- snapshots ----------------
// a boom carries only its radius; the radius grows per level, so the nearest shell-tower level gives the weight of the sound
function shellLevel(r) {
  let best = 0, bd = 1e9;
  for (const d of Object.values(C.towers)) if (d.kind === 'shell') for (let l = 0; l < (d.levels || [0]).length; l++) {
    const e = Math.abs(SH.towerStats(d, l).splash - r); if (e < bd) { bd = e; best = l; } }
  return best;
}
// the soundtrack follows the fight: calm while building, then wave, danger (a core is being carried off,
// or the vault is low) and boss. Changes land on the next bar.
function musicMood() {
  if (!snap || snap.st !== 'wave') return 'calm';
  let boss = false, carry = false;
  for (const e of snap.en) { if (C.enemies[e[1]].boss) boss = true; if (e[6]) carry = true; }
  return boss ? 'boss' : carry || snap.v < coresTotal * 0.35 ? 'danger' : 'wave';
}
let audioOk = false; // browsers allow sound only after the first click or key
function startMusic() { if (audioOk && MUSIC.on && !lastEnd) { MUSIC.setMood(musicMood()); MUSIC.start(); } }
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (audioOk) return; audioOk = true; SFX.unlock(); startMusic(); });
function onSnap(m) {
  prevPos = curPos; curPos = new Map();
  for (const e of m.en) {
    curPos.set(e[0], { x: e[2] / 100, y: e[3] / 100 });
    if (snap && !prevPos.has(e[0])) { const d = C.enemies[e[1]]; if (d.boss) SFX.play('roar', { gap: 1 }); else SFX.play('spawn', { size: d.size, pan: panAt(e[2] / 100), gap: 0.25 }); }
  }
  snap = m; snapAt = performance.now();
  if (!lastEnd) MUSIC.setMood(musicMood());
  for (const f of m.fx) addFx(f);
  updateHud();
}
function enemyPos(id) {
  const c = curPos.get(id), p = prevPos.get(id); if (!p) return c;
  const a = Math.min(1, (performance.now() - snapAt) / SNAP_MS);
  if (c.x !== p.x || c.y !== p.y) { // smoothed heading, for skins that turn their enemies
    const want = Math.atan2(c.y - p.y, c.x - p.x), h = heading.get(id);
    heading.set(id, h == null ? want : h + Math.atan2(Math.sin(want - h), Math.cos(want - h)) * 0.25);
  }
  return { x: p.x + (c.x - p.x) * a, y: p.y + (c.y - p.y) * a, ang: heading.get(id) || 0 };
}
const heading = new Map();
function tc(id) { const t = tById.get(id); return t ? { x: t.x + 0.5, y: t.y + 0.5, k: t.k } : null; }

const panAt = (x) => G ? Math.max(-0.8, Math.min(0.8, (x / G.w) * 1.6 - 0.8)) : 0;
function addFx(f) {
  const now = performance.now(), sp = snap ? snap.sp : 1;
  const t = typeof f[1] === 'number' && ['shot', 'flak', 'rail', 'pulse', 'shell', 'flame', 'scatter', 'heat', 'rank'].includes(f[0]) ? tById.get(f[1]) : null;
  const fire = (p) => { if (!t) return; const x = t.x + 0.5, y = t.y + 0.5; p.pan = panAt(x); ART.fire(FX, t.k, t.lvl, x, y, p); };
  switch (f[0]) {
    case 'flame': fire({ ang: f[2] / 100, r: f[3] / 100, cone: f[4] / 100 }); break;
    case 'zone': FX.push({ k: 'zone', x: f[1], y: f[2], r: f[3], d: f[4] * 1000 / sp }); break;
    case 'exec': FX.push({ k: 'flash', x: f[1], y: f[2], r: 0.5, c: '#ffffff', d: 160 }); FX.burst(f[1], f[2], T.palette.bad, 12, 1.2); SFX.play('exec', { pan: panAt(f[1]) }); break;
    case 'heat': if (t) { FX.burst(t.x + 0.5, t.y + 0.5, '#cfd6dc', 10, 0.5); SFX.play('hiss', { pan: panAt(t.x), gap: 0.3 }); } break;
    case 'rank': if (t) { flashes.push({ x: t.x + 0.5, y: t.y, text: 'Rank up ' + '★'.repeat(t.rank + 1), c: T.palette.credits, t0: now }); SFX.play('rank'); } break;
    case 'shot': fire({ tx: f[2], ty: f[3] }); break;
    case 'flak': fire({ tx: f[2], ty: f[3], r: f[4] }); break;
    case 'rail': fire({ tx: f[2], ty: f[3], w: f[4] }); break;
    case 'pulse': fire({ r: f[2] }); break;
    case 'shell': fire({ tx: f[2], ty: f[3], flight: f[4] / sp }); break;
    case 'chain': { // the first point is the tower centre
      const p = f[1].map((v) => v / 100), tw = towers.find((q) => q.x + 0.5 === p[0] && q.y + 0.5 === p[1]);
      if (tw) ART.fire(FX, tw.k, tw.lvl, p[0], p[1], { pts: p, tx: p[2], ty: p[3], pan: panAt(p[0]) });
      break;
    }
    case 'scatter': fire({ flight: f[2] / sp, pts: f[3] }); break;
    case 'pop': ART.pop(FX, f[1], f[2], f[3], panAt(f[1])); break;
    case 'boom': ART.boom(FX, f[1], f[2], f[3], panAt(f[1]), shellLevel(f[3])); break;
    case 'die': ART.die(FX, f[3], f[1], f[2], panAt(f[1])); addKill(now, sp); break;
    case 'rescue': // [x, y, cores, it had the last ones]
      moment(f[4] ? 'LAST ' + word('core').toUpperCase() + ' SAVED' : 'CLOSE CALL', f[4] ? 'That was everything you had left' : `${cap(word('core'))} saved right at the way out`, T.palette.good);
      FX.push({ k: 'ring', x: f[1], y: f[2], r: 2.2, c: T.palette.good, d: 700 }); FX.burst(f[1], f[2], T.palette.core, 26, 1.6); SFX.play('rescue', { pan: panAt(f[1]), gap: 0.5 }); break;
    case 'bossdown':
      moment(`${eName(f[3])} DOWN`.toUpperCase(), '', T.palette.credits); FX.shake = 16;
      for (const [q, d] of [[2, 500], [4, 800], [6.5, 1200]]) FX.push({ k: 'ring', x: f[1], y: f[2], r: q, c: T.palette.credits, d });
      FX.push({ k: 'flash', x: f[1], y: f[2], r: 1.8, c: '#ffffff', d: 260 }); FX.burst(f[1], f[2], eColor(f[3]), 60, 2.4); FX.burst(f[1], f[2], T.palette.credits, 40, 1.4); SFX.play('bossdown'); break;
    case 'card': SFX.play('card'); break;
    case 'steal': flashes.push({ x: f[1], y: f[2], text: '-' + word('core'), c: T.palette.bad, t0: now }); SFX.play('steal', { pan: panAt(f[1]) }); break;
    case 'escape': flashes.push({ x: f[1], y: f[2], text: `${word('core')} lost!`, c: T.palette.bad, t0: now }); SFX.play('escape', { pan: panAt(f[1]) }); FX.shake = 8; break;
    case 'ret': SFX.play('ret', 0.2); break;
    case 'build': FX.push({ k: 'ring', x: f[1] + 0.5, y: f[2] + 0.5, r: 0.8, c: T.palette.good, d: 300 }); SFX.play('build', { pan: panAt(f[1]) }); break;
    case 'up': FX.push({ k: 'ring', x: f[1] + 0.5, y: f[2] + 0.5, r: 1, c: T.palette.credits, d: 400 }); SFX.play('up', { pan: panAt(f[1]) }); break;
    case 'sell': FX.burst(f[1] + 0.5, f[2] + 0.5, T.palette.credits, 8); SFX.play('sell', { pan: panAt(f[1]) }); break;
    case 'wave': toast(`${cap(word('wave'))} ${f[1]}${f[2] ? ' of ' + f[2] : ''}${f[3] ? ` · +${f[3]} interest` : ''}`, true); SFX.play('wave'); break;
    case 'bonus': toast(`Early call: +${f[1]} ${word('credits')}`, true); SFX.play('bonus'); break;
  }
}

// ---------------- kill streaks and big moments ----------------
const streak = { n: 0, at: 0, tier: 0, timer: 0 }, STREAKS = [10, 20, 35, 50, 75, 100, 150, 200, 300];
function addKill(now, sp) { // kills no more than 1.6 game seconds apart
  if (now - streak.at > 1600 / sp) { streak.n = 0; streak.tier = 0; }
  streak.n++; streak.at = now; if (streak.n < 5) return;
  const el = $('streak'); el.innerHTML = `×${streak.n}<small>KILL STREAK</small>`; el.classList.add('show'); clearTimeout(streak.timer); streak.timer = setTimeout(() => el.classList.remove('show'), 1600);
  if (streak.n >= STREAKS[streak.tier]) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); SFX.play('streak', { lvl: streak.tier }); streak.tier++; }
}
function moment(text, sub, col) {
  const el = $('moment'); el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); el.style.color = col; el.style.textShadow = `0 0 30px ${col}`;
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); clearTimeout(moment.t); moment.t = setTimeout(() => el.classList.remove('go'), 1900);
}

// ---------------- coming waves, cards and questions ----------------
function enemyPic(k, px) {
  const c = document.createElement('canvas'), q = devicePixelRatio || 1; c.width = c.height = Math.round(px * q); const x = c.getContext('2d'), size = C.enemies[k].size || 0.3;
  ART.drawEnemy(x, k, c.width / 2, c.height / 2, c.width * (px > 60 ? 0.38 : 0.33) / size, { now: 0, id: 1, ang: 0, slowed: 0, sh: -1, carry: 0, hp: 100, st: 0 }); return c;
}
function renderComing() {
  const el = $('hWaves'); el.innerHTML = ''; if (!C || !T) return;
  coming.slice(0, 3).forEach((w, i) => {
    const d = document.createElement('div'); d.className = 'cw' + (w.boss ? ' boss' : '');
    d.innerHTML = `<b>${i ? cap(word('wave')) + ' ' + w.wave : 'NEXT'}</b>`;
    for (const [k, n] of w.g) { d.append(enemyPic(k, 24)); d.insertAdjacentHTML('beforeend', `<span>${n}</span>`); }
    d.title = `${cap(word('wave'))} ${w.wave}: ` + w.g.map(([k, n]) => `${n} ${eName(k)}${C.enemies[k].fly ? ' (air)' : C.enemies[k].boss ? ' (BOSS)' : ''}`).join(', ') + (w.hp > 1 ? `. Health ×${w.hp.toFixed(2)}` : '');
    el.append(d);
  });
}
const cardText = (c) => c.text.replace(/\{(\w+)\}/g, (_, k) => (C.towers[k] ? tName(k) : word(k))).replace(/^./, (a) => a.toUpperCase());
function setCards(list) { if (list.join() === cards.join()) return; cards = list; mods = SH.cardMods(C.cards, cards, mapDef.twist); buildBar(); renderCards(); }
function renderCards() {
  const tw = mode === 'game' && mapDef && mapDef.twist;
  $('mycards').classList.toggle('hidden', (!cards.length && !tw) || mode !== 'game');
  $('mycards').innerHTML = (tw ? `<span class="twist" title="${esc(cardText(tw))}">${esc(tw.name)}</span>` : '') + cards.map((id) => { const c = C.cards[id]; return `<span class="${c.tier}" title="${esc(cardText(c))}">${esc(c.name)}</span>`; }).join('');
}
function bossTips(d) { // what helps against it, from its own numbers
  const t = [];
  if ((d.armor || 0) >= 5) t.push(`Armour ${d.armor}: use ${tName('mortar')}, ${tName('flame')} or ${tName('lance')}. Small fast shots barely scratch it.`);
  if (d.shield) t.push(`Shielded: ${tName('arc')} strips shields fast.`);
  if (d.fly) t.push(`It flies: cover its route with a ${tName('radar')}.`);
  if (d.speed <= 0.8) t.push('It is slow, so a longer maze gives every tower more shots.');
  return t;
}
function renderHold() {
  const el = $('hold'); el.classList.toggle('hidden', !hold); if (!hold) return;
  el.classList.toggle('boss', hold.kind === 'boss'); const body = $('holdBody'); body.innerHTML = '';
  if (hold.kind === 'cards') {
    $('holdTitle').textContent = 'PICK AN UPGRADE'; $('holdText').textContent = 'It lasts for the rest of this game.';
    const row = document.createElement('div'); row.className = 'picks';
    hold.opts.forEach((id, i) => {
      const c = C.cards[id], b = document.createElement('button'); b.className = 'pick ' + c.tier; b.dataset.id = id;
      if (c.for) { const cv2 = document.createElement('canvas'), q = devicePixelRatio || 1; cv2.width = cv2.height = 72 * q; const x = cv2.getContext('2d'); x.translate(cv2.width / 2, cv2.height / 2); ART.drawTower(x, c.for[0], 1, 62 * q, -Math.PI / 4); b.append(cv2); }
      else b.insertAdjacentHTML('beforeend', `<div class="ic">${esc(c.icon || '✦')}</div>`);
      b.insertAdjacentHTML('beforeend', `<span class="t">${c.tier}</span><b>${esc(c.name)}</b><span>${esc(cardText(c))}</span><span class="k">Press ${i + 1}</span>`);
      b.onclick = () => answer(id); row.append(b);
    });
    body.append(row); SFX.play('cards');
  } else {
    const d = C.enemies[hold.e], n = hold.in; $('holdTitle').textContent = `${hold.n > 1 ? hold.n + '× ' : ''}${eName(hold.e)} INCOMING`.toUpperCase();
    $('holdText').textContent = n ? `Boss in ${cap(word('wave'))} ${hold.wave}: ${n === 1 ? 'the one after this' : n + ' ' + word('wave') + 's after this one'}.` : `Boss in this ${word('wave')}.`;
    const row = document.createElement('div'); row.className = 'bossrow'; row.append(enemyPic(hold.e, 170));
    row.insertAdjacentHTML('beforeend', `<ul><li>Health <b>${hold.hp.toLocaleString()}</b></li><li>Steals <b>${hold.carry}</b> ${word(hold.carry > 1 ? 'cores' : 'core')} at once</li>${bossTips(d).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`);
    const b = document.createElement('button'); b.className = 'big'; b.textContent = 'Continue'; b.onclick = () => answer(''); body.append(row, b); b.focus(); SFX.play('warn');
  }
}
function answer(id) { if (!hold) return; hold = null; $('hold').classList.add('hidden'); send({ t: 'answer', id }); }

// Why the game was lost, from the cores that got away: [wave, enemy, gate, cores]
function gateName(s) { const p = G.spawns[s] || G.spawns[0]; return p.x === 0 ? 'west' : p.x === G.w - 1 ? 'east' : p.y === 0 ? 'north' : 'south'; }
function whyLost(r) {
  const L = r.leaks || [], tot = L.reduce((a, l) => a + l[3], 0); if (!tot) return '';
  const top = (f) => { const c = {}; for (const l of L) { const k = f(l); c[k] = (c[k] || 0) + l[3]; } return Object.entries(c).sort((a, b) => b[1] - a[1]); };
  const by = top((l) => l[1]), waves = top((l) => l[0]), gates = top((l) => gateName(l[2])), [k, n] = by[0], d = C.enemies[k], cw = (v) => `${v} ${word(v === 1 ? 'core' : 'cores')}`;
  let h = `<b>${esc(eName(k))}</b> took ${n} of the ${cw(tot)} you lost${d.fly ? ', by air' : ''}. The worst was ${word('wave')} ${waves[0][0]}, with ${cw(waves[0][1])} gone.`;
  if (gates.length > 1 && gates[0][1] >= tot * 0.6) h += ` Most came from the ${gates[0][0]} side.`;
  const has = (q) => towers.some((t) => t.k === q);
  const tip = d.fly ? (has('radar') ? `Widen the ${tName('radar')}'s circle, or add ${tName('flak')} along the flight path.` : `Build a ${tName('radar')} by the flight path, so every tower but ${tName('mortar')} can hit flyers.`)
    : (d.armor || 0) >= 5 ? `It is armoured: ${tName('mortar')} and ${tName('flame')} cut through best.` : d.shield ? `It is shielded: ${tName('arc')} strips shields fast.`
    : d.speed >= 2 ? `It is quick: ${tName('stasis')} slows it down, and ${tName('arc')} hits groups.` : 'Lengthen the maze, or upgrade the towers its route passes.';
  return `<div class="why">${h}<i>Try: ${esc(tip)}</i></div>`;
}
function renderWhy(r) {
  const el = $('eWhy'); el.innerHTML = r.won ? '' : whyLost(r); if (r.won || !(r.retry || []).length) return;
  el.insertAdjacentHTML('beforeend', `<div class="back">${r.retry.map((q) => `<button data-w="${q.wave}">Retry from ${word('wave')} ${q.wave + 1}<small>${q.cores} ${word('cores')}, ${q.credits.toLocaleString()} ${word('credits')}</small></button>`).join('')}</div><div class="note">Practice: a retried game isn't scored and earns no medal.</div>`);
  for (const b of el.querySelectorAll('button')) b.onclick = () => { SFX.unlock(); send({ t: 'rewind', wave: +b.dataset.w }); };
}

function onEnd(m) {
  hold = null; $('hold').classList.add('hidden');
  lastEnd = m; MUSIC.stop(2.5); prof = m.prof; const r = m.r;
  $('end').classList.remove('hidden'); $('panel').classList.add('hidden'); sel = null; selT = null;
  $('eTitle').textContent = word('vault').toUpperCase() + (r.won ? ' HELD' : ' EMPTIED');
  $('eKeep').classList.toggle('hidden', !r.won);
  $('eTitle').style.color = r.won ? 'var(--good)' : 'var(--bad)';
  $('eBody').innerHTML = `<div class="big">${r.score.toLocaleString()}</div>`
    + (r.medal ? `<div><span class="medal ${r.medal}"></span>${cap(r.medal)} medal</div>` : '')
    + `<div>${r.cores}/${r.total} ${word('cores')} saved · ${word('wave')} ${waveOf(r)} · ${r.kills} kills · ${fmtTime(r.time)}</div>`
    + (r.test ? '<div style="opacity:.7">Test game: not scored</div>' : r.rewound ? '<div style="opacity:.7">Practice run: not scored</div>' : m.rank ? `<div>Leaderboard rank <b>#${m.rank}</b></div>` : '<div style="opacity:.7">Not in the top 20 this time</div>');
  renderWhy(r);
  if (m.research) research = m.research;
  const chs = (mapDef.challenges || []).map((c) => `<div class="ch ${r.ch && r.ch.includes(c.id) ? 'done' : ''}">${r.ch && r.ch.includes(c.id) ? '✔' : '○'} ${esc(chName(c))}</div>`).join('');
  if (!r.test && !r.rewound && chs) $('eBody').insertAdjacentHTML('beforeend', `<div class="chs">${chs}</div>`
    + (research ? `<div><a href="/research">Research</a>: ${research.earned - research.spent} to spend of ${research.earned} earned</div>` : ''));
  $('eBoard').innerHTML = r.test ? '' : boardHTML(m.board, m.rank);
  SFX.play(r.won ? 'win' : 'lose');
}

// ---------------- HUD, build bar, tower panel ----------------
function updateHud() {
  if (!snap) return;
  $('hCredits').textContent = snap.cr.toLocaleString();
  $('hIntBox').classList.toggle('hidden', !snap.int); $('hInt').textContent = '+' + (snap.int || 0);
  $('hCores').textContent = `${snap.v}/${coresTotal}`;
  $('hWave').textContent = `${snap.wave}/${snap.of || '∞'}`;
  $('hNextBox').classList.toggle('hidden', snap.next < 0);
  $('hNext').textContent = snap.next + 's';
  const bn = $('bNext');
  bn.textContent = snap.st === 'prep' ? `Start ${word('wave')} ${snap.wave + 1}` : 'Next now';
  bn.disabled = snap.st === 'won' || snap.st === 'lost' || (snap.st === 'wave' && snap.of && snap.wave >= snap.of);
  $('bSpeed').textContent = snap.sp + 'x';
  $('bPause').classList.toggle('on', !!snap.pa); $('pausebox').classList.toggle('hidden', !snap.pa);
  $('bSound').classList.toggle('on', SFX.on); $('bMusic').classList.toggle('on', MUSIC.on);
  for (const b of document.querySelectorAll('.tb')) b.disabled = snap.cr < buildCost(b.dataset.k);
  if (selT) showPanel(true);
}
function buildBar() {
  if (!C || !T) return;
  const bar = $('bar'); bar.innerHTML = '';
  Object.keys(C.towers).forEach((k, i) => {
    const d = C.towers[k], b = document.createElement('button'); b.className = 'tb'; b.dataset.k = k;
    const ic = document.createElement('canvas'); ic.width = ic.height = 34;
    const x = ic.getContext('2d'); x.translate(17, 17); ART.drawTower(x, k, 0, 30, -Math.PI / 4);
    b.append(ic); b.insertAdjacentHTML('beforeend', `<span class="n">${esc(tName(k))}</span><span class="c">${buildCost(k)}</span><span class="k">${i < 9 ? i + 1 : i === 9 ? 0 : ''}</span>`);
    b.title = towerTip(k);
    b.onclick = () => pick(k);
    bar.appendChild(b);
  });
  const c = document.createElement('button'); c.id = 'bCancel'; c.textContent = 'Cancel'; c.onclick = cancel; bar.prepend(c); syncCancel(); // CSS shows it on touch devices only
}
function syncCancel() { const c = $('bCancel'); if (c) c.disabled = !sel && !selT; }
const buildCost = (k) => SH.towerCost(C.towers[k], k, 0, tech, mods);
const typeName = (d) => (SH.TYPES[d.type || 'kinetic'] || SH.TYPES.kinetic).name;
const TYPE_TIP = { kinetic: 'normal vs armour and shields', energy: 'strong vs shields, weak vs armour', explosive: 'good vs armour, weak vs shields', fire: 'ignores armour, weak vs shields' };
function towerTip(k) {
  const d = C.towers[k], s = statsOf(k, 0);
  if (d.kind === 'boost') return `${tName(k)} (${buildCost(k)})\nSupport: towers within ${s.range.toFixed(1)} tiles deal +${Math.round(s.boost * 100)}% damage. Doesn't fire.`;
  if (d.kind === 'radar') return `${tName(k)} (${buildCost(k)})\nRadar: flyers within ${s.range.toFixed(1)} tiles can be hit by every tower except ${tName('mortar')}. Upgrades widen the circle. Doesn't fire.`;
  return `${tName(k)} (${buildCost(k)})\n${typeName(d)} (${TYPE_TIP[d.type] || ''}): ${Math.round(s.dmg)} dmg, range ${s.range.toFixed(1)}, ${s.rate.toFixed(2)}/s`
    + `${d.splash ? ', splash ' + d.splash : ''}${d.slow ? ', slows ' + Math.round(d.slow * 100) + '%' : ''}${d.chain ? ', chains ' + d.chain : ''}${d.bombs ? `, throws ${s.bombs} bombs all round itself` : ''}${d.burn ? ', burns ' + d.burn + '/s' : ''}`
    + `\nHits: ${[d.ground && 'ground', d.air ? 'air' : d.airExposed && 'air inside a radar circle or carrying a ' + word('core')].filter(Boolean).join(' + ')}`;
}
const chName = (c) => c.name.replace(/\{(\w+)\}/g, (_, k) => tName(k));
function pick(k) {
  sel = sel === k ? null : k; selT = null; armed = null; showPanel();
  for (const b of document.querySelectorAll('.tb')) b.classList.toggle('sel', b.dataset.k === sel);
}
function showPanel(refresh) {
  syncCancel();
  const t = selT && tById.get(selT), p = $('panel');
  if (!t || mode !== 'game') { p.classList.add('hidden'); return; }
  p.classList.remove('hidden');
  const d = C.towers[t.k], L = d.levels.length, top = SH.maxLevel(d), mast = tech.has(t.k + '.4');
  const s = statsOf(t.k, t.lvl, t.fork, mast), atFork = t.lvl === L - 1 && d.fork, nx = t.lvl < L - 1 ? t.lvl + 1 : -1;
  const ns = nx > 0 ? statsOf(t.k, nx) : null;
  const f = t.fork && d.fork && d.fork[t.fork];
  $('pName').textContent = tName(t.k) + (f ? ': ' + f.name : '');
  $('pLvl').textContent = `level ${t.lvl + 1}/${top + 1}` + (t.rank ? ' ' + '★'.repeat(t.rank) : '');
  const row = (label, a, b, fm = (v) => (+v).toFixed(1)) => `<div><span>${label}</span><span>${fm(a)}${b != null && Math.abs(b - a) > 1e-6 ? ` <span class="up">→ ${fm(b)}</span>` : ''}</span></div>`;
  let html = `<div><span>Type</span><span>${typeName(d)}</span></div>`;
  if (d.kind === 'boost') {
    html += row('Damage boost', s.boost * 100, ns && ns.boost * 100, (v) => '+' + Math.round(v) + '%')
      + (s.fx.rateBoost ? row('Rate boost', s.fx.rateBoost * 100, null, (v) => '+' + Math.round(v) + '%') : '')
      + (s.fx.rangeBoost ? row('Range boost', s.fx.rangeBoost * 100, null, (v) => '+' + Math.round(v) + '%') : '');
  } else if (d.kind === 'radar') {
    html += row('Radar circle', s.range, ns && ns.range) + (s.fx.lock ? row('Flyers take', s.fx.lock * 100, null, (v) => '+' + Math.round(v) + '%') : '');
  } else {
    html += row('Damage', s.dmg, ns && ns.dmg, (v) => Math.round(v)) + row('Range', s.range, ns && ns.range) + row('Rate/s', s.rate, ns && ns.rate, (v) => v.toFixed(2))
      + (s.splash ? row('Splash', s.splash, ns && ns.splash) : '') + (s.slow ? row('Slow', s.slow * 100, ns && ns.slow * 100, (v) => Math.round(v) + '%') : '')
      + (s.chain ? row('Chains', s.chain, ns && ns.chain, (v) => v) : '') + (s.bombs ? row('Bombs', s.bombs, ns && ns.bombs, (v) => v) : '') + (s.burn ? row('Burn/s', s.burn, ns && ns.burn, (v) => Math.round(v)) : '')
      + (s.turn ? row('Turn speed', s.turn, ns && ns.turn, (v) => Math.round(v) + '°/s') : '')
      + (d.kind === 'shell' ? row('Aims', s.lead, ns && ns.lead, (v) => v ? 'ahead of target' : 'at target') : '');
  }
  if (tech.has('vet')) html += `<div><span>Kills</span><span>${t.kills}</span></div>`;
  if (f) html += `<div class="fdesc">${f.up.map(esc).join('<br>')}${f.down ? `<br><i>${esc(f.down)}</i>` : ''}${mast ? `<br><b>Mastery:</b> ${esc(f.mtext)}` : ''}</div>`;
  $('pStats').innerHTML = html;
  const cr = snap ? snap.cr : 0;
  // Level 4: two fork buttons in place of Upgrade
  const fk = $('pFork');
  if (atFork) {
    const open = tech.has(t.k + '.3'), cost = SH.towerCost(d, t.k, L, tech, mods), key = t.id + ':' + open + ':' + (cr >= cost);
    if (!refresh || fk.dataset.t !== key) {
      fk.dataset.t = key;
      fk.innerHTML = `<div class="fhead">Level 4: pick one (${cost})</div>` + ['a', 'b'].map((w) => { const o = d.fork[w];
        return `<button data-f="${w}" class="fork ${w}" ${!open || cr < cost ? 'disabled' : ''}><b>${w.toUpperCase()} · ${esc(o.name)}</b><span>${o.up.map(esc).join(' · ')}</span>${o.down ? `<i>${esc(o.down)}</i>` : ''}</button>`; }).join('')
        + (open ? '' : '<div class="flock">Locked: unlock Level 4 in <a href="/research" target="_blank">Research</a></div>');
      for (const b of fk.querySelectorAll('button')) b.onclick = () => send({ t: 'up', id: t.id, fork: b.dataset.f });
    }
    fk.classList.remove('hidden');
  } else { fk.classList.add('hidden'); fk.dataset.t = ''; }
  const upCost = nx > 0 ? SH.towerCost(d, t.k, nx, tech, mods) : 0;
  $('pUp').classList.toggle('hidden', !!atFork);
  $('pUp').textContent = nx > 0 ? `Upgrade (${upCost})` : 'Max level'; $('pUp').disabled = !(nx > 0) || cr < upCost;
  const refund = snap && snap.st === 'prep' && snap.wave === 0 ? t.spent : Math.floor(t.spent * Math.max(mods.rule.refund || 0, tech.has('salvage') ? 0.85 : SH.SELL));
  $('pSell').textContent = `Sell (+${refund})`;
  const aimKey = String(t.id) + t.aim;
  if (!refresh || $('pAims').dataset.t !== aimKey) {
    $('pAims').dataset.t = aimKey;
    $('pAims').innerHTML = ['pulse', 'boost', 'radar', 'scatter'].includes(d.kind) ? '' : AIMS.map(([m, l, tip]) => `<button data-m="${m}" class="${t.aim === m ? 'on' : ''}" title="Target: ${tip}">${l}</button>`).join('');
    for (const b of $('pAims').children) b.onclick = () => send({ t: 'aim', id: t.id, m: b.dataset.m });
  }
}
$('pUp').onclick = () => selT && send({ t: 'up', id: selT });
$('pSell').onclick = () => { if (selT) { send({ t: 'sell', id: selT }); selT = null; showPanel(); } };
$('bNext').onclick = () => { SFX.unlock(); send({ t: 'next' }); };
$('bSpeed').onclick = () => send({ t: 'speed', v: snap && snap.sp === 1 ? 2 : snap && snap.sp === 2 ? 4 : 1 });
$('bPause').onclick = () => send({ t: 'pause', on: !(snap && snap.pa) });
$('bSound').onclick = () => { SFX.unlock(); SFX.toggle(); updateHud(); };
$('bMusic').onclick = () => { SFX.unlock(); audioOk = true; if (MUSIC.toggle()) startMusic(); updateHud(); };
$('bMenu').onclick = () => { send({ t: 'quit' }); showMenu(); toast(testRun ? 'Left the test game' : 'Saved: resume from the menu', true); };

// ---------------- full screen (phones and tablets) ----------------
// Browsers only allow it in answer to a tap, so starting a game asks for it. Leaving it by hand stops the automatic ask; the buttons still work.
const MOBILE = matchMedia('(pointer: coarse)').matches, ROOT = document.documentElement, fsAsk = ROOT.requestFullscreen || ROOT.webkitRequestFullscreen;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let fsLeft = false, wasFull = false;
function goFull() { try { const p = fsAsk && fsAsk.call(ROOT, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
function autoFull() { if (MOBILE && !fsLeft && !isFull() && !installed()) goFull(); }
function syncFull() {
  const full = isFull(); if (wasFull && !full) fsLeft = true; if (full) fsLeft = false; wasFull = full;
  $('bFull').classList.toggle('hidden', !MOBILE || !fsAsk || installed()); $('bFull').classList.toggle('on', full);
  $('mFull').classList.toggle('hidden', !MOBILE || full || installed());
}
$('mFull').innerHTML = fsAsk ? '<button id="mFullBtn">Play full screen</button>' : '<span>For full screen, open your browser\'s Share menu and choose Add to Home Screen.</span>';
if (fsAsk) $('mFullBtn').onclick = goFull;
$('bFull').onclick = () => { if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else goFull(); };
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, syncFull);
syncFull();

// ---------------- input ----------------
function tileAt(px, py) { return { x: Math.floor((px - view.ox) / view.s), y: Math.floor((py - view.oy) / view.s) }; }
function onMap(t) { return G && t.x >= 0 && t.y >= 0 && t.x < G.w && t.y < G.h; }
addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; }, true);
cv.addEventListener('mousemove', (e) => { hover = tileAt(e.clientX, e.clientY); });
cv.addEventListener('mouseleave', () => { hover = null; armed = null; });
cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!touch) cancel(); }); // a slow tap is not a right-click
// a touchpad pinch arrives as Ctrl + wheel: keep it from zooming the page mid-game, but let an already zoomed page zoom back out
addEventListener('wheel', (e) => { if (mode === 'game' && e.ctrlKey && !(e.deltaY > 0 && window.visualViewport && visualViewport.scale > 1)) e.preventDefault(); }, { passive: false });
addEventListener('gesturestart', (e) => { if (mode === 'game') e.preventDefault(); }); // Safari's own pinch event
cv.addEventListener('mousedown', (e) => {
  if (mode !== 'game' || e.button !== 0) return;
  SFX.unlock();
  const t = tileAt(e.clientX, e.clientY); hover = t; if (!onMap(t)) return;
  const tw = towers.find((w) => w.x === t.x && w.y === t.y);
  if (tw) { sel = null; pick(null); selT = tw.id; showPanel(); return; }
  if (sel && touch) { // no hover on a touchscreen: first tap previews, second tap on the same tile builds
    if (!armed || armed.x !== t.x || armed.y !== t.y) { armed = t; return; }
    armed = null; hover = null;
  }
  if (sel) { send({ t: 'build', k: sel, x: t.x, y: t.y }); if (!e.shiftKey && snap && snap.cr - C.towers[sel].cost < C.towers[sel].cost) pick(null); return; }
  selT = null; showPanel();
});
function cancel() { pick(null); selT = null; showPanel(); }
addEventListener('keydown', (e) => {
  if (mode !== 'game' || e.target.tagName === 'INPUT') return;
  if (hold) { // a question is on screen: 1 to 3 pick a card, Enter or Space carries on
    const i = parseInt(e.key, 10) - 1; if (hold.kind === 'cards') { if (hold.opts[i]) answer(hold.opts[i]); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); answer(''); }
    return;
  }
  const keys = Object.keys(C.towers), n = e.key === '0' ? 10 : parseInt(e.key, 10); // 0 = the tenth tower
  if (n >= 1 && n <= keys.length) pick(keys[n - 1]);
  else if (e.key === 'Escape') cancel();
  else if (e.key === ' ') { e.preventDefault(); $('bPause').click(); }
  else if (e.key === 'f' || e.key === 'F') $('bSpeed').click();
  else if (e.key === 'n' || e.key === 'N' || e.key === 'Enter') $('bNext').click();
  else if ((e.key === 'u' || e.key === 'U') && selT) $('pUp').click();
  else if ((e.key === 's' || e.key === 'S') && selT) $('pSell').click();
  else if (e.key === 'm' || e.key === 'M') $('bSound').click();
  else if (e.key === 'b' || e.key === 'B') $('bMusic').click();
});

// ---------------- drawing ----------------
function resize() {
  W = cv.width = innerWidth; H = cv.height = innerHeight;
  if (!G) return;
  const top = 52, bottom = 102, s = Math.floor(Math.min((W - 16) / G.w, (H - top - bottom) / G.h));
  view = { s: Math.max(8, s), ox: Math.floor((W - G.w * s) / 2), oy: top + Math.floor((H - top - bottom - G.h * s) / 2) };
  layerKey = '';
}
addEventListener('resize', resize);
addEventListener('dm-skin', () => { layerKey = ''; buildBar(); renderComing(); }); // a theme's drawing script finished loading

function drawLayer() { // the static map, cached until the size or theme changes
  const key = [mapId, themeId, view.s, W, H].join('|'); if (key === layerKey) return; layerKey = key;
  layer = document.createElement('canvas'); layer.width = G.w * view.s; layer.height = G.h * view.s;
  const x = layer.getContext('2d'), s = view.s, p = T.palette;
  for (let i = 0; i < G.code.length; i++) {
    const c = G.code[i], tx = (i % G.w) * s, ty = Math.floor(i / G.w) * s;
    if (ART.lookTile(x, mapDef, c, tx, ty, s, i % G.w, Math.floor(i / G.w))) continue;
    if (ART.drawTile(x, c, tx, ty, s, i % G.w, Math.floor(i / G.w))) { if (G.build[i] && c !== '#') { x.strokeStyle = hexA(p.line, 0.5); x.lineWidth = 1; x.strokeRect(tx + 0.5, ty + 0.5, s - 1, s - 1); } continue; }
    if (c === '#') { x.fillStyle = p.wall; x.fillRect(tx, ty, s, s); x.fillStyle = p.wallTop; x.fillRect(tx + 2, ty + 2, s - 4, s - 6); continue; }
    x.fillStyle = c === '-' ? p.path : c === 'o' ? p.pad : p.floor; x.fillRect(tx, ty, s, s);
    if (G.build[i]) { x.strokeStyle = p.line; x.lineWidth = 1; x.strokeRect(tx + 0.5, ty + 0.5, s - 1, s - 1); }
    if (c === 'o') { x.fillStyle = p.line; const m = s * 0.18; for (const [a, b] of [[m, m], [s - m, m], [m, s - m], [s - m, s - m]]) x.fillRect(tx + a - 1.5, ty + b - 1.5, 3, 3); }
    if (c === 'C') { x.fillStyle = hexA(p.vault, 0.12); x.fillRect(tx, ty, s, s); }
  }
}

function frame() {
  requestAnimationFrame(frame);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = T ? T.palette.bg : '#000'; ctx.fillRect(0, 0, W, H);
  if (mode !== 'game' || !G || !T) { drawAttract(); return; }
  const now = performance.now(), s = view.s, p = T.palette;
  drawLayer();
  const [sx, sy] = FX.offset();
  ctx.setTransform(1, 0, 0, 1, view.ox + sx, view.oy + sy);
  ctx.drawImage(layer, 0, 0);
  const X = (v) => v * s;

  // exit-only gates: a ring with an arrow pointing off the map
  if (G.oneWay) for (const q of G.exits) {
    const r = s * 0.36, a = q.x === 0 ? Math.PI : q.x === G.w - 1 ? 0 : q.y === 0 ? -Math.PI / 2 : Math.PI / 2;
    ring(X(q.x + 0.5), X(q.y + 0.5), r, p.credits, 3);
    ctx.save(); ctx.translate(X(q.x + 0.5), X(q.y + 0.5)); ctx.rotate(a); ctx.fillStyle = p.credits;
    ctx.beginPath(); ctx.moveTo(r * 0.6, 0); ctx.lineTo(-r * 0.35, -r * 0.5); ctx.lineTo(-r * 0.35, r * 0.5); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // spawns and the vault
  for (const sp of G.spawns) { const r = s * (0.35 + 0.05 * Math.sin(now / 200)); glow(X(sp.x + 0.5), X(sp.y + 0.5), r * 1.6, p.spawn); ring(X(sp.x + 0.5), X(sp.y + 0.5), r, p.spawn, 3); }
  const vc = G.vaultCenter, vr = Math.max(1, Math.sqrt(G.vault.length)) * s * 0.55;
  ring(X(vc.x), X(vc.y), vr, p.vault, 2);
  const vn = snap ? snap.v : coresTotal;
  for (let i = 0; i < vn; i++) { const a = i / Math.max(vn, 1) * 6.283 + now / 1800, rr = vr * (0.55 + 0.25 * ((i % 3) / 2)); orb(X(vc.x) + Math.cos(a) * rr, X(vc.y) + Math.sin(a) * rr, s * 0.09, p.core); }

  // routes (live, or the preview for the tower you're about to place)
  // Paths show only while the game is paused (or asking something) or the field is clear between waves; they fade in and out.
  const calm = !snap || snap.pa || hold || snap.st !== 'wave' || (!snap.en.length && !snap.q);
  pathA += ((calm ? 1 : 0) - pathA) * 0.12; if (pathA < 0.01) pathA = 0;
  const rts = pathA ? ghostRoutes || routes : [];
  ctx.save(); ctx.globalAlpha = pathA; ctx.setLineDash([s * 0.2, s * 0.3]); ctx.lineDashOffset = -now / 40; ctx.strokeStyle = hexA(p.route, ghostRoutes ? 0.75 : 0.35); ctx.lineWidth = Math.max(1.5, s * 0.07);
  for (const r of rts) { ctx.beginPath(); r.forEach((q, i) => (i ? ctx.lineTo(X(q.x), X(q.y)) : ctx.moveTo(X(q.x), X(q.y)))); ctx.stroke(); }
  ctx.restore();

  // flyer routes, and radar circles
  const airUp = 0.45, airCol = p.air || '#c58bff';
  ctx.save(); ctx.globalAlpha = pathA; if (pathA) for (const f of G.flight) { ART.flightPath(ctx, f.in, s, airCol, now, airUp); ART.flightPath(ctx, f.out, s, airCol, now, airUp, true); }
  ctx.restore();
  for (const t of towers) if (C.towers[t.k].kind === 'radar') ART.radarSweep(ctx, X(t.x + 0.5), X(t.y + 0.5), X(statsOf(t.k, t.lvl, t.fork, tech.has(t.k + '.4')).range * (tech.has('spot') ? 1.05 : 1)), s, ART.tColor(t.k), now, t.id);

  // towers
  const ta = snap ? snap.ta : [];
  towers.forEach((t, i) => {
    ctx.save(); ctx.translate(X(t.x + 0.5), X(t.y + 0.5));
    // guns swing smoothly between snapshots
    const want = ta[i] != null ? ta[i] / 100 : -Math.PI / 2, had = gunAng.has(t.id) ? gunAng.get(t.id) : want;
    const ang = had + Math.atan2(Math.sin(want - had), Math.cos(want - had)) * 0.35; gunAng.set(t.id, ang);
    ART.drawTower(ctx, t.k, t.lvl, s, ang, now, t.fork);
    ctx.restore();
  });

  if (snap) for (const m of snap.mi || []) ART.mine(ctx, X(m[0] / 100), X(m[1] / 100), s, now);
  // floating cores
  if (snap) for (const c of snap.fc) { glow(X(c[0] / 100), X(c[1] / 100), s * 0.35, p.core); orb(X(c[0] / 100), X(c[1] / 100), s * 0.13, p.core); }

  // enemies
  if (snap) for (const e of snap.en) {
    const pos = enemyPos(e[0]); if (!pos) continue;
    ART.drawEnemy(ctx, e[1], X(pos.x), X(pos.y), s, { now, id: e[0], ang: pos.ang, slowed: e[7], sh: e[5], carry: e[6], hp: e[4], st: e[8] });
  }

  // effects
  FX.draw(ctx, s, now);
  flashes = flashes.filter((f) => now - f.t0 < 1400);
  ctx.font = `bold ${Math.max(11, s * 0.4)}px Segoe UI, sans-serif`; ctx.textAlign = 'center';
  for (const f of flashes) { const k = (now - f.t0) / 1400; ctx.globalAlpha = 1 - k; ctx.fillStyle = f.c; ctx.fillText(f.text, X(f.x), X(f.y) - k * s); }
  ctx.globalAlpha = 1;

  // build ghost / selection
  const st = selT && tById.get(selT);
  if (st) { const sts = statsOf(st.k, st.lvl, st.fork, tech.has(st.k + '.4')); if (tech.has('spot')) sts.range *= 1.05; rangeCircle(st.x + 0.5, st.y + 0.5, sts.range, C.towers[st.k].min, p.accent); ctx.strokeStyle = p.accent; ctx.lineWidth = 2; ctx.strokeRect(X(st.x) + 1, X(st.y) + 1, s - 2, s - 2); }
  if (sel && hover && onMap(hover)) {
    updateGhost();
    const ok = !ghostWhy, d = C.towers[sel];
    ctx.globalAlpha = 0.55; ctx.save(); ctx.translate(X(hover.x + 0.5), X(hover.y + 0.5)); ART.drawTower(ctx, sel, 0, s, -Math.PI / 2, now); ctx.restore(); ctx.globalAlpha = 1;
    ctx.fillStyle = hexA(ok ? p.good : p.bad, 0.25); ctx.fillRect(X(hover.x), X(hover.y), s, s);
    rangeCircle(hover.x + 0.5, hover.y + 0.5, statsOf(sel, 0).range, d.min, ok ? p.good : p.bad);
    const tip = ok ? armed && 'tap again to build' : ghostWhy;
    if (tip) { ctx.fillStyle = ok ? p.good : p.bad; ctx.font = `${Math.max(11, s * 0.36)}px Segoe UI, sans-serif`; ctx.fillText(tip, X(hover.x + 0.5), X(hover.y) - 6); }
  } else if (ghostRoutes) { ghostRoutes = null; ghostFor = ''; }
}

function updateGhost() {
  const key = sel + hover.x + ',' + hover.y + '|' + towers.length; if (key === ghostFor) return; ghostFor = key;
  const busy = new Set(); if (snap) for (const e of snap.en) if (!C.enemies[e[1]].fly) busy.add(Math.floor(e[3] / 100) * G.w + Math.floor(e[2] / 100));
  ghostWhy = SH.canBuild(G, blocked, hover.x, hover.y, busy);
  if (!ghostWhy && snap && snap.cr < buildCost(sel)) ghostWhy = 'not enough ' + word('credits');
  if (ghostWhy || !G.walk[hover.y * G.w + hover.x]) { ghostRoutes = null; return; }
  const b = blocked.slice(); b[hover.y * G.w + hover.x] = 1;
  const fv = SH.field(G, b, G.vault); ghostRoutes = G.spawns.map((sp) => SH.route(G, b, fv, sp)).concat(outRoutes(b));
}

function rangeCircle(cx, cy, r, min, col) { ART.rangeCircle(ctx, view.s, cx, cy, r, min, col); }
function drawAttract() { // a slow drifting grid behind the menu
  if (!T) return; const t = performance.now() / 4000, g = 48;
  ctx.strokeStyle = hexA(T.palette.line, 0.9); ctx.lineWidth = 1;
  for (let x = -(t * g) % g; x < W; x += g) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = -(t * g * 0.6) % g; y < H; y += g) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}

// ---------------- small helpers ----------------
function ring(cx, cy, r, col, w) { ART.ring(ctx, cx, cy, r, col, w); }
function orb(cx, cy, r, col) { ART.orb(ctx, cx, cy, r, col); }
function glow(cx, cy, r, col) { ART.glow(ctx, cx, cy, r, col); }
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function fmtTime(t) { return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
let toastT = 0;
function toast(msg, good) { const t = $('toast'); t.textContent = msg; t.className = 'show' + (good ? ' good' : ''); clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), 2600); }

resize(); connect(); requestAnimationFrame(frame);
