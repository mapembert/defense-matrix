// Scripted players for the balance engine. Each strategy is plain data: what to buy, where to put it, when to
// upgrade and when to call waves. All tower judgements come from content JSON, so stat changes need no edits here.
'use strict';
const SH = require('../../public/shared.js');

// place: weights for tiles near the gate / vault / exit route (0 = don't care). maze: how much a longer route is worth.
// up: chance the next purchase is an upgrade once `base` towers stand. mix: 'counter' (reads the next waves),
// 'random', or tower weights. scatter: ignores the road when placing. time: buys just after interest is paid, not just before.
// seal: how many side routes it may wall off, on maps with two ways round, with a short row of towers, so everyone takes the road it mazes.
// zig: how often it adds a row across the road with one gap, so enemies have to zigzag.
// rows: the most zigzag rows it builds. moods: changes for each situation (see mood()), so a player can switch technique as the game goes on.
// bank: holds credits for interest until the defence looks too thin for the coming wave. early: call the next wave when the field is clear. sloppy: how random its picks are.
const STRATEGIES = {
  spread:   { tier: 'low',  desc: 'Many cheap towers all along the road', mix: { pulse: 6, arc: 2, flak: 1 }, place: {}, maze: 0, up: 0.15, base: 14, sloppy: 0.3 },
  scatter:  { tier: 'low',  desc: 'Buys the right towers but places them carelessly', mix: 'counter', place: {}, maze: 0, up: 0.55, base: 7, sloppy: 0.05, scatter: true },
  gate:     { tier: 'mid',  desc: 'One strong cluster at the gate', mix: 'counter', place: { gate: 2 }, maze: 0.3, up: 0.55, base: 6, sloppy: 0.2 },
  vault:    { tier: 'mid',  desc: 'One strong cluster round the vault', mix: 'counter', place: { vault: 2 }, maze: 0.3, up: 0.55, base: 6, sloppy: 0.2 },
  tall:     { tier: 'mid',  desc: 'Few towers, all upgraded to the top', mix: 'counter', place: {}, maze: 0, up: 0.85, base: 3, sloppy: 0.2 },
  heavy:    { tier: 'mid',  desc: 'Big guns: mortars and lances, with flak', mix: { mortar: 4, lance: 3, flak: 2, pulse: 1 }, place: {}, maze: 0, up: 0.5, base: 5, sloppy: 0.2 },
  mazer:    { tier: 'high', desc: 'Seals side routes and builds a zigzag maze', mix: 'counter', place: {}, maze: 2.5, up: 0.45, base: 10, sloppy: 0.1, time: true, seal: 1, zig: 0.8 },
  counter:  { tier: 'high', desc: 'Reads the coming waves and buys the best answer', mix: 'counter', place: {}, maze: 0.8, up: 0.55, base: 7, sloppy: 0.05, time: true },
  support:  { tier: 'high', desc: 'Counter-picks packed round boosts and slows', mix: 'counter', place: {}, maze: 0.8, up: 0.55, base: 6, sloppy: 0.05, support: 2, time: true },
  rusher:   { tier: 'high', desc: 'Like counter, but calls waves early for the bonus', mix: 'counter', place: {}, maze: 0.8, up: 0.55, base: 7, sloppy: 0.05, early: true, time: true },
  banker:   { tier: 'high', desc: 'Saves for interest and builds only what each wave needs', mix: 'counter', place: {}, maze: 0.8, up: 0.55, base: 7, sloppy: 0.05, time: true, bank: 1 },
  mixer:    { tier: 'high', desc: 'Adapts: guns when robbed, maze when enemies get deep, saves when ahead', mix: 'counter', place: {}, maze: 0.8, up: 0.55, base: 5, sloppy: 0.05, time: true,
    moods: { guns: { up: 0.45, place: { vault: 1 } }, maze: { seal: 1, zig: 0.7, rows: 8 }, save: { up: 0.8, support: 2, bank: 1 } } },
};

const BANK = +(typeof process !== 'undefined' && process.env.BANK) || 0.35; // banker: credits of towers wanted per point of enemy health
const pick = (o, rnd) => { const k = Object.keys(o); let r = rnd() * k.reduce((a, x) => a + o[x], 0); for (const x of k) if ((r -= o[x]) <= 0) return x; return k[k.length - 1]; };

class Bot {
  constructor(g, strat, rnd, ban = []) {
    this.g = g; this.s = this.plan = STRATEGIES[strat]; if (!this.s) throw new Error('unknown strategy ' + strat);
    this.rnd = rnd; this.ban = new Set(ban); this.goal = null; this.ver = -1; this.sawAir = false; this.sealed = 0; this.row = []; this.stuck = 0; this.noZig = -1; this.rows = 0;
    this.kinds = Object.keys(g.C.towers).filter((k) => !this.ban.has(k) && !['wall', 'radar'].includes(g.C.towers[k].kind));
    this.eye = Object.keys(g.C.towers).find((k) => !this.ban.has(k) && g.C.towers[k].kind === 'radar'); // exposes flyers, if the game has one
    this.wall = Object.keys(g.C.towers).find((k) => !this.ban.has(k) && g.C.towers[k].kind === 'wall'); // a block with no gun, if the game has one
  }
  // The tiles enemies cross, each with its progress (0 = gate, 1 = vault) and whether only thieves use it.
  roads() {
    const g = this.g, G = g.g; if (this.ver === g.towers.length && this.pts) return;
    this.ver = g.towers.length; this.pts = []; this.air = []; this.len = 0;
    const add = (list, r, out) => r.forEach((p, i) => list.push({ x: p.x, y: p.y, t: out ? 1 - i / r.length : i / r.length, out }));
    const tiles = (r) => r.filter((_, i) => i % 3 === 0); // a point about every tile
    for (const s of G.spawns) { const r = SH.route(G, g.blocked, g.fv, s); this.len += r.length; add(this.pts, r, false); }
    for (const f of G.flight) { add(this.air, tiles(f.in), false); add(this.air, tiles(f.out), true); }
    if (G.oneWay) { add(this.pts, SH.route(G, g.blocked, g.fe, G.vault[0]), true); }
  }
  // The next two waves by strength: [{ d, share }]
  coming() {
    const g = this.g, out = [];
    for (let i = g.wave; i < Math.min(g.waves.length, g.wave + 2); i++) for (const x of g.waves[i].g) { const d = g.C.enemies[x.e]; out.push({ d, w: x.n * (d.hp + (d.shield || 0)) }); }
    const t = out.reduce((a, x) => a + x.w, 0) || 1; out.forEach((x) => (x.share = x.w / t));
    return out;
  }
  radars() { return this.g.towers.filter((t) => t.k === this.eye).length; }
  // Damage per second per credit against the coming enemies.
  worth(k, foes) {
    const d = this.g.C.towers[k], s = SH.towerStats(d, 0), T = SH.TYPES[d.type || 'kinetic'];
    if (d.kind === 'boost' || d.kind === 'pulse') return 0;
    const many = { chain: 1 + s.chain * 0.45, shell: 2.2, rail: 1.9, flak: 1.8, flame: 1.7, shot: 1, scatter: 2.4 * Math.min(1.5, s.bombs * s.splash * s.splash / (s.range * s.range)) }[d.kind] || 1; // scatter: each burst covers only part of its circle
    let v = 0;
    for (const f of foes) {
      const seen = f.d.fly && !d.air && d.airExposed && this.radars() ? 0.5 : 1; // only counts inside a radar's circle
      if (f.d.fly ? !d.air && seen === 1 : !d.ground) continue;
      const hit = Math.max(s.dmg * 0.25, s.dmg - (f.d.armor || 0) * T.arm), sh = (f.d.shield || 0) / (f.d.hp + (f.d.shield || 0));
      v += seen * f.share * (hit * s.rate * (1 - sh + sh * T.sh) + (d.kind === 'flame' ? s.burn : 0)) * (f.d.boss ? 1 : many);
    }
    return v / d.cost * Math.sqrt(s.range); // longer range covers more road
  }
  chooseKind() {
    const g = this.g, n = (k) => g.towers.filter((t) => t.k === k).length, foes = this.coming(), s = this.s;
    const has = (k) => this.kinds.includes(k), air = foes.filter((f) => f.d.fly).reduce((a, f) => a + f.share, 0);
    // everyone answers flyers: weak players only after seeing one get through the first time
    if (air > 0) {
      // guns that need a radar to see flyers: get one once there are a few of them
      if (this.eye && s.tier !== 'low' && this.radars() < 1 + Math.floor(g.wave / 6) && g.towers.filter((t) => g.C.towers[t.k].airExposed).length >= 2 && this.chooseTile(this.eye)) return this.eye;
      const aa = this.kinds.filter((k) => g.C.towers[k].air && g.C.towers[k].dmg > 5), guns = g.towers.filter((t) => aa.includes(t.k)).length;
      if ((this.sawAir || s.tier !== 'low') && aa.length && guns < 2 + g.wave * air * 0.4 && this.rnd() < 0.7) {
        const f = foes.filter((x) => x.d.fly); return aa.map((k) => [this.worth(k, f) * (0.8 + this.rnd() * 0.4), k]).sort((a, b) => b[0] - a[0])[0][1];
      }
      this.sawAir = true;
    }
    if (s.mix === 'random') { const all = this.eye ? [...this.kinds, this.eye] : this.kinds; return all[Math.floor(this.rnd() * all.length)]; }
    if (typeof s.mix === 'object') { const m = {}; for (const k in s.mix) if (has(k)) m[k] = s.mix[k]; return Object.keys(m).length ? pick(m, this.rnd) : this.kinds[0]; }
    const guns = this.guns() - n('stasis') - n('boost'), sup = s.support || 1;
    if (has('stasis') && guns >= 3 && n('stasis') < guns * 0.13 * sup) return 'stasis';
    if (has('boost') && guns >= 5 && n('boost') < guns * 0.1 * sup) return 'boost';
    const w = {}; for (const k of this.kinds) { const v = this.worth(k, foes); if (v > 0) w[k] = Math.pow(v * 100, 3); }
    return Object.keys(w).length ? pick(w, this.rnd) : this.kinds[0];
  }
  // The best tile for a tower: road covered, near the part of the road this strategy likes, longer maze.
  chooseTile(k) {
    this.roads();
    const g = this.g, G = g.g, d = g.C.towers[k], s = this.s, range = d.range, list = [];
    const pts = !d.ground && d.air ? this.air : this.pts, pl = s.place;
    // for a radar: each point flyers cross, worth the guns that could reach it (little if another radar already covers it)
    const sky = k !== this.eye ? [] : this.air.map((p) => { const near = (t, r) => Math.hypot(p.x - t.x - 0.5, p.y - t.y - 0.5) <= r, seen = g.towers.some((t) => t.k === k && near(t, t.st.range));
      return [p, g.towers.reduce((a, t) => a + (g.C.towers[t.k].airExposed && near(t, t.st.range) ? t.spent / 1500 : 0), 0) * (seen ? 0.1 : 1)]; });
    for (let y = 0; y < G.h; y++) for (let x = 0; x < G.w; x++) {
      const i = y * G.w + x; if (!G.build[i] || g.blocked[i]) continue;
      let v = 0;
      if (d.kind === 'boost') { for (const t of g.towers) if (g.C.towers[t.k].kind !== 'boost' && t.k !== this.wall && t.k !== this.eye && Math.hypot(t.x - x, t.y - y) <= range) v += t.spent / 100; }
      else if (k === this.eye) { // spread them out: no spot where most of the circle is already covered (upgrade one instead)
        if (g.towers.some((t) => t.k === k && Math.hypot(t.x - x, t.y - y) < 0.8 * (range + t.st.range))) continue;
        v = 0.01; for (const [p, w] of sky) if (Math.hypot(p.x - x - 0.5, p.y - y - 0.5) <= range) v += w; } else {
        for (const p of pts) { const r = Math.hypot(p.x - x - 0.5, p.y - y - 0.5); if (r <= range && r >= (d.min || 0)) v += 1 + (pl.gate || 0) * (1 - p.t) * (p.out ? 0 : 1) + (pl.vault || 0) * p.t; }
        for (const t of g.towers) if (g.C.towers[t.k].kind === 'boost' && Math.hypot(t.x - x, t.y - y) <= t.st.range) v *= 1.15;
      }
      if (s.scatter) list.push([this.rnd(), x, y]);
      else if (v > 0) list.push([v * (1 - s.sloppy * this.rnd()), x, y]);
    }
    list.sort((a, b) => b[0] - a[0]);
    const busy = g.busyTiles();
    if (s.maze && d.kind !== 'boost') { // try the best tiles and some on the road, and score the detour each one makes
      const top = list.slice(0, 10), road = list.filter(([, x, y]) => this.pts.some((p) => Math.floor(p.x) === x && Math.floor(p.y) === y));
      for (let n = 0; n < 8 && road.length; n++) top.push(road[Math.floor(this.rnd() * road.length)]);
      const best = top.length ? top[0][0] : 1;
      for (const c of top) {
        const i = c[2] * G.w + c[1]; c[3] = c[0] / best; if (!G.walk[i] || SH.canBuild(G, g.blocked, c[1], c[2], busy)) continue;
        g.blocked[i] = 1; const f = SH.field(G, g.blocked, G.vault); g.blocked[i] = 0;
        c[3] += s.maze * Math.min(1, G.spawns.reduce((a, p) => a + f[p.y * G.w + p.x] - g.fv[p.y * G.w + p.x], 0) / 10 / G.spawns.length / 6);
      }
      top.sort((a, b) => b[3] - a[3]);
      for (const c of top) if (!SH.canBuild(G, g.blocked, c[1], c[2], busy)) return [c[1], c[2]];
    }
    for (const [, x, y] of list.slice(0, 40)) if (!SH.canBuild(G, g.blocked, x, y, busy)) return [x, y];
    return null;
  }
  // A short row of tiles joining two separate walls across a road in use. One tower at a time looks pointless where
  // enemies can just go round the other way; the whole row is what turns two roads into one.
  findSeal() {
    this.roads(); const g = this.g, G = g.g, W = G.w;
    let best = null, bs = 0;
    for (const r of this.wallRows(4)) {
      const b = g.blocked.slice(); for (const i of r) b[i] = 1;
      const f = SH.field(G, b, G.vault); if (G.spawns.some((p) => f[p.y * W + p.x] < 0)) continue;
      if (G.oneWay) { const o = SH.field(G, b, G.exits); if (G.vault.some((p) => o[p.y * W + p.x] < 0)) continue; }
      const now = G.spawns.flatMap((p) => SH.route(G, b, f, p)), longer = G.spawns.reduce((a, p) => a + f[p.y * W + p.x] - g.fv[p.y * W + p.x], 0) / 10 / G.spawns.length;
      // only a true second road counts: someone must be sent well away from where they walked, for hardly any extra distance
      const far = Math.max(...G.spawns.map((p) => { const was = SH.route(G, g.blocked, g.fv, p); return Math.max(...SH.route(G, b, f, p).map((q) => Math.min(...was.map((o) => Math.hypot(o.x - q.x, o.y - q.y))))); }));
      if (far < 6 || longer > 5) continue;
      // guns already standing should still cover the road that is left, and so should the row itself
      const sees = (x, y, range) => now.some((p) => Math.hypot(p.x - x - 0.5, p.y - y - 0.5) <= range);
      const kept = g.towers.length ? g.towers.filter((t) => sees(t.x, t.y, t.st.range)).length / g.towers.length : 1, useful = r.filter((i) => sees(i % W, (i / W) | 0, 3)).length / r.length;
      const v = (1 + longer + 3 * useful) * kept * kept / Math.sqrt(r.length); if (v > bs) { bs = v; best = r; }
    }
    return best;
  }
  // The best zigzag: rows across the road, each with a gap at one end. The first row of a zigzag hardly helps alone, so
  // rows are scored in pairs (this one plus its best partner); the partner is usually picked next time round.
  findZig() {
    this.roads(); const g = this.g, G = g.g, W = G.w, at = (f, p) => f[p.y * W + p.x], cols = (r) => r.map((i) => [i % W, (i / W) | 0]);
    const all = this.wallRows(8).filter((r) => r.length >= 3); while (all.length > 40) all.splice(Math.floor(this.rnd() * all.length), 1);
    const test = (tiles) => { // extra steps for the average enemy with these tiles blocked, or -1 if it seals the road
      const b = g.blocked.slice(); for (const i of tiles) b[i] = 1;
      const f = SH.field(G, b, G.vault); if (G.spawns.some((p) => at(f, p) < 0)) return -1;
      if (G.oneWay) { const o = SH.field(G, b, G.exits); if (G.vault.some((p) => at(o, p) < 0)) return -1; }
      return G.spawns.reduce((a, p) => a + at(f, p) - at(g.fv, p), 0) / 10 / G.spawns.length;
    };
    const guns = g.towers.filter((t) => t.st.dmg > 0), seen = (r) => { const c = cols(r), x = c.reduce((a, q) => a + q[0], 0) / c.length, y = c.reduce((a, q) => a + q[1], 0) / c.length; return guns.filter((t) => Math.hypot(t.x - x, t.y - y) <= t.st.range + 1).reduce((a, t) => a + t.spent, 0); };
    const total = guns.reduce((a, t) => a + t.spent, 1), one = [];
    for (const full of all) for (const r of [full.slice(1), full.slice(0, -1)]) { const v = test(r); if (v >= 0) one.push({ r, v, near: 0.4 + seen(r) / total }); }
    one.sort((a, b) => b.v / b.r.length * b.near - a.v / a.r.length * a.near); let best = null, bs = 0.2; // a fifth of a step per tower: they are guns too
    for (const o of one.slice(0, 14)) {
      let v = o.v / o.r.length;
      for (const q of one) { // partners two to four tiles along, close enough for the same guns
        if (q === o) continue; const d = Math.min(...cols(o.r).flatMap(([x, y]) => cols(q.r).map(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y))))); if (d < 2 || d > 4) continue;
        v = Math.max(v, test([...o.r, ...q.r]) / (o.r.length + q.r.length));
      }
      if (v * o.near > bs) { bs = v * o.near; best = o.r; }
    }
    return best;
  }
  // Every short row of free tiles that joins two separate walls and crosses the road in use.
  wallRows(max) {
    const g = this.g, G = g.g, W = G.w, n = W * G.h, solid = (i) => !G.walk[i] || g.blocked[i], comp = new Int32Array(n).fill(-1);
    const near = (i) => { const x = i % W, y = (i / W) | 0, o = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && x + a >= 0 && y + b >= 0 && x + a < W && y + b < G.h) o.push(i + b * W + a); return o; };
    let c = 0; for (let i = 0; i < n; i++) if (solid(i) && comp[i] < 0) { const q = [i]; comp[i] = c; while (q.length) for (const j of near(q.pop())) if (solid(j) && comp[j] < 0) { comp[j] = c; q.push(j); } c++; }
    const road = new Set(this.pts.filter((p) => !p.out).map((p) => Math.floor(p.y) * W + Math.floor(p.x))), rows = new Map(), free = (i) => G.walk[i] && G.build[i] && !g.blocked[i];
    for (let k = 0; k < c; k++) { // spread out from each wall, up to 4 tiles, until another wall is touched
      const from = new Map(); let edge = []; for (let i = 0; i < n; i++) if (free(i) && near(i).some((j) => comp[j] === k)) { from.set(i, -1); edge.push(i); }
      for (let len = 1; len <= 4 && edge.length; len++) {
        const next = [];
        for (const i of edge) {
          if (near(i).some((j) => comp[j] >= 0 && comp[j] !== k)) { const r = []; for (let j = i; j >= 0; j = from.get(j)) r.push(j); if (r.some((j) => road.has(j))) rows.set(r.slice().sort((a, b) => a - b).join(), r); continue; }
          for (const j of near(i)) if (free(j) && !from.has(j)) { from.set(j, i); next.push(j); }
        }
        edge = next;
      }
    }
    return [...rows.values()];
  }
  // Upgrade the tower that is pulling its weight (kills, then position).
  chooseUpgrade() {
    const g = this.g; let best = null, bs = -1;
    for (const t of g.towers) {
      const d = g.C.towers[t.k], next = t.lvl + 1; if (next > SH.maxLevel(d)) continue;
      if (next === d.levels.length && !g.tech.has(t.k + '.3')) continue;
      const v = (1 + t.kills / (1 + t.spent / 100) + (d.kind === 'boost' || d.kind === 'pulse' ? 4 : t.k === this.eye ? 3 : 0)) * (1 - this.s.sloppy * this.rnd());
      if (v > bs) { bs = v; best = t; }
    }
    return best;
  }
  // Worth waiting? Never while a core is being carried off.
  hold() {
    const g = this.g, s = this.s; if (g.state !== 'wave' || g.wave >= g.waves.length || g.enemies.some((e) => e.carry)) return false;
    if (s.time && g.nextAt < 6 && g.interest() > 0) return true; // interest is about to be paid
    if (!s.bank) return false;
    const r = g.def.interest || g.C.rules.interest; if (!r || !r.rate || g.credits * r.rate > r.cap) return false; // over the cap, extra credits earn nothing
    const power = (w) => w.g.reduce((a, x) => { const d = g.C.enemies[x.e]; return a + x.n * (d.hp + (d.shield || 0)) * (1 + (d.armor || 0) / 12); }, 0) * (w.hp || 1);
    const need = Math.max(...g.waves.slice(Math.max(0, g.wave - 1), g.wave + 2).map(power)), have = g.towers.reduce((a, t) => a + t.spent, 0);
    return have > need * BANK * s.bank;
  }
  // How is it going? guns = robbed lately, maze = enemies are getting deep, save = nothing gets far.
  mood() {
    const g = this.g, G = g.g, at = (x, y) => g.fv[y * G.w + x], full = Math.max(...G.spawns.map((p) => at(p.x, p.y)));
    let deep = 0; for (const e of g.enemies) if (e.mode === 'in') deep = Math.max(deep, e.fly ? 1 - g.flightLeft(e) / G.flight[e.s || 0].in[0].left : 1 - at(e.tx, e.ty) / full);
    this.deep = Math.max(deep, (this.deep || 0) - 0.02); // remembers the last half minute or so
    if (g.vault < (this.had == null ? g.vault : this.had)) this.robbed = g.time; this.had = g.vault;
    if (g.wave < 2 || (this.robbed != null && g.time - this.robbed < 20)) return 'guns';
    return this.deep > 0.55 ? 'maze' : 'save';
  }
  // Weak players pick any card. Others want one for the towers they have spent most on, or a good all-round one.
  chooseCard(opts) {
    if (this.s.tier === 'low') return opts[Math.floor(this.rnd() * opts.length)];
    const g = this.g, all = g.towers.reduce((a, t) => a + t.spent, 0) || 1, share = (l) => g.towers.reduce((a, t) => a + (l.includes(t.k) ? t.spent : 0), 0) / all;
    const worth = (id) => { const c = g.C.cards[id]; return (c.worth || 0.3) * (c.for ? Math.min(1.2, share(c.for) * 3) : 1); };
    return opts.slice().sort((a, b) => worth(b) - worth(a))[0];
  }
  guns() { return this.g.towers.filter((t) => t.k !== this.wall && t.k !== this.eye).length; }
  // Called about once a second. Sticks to one goal and saves up for it.
  think() {
    const g = this.g;
    if (g.hold) g.answer(g.hold.kind === 'cards' ? this.chooseCard(g.hold.opts) : '');
    if (this.plan.moods) { this.now = this.mood(); this.s = { ...this.plan, ...this.plan.moods[this.now] }; }
    if (!this.hold()) for (let n = 0; n < 15; n++) {
      if (!this.goal && this.s.seal > this.sealed && !this.row.length && this.guns() >= 3) { this.sealed++; this.row = this.findSeal() || []; }
      if (!this.goal && this.s.zig && !this.row.length && this.guns() >= 5 && this.rows < (this.s.rows || 99) && this.noZig !== g.towers.length && this.rnd() < this.s.zig) { this.row = this.findZig() || []; if (this.row.length) this.rows++; else this.noZig = g.towers.length; }
      if (!this.goal && this.row.length) { // finish the row before anything else
        const i = this.row[0], x = i % g.g.w, y = (i / g.g.w) | 0, k = this.wall || this.kinds.filter((q) => g.C.towers[q].dmg > 0).sort((a, b) => g.C.towers[a].cost - g.C.towers[b].cost)[0];
        if (g.credits < SH.towerCost(g.C.towers[k], k, 0, g.tech, g.mods)) break;
        if (this.stuck > 10) { this.row = []; this.stuck = 0; continue; } // too busy there: give up on this row
        const why = SH.canBuild(g.g, g.blocked, x, y, g.busyTiles()); if (/enemy/.test(why)) { this.stuck++; break; }
        this.stuck = 0;
        this.row.shift(); if (!why) g.build(k, x, y); else this.row = why === 'occupied' ? this.row : []; continue;
      }
      if (!this.goal) {
        const up = this.guns() >= this.s.base && this.rnd() < this.s.up ? this.chooseUpgrade() : null;
        this.goal = up ? { up: up.id, k: up.k, fork: this.rnd() < 0.5 ? 'a' : 'b' } : { k: this.chooseKind() };
      }
      const o = this.goal, d = g.C.towers[o.k], t = o.up && g.towers.find((q) => q.id === o.up);
      if (g.credits < SH.towerCost(d, o.k, t ? t.lvl + 1 : 0, g.tech, g.mods)) break;
      this.goal = null;
      if (t) g.upgrade(t.id, o.fork);
      else { const p = this.chooseTile(o.k); if (p) g.build(o.k, p[0], p[1]); else { const u = this.chooseUpgrade(); if (!u) break; this.goal = { up: u.id, k: u.k, fork: 'a' }; } }
    }
    if (g.state === 'prep') g.callNext();
    else if (this.s.early && g.wave < g.waves.length && !g.spawnQ.length && g.enemies.length < 3 && g.vault >= g.coresTotal * 0.6) g.callNext();
  }
}
// The same seed always gives the same game, here and on the self-play page.
const rng = (seed) => { let s = (seed * 48271 + 11) % 2147483647 || 1; const f = () => (s = s * 16807 % 2147483647) / 2147483647; f(); f(); return f; };
// The overall score of a finished game, used by the engine and the self-play page: cores kept (100 each, as if every
// vault held 20), credits left in the bank (up to 500, only if the vault held), and 50 per wave cleared.
function score(g) {
  const held = g.state === 'won', cores = held ? Math.round(g.vault / g.coresTotal * 20 * 100) : 0, money = held ? Math.min(500, g.credits) : 0, waves = (held ? g.waves.length : Math.max(0, g.wave - 1)) * 50;
  return { total: cores + money + waves, cores, money, waves };
}
module.exports = { STRATEGIES, Bot, rng, score };
