// Plays one scripted game with the real rules (sim.js) and measures it. No server, no files, no player data.
'use strict';
const CONTENT = require('../../content.js');
const SH = require('../../public/shared.js');
const { Game } = require('../../sim.js');
const { Bot, rng, score } = require('./bots.js');

const base = CONTENT.load(), cache = new Map();
const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge({ ...(a[k] || {}) }, b[k]) : b[k]; return a; };

// heat = one difficulty dial for a map. Generated waves: growth and health growth x heat, budget x sqrt(heat).
// Hand-written waves: health rises towards x heat by the last wave.
function heatMap(m, heat) {
  if (m.auto) { const a = m.auto; m.auto = { ...a, budget: Math.round((a.budget || 40) * Math.sqrt(heat)), growth: +((a.growth || 15) * heat).toFixed(1), hpGrowth: +((a.hpGrowth || 0.1) * heat).toFixed(3) }; }
  else m.waves = m.waves.map((w, i) => ({ ...w, hp: +((w.hp || 1) * (1 + (heat - 1) * i / Math.max(1, m.waves.length - 1))).toFixed(2) }));
  return m;
}
// Content with trial changes laid over it: { towers, enemies, maps: { id: {...} }, heat: { id: n } }. Nothing is written.
function variant(patch) {
  if (!patch) return base;
  const key = JSON.stringify(patch); if (cache.has(key)) return cache.get(key);
  const C = JSON.parse(JSON.stringify({ towers: base.towers, enemies: base.enemies, maps: base.maps }));
  C.rules = merge(JSON.parse(JSON.stringify(base.rules)), patch.rules || {}); C.techNodes = base.techNodes; C.research = base.research; C.themes = {}; C.cards = base.cards;
  merge(C.towers, patch.towers || {}); merge(C.enemies, patch.enemies || {}); merge(C.maps, patch.maps || {});
  for (const id in patch.heat || {}) heatMap(C.maps[id], patch.heat[id]);
  for (const m of Object.values(C.maps)) if (m.auto) m.waves = CONTENT.autoWaves(m, C.enemies);
  if (cache.size > 40) cache.clear();
  cache.set(key, C); return C;
}
// A map's waves cut short or carried on to `total`, using the endless-mode waves after its own run out.
const longer = new Map();
function wavesFor(C, m, total, base = m.waves) {
  if (!total || total <= base.length) return total ? base.slice(0, total) : base;
  if (longer.size > 60) longer.clear();
  const key = JSON.stringify([m.id, total, base, C.enemies]); if (longer.has(key)) return longer.get(key);
  const w = base.slice(); while (w.length < total) w.push(CONTENT.endlessWave(m, base, C.enemies, w.length - base.length + 1, w[w.length - 1]));
  longer.set(key, w); return w;
}
// Research a player might own: none, mid (cheap all-round nodes, 21 points) or full.
function techFor(C, name) {
  if (name === 'full') return C.techNodes.map((n) => n.id);
  if (name === 'mid') return SH.techClean(C.techNodes, ['log1', 'log2', 'spot', 'pulse.1', 'pulse.2', 'pulse.3', 'arc.1', 'arc.2', 'arc.3', 'mortar.1', 'mortar.2', 'mortar.3', 'flak.1', 'flak.2'], 21).list;
  return [];
}

// Adds damage and theft counters to a game without touching sim.js.
function meter(g) {
  const M = { dmg: {}, steals: {}, escapes: {}, seen: {}, waveLost: [] };
  const hurt = g.hurt, reach = g.reachVault, leave = g.leave, spawn = g.spawn, add = (o, k, v) => (o[k] = (o[k] || 0) + v);
  g.hurt = function (e, dmg, type, src, o) {
    const b = Math.max(0, e.hp) + e.sh; hurt.call(this, e, dmg, type, src, o);
    const did = b - Math.max(0, e.hp) - e.sh; if (!src || !(did > 0)) return;
    const own = did / (src.bd || 1); add(M.dmg, src.k, own); if (did > own) add(M.dmg, 'boost', did - own); // a boost gets credit for its share
  };
  g.reachVault = function (e) { reach.call(this, e); if (e.carry) add(M.steals, e.k, e.carry); };
  g.leave = function (e) { if (e.carry) { add(M.escapes, e.k, e.carry); M.waveLost[this.wave] = (M.waveLost[this.wave] || 0) + e.carry; } leave.call(this, e); };
  g.spawn = function (q) { add(M.seen, q.e, 1); spawn.call(this, q); };
  return M;
}

function play(job) { // { map, strat, seed, tech, patch, ban, endless, waves (how many to play), cards (false = none), grant (give just this card, from wave 3) }
  const C = variant(job.patch), g = new Game(C, job.map, { tech: techFor(C, job.tech), waves: wavesFor(C, C.maps[job.map], job.waves), cards: job.cards !== false && !job.grant, run: 'bot' + job.seed }), M = meter(g);
  const bot = new Bot(g, job.strat, rng(job.seed), job.ban), dt = 1 / SH.TICK;
  let won = null; bot.think();
  for (let i = 1; i < 5400 * SH.TICK; i++) {
    g.step(dt); if (i % SH.TICK === 0) { g.fx.length = 0; if (job.grant && g.wave >= 3 && !g.cards.length) g.takeCard(job.grant); if (!g.over()) bot.think(); }
    if (g.over()) { if (won === null) won = g.result(); if (job.endless && won.won && !g.endless) { g.keepPlaying(); continue; } break; }
  }
  const r = won || g.result(), spent = {}, sc = score(g);
  for (const t of g.towers) spent[t.k] = (spent[t.k] || 0) + t.spent;
  return { map: job.map, strat: job.strat, seed: job.seed, won: r.won, timeout: won === null, waves: r.waves, of: r.of, cores: r.won ? r.cores / r.total : 0, medal: r.medal, score: sc.total, money: sc.money,
    time: r.time, towers: g.towers.length, spent, left: g.credits, interest: g.interestPaid, endWave: g.wave, cards: g.cards, ...M };
}

// One wave of one enemy against a ready-made defence, no income. Returns the cores that got away.
function duel(job) { // { map, strat, seed, credits, enemy, n, hp, patch }
  const C = variant(job.patch), d = C.enemies[job.enemy], gap = Math.min(1, 15 / job.n);
  const mixed = Object.keys(C.enemies).filter((k) => !C.enemies[k].boss).map((e) => ({ e, n: Math.max(1, Math.round(40 / C.enemies[e].hp * 5)) }));
  const g = new Game(C, job.map, { credits: job.credits, cores: 1000, waves: [{ g: mixed }] });
  const bot = new Bot(g, job.strat, rng(job.seed)); g.callNext = () => {}; bot.sawAir = true; // build only, for a mixed wave it expects
  bot.think(); delete g.callNext;
  g.waves = [{ g: [{ e: job.enemy, n: job.n, gap }], hp: job.hp || 1 }]; g.credits = 0; g.callNext();
  for (let i = 1; i < 600 * SH.TICK && !g.over(); i++) { g.step(1 / SH.TICK); if (i % 30 === 0) g.fx.length = 0; }
  return { enemy: job.enemy, n: job.n, lost: g.lost / (d.carry || 1) };
}
module.exports = { variant, play, duel, heatMap, techFor, wavesFor, base };
