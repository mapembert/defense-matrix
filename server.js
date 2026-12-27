// Defense Matrix server: static files + a WebSocket per player. The game runs here (sim.js);
// browsers send commands and draw snapshots. Single player for now: one Game per connection.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const SH = require('./public/shared.js');
const CONTENT = require('./content.js');
const PROF = require('./profiles.js');
const TESTS = require('./tests.js');
const { Game } = require('./sim.js');

const PORT = +process.env.PORT || 3200;
const PUB = path.join(__dirname, 'public');
const CDIR = path.join(__dirname, 'content');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const ADMIN = PROF.adminKey();

function sendFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(buf);
  });
}
const inside = (root, p) => { const f = path.normalize(path.join(root, p)); return f.startsWith(root + path.sep) ? f : null; };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/admin/clear-scores') return adminClear(req, res);
  if (url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true, players: wss.clients.size })); }
  if (url === '/test' || url === '/test/') url = '/test.html';
  if (url === '/towers' || url === '/enemies' || url === '/music' || url === '/themes' || url === '/research' || url === '/techtree' || url === '/selfplay') url += '.html';
  if (url === '/content.json') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(CONTENT.bundle(CONTENT.load(), 'neon'))); }
  // the self-play page runs the real rules and the balance bots in the browser, so it costs this server nothing
  if (url === '/engine/sim.js') return sendFile(res, path.join(__dirname, 'sim.js'));
  if (url === '/engine/bots.js') return sendFile(res, path.join(__dirname, 'tools/balance/bots.js'));
  if (url === '/selfplay.json') {
    let d; try { d = JSON.stringify(require('./tools/balance/web.js').data()); } catch (e) { console.error('selfplay', e); res.writeHead(500); return res.end('error'); }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(d);
  }
  if (url === '/tests.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(TESTS.TESTS.map(({ k, name, desc, map }) => ({ k, name, desc, map })))); }
  if (url === '/') url = '/index.html';
  // theme art and sounds: /content/themes/<theme>/<file> (JSON stays server-side; it reaches players through the socket)
  if (url.startsWith('/content/themes/') && path.extname(url) !== '.json') { const f = inside(CDIR, url.slice(9)); return f ? sendFile(res, f) : (res.writeHead(403), res.end()); }
  const f = inside(PUB, url); if (!f) { res.writeHead(403); return res.end(); }
  sendFile(res, f);
});

// The launcher's "Clear leaderboards" button. Needs the key from data/admin.key; refused through the tunnel.
function adminClear(req, res) {
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.headers['cf-connecting-ip'];
  if (req.method !== 'POST' || !local || req.headers['x-admin-key'] !== ADMIN) { res.writeHead(403); return res.end('forbidden'); }
  const n = PROF.clearScores();
  res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ cleared: n }));
}

// ---------- players ----------
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
const conns = new Set();

wss.on('connection', (ws) => {
  const c = { ws, token: null, game: null, theme: 'neon', sentVer: 0 };
  conns.add(c);
  const send = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  c.send = send;
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    try { handle(c, m); } catch (e) { console.error('message', m && m.t, e); send({ t: 'err', msg: 'server error' }); }
  });
  ws.on('close', () => { conns.delete(c); park(c); });
});

function handle(c, m) {
  const g = c.game, send = c.send;
  switch (m.t) {
    case 'hello': { // first message: log in (or create a profile) and get the content
      const { token, p } = PROF.login(m.token, m.name); c.token = token;
      if (m.theme) c.theme = String(m.theme);
      const C = CONTENT.load();
      send({ t: 'welcome', token, prof: PROF.pub(token), content: CONTENT.bundle(C, c.theme), research: PROF.research(token, C) });
      break;
    }
    case 'research': if (c.token) send({ t: 'research', research: PROF.research(c.token, CONTENT.load()) }); break;
    case 'tech': if (c.token) send({ t: 'research', research: PROF.setTech(c.token, CONTENT.load(), m.list) }); break;
    case 'name': if (c.token) { PROF.login(c.token, m.name); send({ t: 'prof', prof: PROF.pub(c.token) }); } break;
    case 'theme': c.theme = String(m.theme || 'neon'); break;
    case 'board': send({ t: 'board', map: m.map, list: PROF.board(String(m.map)) }); break;
    case 'start': { // a new game: { map } or a test: { test }
      if (!c.token) return;
      const C = CONTENT.load();
      const test = m.test ? TESTS.find(String(m.test)) : null;
      const mapId = test ? test.map : String(m.map);
      if (!C.maps[mapId]) return send({ t: 'err', msg: 'unknown map' });
      park(c);
      // research: a real game uses the player's tree; a test uses all of it if it says so (allTech), else none
      const R = PROF.research(c.token, C);
      const tech = test ? (test.allTech ? { tech: C.techNodes.map((n) => n.id) } : {}) : { tech: R.tech, techSpent: R.spent };
      begin(c, C, new Game(C, mapId, test ? { ...test, ...tech, test: test.k, live: true } : { ...tech, live: true }));
      break;
    }
    case 'resume': {
      if (!c.token) return;
      const sv = PROF.getSave(c.token), C = CONTENT.load();
      if (!sv || !C.maps[sv.map]) return send({ t: 'err', msg: 'no saved game' });
      if (sv.theme) c.theme = sv.theme;
      park(c);
      begin(c, C, new Game(C, sv.map, { save: sv, live: true }));
      break;
    }
    case 'rewind': { // after a loss: go back to the start of an earlier wave (practice: not scored)
      const sv = c.token && g && !g.test && g.state === 'lost' && g.marks.find((s) => s.wave === m.wave), C = CONTENT.load();
      if (!sv || !C.maps[sv.map]) return send({ t: 'err', msg: 'can\'t go back to that wave' });
      begin(c, C, new Game(C, sv.map, { save: { ...sv, rewound: true }, live: true }));
      break;
    }
    case 'quit': park(c); c.game = null; send({ t: 'prof', prof: PROF.pub(c.token) }); break;
    case 'abandon': if (c.token) PROF.dropSave(c.token); c.game = null; send({ t: 'prof', prof: PROF.pub(c.token) }); break;
    default: if (!g) return;
      switch (m.t) {
        case 'build': { const why = g.build(String(m.k), m.x | 0, m.y | 0); if (why) send({ t: 'err', msg: why }); break; }
        case 'up': { const why = g.upgrade(m.id | 0, m.fork ? String(m.fork) : undefined); if (why) send({ t: 'err', msg: why }); break; }
        case 'sell': g.sell(m.id | 0); break;
        case 'aim': g.setAim(m.id | 0, String(m.m)); break;
        case 'speed': g.speed = [1, 2, 4].includes(m.v) ? m.v : 1; break;
        case 'pause': g.paused = !!m.on; break;
        case 'next': g.callNext(); break;
        case 'answer': { const why = g.answer(String(m.id || '')); if (why) send({ t: 'err', msg: why }); break; }
        case 'keep': { // play on after a win, with endless waves
          const why = g.keepPlaying(); if (why) { send({ t: 'err', msg: why }); break; }
          if (!g.test) PROF.putSave(c.token, { ...g.save(g.wave), theme: c.theme });
          send({ t: 'endless' }); break;
        }
      }
  }
}

function begin(c, C, g) {
  c.game = g; c.sentVer = 0; c.sentHold = null; c.sentNext = '';
  const token = c.token, theme = c.theme;
  if (!g.test) g.onWave = (i) => {
    PROF.putSave(token, { ...g.save(i), theme });
    if (g.endless) PROF.record(token, g.mapId, theme, g.progress()); // so leaving an endless run keeps its score
  };
  g.onEnd = (r) => {
    const rank = g.test ? 0 : PROF.record(token, g.mapId, theme, r);
    if (!g.test) PROF.dropSave(token);
    c.send({ t: 'end', r, rank, prof: PROF.pub(token), board: PROF.board(g.mapId), research: PROF.research(token, C) });
  };
  c.send({ t: 'start', map: g.mapId, test: g.test, content: CONTENT.bundle(C, theme), cores: g.coresTotal, tech: [...g.tech], rewound: g.rewound });
}

// Leaving a game (quit, disconnect, or starting another): before wave 1 the board is saved as it stands;
// once waves are running, the autosave from the start of the current wave is kept.
function park(c) {
  const g = c.game; if (!g || g.test || g.over() || !c.token) return;
  if (g.state === 'prep') PROF.putSave(c.token, { ...g.save(g.wave), theme: c.theme });
}

// ---------- the clock ----------
let tick = 0;
setInterval(() => {
  tick++;
  for (const c of conns) {
    const g = c.game; if (!g) continue;
    g.update();
    if (g.ver !== c.sentVer) { c.sentVer = g.ver; c.send(g.towerList()); }
    if (g.hold !== c.sentHold) { c.sentHold = g.hold; c.send({ t: 'hold', hold: g.hold }); }
    const next = g.wave + '/' + g.waves.length; if (next !== c.sentNext) { c.sentNext = next; c.send({ t: 'next', list: g.preview() }); }
    if (tick % 2 === 0) c.send(g.snapshot());
  }
}, 1000 / SH.TICK);

server.listen(PORT, () => console.log(`Defense Matrix on http://localhost:${PORT}  (data: ${PROF.DIR})`));
