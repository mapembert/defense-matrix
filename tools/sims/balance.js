// Quick checks of the balance engine itself (not of the balance).  Run:  node tools/sims/balance.js
'use strict';
const fs = require('fs'), path = require('path');
const { play, duel, base } = require('../balance/play.js');
const { STRATEGIES } = require('../balance/bots.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? '  ok  ' : '  FAIL ') + msg); };
const files = () => ['content/maps', 'content'].flatMap((d) => fs.readdirSync(path.join(__dirname, '../..', d)).filter((f) => f.endsWith('.json')).map((f) => fs.readFileSync(path.join(__dirname, '../..', d, f), 'utf8'))).join('');
const before = files(), job = { map: 'first-light', strat: 'counter', seed: 5, tech: 'none' };
const a = play(job), b = play(job);
ok(JSON.stringify(a) === JSON.stringify(b), 'the same job always gives the same game');
ok(JSON.stringify(a) !== JSON.stringify(play({ ...job, seed: 6 })), 'another seed gives another game');
const all = Object.keys(STRATEGIES).map((strat) => play({ ...job, strat }));
ok(all.every((r) => r.towers > 0 && !r.timeout), 'every strategy builds and finishes: ' + all.map((r) => `${r.strat} ${r.won ? 'won' : 'lost at ' + r.waves}`).join(', '));
ok(!play({ ...job, patch: { heat: { 'first-light': 8 } } }).won, 'heat x8 makes First Light unwinnable');
const banned = play({ ...job, ban: ['pulse'] });
ok(!banned.spent.pulse && banned.towers > 0, 'a banned tower is never built');
const few = duel({ map: 'twin-gates', strat: 'vault', seed: 1, credits: 600, enemy: 'brute', n: 3, hp: 2 }), many = duel({ map: 'twin-gates', strat: 'vault', seed: 1, credits: 600, enemy: 'brute', n: 60, hp: 2 });
ok(many.lost > few.lost, `more brutes steal more cores (${few.lost} -> ${many.lost})`);
const T = require('../balance/trials.json'), W = play({ map: 'twin-gates', strat: 'mazer', seed: 5, tech: 'none', patch: T.wall.patch });
ok(W.spent.wall > 0 && !base.towers.wall && !play({ map: 'twin-gates', strat: 'mazer', seed: 5, tech: 'none' }).spent.wall, 'the wall block trial is used by the bots and stays out of the real game');
{ // radars are spread out, not stacked
  const { variant } = require('../balance/play.js'), { Bot, rng } = require('../balance/bots.js'), { Game } = require('../../sim.js'), SH = require('../../public/shared.js');
  let least = 9, most = 0; for (const strat of ['counter', 'spread', 'mixer']) for (const map of ['twin-gates', 'four-corners']) {
    const g = new Game(variant(), map), bot = new Bot(g, strat, rng(3)), add = g.addTower;
    g.addTower = function (o) { if (o.k === 'radar') for (const t of g.towers) if (t.k === 'radar') least = Math.min(least, Math.hypot(t.x - o.x, t.y - o.y) / (t.st.range + 3)); return add.call(this, o); };
    bot.think(); for (let i = 1; i < 1500 * SH.TICK && !g.over(); i++) { g.step(1 / SH.TICK); if (i % SH.TICK === 0) { g.fx.length = 0; if (!g.over()) bot.think(); } }
    most = Math.max(most, g.towers.filter((t) => t.k === 'radar').length);
  }
  ok(most > 0 && least >= 0.8, `bots spread radars out (most ${most}, closest pair ${least === 9 ? 'none' : least.toFixed(2)} of touching distance)`);
}
ok(files() === before && base.maps['first-light'].waves[0].hp === undefined, 'trial changes never touch content/ or the loaded content');
console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
