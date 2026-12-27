// Headless checks of the tech layer: damage types, targeting, Flamethrower, Boost relay, Level 4 forks, research.
// Run:  DM_DATA=<scratch folder> node tools/sims/techtree.js
'use strict';
if (!process.env.DM_DATA) { console.error('Set DM_DATA to a scratch folder first (never the real data/).'); process.exit(1); }
const SH = require('../../public/shared.js');
const CONTENT = require('../../content.js');
const PROF = require('../../profiles.js');
const { Game } = require('../../sim.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? '  ok  ' : '  FAIL ') + msg); };
const run = (g, secs) => { for (let i = 0; i < secs * SH.TICK && !g.over(); i++) g.step(1 / SH.TICK); };
const C = CONTENT.load();
const ALL = C.techNodes.map((n) => n.id);
const P = (o) => JSON.stringify(o);

// a quiet game with one enemy placed by hand (no waves)
function lab(opt = {}) { const g = new Game(C, 'first-light', { credits: 99999, waves: [{ g: [{ e: 'drone', n: 1, gap: 1 }] }], ...opt }); return g; }
function enemy(g, k, x, y, extra) {
  const d = C.enemies[k];
  const e = { id: 9000 + g.enemies.length, k, d, x, y, tx: Math.floor(x), ty: Math.floor(y), hp: d.hp, maxhp: d.hp, sh: d.shield || 0, maxsh: d.shield || 0, shT: 0,
    fly: !!d.fly, carry: 0, mode: 'in', slowT: 0, slowF: 0, idle: 0, burn: 0, burnT: 0, burnSrc: null, vuln: 0, vulnT: 0, stunT: 0, groundT: 0, freeze: 0, freezeT: 0, cold: 0, ...extra };
  g.enemies.push(e); return e;
}

// 1. damage types against armour and shields
{
  const g = lab(), b = enemy(g, 'brute', 5, 5), w = enemy(g, 'warden', 6, 6);
  const hit = (e, type, dmg) => { const hp = e.hp, sh = e.sh; g.hurt(e, dmg, type); const r = [hp - e.hp, sh - e.sh]; e.hp = hp; e.sh = sh; return r; };
  ok(hit(b, 'kinetic', 20)[0] === 14, 'kinetic 20 vs armour 6 deals 14');
  ok(hit(b, 'energy', 20)[0] === 8, 'energy counts armour double: 8');
  ok(hit(b, 'explosive', 20)[0] === 17, 'explosive counts armour half: 17');
  ok(hit(b, 'fire', 20)[0] === 20, 'fire ignores armour: 20');
  ok(hit(b, 'kinetic', 4)[0] === 1, 'the 25% floor still holds');
  ok(hit(w, 'energy', 40)[1] === 70, 'energy strips shields ×1.75 (40 -> 70 shield)');
  ok(hit(w, 'explosive', 40)[1] === 24, 'explosive is weak on shields ×0.6');
  const r = hit(w, 'energy', 100); ok(r[1] === 120 && Math.abs(r[0] - (100 - 120 / 1.75)) < 1e-6, `shield overflow converts back: ${r[0].toFixed(1)} hp`);
}

// 2. targeting modes pick different enemies
{
  const g = lab(); g.build('pulse', 7, 6); const t = g.towers[0];
  const a = enemy(g, 'drone', 7.5, 5), f = enemy(g, 'skitter', 8.5, 6.5), s = enemy(g, 'brute', 6.5, 7.5);
  const pick = (m) => { t.aim = m; return g.pickTarget(t, g.enemies, 7.5, 6.5); };
  ok(pick('fast') === f, 'Fast picks the skitter');
  ok(pick('strong') === s, 'Strong picks the brute');
  ok(pick('first') !== pick('last'), 'First and Last differ');
  ok(SH.AIMS.length === 6, 'six aim modes');
}

// 3. Flamethrower burns, Boost relay lifts neighbours (best only, no stacking)
{
  const g = lab(); g.build('flame', 7, 6); const t = g.towers[0];
  const e = enemy(g, 'brute', 8.6, 6.5); t.ang = 0;
  g.towerTick(t, 1 / 30);
  ok(e.burnT > 0 && e.burn === 8, 'flame hit sets a burn (8/s)');
  const hp = e.hp; for (let i = 0; i < 30; i++) g.status(e, 1 / 30);
  ok(Math.abs(hp - e.hp - 8) < 0.5, `burn deals ~8 over 1 s ignoring armour (${(hp - e.hp).toFixed(1)})`);
  const b = enemy(g, 'brute', 5.5, 6.5); g.towerTick(t, 1); g.towerTick(t, 1 / 30);
  ok(b.burnT === 0, 'the cone does not hit behind the nozzle');
  g.build('boost', 6, 5); g.build('boost', 6, 7); g.upgrade(g.towers[2].id); g.buffs();
  ok(Math.abs(t.bd - 1.22) < 1e-9, `boost: best relay counts, no stacking (×${t.bd})`);
  ok(g.towers[1].bd === 1, 'relays do not boost each other');
}

// 4. Level 4 forks need research, and change behaviour
{
  const g = lab(); g.build('pulse', 7, 6); const t = g.towers[0]; g.upgrade(t.id); g.upgrade(t.id);
  ok(/locked/.test(g.upgrade(t.id, 'a')), 'Level 4 is locked without research');
  const g2 = lab({ tech: ['pulse.1', 'pulse.2', 'pulse.3'] }); g2.build('pulse', 7, 6); const t2 = g2.towers[0];
  ok(t2.spent === 90, 'Field kit: pulse costs 90');
  g2.upgrade(t2.id); g2.upgrade(t2.id);
  ok(/fork/.test(g2.upgrade(t2.id)), 'Level 4 needs a fork choice');
  ok(g2.upgrade(t2.id, 'b') === '' && t2.lvl === 3 && t2.fork === 'b', 'Penetrator bought');
  ok(g2.upgrade(t2.id, 'a') === 'max level', 'no Level 5');
  const e1 = enemy(g2, 'brute', 9.5, 6.5), e2 = enemy(g2, 'brute', 10.2, 6.5);
  t2.aim = 'near'; t2.cd = 0; t2.st.turn = 0; g2.towerTick(t2, 1 / 30);
  ok(e1.hp < e1.maxhp && e2.hp < e2.maxhp, 'Penetrator pierces into the enemy behind');
  ok(e1.vulnT > 0 && e1.vuln === 0.15, 'Penetrator exposes (+15% damage taken)');
  const sv = g2.save(0), g3 = new Game(C, 'first-light', { save: sv });
  ok(g3.towers[0].fork === 'b' && g3.towers[0].lvl === 3 && g3.tech.has('pulse.3'), 'saves keep the fork and the research');
  // every fork of every tower builds and computes stats
  for (const k of Object.keys(C.towers)) for (const f of ['a', 'b']) {
    const st = SH.towerStats(C.towers[k], 3, f, true);
    if (!(st.range > 0) || Number.isNaN(st.dmg)) ok(false, `${k}.${f} stats broken ${P(st)}`);
  }
  ok(true, 'every fork has valid stats');
}

// 5. fork behaviours: Storm Grid stun, Shieldbreaker lock, Deep Freeze, Skyscreen grounding, Cluster, Executioner, Siege burn
{
  const g = lab({ tech: ALL });
  const mk = (k, x, y, f) => { g.build(k, x, y); const t = g.towers[g.towers.length - 1]; g.upgrade(t.id); g.upgrade(t.id); g.upgrade(t.id, f); t.cd = 0; t.st.turn = 0; return t; }; // turn 0: these fire at once
  const arc = mk('arc', 3, 3, 'b'); const w = enemy(g, 'warden', 4.5, 3.5);
  g.towerTick(arc, 1 / 30); ok(w.sh === 0 && w.shT >= 10, `Shieldbreaker strips the shield and locks it (${w.shT}s, mastery)`);
  g.sell(arc.id); g.enemies = [];
  const sg = mk('arc', 3, 3, 'a'); const d1 = enemy(g, 'brute', 4.5, 3.5);
  g.towerTick(sg, 1 / 30); sg.cd = 0; g.towerTick(sg, 1 / 30);
  ok(d1.stunT > 0, 'Storm Grid stuns (every 2nd with mastery)');
  g.sell(sg.id); g.enemies = [];
  const st = mk('stasis', 3, 3, 'a'); const fz = enemy(g, 'brute', 4, 3.5);
  for (let i = 0; i < 3.2 * 30; i++) { g.towerTick(st, 1 / 30); g.status(fz, 1 / 30); }
  ok(fz.stunT > 0, 'Deep Freeze freezes after 3 s in the field');
  g.sell(st.id); g.enemies = [];
  const fl = mk('flak', 3, 3, 'a'); const gl = enemy(g, 'glider', 5, 3.5, { hp: 500, maxhp: 500 });
  g.towerTick(fl, 1 / 30); ok(gl.groundT > 0 && !g.isAir(gl), 'Skyscreen grounds a flyer');
  g.sell(fl.id); g.enemies = [];
  const la = mk('lance', 3, 3, 'a'); const lo = enemy(g, 'brute', 6.5, 3.5, { hp: 50 });
  g.towerTick(la, 1 / 30); ok(lo.gone, 'Executioner finishes a weakened enemy');
  g.sell(la.id); g.enemies = [];
  const mo = mk('mortar', 3, 3, 'a'); const m1 = enemy(g, 'brute', 7.5, 3.5);
  g.towerTick(mo, 1 / 30); run(g, 1.1);
  ok(g.zones.length === 1 || m1.hp < m1.maxhp, 'Siege leaves burning ground');
}

// 5b. turning guns, and mortars that lead their target
{
  const swing = (lvl) => { const g = lab({}); g.addTower({ k: 'lance', x: 7, y: 6, lvl, spent: 1 }); g.refield(); const t = g.towers[0]; t.ang = 0; g.spawn({ e: 'brute', s: 0, hp: 50 }); const e = g.enemies[0]; e.x = 4.5; e.y = 6.5; let n = 0; g.pickTarget = () => e; while (!g.fx.some((f) => f[0] === 'rail') && n < 400) { e.x = 4.5; e.y = 6.5; g.towerTick(t, 1 / 30); n++; } return n / 30; };
  const a = swing(0), b = swing(2); ok(a > 2 && a < 3 && b < a / 2, `a Rail Lance takes ${a.toFixed(1)} s to turn right round, ${b.toFixed(1)} s at Level 3`);
  const miss = (lvl) => { const g = lab({}); g.addTower({ k: 'mortar', x: 7, y: 6, lvl, spent: 1 }); g.refield(); const t = g.towers[0]; g.spawn({ e: 'skitter', s: 0, hp: 500 }); const e = g.enemies[0]; g.pickTarget = () => e; for (let i = 0; i < 30; i++) g.moveEnemy(e, 1 / 30);
    let n = 0; while (!g.shells.length && n++ < 400) g.towerTick(t, 1 / 30); const s = g.shells[0]; for (let i = 0; i < 30; i++) g.moveEnemy(e, 1 / 30); return Math.hypot(s.x - e.x, s.y - e.y); };
  const m0 = miss(0), m1 = miss(1); ok(m0 > 1 && m1 < 0.15, `a Level 1 mortar lands ${m0.toFixed(1)} tiles behind a Skitter, Level 2 ${m1.toFixed(2)}`);
}

// 5c. Scatter: bombs all round, mines and stuns
{
  const mk = (lvl, fork) => { const g = lab({ tech: ALL }); g.addTower({ k: 'scatter', x: 7, y: 6, lvl, fork, spent: 1 }); g.refield(); return g; };
  const go = (g, n) => { for (let i = 0; i < n; i++) { g.time += 1 / 30; g.towerTick(g.towers[0], 1 / 30); for (const s of g.shells) if ((s.t -= 1 / 30) <= 0) g.explode(s); g.shells = g.shells.filter((s) => s.t > 0); } };
  let g = mk(0); const ring = [[9.1, 6.5], [7.5, 4.9], [5.9, 6.5], [7.5, 8.1]].map(([x, y]) => enemy(g, 'brute', x, y)), fly = enemy(g, 'glider', 8.6, 6.5); go(g, 300);
  ok(ring.every((e) => e.hp < e.maxhp) && fly.hp === fly.maxhp, `Scatter hits on every side, and never flyers (${ring.map((e) => Math.round(e.maxhp - e.hp))})`);
  g = mk(2); enemy(g, 'brute', 8.6, 6.5); go(g, 1); ok(g.shells.length === 10, 'Level 3 throws 10 bombs');
  g = mk(3, 'a'); const far = enemy(g, 'brute', 8.6, 6.5, { hp: 1e6, maxhp: 1e6 }); go(g, 400); const laid = g.mines.length; ok(laid > 5 && laid <= 20 && g.mines.every((m) => g.g.walk[Math.floor(m.y) * g.g.w + Math.floor(m.x)]), `Minefield leaves mines on walkable ground, up to its limit (${laid})`);
  g.enemies = []; const m = g.mines[0], v = enemy(g, 'brute', m.x, m.y); g.step(1 / 30); ok(v.hp < v.maxhp && g.mines.length < laid, 'a mine goes off when stepped on');
  g = mk(3, 'b'); const a = enemy(g, 'brute', 8.6, 6.5, { hp: 1e6, maxhp: 1e6 }), b = enemy(g, 'colossus', 6.4, 6.5, { hp: 1e6, maxhp: 1e6 }); let sa = 0, sb = 0; for (let i = 0; i < 200; i++) { go(g, 1); sa = Math.max(sa, a.stunT); sb = Math.max(sb, b.stunT); } ok(sa === 0.5 && sb === 0 && b.hp < b.maxhp, 'Shockwave stuns, but not bosses');
}

// 6. research: points, prerequisites, budget, leaderboard tag
{
  const { token } = PROF.login(null, 'Researcher');
  let R = PROF.research(token, C);
  ok(R.earned === 0 && R.tech.length === 0, 'a new profile has no research');
  const g = new Game(C, 'first-light', { credits: 20000, waves: [{ g: [{ e: 'drone', n: 1, gap: 1 }] }] });
  for (const [x, y] of [[2, 4], [2, 7], [3, 4], [3, 7]]) g.build('pulse', x, y);
  g.callNext(); run(g, 60);
  const r = g.result(); ok(r.won && r.medal === 'gold', 'quick gold win');
  ok(r.ch.includes('nomortar') && r.ch.includes('twelve'), 'both First Light challenges met: ' + r.ch);
  PROF.record(token, 'first-light', 'neon', r);
  R = PROF.research(token, C);
  ok(R.earned === 7, `gold + 2 challenges = 7 research (${R.earned})`);
  R = PROF.setTech(token, C, ['log2', 'pulse.3', 'log1', 'spot', 'pulse.1', 'pulse.2', 'pulse.3', 'arc.4']);
  ok(P(R.tech) === P(['log1', 'log2', 'spot', 'pulse.1', 'pulse.2']) && R.spent === 6, 'prerequisites and budget enforced: ' + R.tech);
  const g2 = new Game(C, 'first-light', { tech: R.tech, techSpent: R.spent });
  ok(g2.credits === C.maps['first-light'].credits + 100, 'Logistics II adds 100 start credits');
  const g4 = new Game(C, 'first-light', { tech: ['salvage'], credits: 1000 }); g4.build('pulse', 7, 6); g4.callNext();
  const before = g4.credits; g4.sell(g4.towers[0].id); ok(g4.credits - before === 85, 'Salvage refunds 85%');
  g2.build('pulse', 7, 6); ok(Math.abs(g2.towers[0].st.range - 3.15) < 1e-9, 'Spotters +5% range');
  const rank = PROF.record(token, 'first-light', 'neon', { ...r, research: 7 });
  ok(PROF.board('first-light')[rank - 1].r === 7, 'leaderboard entry carries the research tag');
}

// 6b. the radar's Level 4 forks
{
  const g = lab({ tech: ALL }); g.build('radar', 7, 6); g.build('radar', 14, 9); for (const [i, f] of [[0, 'a'], [1, 'b']]) { const id = g.towers[i].id; g.upgrade(id); g.upgrade(id); g.upgrade(id, f); }
  const [a, b] = g.towers, e = enemy(g, 'glider', 15, 10, { s: 0 }); g.buffs(); g.radar();
  ok(a.lvl === 3 && a.st.range > b.st.range * 1.3, `Deep Scan widens the circle (${b.st.range.toFixed(1)} -> ${a.st.range.toFixed(1)})`);
  ok(e.seen && Math.abs(e.vuln - 0.4) < 1e-9, 'Target Lock: flyers in the circle take more damage');
}

// 7. a full game with the new towers still wins
{
  const g = new Game(C, 'first-light', { credits: 6000, tech: ALL });
  const spots = [['flame', 7, 6], ['boost', 6, 6], ['pulse', 6, 7], ['arc', 8, 7], ['flak', 10, 6], ['mortar', 12, 9]];
  for (const [k, x, y] of spots) { const why = g.build(k, x, y); if (why) console.log('     build', k, x, y, why); }
  for (const t of g.towers) { g.upgrade(t.id); g.upgrade(t.id); g.upgrade(t.id, 'a'); }
  for (let i = 0; i < 12; i++) { g.callNext(); run(g, 30); }
  run(g, 400);
  const r = g.result(); ok(r.won, `mixed defence with forks wins First Light (${P(r)})`);
}

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
