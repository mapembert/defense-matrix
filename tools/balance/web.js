// Data for the self-play page (/selfplay): full map rules, the strategies, and the engine's latest results.
'use strict';
const fs = require('fs'), path = require('path');
const CONTENT = require('../../content.js');
const { STRATEGIES } = require('./bots.js');
const LONGEST = 60; // the most waves the self-play page offers
const { heatMap, techFor, wavesFor } = require('./play.js');
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch (e) { return null; } };

function data() {
  const C = CONTENT.load(), T = read('targets.json') || { maps: {}, default: {} }, play = read('out/play.json'), tune = read('out/tune.json');
  const maps = {};
  for (const m of Object.values(C.maps)) {
    const t = { ...T.default, ...T.maps[m.id] }, r = play && play.heat === 1 ? play.results.filter((x) => x.map === m.id) : [], tuned = tune && tune.maps.find((x) => x.map === m.id);
    const o = { ...m, target: t.win, long: wavesFor(C, m, LONGEST), tech: techFor(C, t.tech), games: r.length, win: r.length ? r.filter((x) => x.won).length / r.length : null };
    if (tuned) { const h = heatMap(JSON.parse(JSON.stringify(m)), tuned.heat); o.proposed = h.auto ? CONTENT.autoWaves(h, C.enemies) : h.waves; o.proposedLong = wavesFor(C, m, LONGEST, o.proposed); }
    maps[m.id] = o;
  }
  const trials = read('trials.json') || {}; delete trials._doc;
  return { trials, rules: C.rules, cards: C.cards, towers: C.towers, enemies: C.enemies, maps, strategies: Object.fromEntries(Object.entries(STRATEGIES).map(([k, s]) => [k, { tier: s.tier, desc: s.desc }])) };
}
module.exports = { data };
