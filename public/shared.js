// Defense Matrix: code shared by the server (require) and the browser (window.SH).
// Grid parsing, path fields (8-way Dijkstra) and the "can I build here?" rule.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.SH = make();
})(this, function () {
  'use strict';

  // Map tile letters (see docs/CONTENT.md):
  //   .  floor: enemies walk here and you can build here
  //   -  path:  enemies walk here, no building
  //   #  wall:  nothing
  //   o  pad:   build-only (enemies can't walk), e.g. ledges overlooking the route
  //   S  spawn: enemies come in here and leave here with stolen cores
  //   X  exit:  on a map with any X, thieves leave only by an X, and S is just the way in
  //   C  vault: where the cores are kept
  const WALK = { '.': 1, '-': 1, S: 1, C: 1, X: 1 };
  const BUILD = { '.': 1, o: 1 };

  function parseMap(def) {
    const h = def.tiles.length, w = Math.max(...def.tiles.map((r) => r.length));
    const walk = new Uint8Array(w * h), build = new Uint8Array(w * h), code = [];
    const spawns = [], vault = [], outs = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = def.tiles[y][x] || '#', i = y * w + x;
      code[i] = c; walk[i] = WALK[c] ? 1 : 0; build[i] = BUILD[c] ? 1 : 0;
      if (c === 'S') spawns.push({ x, y });
      if (c === 'C') vault.push({ x, y });
      if (c === 'X') outs.push({ x, y });
    }
    let vx = 0, vy = 0; vault.forEach((v) => { vx += v.x + 0.5; vy += v.y + 0.5; });
    const vc = vault.length ? { x: vx / vault.length, y: vy / vault.length } : { x: w / 2, y: h / 2 };
    const g = { w, h, walk, build, code, spawns, vault, exits: outs.length ? outs : spawns, oneWay: outs.length > 0, vaultCenter: vc };
    g.flight = spawns.map((s, i) => flight(g, s, i, (def.flight || [])[i] || {}));
    return g;
  }

  // Flyers follow smooth routes over the maze: { in: gate to vault, out: vault to exit }, each a list of points with
  // `left`, the distance still to go. A map's `flight` gives the points to pass through; without it they bow to one side.
  function flight(g, s, i, f) {
    const mid = (p) => ({ x: p.x + 0.5, y: p.y + 0.5 }), a = mid(s), v = g.vaultCenter, pts = (l) => l.map(([x, y]) => ({ x, y }));
    const bow = (p, q, k) => [{ x: Math.max(1, Math.min(g.w - 1, (p.x + q.x) / 2 - (q.y - p.y) * k)), y: Math.max(1, Math.min(g.h - 1, (p.y + q.y) / 2 + (q.x - p.x) * k)) }];
    const near = (p) => mid(g.exits.reduce((b, e) => (Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y) < Math.hypot(b.x + 0.5 - p.x, b.y + 0.5 - p.y) ? e : b)));
    const end = !g.exits.length ? a : g.oneWay ? near(f.out && f.out.length ? pts(f.out).pop() : v) : a, side = i % 2 ? -0.25 : 0.25;
    return { in: smooth([a, ...(f.in ? pts(f.in) : bow(a, v, side)), v]), out: smooth([v, ...(f.out ? pts(f.out) : bow(v, end, side)), end]) };
  }
  // A curve through the points (Catmull-Rom), about three steps a tile.
  function smooth(p) {
    const out = [], at = (i) => p[Math.max(0, Math.min(p.length - 1, i))];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) * 3));
      const f = (k, t) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      for (let j = 0; j < n; j++) out.push({ x: f('x', j / n), y: f('y', j / n) });
    }
    out.push({ x: at(p.length).x, y: at(p.length).y, left: 0 });
    for (let i = out.length - 2; i >= 0; i--) out[i].left = out[i + 1].left + Math.hypot(out[i + 1].x - out[i].x, out[i + 1].y - out[i].y);
    return out;
  }

  // Distance field (10 per straight step, 14 per diagonal) from the target tiles, through walkable,
  // unblocked tiles. A diagonal step needs both side tiles open, so enemies never cut wall corners.
  // Returns an Int32Array; -1 means unreachable.
  function field(g, blocked, targets) {
    const n = g.w * g.h, d = new Int32Array(n).fill(-1);
    const open = (x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h && g.walk[y * g.w + x] && !blocked[y * g.w + x];
    const heap = []; // [dist, index] binary heap
    const push = (a) => { heap.push(a); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= a[0]) break; heap[i] = heap[p]; heap[p] = a; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
    for (const t of targets) if (open(t.x, t.y)) { d[t.y * g.w + t.x] = 0; push([0, t.y * g.w + t.x]); }
    while (heap.length) {
      const [dist, i] = pop(); if (dist > d[i]) continue;
      const x = i % g.w, y = (i / g.w) | 0;
      for (const [dx, dy, c] of DIRS) {
        const nx = x + dx, ny = y + dy; if (!open(nx, ny)) continue;
        if (dx && dy && (!open(x + dx, y) || !open(x, y + dy))) continue;
        const ni = ny * g.w + nx, nd = dist + c;
        if (d[ni] < 0 || nd < d[ni]) { d[ni] = nd; push([nd, ni]); }
      }
    }
    return d;
  }
  const DIRS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];

  // The next tile to step to from (x, y), following field f downhill. null when already at 0 or stuck.
  function nextStep(g, blocked, f, x, y) {
    const i = y * g.w + x; let best = null, bd = f[i] < 0 ? 1e9 : f[i];
    const open = (a, b) => a >= 0 && b >= 0 && a < g.w && b < g.h && g.walk[b * g.w + a] && !blocked[b * g.w + a];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy; if (!open(nx, ny)) continue;
      if (dx && dy && (!open(x + dx, y) || !open(x, y + dy))) continue;
      const v = f[ny * g.w + nx]; if (v >= 0 && v < bd) { bd = v; best = { x: nx, y: ny }; }
    }
    return best;
  }

  // Can a tower go on tile (x, y)? `busy` holds tile indices enemies stand on or are walking to.
  // The maze rule: every spawn must still reach the vault, and every busy tile must reach both.
  // Returns '' when it's fine, or the reason it isn't.
  function canBuild(g, blocked, x, y, busy) {
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) return 'off the map';
    const i = y * g.w + x;
    if (!g.build[i]) return 'not a build tile';
    if (blocked[i]) return 'occupied';
    if (busy && busy.has(i)) return 'an enemy is in the way';
    if (!g.walk[i]) return ''; // build-only pads never block the route
    const b = blocked.slice(); b[i] = 1;
    const fv = field(g, b, g.vault);
    for (const s of g.spawns) if (fv[s.y * g.w + s.x] < 0) return 'that would block the route';
    if (busy || g.oneWay) {
      const fe = field(g, b, g.exits);
      if (g.oneWay) for (const v of g.vault) if (fe[v.y * g.w + v.x] < 0) return 'that would block the way out';
      if (busy) for (const t of busy) if (fv[t] < 0 || fe[t] < 0) return 'that would trap an enemy';
    }
    return '';
  }

  // The route enemies will take from a spawn to the vault (tile centres), for drawing.
  function route(g, blocked, f, s) {
    const pts = [{ x: s.x + 0.5, y: s.y + 0.5 }]; let c = s;
    for (let k = 0; k < g.w * g.h; k++) { const n = nextStep(g, blocked, f, c.x, c.y); if (!n) break; pts.push({ x: n.x + 0.5, y: n.y + 0.5 }); c = n; }
    return pts;
  }

  // Tower stats at a level (levels[0] is the base build). Level 3 (the 4th) is a fork: 'a' or 'b'.
  // A fork part may have mult (×), add (+), set (=) and fx (behaviour flags); mastered adds the fork's mastery part.
  const ADD = { chain: 1, bombs: 1 }, SET = { slow: 1, boost: 1, lead: 1 };
  function applyPart(s, u) {
    if (!u) return;
    for (const k in u.mult || {}) s[k] = (s[k] || 0) * u.mult[k];
    for (const k in u.add || {}) s[k] = (s[k] || 0) + u.add[k];
    for (const k in u.set || {}) s[k] = u.set[k];
    Object.assign(s.fx, u.fx || {});
  }
  function towerStats(def, lvl, fork, mastered) {
    const s = { dmg: def.dmg, range: def.range, rate: def.rate, splash: def.splash || 0, slow: def.slow || 0, chain: def.chain || 0,
      burn: def.burn || 0, boost: def.boost || 0, turn: def.turn || 0, lead: def.lead || 0, bombs: def.bombs || 0, fx: Object.assign({}, def.fx || {}) };
    for (let l = 1; l <= lvl && def.levels && def.levels[l]; l++) {
      const u = def.levels[l];
      for (const k in u) { if (k === 'cost' || typeof u[k] !== 'number') continue; if (ADD[k]) s[k] += u[k]; else if (SET[k]) s[k] = u[k]; else s[k] = (s[k] || 0) * u[k]; }
    }
    const f = fork && def.fork && def.fork[fork];
    if (f && lvl >= (def.levels || [0]).length) { applyPart(s, f); if (mastered) applyPart(s, f.mastery); }
    return s;
  }
  // What a tower level costs. tech = a Set of research node ids (Field kit: build -10%, Drill: upgrades -10%).
  // mods = cardMods(): what the player's upgrade cards change.
  function towerCost(def, k, lvl, tech, mods) {
    const has = (n) => tech && tech.has(k + '.' + n), m = mods || NOMODS, own = m.cost[k] || 1;
    if (lvl === 0) return Math.round(def.cost * (has(1) ? 0.9 : 1) * own * (m.cost['*'] || 1));
    if (def.levels && def.levels[lvl]) return Math.round(def.levels[lvl].cost * (has(2) ? 0.9 : 1) * own * m.up);
    if (def.fork && lvl === (def.levels || [0]).length) return Math.round(def.fork.cost * own * m.fork);
    return 0;
  }
  // Upgrade cards: what the picked ones (ids) add up to. Several cards of the same sort multiply.
  const NOMODS = { cost: {}, up: 1, fork: 1, stat: [], rule: {} };
  // twist = the map's house rule, which works like a card you always hold.
  function cardMods(cards, ids, twist) {
    const m = { cost: {}, up: 1, fork: 1, stat: [], rule: {} };
    for (const id of [null, ...(ids || [])]) {
      const e = id === null ? twist && twist.effect : cards && cards[id] && cards[id].effect; if (!e) continue;
      for (const k in e.cost || {}) m.cost[k] = (m.cost[k] || 1) * e.cost[k];
      m.up *= e.up || 1; m.fork *= e.fork || 1; m.stat.push(...(e.stat || [])); Object.assign(m.rule, e.rule || {});
    }
    return m;
  }
  function cardStats(s, k, mods) { for (const p of mods.stat) if (p.k === '*' || p.k.includes(k)) applyPart(s, p); return s; }
  function towerSpent(def, lvl) { let c = def.cost; for (let l = 1; l <= lvl; l++) c += def.levels[l] ? def.levels[l].cost : def.fork.cost; return c; }
  const maxLevel = (def) => (def.levels || [0]).length - 1 + (def.fork ? 1 : 0);

  // Damage types: how much armour counts (×) and how hard they hit shields (×). Fire ignores armour.
  const TYPES = {
    kinetic: { arm: 1, sh: 1, name: 'Kinetic' }, energy: { arm: 2, sh: 1.75, name: 'Energy' },
    explosive: { arm: 0.5, sh: 0.6, name: 'Explosive' }, fire: { arm: 0, sh: 0.5, name: 'Fire' }, none: { arm: 1, sh: 1, name: 'Support' },
  };
  const AIMS = ['first', 'last', 'strong', 'fast', 'near', 'air'];

  // The research tree: a Command trunk plus four nodes per tower. R = content research.json.
  function techNodes(R, towerKeys) {
    const list = R.command.map((n) => ({ ...n, branch: 'command' }));
    for (const k of towerKeys) R.branch.forEach((n, i) => list.push({ ...n, id: k + '.' + (i + 1), tower: k, branch: k, req: i ? k + '.' + i : undefined }));
    return list;
  }
  // Keep only nodes that exist, whose prerequisite is kept, while the budget lasts (in tree order).
  function techClean(nodes, want, budget) {
    const w = new Set(want), out = new Set(); let spent = 0;
    for (const n of nodes) if (w.has(n.id) && (!n.req || out.has(n.req)) && spent + n.cost <= budget) { out.add(n.id); spent += n.cost; }
    return { list: [...out], spent };
  }

  return { parseMap, field, nextStep, canBuild, route, towerStats, towerCost, cardMods, cardStats, towerSpent, maxLevel, TYPES, AIMS, techNodes, techClean, TICK: 30, SELL: 0.75 };
});
