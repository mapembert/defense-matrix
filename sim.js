// The authoritative game simulation (runs on the server, one Game per player for now).
// Enemies walk from a spawn to the vault, grab cores, and carry them back out.
// A killed carrier drops its cores, which float home unless another enemy picks them up.
'use strict';
const SH = require('./public/shared.js');
const { endlessWave } = require('./content.js');
const DT = 1 / SH.TICK;
const CORE_FLOAT = 1.2;   // tiles/s a dropped core drifts back to the vault
const GRAB = 0.5;          // tiles: how close an enemy must be to pick up a floating core
const SHIELD_WAIT = 2.5;   // seconds without damage before a shield regenerates
const SLOW_TIME = 1.2;

class Game {
  // C = content (content.js load()); opt = { credits, god, test, save, cores, waves, startWave, tech (research node ids), techSpent }
  constructor(C, mapId, opt = {}) {
    const def = C.maps[mapId]; if (!def) throw new Error('unknown map ' + mapId);
    this.C = C; this.def = def; this.mapId = mapId; this.opt = opt;
    this.g = SH.parseMap(def);
    this.blocked = new Uint8Array(this.g.w * this.g.h);
    this.towers = []; this.enemies = []; this.floating = []; this.shells = []; this.spawnQ = []; this.fx = [];
    const sv = opt.save || {}; // a resumed game keeps the research it started with
    this.tech = new Set(opt.tech || sv.tech || []); this.techSpent = opt.techSpent || sv.techSpent || 0;
    this.credits = opt.credits != null ? opt.credits : def.credits + (this.tech.has('log2') ? 100 : this.tech.has('log1') ? 50 : 0);
    this.coresTotal = opt.cores || def.cores || 20; this.vault = this.coresTotal; this.lost = 0;
    this.waves = opt.waves || def.waves; this.baseWaves = this.waves.length; this.wave = Math.min(opt.startWave || 0, this.waves.length - 1); this.nextAt = 0;
    this.time = 0; this.speed = 1; this.paused = false; this.state = 'prep';
    this.interestPaid = 0; this.kills = 0; this.earned = 0; this.leaked = 0; this.nid = 1; this.ver = 1;
    this.god = !!opt.god; this.test = opt.test || null;
    this.zones = []; this.mines = []; this.buffVer = -1;
    // live = played by a person: boss warnings, slow motion and rewind points. cards = offer upgrade cards (the balance bots get these too).
    this.live = !!opt.live; this.cardsOn = !!(opt.live || opt.cards); this.cards = []; this.offered = -1; this.mods = SH.cardMods(C.cards, [], C.maps[mapId].twist);
    this.hold = null; // the game waits for an answer: { kind: 'cards', opts } or { kind: 'boss', ... }
    this.warned = new Set(); this.marks = []; this.leaks = []; this.slowmo = 0; this.rewound = false;
    this.built = new Set(); this.peakTowers = 0; this.peakLvl = 0; this.earlyCalls = 0; // for map challenges
    this.endless = null; // set by keepPlaying() after a win: { earned, score, medal, ch } as they stood at the win
    this.run = sv.run || opt.run || Date.now().toString(36) + Math.random().toString(36).slice(2, 8); // one leaderboard entry per run
    this.onWave = null; this.onEnd = null; // hooks set by the server (autosave, scores)
    if (opt.save) this.restore(opt.save);
    this.refield();
  }

  // ---------- fields and building ----------
  refield() {
    this.fv = SH.field(this.g, this.blocked, this.g.vault);
    this.fe = SH.field(this.g, this.blocked, this.g.exits);
    this.ver++;
  }
  busyTiles() {
    const s = new Set();
    for (const e of this.enemies) if (!e.fly) { s.add(e.ty * this.g.w + e.tx); s.add(Math.floor(e.y) * this.g.w + Math.floor(e.x)); }
    return s;
  }
  build(k, x, y) {
    const d = this.C.towers[k]; if (!d) return 'unknown tower';
    if (this.over()) return 'game over';
    const cost = SH.towerCost(d, k, 0, this.tech, this.mods);
    if (this.credits < cost) return 'not enough credits';
    const why = SH.canBuild(this.g, this.blocked, x, y, this.busyTiles()); if (why) return why;
    this.credits -= cost;
    const t = this.addTower({ k, x, y, lvl: 0, aim: 'first', spent: cost });
    this.refield();
    this.fx.push(['build', x, y]);
    return '';
  }
  addTower(o) { // o = { k, x, y, lvl, fork, aim, spent, kills }
    const t = { id: this.nid++, k: o.k, x: o.x, y: o.y, lvl: o.lvl || 0, fork: o.fork || '', aim: o.aim || 'first', spent: o.spent, kills: o.kills || 0,
      cd: 0, ang: -Math.PI / 2, heat: 0, coolT: 0, shots: 0, bd: 1, br: 1, ba: 1, bR: 1 };
    this.restat(t); this.towers.push(t); this.blocked[t.y * this.g.w + t.x] = 1; this.track(t);
    return t;
  }
  restat(t) { // cache a tower's stats (level, fork, research)
    t.st = SH.towerStats(this.C.towers[t.k], t.lvl, t.fork, this.tech.has(t.k + '.4'));
    SH.cardStats(t.st, t.k, this.mods);
    if (this.tech.has('spot')) t.st.range *= 1.05;
    this.ver++;
  }
  track(t) { this.built.add(t.k); this.peakTowers = Math.max(this.peakTowers, this.towers.length); this.peakLvl = Math.max(this.peakLvl, t.lvl + 1); }
  rank(t) { return !this.tech.has('vet') ? 0 : t.kills >= 200 ? 3 : t.kills >= 75 ? 2 : t.kills >= 25 ? 1 : 0; }
  upgrade(id, fork) { // fork ('a' or 'b') is needed for the Level 4 step
    const t = this.towers.find((t) => t.id === id); if (!t) return 'no tower';
    if (this.over()) return 'game over';
    const d = this.C.towers[t.k], next = t.lvl + 1;
    if (next > SH.maxLevel(d)) return 'max level';
    if (next === d.levels.length) {
      if (!this.tech.has(t.k + '.3')) return 'Level 4 is locked: unlock it in Research';
      if (fork !== 'a' && fork !== 'b') return 'pick a Level 4 fork';
    }
    const cost = SH.towerCost(d, t.k, next, this.tech, this.mods);
    if (this.credits < cost) return 'not enough credits';
    this.credits -= cost; t.lvl = next; t.spent += cost; if (next === d.levels.length) t.fork = fork;
    this.restat(t); this.track(t); this.fx.push(['up', t.x, t.y]); return '';
  }
  sell(id) {
    const i = this.towers.findIndex((t) => t.id === id); if (i < 0) return 'no tower';
    const t = this.towers[i];
    this.credits += this.refund(t);
    this.towers.splice(i, 1); this.blocked[t.y * this.g.w + t.x] = 0; this.refield();
    this.fx.push(['sell', t.x, t.y]); return '';
  }
  refund(t) { return this.state === 'prep' && this.wave === 0 ? t.spent : Math.floor(t.spent * Math.max(this.mods.rule.refund || 0, this.tech.has('salvage') ? 0.85 : SH.SELL)); } // full refund before wave 1
  setAim(id, mode) {
    const t = this.towers.find((t) => t.id === id);
    if (t && SH.AIMS.includes(mode)) { t.aim = mode; this.ver++; }
  }

  // ---------- waves ----------
  callNext() { // start the next wave now; early calls pay a bonus for the time skipped
    if (this.over() || this.hold || this.wave >= this.waves.length) return;
    if (this.state === 'wave') {
      this.earlyCalls++;
      const b = Math.round(this.nextAt * (this.def.earlyBonus || 3) * (this.tech.has('early') ? 1.25 : 1));
      if (b > 0) { this.credits += b; this.fx.push(['bonus', b]); }
    }
    this.startWave();
  }
  // ---------- endless: play on after a win ----------
  keepPlaying() {
    if (this.state !== 'won') return 'win first';
    this.endless = { earned: this.earned, score: this.score, medal: this.medal, ch: this.challenges() };
    this.state = 'prep'; this.paused = false; this.growWaves(); this.ver++;
    return '';
  }
  growWaves() { // keep the next few waves ready (the preview and boss warnings look ahead); each builds on the one before
    const base = this.waves.slice(0, this.baseWaves);
    if (this.waves.length === this.baseWaves) this.waves = base.slice(); // never add to the shared map data
    while (this.waves.length < this.wave + 5)
      this.waves.push(endlessWave(this.def, base, this.C.enemies, this.waves.length - this.baseWaves + 1, this.waves[this.waves.length - 1]));
  }
  // ---------- questions before a wave: pick a card, or a boss is on its way ----------
  ask(i) {
    if (this.cardsOn && i > 0 && i % 3 === 0 && this.offered < i) {
      this.offered = i; const opts = this.offer(i); if (opts.length) { this.hold = { kind: 'cards', opts }; return true; }
    }
    if (this.live) for (let j = i; j <= i + 3 && j < this.waves.length; j++) {
      if (this.warned.has(j)) continue;
      const w = this.waves[j], b = w.g.find((x) => this.C.enemies[x.e].boss); if (!b) continue;
      this.warned.add(j); const d = this.C.enemies[b.e];
      this.hold = { kind: 'boss', e: b.e, n: b.n, wave: j + 1, in: j - i, hp: Math.round(d.hp * (w.hp || 1)), armor: d.armor || 0, carry: d.carry || 1 }; return true;
    }
    return false;
  }
  // Three different cards. The same run and wave always give the same three, so quitting or rewinding can't reroll them.
  offer(i) {
    let seed = i * 7919 + 17; for (const c of this.run) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
    const rnd = () => (seed = (seed || 1) * 16807 % 2147483647) / 2147483647, W = { common: 6, rare: 3, prototype: 1 }, own = new Set(this.towers.map((t) => t.k)), out = []; rnd(); rnd();
    const pool = Object.entries(this.C.cards || {}).filter(([id, c]) => !this.cards.includes(id) && !(c.effect.rule && c.effect.rule.refund <= this.mods.rule.refund) && (c.needs !== 'lost' || this.lost > 0) && (c.needs !== 'lvl4' || [...this.tech].some((n) => /\.3$/.test(n))))
      .map(([id, c]) => [id, W[c.tier] * (!c.for ? 1 : c.for.some((k) => own.has(k)) ? 1.8 : 0.35)]);
    while (out.length < 3 && pool.length) {
      let x = rnd() * pool.reduce((a, p) => a + p[1], 0), k = 0; while (k < pool.length - 1 && (x -= pool[k][1]) > 0) k++;
      out.push(pool.splice(k, 1)[0][0]);
    }
    return out;
  }
  answer(id) { // a card id, or anything to carry on after a boss warning
    const h = this.hold; if (!h || this.over()) return 'nothing to answer';
    if (h.kind === 'cards') { if (!h.opts.includes(id)) return 'pick one of the cards'; this.takeCard(id); }
    this.hold = null; this.startWave(); return '';
  }
  takeCard(id) {
    const e = this.C.cards[id].effect; this.cards.push(id); this.mods = SH.cardMods(this.C.cards, this.cards, this.def.twist);
    if (e.credits) this.credits += e.credits + (e.perWave || 0) * this.wave;
    if (e.restore) { const n = Math.min(e.restore, this.lost); this.lost -= n; this.vault += n; }
    for (const t of this.towers) this.restat(t);
    this.ver++; this.fx.push(['card', id]);
  }
  preview(n = 4) { // what the next waves hold: [{ wave, g: [[enemy, how many]], hp, boss }]
    return this.waves.slice(this.wave, this.wave + n).map((w, k) => {
      const c = {}; for (const x of w.g) c[x.e] = (c[x.e] || 0) + x.n;
      return { wave: this.wave + k + 1, g: Object.entries(c), hp: w.hp || 1, boss: w.g.some((x) => this.C.enemies[x.e].boss) };
    });
  }
  interest() { // what the unspent credits earn when the next wave starts
    const r = this.def.interest || (this.C.rules && this.C.rules.interest); if (!r || !(r.rate > 0)) return 0;
    const x = this.mods.rule.interest || 1; return Math.min(r.cap != null ? r.cap * x : Infinity, Math.floor(this.credits * r.rate * x));
  }
  startWave() {
    if (this.endless) this.growWaves();
    const i = this.wave, w = this.waves[i];
    if (this.ask(i)) return; // answer() comes back here
    if (this.live && !this.test) this.marks.push(this.save(i));
    if (this.onWave) this.onWave(i); // autosave at the start of each wave
    // after the autosave, so quitting and resuming a wave can't pay it twice
    const paid = i > 0 ? this.interest() : 0; this.credits += paid; this.interestPaid += paid;
    this.wave++; this.state = 'wave'; this.nextAt = w.next || this.def.interval || 28;
    const ns = this.g.spawns.length; let rr = 0;
    for (const gr of w.g) for (let k = 0; k < gr.n; k++)
      this.spawnQ.push({ at: this.time + (gr.at || 0) + k * (gr.gap || 1), e: gr.e, s: gr.s != null ? gr.s % ns : rr++ % ns, hp: w.hp || 1 });
    this.spawnQ.sort((a, b) => a.at - b.at);
    if (this.endless) this.growWaves();
    this.fx.push(['wave', this.wave, this.endless ? 0 : this.waves.length, paid]);
  }
  spawn(q) {
    const d = this.C.enemies[q.e], s = this.g.spawns[q.s], hp = Math.round(d.hp * q.hp);
    this.enemies.push({
      id: this.nid++, k: q.e, d, x: s.x + 0.5, y: s.y + 0.5, tx: s.x, ty: s.y, hp, maxhp: hp,
      sh: d.shield || 0, maxsh: d.shield || 0, shT: 0, fly: !!d.fly, carry: 0, mode: 'in', s: q.s, leg: 'in', pi: 0, slowT: 0, slowF: 0, idle: 0,
      burn: 0, burnT: 0, burnSrc: null, vuln: 0, vulnT: 0, stunT: 0, groundT: 0, freeze: 0, freezeT: 0, cold: 0,
    });
  }

  // ---------- the tick ----------
  update() { // called SH.TICK times a second by the server
    if (this.paused || this.hold || this.over()) return;
    if (this.slowmo > 0) { this.slowmo--; return this.step(DT * 0.25); }
    for (let i = 0; i < this.speed; i++) { this.step(DT); if (this.over()) break; }
  }
  step(dt) {
    if (this.hold) return;
    this.time += dt;
    if (this.state === 'wave' && this.wave < this.waves.length) { this.nextAt -= dt; if (this.nextAt <= 0) { this.startWave(); if (this.hold) return; } }
    while (this.spawnQ.length && this.spawnQ[0].at <= this.time) this.spawn(this.spawnQ.shift());
    for (const e of this.enemies) { this.status(e, dt); if (!e.gone) this.moveEnemy(e, dt); }
    this.enemies = this.enemies.filter((e) => !e.gone);
    if (this.buffVer !== this.ver) this.buffs();
    this.radar();
    for (const t of this.towers) this.towerTick(t, dt);
    for (const s of this.shells) if ((s.t -= dt) <= 0) this.explode(s);
    this.shells = this.shells.filter((s) => s.t > 0);
    for (const z of this.zones) { z.t -= dt; for (const e of this.enemies) if (!this.isAir(e) && Math.hypot(e.x - z.x, e.y - z.y) <= z.r) this.hurt(e, z.dps * dt, 'fire', z.src); }
    this.zones = this.zones.filter((z) => z.t > 0);
    for (const m of this.mines) { m.t -= dt; if (m.t > 0 && this.enemies.some((e) => !e.gone && !this.isAir(e) && Math.hypot(e.x - m.x, e.y - m.y) < 0.45)) { m.t = 0; this.pop(m); } }
    if (this.mines.length) this.mines = this.mines.filter((m) => m.t > 0);
    this.enemies = this.enemies.filter((e) => !e.gone);
    this.floatCores(dt);
    this.checkEnd();
  }

  // timers on an enemy: burning, exposed (takes more damage), stunned or frozen, grounded (a flyer ground towers can hit)
  status(e, dt) {
    if (e.burnT > 0) { e.burnT -= dt; this.hurt(e, e.burn * dt, 'fire', e.burnSrc); }
    if (e.vulnT > 0) e.vulnT -= dt;
    if (e.groundT > 0) e.groundT -= dt;
    if (e.freezeT > 0) { e.freezeT -= dt; e.cold += dt; if (e.cold >= 3 && !e.d.boss) { e.stunT = Math.max(e.stunT, e.freeze); e.cold = 0; } } else e.cold = 0;
  }
  isAir(e) { return e.fly && !(e.groundT > 0); }
  moveEnemy(e, dt) {
    if (e.slowT > 0) e.slowT -= dt;
    if (e.maxsh) { if (e.shT > 0) e.shT -= dt; else if (e.sh < e.maxsh) e.sh = Math.min(e.maxsh, e.sh + e.maxsh * 0.25 * dt); }
    if (e.stunT > 0) { e.stunT -= dt; return; }
    let rem = e.d.speed * (e.slowT > 0 ? 1 - e.slowF : 1) * dt;
    if (e.mode === 'circle') this.circle(e, rem, dt);
    else if (e.fly) {
      const p = this.flight(e);
      while (rem > 1e-9) {
        const q = p[e.pi], dx = q.x - e.x, dy = q.y - e.y, dist = Math.hypot(dx, dy);
        if (dist > rem) { e.x += dx / dist * rem; e.y += dy / dist * rem; break; }
        e.x = q.x; e.y = q.y; rem -= dist;
        if (e.pi === p.length - 1) { if (e.mode === 'in') this.reachVault(e); else this.leave(e); break; }
        e.pi++;
      }
    } else {
      for (let guard = 0; rem > 1e-6 && guard < 4; guard++) {
        const cx = e.tx + 0.5, cy = e.ty + 0.5, dx = cx - e.x, dy = cy - e.y, dist = Math.hypot(dx, dy);
        if (dist > rem) { e.x += dx / dist * rem; e.y += dy / dist * rem; break; }
        e.x = cx; e.y = cy; rem -= dist;
        const i = e.ty * this.g.w + e.tx;
        if (e.mode === 'in' && this.fv[i] === 0) { this.reachVault(e); if (e.mode === 'circle') break; }
        if (e.mode === 'out' && this.fe[i] === 0) { this.leave(e); return; }
        const n = SH.nextStep(this.g, this.blocked, e.mode === 'in' ? this.fv : this.fe, e.tx, e.ty);
        if (!n) break;
        e.tx = n.x; e.ty = n.y;
      }
    }
    if (!e.carry && !e.gone) for (const c of this.floating) if (!c.taken && Math.hypot(c.x - e.x, c.y - e.y) < GRAB) {
      c.taken = true; e.carry = 1; e.mode = 'out'; this.fx.push(['steal', e.x, e.y]); break;
    }
  }
  // A flyer's route for what it's doing now. One that changes its mind part-way joins the new route at the closest point.
  flight(e) {
    const f = this.g.flight[e.s || 0], p = e.mode === 'out' ? f.out : f.in;
    if (e.leg !== e.mode) {
      e.leg = e.mode; e.pi = 0; let bd = Infinity;
      p.forEach((q, i) => { const d = Math.hypot(q.x - e.x, q.y - e.y); if (d < bd - 1e-9) { bd = d; e.pi = i; } });
    }
    return p;
  }
  // tiles a flyer still has to go on its route
  flightLeft(e) { if (e.mode === 'circle') return 0; const q = this.flight(e)[e.pi]; return q.left + Math.hypot(q.x - e.x, q.y - e.y); }
  reachVault(e) {
    const take = Math.min(e.d.carry || 1, this.vault);
    if (take > 0) { this.vault -= take; e.carry = take; e.mode = 'out'; this.fx.push(['steal', e.x, e.y]); return; }
    // empty vault: circle it for a while in case a dropped core floats home, then leave with nothing
    const v = this.g.vaultCenter; e.mode = 'circle'; e.circT = this.C.rules && this.C.rules.circle != null ? this.C.rules.circle : 5; e.circA = Math.atan2(e.y - v.y, e.x - v.x);
  }
  circle(e, rem, dt) {
    if (this.vault > 0) return this.reachVault(e);
    if ((e.circT -= dt) <= 0) { e.mode = 'out'; return; }
    // walkers stay on the vault's own tiles, so they never cross a tower built beside it; flyers swing wider
    const V = this.g.vault, span = (k) => Math.max(...V.map((t) => t[k])) - Math.min(...V.map((t) => t[k])) + 1, v = this.g.vaultCenter;
    const r = Math.min(span('x'), span('y')) * 0.45 + (e.fly ? 0.6 : 0);
    e.circA += rem / r;
    const dx = v.x + Math.cos(e.circA) * r - e.x, dy = v.y + Math.sin(e.circA) * r - e.y, d = Math.hypot(dx, dy), s = Math.min(d, rem * 1.5);
    if (d > 1e-6) { e.x += dx / d * s; e.y += dy / d * s; }
  }
  leave(e) {
    e.gone = true;
    if (!e.carry) return;
    this.leaked++;
    if (this.god) { this.vault += e.carry; this.fx.push(['ret', e.carry]); }
    else { this.lost += e.carry; this.leaks.push([this.wave, e.k, e.s || 0, e.carry]); this.fx.push(['escape', e.x, e.y, e.carry]); }
  }
  floatCores(dt) {
    const v = this.g.vaultCenter;
    for (const c of this.floating) {
      if (c.taken) continue;
      const dx = v.x - c.x, dy = v.y - c.y, d = Math.hypot(dx, dy), s = CORE_FLOAT * (this.tech.has('drones') ? 1.3 : 1) * (this.mods.rule.coreSpeed || 1) * dt;
      if (d <= s) { c.taken = true; this.vault++; this.fx.push(['ret', 1]); } else { c.x += dx / d * s; c.y += dy / d * s; }
    }
    this.floating = this.floating.filter((c) => !c.taken);
  }

  // ---------- damage ----------
  // type = damage type (SH.TYPES: how armour and shields count). src = the tower, for kill credit.
  // o = { ap (armour ignored), shieldMult, shieldLock (s before a shield may recharge) }
  hurt(e, dmg, type, src, o) {
    if (e.gone || !(dmg > 0)) return;
    const m = SH.TYPES[type] || SH.TYPES.kinetic;
    if (e.vulnT > 0) dmg *= 1 + e.vuln;
    const R = this.mods.rule; // cards
    if (R.slowedDmg && e.slowT > 0) dmg *= 1 + R.slowedDmg;
    if (R.bossDmg && e.d.boss) dmg *= 1 + R.bossDmg;
    if (R.lostDmg) dmg *= 1 + Math.min(0.24, R.lostDmg * this.lost);
    if (e.sh > 0) { const mul = (o && o.shieldMult) || m.sh, a = Math.min(e.sh, dmg * mul); e.sh -= a; dmg -= a / mul; }
    if (e.maxsh) e.shT = Math.max(e.shT, (o && o.shieldLock) || SHIELD_WAIT);
    if (dmg > 1e-9) { const arm = Math.max(0, (e.d.armor || 0) * m.arm - ((o && o.ap) || 0)); e.hp -= Math.max(dmg * 0.25, dmg - arm); }
    if (e.hp <= 0) this.kill(e, src);
  }
  kill(e, src) {
    if (e.gone) return;
    e.gone = true; this.kills++;
    if (src) { const r = this.rank(src); src.kills++; if (this.rank(src) !== r) { this.ver++; this.fx.push(['rank', src.id]); } }
    const b = Math.round((e.d.bounty || 0) * (1 + (this.mods.rule.bounty || 0))); this.credits += b; this.earned += b;
    if (e.carry && e.mode === 'out') { // a thief stopped within 3 tiles of getting away; last = it had the only cores left
      const left = e.fly ? this.flightLeft(e) : this.fe[e.ty * this.g.w + e.tx] / 10, last = this.vault === 0 && this.coresLeft() === e.carry;
      if (left <= 3 || last) { this.fx.push(['rescue', e.x, e.y, e.carry, last ? 1 : 0]); if (last && this.live) this.slowmo = 24; }
    }
    if (e.d.boss) { this.fx.push(['bossdown', e.x, e.y, e.k]); if (this.live) this.slowmo = 45; }
    for (let i = 0; i < e.carry; i++) this.floating.push({ x: e.x + (i ? 0.2 : 0), y: e.y });
    this.fx.push(['die', e.x, e.y, e.k, e.carry]);
  }

  // ---------- towers ----------
  // Boost relays and Amplifier fields lift the towers around them (the best of each kind counts; they don't stack).
  buffs() {
    this.buffVer = this.ver;
    for (const t of this.towers) { t.bd = 1; t.br = 1; t.ba = 1; t.bR = 1; }
    for (const b of this.towers) {
      const kind = this.C.towers[b.k].kind, fx = b.st.fx;
      if (kind !== 'boost' && !fx.rateAura) continue;
      for (const t of this.towers) {
        if (t === b || Math.hypot(t.x - b.x, t.y - b.y) > b.st.range + 0.01 || this.C.towers[t.k].kind === 'boost') continue;
        if (kind === 'boost') {
          t.bd = Math.max(t.bd, 1 + b.st.boost);
          if (fx.rateBoost) t.br = Math.max(t.br, 1 + fx.rateBoost);
          if (fx.rangeBoost) t.bR = Math.max(t.bR, 1 + fx.rangeBoost);
        } else t.ba = Math.max(t.ba, 1 + fx.rateAura);
      }
    }
  }
  // A radar tower (kind 'radar') exposes flyers within its range (rules.coreGlow: so does carrying a core); towers with `airExposed` can hit exposed flyers only.
  radar() {
    const R = this.towers.filter((t) => this.C.towers[t.k].kind === 'radar');
    for (const e of this.enemies) if (e.fly) {
      e.seen = !!(this.C.rules && this.C.rules.coreGlow && e.carry);
      for (const t of R) if (Math.hypot(t.x + 0.5 - e.x, t.y + 0.5 - e.y) <= t.st.range * t.bR) {
        e.seen = true; const v = t.st.fx.lock; if (v) { e.vuln = Math.max(e.vulnT > 0 ? e.vuln : 0, v); e.vulnT = 0.2; } // Target Lock
      }
    }
  }
  towerTick(t, dt) {
    const d = this.C.towers[t.k], s = t.st, fx = s.fx, tx = t.x + 0.5, ty = t.y + 0.5;
    if (d.kind === 'boost' || d.kind === 'radar' || d.kind === 'wall') return; // no gun
    const range = s.range * t.bR, rate = s.rate * t.br * t.ba, dmg = s.dmg * t.bd * (1 + 0.05 * this.rank(t)), type = d.type || 'kinetic';
    const o = { ap: fx.ap, shieldMult: fx.shieldMult, shieldLock: fx.shieldLock };
    if (t.cd > 0) t.cd -= dt;
    if (t.coolT > 0) t.coolT -= dt;
    // flyers need an anti-air tower, unless grounded; anti-air towers can still hit grounded flyers
    const can = (e) => !e.gone && (this.isAir(e) ? d.air || (d.airExposed && e.seen) : d.ground || (d.air && e.fly) || fx.groundFrac > 0);
    const inRange = (e) => { const r = Math.hypot(e.x - tx, e.y - ty); return r <= range && r >= (d.min || 0); };
    if (d.kind === 'pulse') {
      if (t.cd > 0) return;
      const hit = this.enemies.filter((e) => can(e) && inRange(e)); if (!hit.length) return;
      t.cd = 1 / rate;
      for (const e of hit) {
        e.slowF = e.slowT > 0 ? Math.max(e.slowF, s.slow) : s.slow; e.slowT = SLOW_TIME;
        if (fx.freeze) { e.freeze = fx.freeze; e.freezeT = SLOW_TIME; }
        if (fx.vuln) { e.vuln = Math.max(e.vulnT > 0 ? e.vuln : 0, fx.vuln); e.vulnT = SLOW_TIME; }
        this.hurt(e, dmg, type, t, o);
      }
      this.fx.push(['pulse', t.id, Math.round(range * 100) / 100]);
      return;
    }
    if (d.kind === 'scatter') { // a ring of small bombs thrown all round the tower; the ring turns a little each time
      if (t.cd > 0 || !this.enemies.some((e) => can(e) && inRange(e))) return;
      t.cd = 1 / rate; t.shots++; const f = d.flight || 0.45, pts = [], n = Math.round(s.bombs);
      for (let i = 0; i < n; i++) {
        const a = (i + t.shots * 0.38) * 6.2832 / n, r = range * (i % 2 ? 0.85 : 0.45), x = Math.round((tx + Math.cos(a) * r) * 100) / 100, y = Math.round((ty + Math.sin(a) * r) * 100) / 100;
        this.shells.push({ x, y, t: f, r: s.splash, dmg, src: t, small: true, stun: fx.stun || 0, mines: fx.mines || 0 }); pts.push(x, y);
      }
      this.fx.push(['scatter', t.id, f, pts]);
      return;
    }
    const target = this.pickTarget(t, this.enemies.filter((e) => can(e) && inRange(e)), tx, ty);
    if (!target) { t.heat = Math.max(0, t.heat - dt); return; }
    // Swing the gun round (s.turn degrees a second; none = instant). It fires once it points close enough.
    const at = d.kind === 'shell' && s.lead ? this.ahead(target, d.flight || 1) : target, want = Math.atan2(at.y - ty, at.x - tx);
    const diff = Math.atan2(Math.sin(want - t.ang), Math.cos(want - t.ang)), step = s.turn ? s.turn * Math.PI / 180 * dt : Infinity;
    if (Math.abs(diff) <= step) t.ang = want;
    else {
      t.ang += Math.sign(diff) * step; t.ang = Math.atan2(Math.sin(t.ang), Math.cos(t.ang));
      if (Math.abs(diff) - step > (d.kind === 'flame' ? fx.cone || 0.5 : 0.1)) { t.heat = Math.max(0, t.heat - dt); return; }
    }
    if (fx.overheat) { // Overdrive: fires until it overheats, then cools down
      if (t.coolT > 0) return;
      t.heat += dt;
      if (t.heat >= fx.overheat) { t.heat = 0; t.coolT = 1.5; this.fx.push(['heat', t.id]); return; }
    }
    if (t.cd > 0) return;
    t.cd = 1 / rate;
    const ux = Math.cos(want), uy = Math.sin(want);
    const along = (e) => (e.x - tx) * ux + (e.y - ty) * uy, off = (e) => Math.abs((e.y - ty) * ux - (e.x - tx) * uy);
    if (d.kind === 'shot') {
      let hits = [target];
      if (fx.pierce) { const p0 = along(target); hits = hits.concat(this.enemies.filter((e) => e !== target && can(e) && along(e) > p0 && along(e) < range + 1 && off(e) < 0.45).sort((a, b) => along(a) - along(b)).slice(0, fx.pierce)); }
      for (const e of hits) { this.hurt(e, dmg, type, t, o); if (fx.expose && !e.gone) { e.vuln = Math.max(e.vulnT > 0 ? e.vuln : 0, fx.expose); e.vulnT = 2; } }
      const end = hits[hits.length - 1];
      this.fx.push(['shot', t.id, end.x, end.y]);
    } else if (d.kind === 'flak') {
      this.fx.push(['flak', t.id, target.x, target.y, s.splash]);
      for (const e of this.enemies) if (!e.gone && Math.hypot(e.x - target.x, e.y - target.y) <= s.splash) {
        if (e.fly) { this.hurt(e, dmg, type, t, o); if (fx.grounds && !e.gone) e.groundT = Math.max(e.groundT, fx.grounds); }
        else if (fx.groundFrac) this.hurt(e, dmg * fx.groundFrac, type, t, o);
      }
    } else if (d.kind === 'shell') {
      const f = d.flight || 1;
      this.shells.push({ x: at.x, y: at.y, t: f, r: s.splash, dmg, src: t, burnDps: fx.burnDps || 0, burnT: fx.burnT || 0, cluster: fx.cluster || 0, cdmg: fx.clusterDmg || 0 });
      this.fx.push(['shell', t.id, at.x, at.y, f]);
    } else if (d.kind === 'rail') { // pierces everything on the line out to full range
      const w = fx.width || 0.4;
      for (const e of this.enemies) if (can(e) && along(e) > (d.min || 0) && along(e) < range && off(e) < w) {
        this.hurt(e, dmg * (e.d.boss && fx.bossMult ? fx.bossMult : 1), type, t, o);
        if (fx.execute && !e.gone && !e.d.boss && e.hp / e.maxhp < fx.execute) { this.fx.push(['exec', e.x, e.y]); this.kill(e, t); }
      }
      this.fx.push(['rail', t.id, tx + ux * range, ty + uy * range, w]);
    } else if (d.kind === 'chain') {
      const pts = [tx, ty], hit = new Set(), fall = fx.falloff != null ? fx.falloff : 0.75;
      const stun = fx.stunEvery && ++t.shots % fx.stunEvery === 0;
      let cur = target, dd = dmg;
      for (let j = 0; j <= s.chain && cur; j++) {
        hit.add(cur); pts.push(cur.x, cur.y); this.hurt(cur, dd, type, t, o); dd *= fall;
        if (stun && !cur.gone && !cur.d.boss) cur.stunT = Math.max(cur.stunT, 0.3);
        let nb = null, nd = 1.8; for (const e of this.enemies) if (can(e) && !hit.has(e)) { const r = Math.hypot(e.x - cur.x, e.y - cur.y); if (r < nd) { nd = r; nb = e; } }
        cur = nb;
      }
      this.fx.push(['chain', pts.map((v) => Math.round(v * 100))]);
    } else if (d.kind === 'flame') { // a cone ahead (Firestorm: all around); sets enemies burning
      const cone = fx.cone || 0.5;
      for (const e of this.enemies) {
        if (!can(e) || !inRange(e)) continue;
        const da = Math.atan2(e.y - ty, e.x - tx) - t.ang;
        if (Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) > cone && Math.hypot(e.x - tx, e.y - ty) > 0.5) continue;
        this.hurt(e, dmg, type, t, o);
        if (!e.gone) { e.burn = Math.max(e.burnT > 0 ? e.burn : 0, s.burn * t.bd); e.burnT = fx.burnT || 2; e.burnSrc = t; }
      }
      this.fx.push(['flame', t.id, Math.round(t.ang * 100), Math.round(range * 100), Math.round(cone * 100)]);
    }
  }
  // Where an enemy will be in `time` seconds if nothing else happens to it: it follows its route, allowing for slow and stun.
  ahead(e, time) {
    if (e.mode === 'circle') return e;
    time -= Math.max(0, e.stunT || 0); if (time <= 0) return e;
    const slow = Math.min(time, Math.max(0, e.slowT || 0)); let rem = e.d.speed * (time - slow * (e.slowF || 0)), x = e.x, y = e.y;
    const go = (qx, qy) => { const dx = qx - x, dy = qy - y, r = Math.hypot(dx, dy); if (r > rem) { x += dx / r * rem; y += dy / r * rem; rem = 0; return false; } x = qx; y = qy; rem -= r; return true; };
    if (e.fly) { const p = this.flight(e); for (let i = e.pi; i < p.length && go(p[i].x, p[i].y); i++); return { x, y }; }
    const f = e.mode === 'in' ? this.fv : this.fe; let cx = e.tx, cy = e.ty;
    for (let k = 0; k < 40 && go(cx + 0.5, cy + 0.5); k++) {
      if (f[cy * this.g.w + cx] === 0) break;
      const n = SH.nextStep(this.g, this.blocked, f, cx, cy); if (!n) break; cx = n.x; cy = n.y;
    }
    return { x, y };
  }
  pickTarget(t, list, tx, ty) {
    if (!list.length) return null;
    const danger = (e) => { // lower = closer to costing you a core
      if (e.fly) return (e.carry ? -1e6 : 0) + this.flightLeft(e) * 10;
      const i = e.ty * this.g.w + e.tx; return e.carry ? -1e6 + this.fe[i] : this.fv[i];
    };
    let key;
    if (t.aim === 'strong') key = (e) => -(e.hp + e.sh);
    else if (t.aim === 'last') key = (e) => -danger(e);
    else if (t.aim === 'fast') key = (e) => -e.d.speed * (e.slowT > 0 ? 1 - e.slowF : 1) + danger(e) * 1e-6;
    else if (t.aim === 'near') key = (e) => Math.hypot(e.x - tx, e.y - ty);
    else if (t.aim === 'air') key = (e) => (e.fly ? -1e7 : 0) + danger(e);
    else key = danger;
    let best = null, bk = Infinity; for (const e of list) { const k = key(e); if (k < bk) { bk = k; best = e; } }
    return best;
  }
  pop(s) { // a small bomb or a mine going off. Returns how many it hit
    let n = 0; this.fx.push(['pop', s.x, s.y, s.r]);
    for (const e of this.enemies) if (!e.gone && !this.isAir(e) && Math.hypot(e.x - s.x, e.y - s.y) <= s.r) {
      n++; this.hurt(e, s.dmg, 'explosive', s.src); if (s.stun && !e.gone && !e.d.boss) e.stunT = Math.max(e.stunT, s.stun);
    }
    return n;
  }
  explode(s) {
    if (s.small) {
      if (s.mines && !this.enemies.some((e) => !e.gone && !this.isAir(e) && Math.hypot(e.x - s.x, e.y - s.y) <= s.r)) { // Minefield: a miss stays where it fell
        const i = Math.floor(s.y) * this.g.w + Math.floor(s.x), inside = s.x > 0 && s.y > 0 && s.x < this.g.w && s.y < this.g.h;
        if (inside && this.g.walk[i] && !this.blocked[i] && this.mines.filter((m) => m.src === s.src).length < s.mines) { this.mines.push({ x: s.x, y: s.y, r: s.r, dmg: s.dmg, src: s.src, t: 15 }); return; }
      }
      this.pop(s); return;
    }
    const ground = (x, y, r, dmg) => { for (const e of this.enemies) if (!e.gone && !this.isAir(e) && Math.hypot(e.x - x, e.y - y) <= r) this.hurt(e, dmg, 'explosive', s.src); };
    if (s.cluster) { // Cluster: a ring of small bomblets instead of one blast
      for (let i = 0; i < s.cluster; i++) {
        const a = i * 6.283 / s.cluster + 0.4, bx = s.x + Math.cos(a) * s.r * 0.6, by = s.y + Math.sin(a) * s.r * 0.6, r = s.r * 0.55;
        this.fx.push(['boom', Math.round(bx * 100) / 100, Math.round(by * 100) / 100, Math.round(r * 100) / 100]); ground(bx, by, r, s.dmg * s.cdmg);
      }
      return;
    }
    this.fx.push(['boom', s.x, s.y, s.r]); ground(s.x, s.y, s.r, s.dmg);
    if (s.burnDps) { this.zones.push({ x: s.x, y: s.y, r: s.r, dps: s.burnDps, t: s.burnT, src: s.src }); this.fx.push(['zone', s.x, s.y, s.r, s.burnT]); }
  }

  // ---------- end of game ----------
  over() { return this.state === 'won' || this.state === 'lost'; }
  challenges() { // which of this map's challenges the finished game met (only a win counts)
    if (this.endless) return this.endless.ch;
    if (this.state !== 'won') return [];
    return (this.def.challenges || []).filter((c) => (!c.no || c.no.every((k) => !this.built.has(k)))
      && (c.maxTowers == null || this.peakTowers <= c.maxTowers) && (c.maxLvl == null || this.peakLvl <= c.maxLvl)
      && (c.early == null || this.earlyCalls >= c.early)).map((c) => c.id);
  }
  coresLeft() { return this.vault + this.floating.length + this.enemies.reduce((a, e) => a + e.carry, 0); }
  checkEnd() {
    if (this.over()) return;
    if (this.coresLeft() === 0) return this.finish(false);
    if (this.wave >= this.waves.length && !this.spawnQ.length && !this.enemies.length) {
      this.vault += this.floating.length; this.floating = []; this.finish(true);
    }
  }
  finish(won) {
    this.state = won ? 'won' : 'lost';
    if (this.endless) { // the win's medal and score stay; extra waves only add to them
      this.score = this.endlessScore(); this.medal = this.endless.medal;
      this.fx.push(['end', 0]);
      if (this.onEnd) this.onEnd(this.result());
      return;
    }
    const cleared = won ? this.waves.length : Math.max(0, this.wave - 1);
    this.score = this.earned + cleared * 50 + (won ? this.vault * 300 : 0);
    const frac = this.vault / this.coresTotal;
    this.medal = !won ? '' : frac >= 1 ? 'gold' : frac >= 0.5 ? 'silver' : 'bronze';
    this.fx.push(['end', won ? 1 : 0]);
    if (this.onEnd) this.onEnd(this.result());
  }
  endlessScore() { return this.endless.score + this.earned - this.endless.earned + Math.max(0, this.wave - 1 - this.baseWaves) * 50; }
  progress() { // an endless run so far, for the leaderboard (taken as a wave starts)
    this.score = this.endlessScore(); this.medal = this.endless.medal; return this.result();
  }
  result() {
    return { endless: !!this.endless, run: this.run, won: this.state === 'won', score: this.score, medal: this.medal, cores: this.vault, total: this.coresTotal,
      waves: Math.min(this.wave, this.waves.length), of: this.baseWaves, kills: this.kills, time: Math.round(this.time), test: !!this.test,
      ch: this.challenges(), research: this.techSpent, cards: this.cards, rewound: this.rewound, ...(this.state === 'lost' ? { leaks: this.leaks, retry: this.retryPoints() } : {}) };
  }
  // Waves a lost game can go back to: 2 waves before the end, 4 before, and the last wave that began with 3/4 of the cores.
  retryPoints() {
    const m = this.marks, L = m.length - 1, good = m.map((s) => s.vault >= this.coresTotal * 0.75).lastIndexOf(true);
    return [...new Set([L - 1, L - 3, good])].filter((i) => i >= 0 && m[i].wave > 0).sort((a, b) => b - a).map((i) => ({ wave: m[i].wave, cores: m[i].vault, credits: m[i].credits }));
  }

  // ---------- network ----------
  snapshot() {
    const r = (v) => Math.round(v * 100);
    const s = {
      t: 's', st: this.state, cr: this.credits, int: this.wave > 0 && (this.endless || this.wave < this.waves.length) ? this.interest() : 0, v: this.vault, lost: this.lost, wave: this.wave, of: this.endless ? 0 : this.waves.length, // of 0 = endless
      next: this.state === 'wave' && this.wave < this.waves.length ? Math.ceil(this.nextAt) : -1, sp: this.speed, pa: this.paused ? 1 : 0, q: this.spawnQ.length, // q = enemies of this wave still to come in
      // status bits: 1 burning, 2 stunned or frozen, 4 grounded, 8 takes extra damage, 16 seen by a radar
      en: this.enemies.map((e) => [e.id, e.k, r(e.x), r(e.y), Math.round(e.hp / e.maxhp * 100), e.maxsh ? Math.round(e.sh / e.maxsh * 100) : -1, e.carry, e.slowT > 0 ? 1 : 0,
        (e.burnT > 0 ? 1 : 0) | (e.stunT > 0 ? 2 : 0) | (e.groundT > 0 ? 4 : 0) | (e.vulnT > 0 ? 8 : 0) | (e.seen ? 16 : 0)]),
      fc: this.floating.map((c) => [r(c.x), r(c.y)]),
      ta: this.towers.map((t) => Math.round(t.ang * 100)),
      mi: this.mines.map((m) => [r(m.x), r(m.y)]),
      fx: this.fx,
    };
    this.fx = [];
    return s;
  }
  towerList() { return { t: 'tw', ver: this.ver, cards: this.cards, towers: this.towers.map((t) => [t.id, t.k, t.x, t.y, t.lvl, t.aim, t.fork, t.spent, this.rank(t), t.kills]) }; }

  // ---------- save / resume (taken at the start of a wave; resume restarts that wave) ----------
  save(waveIndex) {
    return { run: this.run, endless: this.endless, map: this.mapId, wave: waveIndex, credits: this.credits, vault: this.coresLeft(), lost: this.lost,
      kills: this.kills, earned: this.earned, time: Math.round(this.time), at: Date.now(),
      towers: this.towers.map((t) => ({ k: t.k, x: t.x, y: t.y, lvl: t.lvl, fork: t.fork, aim: t.aim, spent: t.spent, kills: t.kills })),
      tech: [...this.tech], techSpent: this.techSpent, built: [...this.built], peakTowers: this.peakTowers, peakLvl: this.peakLvl, earlyCalls: this.earlyCalls,
      cards: [...this.cards], offered: this.offered, leaks: this.leaks.slice(), rewound: this.rewound };
  }
  restore(sv) {
    this.cards = (sv.cards || []).filter((id) => (this.C.cards || {})[id]); this.mods = SH.cardMods(this.C.cards, this.cards, this.def.twist); this.offered = sv.offered != null ? sv.offered : -1;
    this.leaks = (sv.leaks || []).slice(); this.rewound = !!sv.rewound;
    this.wave = sv.wave; if (sv.endless) { this.endless = sv.endless; this.growWaves(); }
    this.credits = sv.credits; this.vault = sv.vault; this.lost = sv.lost || 0;
    this.kills = sv.kills || 0; this.earned = sv.earned || 0; this.time = sv.time || 0;
    for (const t of sv.towers) {
      const d = this.C.towers[t.k];
      if (!d || !this.g.build[t.y * this.g.w + t.x] || this.blocked[t.y * this.g.w + t.x]) continue;
      let lvl = Math.min(t.lvl, SH.maxLevel(d)), fork = t.fork === 'a' || t.fork === 'b' ? t.fork : '';
      if (lvl === d.levels.length && !fork) lvl--;
      this.addTower({ k: t.k, x: t.x, y: t.y, lvl, fork: lvl === d.levels.length ? fork : '', aim: t.aim, spent: t.spent || SH.towerSpent(d, lvl), kills: t.kills });
    }
    for (const k of sv.built || []) this.built.add(k);
    this.peakTowers = Math.max(this.peakTowers, sv.peakTowers || 0); this.peakLvl = Math.max(this.peakLvl, sv.peakLvl || 0); this.earlyCalls = sv.earlyCalls || 0;
  }
}

module.exports = { Game };
