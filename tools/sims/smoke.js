// Headless checks of the rules: content, maze blocking, theft and drops, win/lose, save/resume, scores.
// Run:  DM_DATA=<scratch folder> node tools/sims/smoke.js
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
ok(!C.problems.length, 'content loads cleanly ' + (C.problems.join('; ') || ''));
ok(Object.keys(C.maps).length >= 3 && Object.keys(C.themes).length >= 2, `${Object.keys(C.maps).length} maps, ${Object.keys(C.themes).length} themes, ${Object.keys(C.towers).length} towers`);
ok(C.maps['twin-gates'].waves.length === 20 && C.maps['twin-gates'].waves[9].g[0].e === 'colossus', 'auto waves: 20 on Twin Gates, boss on wave 10');
ok(JSON.stringify(CONTENT.load().maps['long-haul'].waves) === JSON.stringify(C.maps['long-haul'].waves), 'auto waves are deterministic');

for (const id of ['switchback', 'the-ring', 'four-corners', 'through-road']) {
  const m = C.maps[id], g = m && new Game(C, id);
  ok(m && new Set(m.tiles.map((r) => r.length)).size === 1 && m.challenges.length === 2 && g.g.spawns.every((s) => g.fv[s.y * g.g.w + s.x] > 0), `${id}: loads, even rows, 2 challenges, every gate reaches the vault`);
}
{ // The Ring: walling off the top way is allowed, because the bottom way stays open
  const g = new Game(C, 'the-ring', { credits: 99999 });
  ok([1, 2, 3].every((y) => g.build('pulse', 12, y) === ''), 'The Ring: one side can be sealed');
  let last = ''; for (const y of [12, 13, 14]) last = g.build('pulse', 12, y);
  ok(/block/.test(last), 'The Ring: sealing both sides is refused');
}

{ // the themed maps: scenery, a house rule, every floor tile reachable, and walkers get in and out
  const ids = ['black-ice', 'foundry', 'echo-canyon', 'nautilus', 'harbour', 'hedge-maze', 'skyport', 'crossing', 'hourglass', 'caldera'], bad = [];
  for (const id of ids) {
    const m = C.maps[id]; if (!m) { bad.push(id + ' missing'); continue; }
    const g = new Game(C, id, { waves: [{ g: [{ e: 'skitter', n: 4, gap: 0.3 }] }] }), G = g.g;
    if (new Set(m.tiles.map((r) => r.length)).size > 1 || m.challenges.length !== 2 || !m.look || !m.twist || (m.flight || []).length !== G.spawns.length) bad.push(id + ' incomplete');
    if (G.code.some((c, i) => G.walk[i] && g.fv[i] < 0)) bad.push(id + ' has floor nobody can reach');
    g.callNext(); run(g, 200); if (g.lost !== 4 || g.enemies.length) bad.push(`${id} lost ${g.lost}, ${g.enemies.length} left`);
  }
  ok(!bad.length, 'ten themed maps: complete, reachable, walkers get in and out ' + bad.join('; '));
  const st = (id, k) => { const g = new Game(C, id); g.addTower({ k, x: 5, y: 5, spent: 1 }); return g.towers[0].st; };
  ok(Math.abs(st('black-ice', 'stasis').range / st('first-light', 'stasis').range - 1.25) < 1e-9 && st('nautilus', 'arc').chain === st('first-light', 'arc').chain + 1, 'house rules change the towers on their map only');
  const h = new Game(C, 'skyport', { credits: 5000, live: true }); h.addTower({ k: 'radar', x: 3, y: 6, spent: 1 }); h.takeCard('eyesup'); const back = new Game(C, 'skyport', { save: JSON.parse(JSON.stringify(h.save(0))) });
  ok(SH.towerCost(C.towers.radar, 'radar', 0, null, h.mods) === 63 && back.mods.cost.radar === 0.25, 'a house rule adds to cards and survives a save');
}
{ // Through Road: thieves leave by the exit-only gate, and the way out can't be walled off
  const g = new Game(C, 'through-road', { credits: 99999, waves: [{ g: [{ e: 'drone', n: 1 }, { e: 'glider', n: 1 }] }] });
  ok(g.g.oneWay && g.g.exits.length === 2 && g.g.exits.every((e) => e.x === g.g.w - 1), 'Through Road: exits are on the far side');
  let last = ''; for (let y = 1; y <= 12; y++) last = g.build('flak', 20, y) || last;
  ok(/way out/.test(last), 'Through Road: sealing the way out is refused: "' + last + '"');
  const h = new Game(C, 'through-road', { waves: [{ g: [{ e: 'drone', n: 1 }, { e: 'glider', n: 1 }] }] }), left = [];
  const leave = h.leave.bind(h); h.leave = (e) => { left.push([e.k, Math.round(e.x)]); leave(e); };
  h.callNext(); run(h, 90);
  ok(left.length === 2 && left.every(([, x]) => x >= 27), 'Through Road: walkers and flyers both leave on the right: ' + JSON.stringify(left));
}

// 1. maze rule: walling off First Light's left side must be refused on the last tile
{
  const g = new Game(C, 'first-light', { credits: 99999 });
  let last = '';
  for (let y = 1; y <= 12; y++) last = g.build('pulse', 2, y);
  ok(/block/.test(last), 'a full wall is refused: "' + last + '"');
  ok(g.towers.length === 11, 'the other 11 towers of the wall were built');
  const before = g.fv[g.g.spawns[0].y * g.g.w + g.g.spawns[0].x];
  const g2 = new Game(C, 'first-light', { credits: 99999 });
  const b2 = g2.fv[g2.g.spawns[0].y * g2.g.w + g2.g.spawns[0].x];
  ok(before > b2, `a maze makes the route longer (${b2} -> ${before})`);
  ok(g.build('pulse', 0, 0) === 'not a build tile', 'walls are not build tiles');
  const spent = g.credits; g.sell(g.towers[0].id);
  ok(g.credits - spent === 100, 'full refund before wave 1');
}

// 2. no defence: cores get stolen and the game is lost
{
  const g = new Game(C, 'first-light', { cores: 4, waves: [{ g: [{ e: 'skitter', n: 6, gap: 0.5 }] }] });
  g.callNext(); run(g, 90);
  ok(g.state === 'lost' && g.lost === 4, `undefended vault is emptied (state ${g.state}, lost ${g.lost})`);
}

// 3. a carrier killed on the way out drops its core, which floats home
{
  const g = new Game(C, 'first-light', { waves: [{ g: [{ e: 'drone', n: 1 }] }] });
  g.callNext(); let e = null;
  for (let i = 0; i < 60 * SH.TICK && !(e && e.carry); i++) { g.step(1 / SH.TICK); e = g.enemies[0]; }
  ok(e && e.carry === 1 && g.vault === 19, 'a drone grabbed a core');
  for (let i = 0; i < 2 * SH.TICK; i++) g.step(1 / SH.TICK);
  g.hurt(e, 1e6);
  ok(g.floating.length === 1, 'killing the carrier drops the core');
  run(g, 30);
  ok(g.state === 'won' && g.vault === 20, `the core floats back; won with ${g.vault}/20`);
}

// 3b. an empty vault: enemies circle it for a few seconds, then leave with nothing
for (const map of ['first-light', 'through-road']) {
  const g = new Game(C, map, { cores: 1, waves: [{ g: [{ e: 'drone', n: 3, gap: 0.5 }, { e: 'glider', n: 2, gap: 0.5 }] }] }), left = [];
  const leave = g.leave.bind(g); g.leave = (e) => { left.push(e.carry); leave(e); };
  g.checkEnd = () => {}; // keep going after the only core is gone, to watch the rest
  g.callNext(); let far = 0, longest = 0; const v = g.g.vaultCenter, since = new Map();
  for (let i = 0; i < 100 * SH.TICK; i++) {
    g.step(1 / SH.TICK);
    for (const e of g.enemies) if (e.mode === 'circle') { since.set(e.id, (since.get(e.id) || 0) + 1 / SH.TICK); longest = Math.max(longest, since.get(e.id)); if (!e.fly) far = Math.max(far, Math.abs(e.x - v.x), Math.abs(e.y - v.y)); }
  }
  ok(since.size === 4 && Math.abs(longest - C.rules.circle) < 0.2 && far <= 1, `${map}: they circle an empty vault for ${longest.toFixed(1)} s, on the vault's own tiles`);
  ok(left.length === 5 && !g.enemies.length && g.lost === 1 && left.filter((c) => !c).length === 4, `${map}: with the vault empty, walkers and flyers leave empty-handed (${left.join(' ')})`);
}

{ // a core that floats home while enemies circle is grabbed again
  const g = new Game(C, 'first-light', { cores: 1, waves: [{ g: [{ e: 'drone', n: 2, gap: 0.6 }] }] }); g.callNext();
  for (let i = 0; i < 60 * SH.TICK && !g.enemies.some((e) => e.mode === 'circle'); i++) g.step(1 / SH.TICK);
  g.hurt(g.enemies.find((e) => e.carry), 1e6); const c = g.enemies[0].id;
  for (let i = 0; i < 6 * SH.TICK && !g.enemies.some((e) => e.id === c && e.carry); i++) g.step(1 / SH.TICK);
  ok(g.enemies.some((e) => e.id === c && e.carry === 1), 'an enemy circling the vault grabs a core that floats home');
}

// 4. a real defence beats First Light
{
  const g = new Game(C, 'first-light', { credits: 6000 });
  const spots = [[8, 6], [8, 7], [6, 5], [6, 8], [12, 6], [12, 7], [15, 5], [15, 8], [19, 6], [19, 7], [20, 5], [20, 8], [10, 2], [10, 11]];
  const kinds = ['pulse', 'arc', 'pulse', 'mortar', 'stasis', 'pulse', 'flak', 'arc', 'lance', 'pulse', 'flak', 'arc', 'mortar', 'mortar'];
  spots.forEach(([x, y], i) => { const w = g.build(kinds[i], x, y); if (w) console.log('     build', kinds[i], x, y, w); });
  for (const t of g.towers) { g.upgrade(t.id); g.upgrade(t.id); }
  let res = null; g.onEnd = (r) => (res = r);
  g.callNext(); run(g, 600);
  ok(res && res.won, `defended First Light: ${res && JSON.stringify(res)}`);
  ok(g.kills > 80, 'kills counted: ' + g.kills);
}

// 5. save at a wave start, then resume
{
  const g = new Game(C, 'twin-gates', { credits: 3000 });
  g.build('pulse', 5, 5); g.build('arc', 13, 4); g.upgrade(g.towers[0].id);
  let saved = null; g.onWave = (i) => { if (i === 2) saved = g.save(i); };
  g.callNext(); run(g, 3); g.callNext(); run(g, 3); g.callNext();
  ok(saved && saved.wave === 2 && saved.towers.length === 2, 'autosave at the start of wave 3');
  const r = new Game(C, 'twin-gates', { save: saved });
  ok(r.wave === 2 && r.state === 'prep' && r.towers.length === 2 && r.towers[0].lvl === 1 && r.credits === saved.credits, 'resume restores towers, levels, credits and the wave');
  ok(r.blocked[5 * r.g.w + 5] === 1, 'resumed towers block their tiles');
}

// 6. profiles and leaderboards
{
  const a = PROF.login('', 'Tester<script>');
  ok(a.p.name === 'Testerscript', 'names are cleaned');
  const r1 = PROF.record(a.token, 'first-light', 'neon', { won: true, score: 5000, medal: 'gold', cores: 20, total: 20, waves: 10, of: 10 });
  const r2 = PROF.record(a.token, 'first-light', 'neon', { won: false, score: 900, medal: '', cores: 0, total: 20, waves: 4, of: 10 });
  ok(r1 === 1 && r2 === 2, 'scores ranked');
  ok(PROF.pub(a.token).best['first-light'].score === 5000, 'personal best kept');
  ok(!('who' in PROF.board('first-light')[0]), 'leaderboard hides profile tokens');
  ok(PROF.record(a.token, 'first-light', 'neon', { test: true, score: 9 }) === 0, 'test games are not scored');
  ok(PROF.clearScores() === 2 && PROF.board('first-light').length === 0, 'clear leaderboards');
}

// 7. endless: play on after a win
{
  let grows = true;
  for (const m of Object.values(C.maps)) {
    let p = null;
    for (let k = 1; k <= 60; k++) {
      const w = CONTENT.endlessWave(m, m.waves, C.enemies, k, p || m.waves[m.waves.length - 1]);
      if (p && !(w.hp > p.hp && CONTENT.headcount(w, C.enemies) > CONTENT.headcount(p, C.enemies) && CONTENT.strength(w, C.enemies) > CONTENT.strength(p, C.enemies))) grows = false;
      p = w;
    }
  }
  ok(grows, 'endless waves gain health, numbers and strength every wave (60 waves, every map)');
  const boss = (k) => CONTENT.endlessWave(C.maps['the-ring'], C.maps['the-ring'].waves, C.enemies, k, C.maps['the-ring'].waves[19]).g.find((x) => C.enemies[x.e].boss);
  ok(boss(5).n === 1 && boss(10).n === 2 && !boss(6), 'endless bosses: 1 on extra wave 5, 2 on extra wave 10');

  const mapWaves = C.maps['first-light'].waves.length;
  const a = PROF.login('', 'Endless'), ends = [];
  const g = new Game(C, 'first-light', { waves: [{ g: [{ e: 'drone', n: 1 }] }], cores: 3 });
  g.onEnd = (r) => { ends.push(r); PROF.record(a.token, 'first-light', 'neon', r); };
  ok(g.keepPlaying() !== '', 'keep playing is refused before a win');
  g.build('pulse', 8, 6); g.build('pulse', 8, 7); g.callNext(); run(g, 60);
  ok(ends.length === 1 && ends[0].won, 'the normal win is recorded first');
  ok(g.keepPlaying() === '' && g.state === 'prep' && g.snapshot().of === 0, 'keep playing opens a build phase with no last wave');
  let saved = null; g.onWave = (i) => { saved = JSON.parse(JSON.stringify(g.save(i))); PROF.record(a.token, 'first-light', 'neon', g.progress()); };
  g.callNext(); g.callNext(); g.callNext();
  const r = new Game(C, 'first-light', { save: { ...saved } });
  ok(r.endless && r.run === g.run && r.wave === 3 && r.state === 'prep', 'an endless game resumes on its wave');
  for (const t of [...g.towers]) g.sell(t.id);
  run(g, 900);
  const e = ends[1];
  ok(ends.length === 2 && !e.won && e.endless && e.waves > e.of && e.medal === ends[0].medal, 'endless ends when the cores are gone, and keeps the medal: ' + JSON.stringify(e));
  ok(e.score >= ends[0].score, `playing on never lowers the score (${ends[0].score} -> ${e.score})`);
  const p = PROF.pub(a.token), list = PROF.board('first-light');
  ok(list.length === 1 && list[0].score === e.score && !('run' in list[0]) && p.games === 1 && p.wins === 1, 'one run = one leaderboard entry, one game, one win');
  ok(C.maps['first-light'].waves.length === mapWaves, 'the map\'s own waves are untouched');
}

// 7b. radar, and the blind spot (a trial)
{
  const T = require('../balance/trials.json'), C2 = { ...C, rules: { ...C.rules, coreGlow: false }, towers: { ...C.towers } }, C4 = { ...C, towers: { ...C.towers, lance: { ...C.towers.lance, ...T.blind.patch.towers.lance } } };
  const hit = (k, relay, far, enemy = 'glider', CC = C2, helper = 'radar', carry = 0) => {
    const g = new Game(CC, 'first-light', { credits: 1e6, waves: [{ g: [{ e: enemy, n: 1 }] }] }); g.addTower({ k, x: 5, y: 2, spent: 1 }); if (relay) g.addTower({ k: helper, x: 5, y: 3, spent: 1 }); g.refield();
    g.spawn({ e: enemy, s: 0, hp: 50 }); const e = g.enemies[0], hp = e.hp; e.carry = carry; g.moveEnemy = (q) => { q.x = 5.5 + far; q.y = 2.5; };
    for (let i = 0; i < 4 * SH.TICK; i++) g.step(1 / SH.TICK); return e.hp < hp;
  };
  ok(!hit('lance', false, 2.5) && hit('lance', true, 2.5) && !hit('lance', true, 6.5), 'radar: a lance hits flyers only inside a radar\'s circle');
  ok(!hit('lance', true, 2.5, 'glider', C2, 'boost'), 'radar: a boost relay is support only and exposes nothing');
  ok(['arc', 'flame', 'pulse', 'flak'].every((k) => hit(k, true, 1.5)) && !hit('mortar', true, 2.5), 'radar: every gun but the mortar can hit an exposed flyer');
  const C3 = { ...C2, rules: { ...C.rules, coreGlow: true } };
  ok(hit('lance', false, 2.5, 'glider', C3, '', 1) && !hit('lance', false, 2.5, 'glider', C3) && !hit('lance', false, 2.5, 'glider', C2, '', 1), 'radar: a flyer carrying a core is exposed anywhere, others are not');
  ok(!hit('arc', false, 1.5) && hit('pulse', false, 1.5), 'radar: without a radar, arc is blind to flyers and pulse is not');
  ok(!hit('lance', true, 1.5, 'drone', C4) && hit('lance', true, 3, 'drone', C4), 'blind spot trial: a lance can\'t hit anything within 2 tiles');
  ok(hit('lance', false, 1, 'drone', C), 'the real game\'s lance has no blind spot');
}

// 7c. flight paths
{
  let bad = [], worst = 99; for (const id in C.maps) { const g = new Game(C, id, { waves: [{ g: [{ e: 'glider', n: 4, gap: 0.2 }] }], cores: 20 });
    for (const f of g.g.flight) for (const l of [f.in, f.out]) for (const q of l) if (q.x < 0 || q.y < 0 || q.x > g.g.w || q.y > g.g.h) bad.push(id);
    g.g.flight.forEach((f, i) => { const s = g.g.spawns[i]; worst = Math.min(worst, f.in[0].left / Math.hypot(s.x + 0.5 - g.g.vaultCenter.x, s.y + 0.5 - g.g.vaultCenter.y)); });
    g.callNext(); run(g, 120); if (g.lost !== 4 || g.enemies.length) bad.push(id + ' lost ' + g.lost); }
  ok(!bad.length, `flyers follow each map's routes to the vault and out again, inside the map ${bad.join(', ')}`);
  ok(worst > 1, `every route is longer than a straight line (shortest ×${worst.toFixed(2)})`);
  const g = new Game(C, 'first-light', { waves: [{ g: [{ e: 'glider', n: 1 }] }] }); g.spawn({ e: 'glider', s: 0, hp: 1 }); const e = g.enemies[0];
  for (let i = 0; i < 5 * SH.TICK; i++) g.step(1 / SH.TICK); g.floating.push({ x: e.x, y: e.y }); g.step(1 / SH.TICK); const left = g.flightLeft(e);
  ok(e.carry === 1 && e.mode === 'out' && left < g.g.flight[0].out[0].left, 'a flyer that grabs a loose core joins the way out part-way');
  const m = JSON.parse(JSON.stringify(C.maps['twin-gates'])); delete m.flight; ok(SH.parseMap(m).flight.every((f) => f.in.length > 5 && f.out.length > 5), 'a map without flight points gets curved routes anyway');
}

// 7d. upgrade cards, boss warnings, the wave preview, rewind and the big moments
{
  const quiet = Array.from({ length: 12 }, (_, i) => ({ g: [{ e: i === 9 ? 'colossus' : 'drone', n: 1 }], next: 1 }));
  const mk = (o = {}) => new Game(C, 'first-light', { live: true, run: 'abc', waves: quiet, cores: 20, ...o });
  const g = mk(); g.callNext(); run(g, 10);
  ok(g.hold && g.hold.kind === 'cards' && g.hold.opts.length === 3 && new Set(g.hold.opts).size === 3 && g.wave === 3, 'after wave 3 the game stops and offers three different cards');
  const t0 = g.time; run(g, 5); g.callNext(); ok(g.time === t0 && g.wave === 3, 'nothing moves until the player answers');
  ok(g.answer('nope') !== '' && g.hold, 'only an offered card can be picked');
  const g2 = mk(); g2.callNext(); run(g2, 10); ok(g2.hold.opts.join() === g.hold.opts.join(), 'the same run gets the same cards, so they can\'t be rerolled');
  const id = g.hold.opts[0]; g.answer(id); ok(!g.hold && g.wave === 4 && g.cards[0] === id, 'picking a card starts the wave');
  const sv = JSON.parse(JSON.stringify(g.save(4))), back = new Game(C, 'first-light', { save: sv, live: true, waves: quiet }); ok(back.cards.join() === g.cards.join() && back.offered === 3, 'cards survive save and resume');
  let warn = null; for (let i = 0; i < 40 && !warn; i++) { run(g, 1); if (g.hold) { if (g.hold.kind === 'boss') warn = { ...g.hold }; g.answer(g.hold.opts ? g.hold.opts[0] : ''); } }
  ok(warn && warn.e === 'colossus' && warn.wave === 10 && warn.in === 3, `a boss is announced 3 waves ahead (${JSON.stringify(warn)})`);
  const pv = mk().preview(); ok(pv.length === 4 && pv[0].wave === 1 && pv[0].g[0][0] === 'drone', 'the preview lists the coming waves');
  const plain = new Game(C, 'first-light', { waves: quiet }); plain.callNext(); run(plain, 10); ok(!plain.hold && plain.wave > 3, 'games without a player never stop to ask');
}
{ // every card does something, and the simple ones do what they say
  const mk = () => { const g = new Game(C, 'first-light', { credits: 5000 }); Object.keys(C.towers).forEach((k, i) => g.addTower({ k, x: 2 + i, y: 3, spent: 100 })); g.refield(); g.lost = 4; g.vault = 16; g.wave = 5; return g; };
  const see = (g) => JSON.stringify([g.credits, g.vault, g.lost, g.towers.map((t) => t.st), Object.keys(C.towers).map((k) => [0, 1, 3].map((l) => SH.towerCost(C.towers[k], k, l, g.tech, g.mods))), g.mods.rule]);
  const dull = Object.keys(C.cards).filter((id) => { const g = mk(), a = see(g); g.takeCard(id); return see(g) === a; }); ok(!dull.length, `all ${Object.keys(C.cards).length} cards change something ${dull.join(' ')}`);
  const g = mk(), st = (k) => g.towers.find((t) => t.k === k).st, d0 = st('pulse').dmg, c0 = g.credits; g.takeCard('sharp'); g.takeCard('supply'); g.takeCard('recovery'); g.takeCard('eyesup');
  ok(Math.abs(st('pulse').dmg / d0 - 1.3) < 1e-9 && g.credits === c0 + 225 && g.lost === 1 && g.vault === 19 && SH.towerCost(C.towers.radar, 'radar', 0, null, g.mods) === 125, 'Sharper Rounds, Supply Drop, Recovery Team and Eyes Up match their text');
}
{ // lose, look back, go back
  const g = new Game(C, 'first-light', { live: true, cores: 12, credits: 50, run: 'zz' }); let end = null; g.onEnd = (r) => (end = r); g.callNext();
  for (let i = 0; i < 900 && !end; i++) { run(g, 1); if (g.hold) g.answer(g.hold.opts ? g.hold.opts[0] : ''); }
  const got = end.leaks.reduce((a, l) => a + l[3], 0); ok(!end.won && got >= 12 && end.retry.length > 0, `a loss says who took the cores (${got}) and offers waves to go back to: ${end.retry.map((r) => r.wave + 1)}`);
  const w = end.retry[end.retry.length - 1].wave, b = new Game(C, 'first-light', { live: true, save: { ...g.marks.find((m) => m.wave === w), rewound: true } });
  ok(b.wave === w && b.state === 'prep' && b.rewound && b.save(w).rewound && PROF.record(PROF.login('', 'R').token, 'first-light', 'neon', { ...b.result(), score: 9e9 }) === 0, 'a rewound game starts before that wave and is never scored');
}
{ // rescue and boss kill
  const g = new Game(C, 'first-light', { live: true }); g.spawn({ e: 'drone', s: 0, hp: 1 }); const e = g.enemies[0]; e.carry = 1; e.mode = 'out'; g.vault = 5; g.kill(e, null); ok(g.fx.some((f) => f[0] === 'rescue' && !f[4]) && !g.slowmo, 'a core saved at the way out is a close call');
  g.spawn({ e: 'colossus', s: 0, hp: 1 }); g.kill(g.enemies[1], null); const t = g.time; g.state = 'wave'; g.nextAt = 99; g.update(); ok(g.fx.some((f) => f[0] === 'bossdown') && g.time - t < 0.5 / SH.TICK, 'a boss kill plays in slow motion');
}

// 8. interest on unspent credits
{
  const waves = [1, 2, 3].map(() => ({ g: [{ e: 'drone', n: 1 }] })), mk = (credits, o) => new Game(C, 'first-light', { credits, waves, ...o }), R = C.rules.interest;
  const g = mk(1000); let saved = null; g.onWave = (i) => { saved = g.save(i); };
  g.callNext(); ok(g.credits === 1000, 'no interest on wave 1');
  g.nextAt = 0; g.callNext(); const pay = Math.min(R.cap, Math.floor(1000 * R.rate));
  ok(pay > 0 && g.credits === 1000 + pay && g.earned === 0, `wave 2 pays ${pay} on 1000 credits, and it doesn't count as score`);
  const r = new Game(C, 'first-light', { waves, save: saved }); r.callNext();
  ok(r.credits === g.credits, 'quitting and resuming the wave pays the same interest, not twice');
  const rich = mk(1e6); rich.callNext(); rich.nextAt = 0; rich.callNext(); ok(rich.credits === 1e6 + R.cap, `interest is capped at ${R.cap}`);
}

PROF.flush();
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
