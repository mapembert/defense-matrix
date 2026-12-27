// Loads content/*.json (towers, enemies, maps, themes), checks it, and builds auto waves.
// It is re-read at the start of every game, so content edits need no server restart.
'use strict';
const fs = require('fs');
const path = require('path');
const SH = require('./public/shared.js');

const DIR = path.join(__dirname, 'content');
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const noDoc = (o) => { const r = {}; for (const k in o) if (k[0] !== '_') r[k] = o[k]; return r; };

function load() {
  const problems = [];
  const towers = noDoc(readJSON(path.join(DIR, 'towers.json')));
  const enemies = noDoc(readJSON(path.join(DIR, 'enemies.json')));
  const research = readJSON(path.join(DIR, 'research.json'));
  const rules = readJSON(path.join(DIR, 'rules.json'));
  const cards = noDoc(readJSON(path.join(DIR, 'cards.json')));
  const maps = {}, themes = {};
  for (const f of fs.readdirSync(path.join(DIR, 'maps')).filter((f) => f.endsWith('.json'))) {
    const id = f.replace(/\.json$/, '');
    try {
      const m = readJSON(path.join(DIR, 'maps', f)); m.id = id;
      if (!m.waves && m.auto) m.waves = autoWaves(m, enemies);
      checkMap(m, enemies, problems);
      maps[id] = m;
    } catch (e) { problems.push(`maps/${f}: ${e.message}`); }
  }
  for (const f of fs.readdirSync(path.join(DIR, 'themes')).filter((f) => f.endsWith('.json'))) {
    const id = f.replace(/\.json$/, '');
    try { themes[id] = readJSON(path.join(DIR, 'themes', f)); themes[id].id = id; } catch (e) { problems.push(`themes/${f}: ${e.message}`); }
  }
  for (const [k, t] of Object.entries(towers)) {
    if (!t.levels || !t.levels.length) t.levels = [{}];
    if (!SH.TYPES[t.type || 'kinetic']) problems.push(`towers.json: ${k} has unknown damage type "${t.type}"`);
    if (t.fork && !(t.fork.a && t.fork.b && t.fork.cost)) problems.push(`towers.json: ${k}.fork needs cost, a and b`);
  }
  for (const [id, c] of Object.entries(cards)) {
    if (!c.name || !c.text || !c.effect || !['common', 'rare', 'prototype'].includes(c.tier)) problems.push(`cards.json: ${id} needs name, text, effect and a tier`);
    for (const k of c.for || []) if (!towers[k]) problems.push(`cards.json: ${id} is for an unknown tower "${k}"`);
  }
  const techNodes = SH.techNodes(research, Object.keys(towers));
  if (problems.length) console.warn('[content] ' + problems.join('\n[content] '));
  return { towers, enemies, maps, themes, research, rules, cards, techNodes, problems };
}

function checkMap(m, enemies, problems) {
  const widths = new Set(m.tiles.map((r) => r.length));
  if (widths.size > 1) problems.push(`maps/${m.id}: rows have different lengths (${[...widths].join(', ')}); short rows are padded with walls`);
  const g = SH.parseMap(m);
  if (!g.spawns.length) throw new Error('no S (spawn) tile');
  if (!g.vault.length) throw new Error('no C (vault) tile');
  const f = SH.field(g, new Uint8Array(g.w * g.h), g.vault);
  for (const s of g.spawns) if (f[s.y * g.w + s.x] < 0) throw new Error(`spawn at ${s.x},${s.y} can't reach the vault`);
  const out = SH.field(g, new Uint8Array(g.w * g.h), g.exits);
  for (const v of g.vault) if (out[v.y * g.w + v.x] < 0) throw new Error(`the vault at ${v.x},${v.y} can't reach an exit`);
  for (const f of m.flight || []) for (const [x, y] of [...(f.in || []), ...(f.out || [])]) if (!(x >= 0 && y >= 0 && x <= g.w && y <= g.h)) throw new Error(`flight point ${x},${y} is off the map`);
  for (const k in (m.auto && m.auto.mix) || {}) if (!enemies[k]) throw new Error(`auto.mix: unknown enemy "${k}"`);
  if (m.twist && !(m.twist.name && m.twist.text)) throw new Error('twist needs a name and a text');
  m.waves.forEach((w, i) => w.g.forEach((gr) => { if (!enemies[gr.e]) throw new Error(`wave ${i + 1}: unknown enemy "${gr.e}"`); }));
}

// Deterministic wave builder: each wave spends a growing budget on the enemies unlocked so far.
// The same map always gets the same waves, so leaderboard runs are comparable.
function autoWaves(m, enemies) {
  const a = m.auto; let seed = a.seed || 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const keys = Object.keys(enemies).filter((k) => !enemies[k].boss && enemies[k].cost > 0);
  const boss = Object.keys(enemies).find((k) => enemies[k].boss);
  const waves = [];
  for (let i = 0; i < a.count; i++) {
    const pool = keys.filter((k) => (enemies[k].from || 0) <= i), like = (k) => (a.mix[k] != null ? a.mix[k] : 1); // mix: how often each enemy turns up here (1 = normal)
    let budget = (a.budget || 40) + i * (a.growth || 15);
    const g = []; let at = 0;
    if (boss && a.boss && (i + 1) % a.boss === 0) { g.push({ e: boss, n: 1 }); budget *= 0.5; at = 3; }
    const kinds = Math.min(pool.length, 1 + Math.floor(rnd() * 2) + (i > 6 ? 1 : 0));
    for (let k = 0; k < kinds && budget > 0; k++) {
      let e = pool[Math.floor(rnd() * pool.length)];
      if (a.mix) { let q = rnd() * pool.reduce((t, k) => t + like(k), 0); e = pool.find((k) => (q -= like(k)) < 0) || e; }
      const share = k === kinds - 1 ? budget : budget * (0.4 + rnd() * 0.3);
      const n = Math.max(1, Math.round(share / enemies[e].cost * (enemies[e].fly && a.air ? a.air : 1)));
      g.push({ e, n, gap: Math.max(0.35, 1.4 - i * 0.03) * (enemies[e].cost > 10 ? 2 : 1), at });
      at += n * 0.5; budget -= share;
    }
    waves.push({ g, hp: +(1 + i * (a.hpGrowth || 0.1)).toFixed(2) });
  }
  return waves;
}

// Endless waves, for playing on after a win. k = 1 for the first extra wave, prev = the wave before it.
// Enemy count, health and total strength all rise every wave: health compounds, the count climbs steadily,
// and every BOSS_EVERY waves bosses come too (one more each time). Deterministic, like the auto waves.
const ENDLESS = { hp: 1.08, count: 0.06, bossEvery: 5, mix: { light: 0.55, heavy: 0.25, air: 0.2 } };
const plain = (w, enemies) => w.g.filter((x) => !enemies[x.e].boss);
const headcount = (w, enemies) => plain(w, enemies).reduce((a, x) => a + x.n, 0);
const strength = (w, enemies) => plain(w, enemies).reduce((a, x) => a + x.n * (enemies[x.e].cost || 1), 0) * (w.hp || 1);
function endlessWave(m, base, enemies, k, prev) {
  let seed = ((m.auto && m.auto.seed) || 1) * 1009 + k * 7919;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; rnd();
  const keys = Object.keys(enemies).filter((e) => !enemies[e].boss && enemies[e].cost > 0);
  const walkers = keys.filter((e) => !enemies[e].fly).sort((a, b) => enemies[a].cost - enemies[b].cost), half = Math.ceil(walkers.length / 2);
  const pools = { light: walkers.slice(0, half), heavy: walkers.slice(half), air: keys.filter((e) => enemies[e].fly) };
  const picks = Object.keys(pools).filter((p) => pools[p].length).map((p) => ({ e: pools[p][Math.floor(rnd() * pools[p].length)], share: ENDLESS.mix[p] }));
  const tot = picks.reduce((a, p) => a + p.share, 0); picks.forEach((p) => (p.share /= tot));
  // start level with the hardest of the map's last three waves
  const last = base.slice(-3), hp0 = Math.max(...last.map((w) => w.hp || 1)), s0 = Math.max(...last.map((w) => strength(w, enemies)));
  const avg = picks.reduce((a, p) => a + p.share * enemies[p.e].cost, 0), n0 = Math.max(6, s0 / hp0 / avg);
  const n = Math.max(Math.round(n0 * (1 + ENDLESS.count * k)), k > 1 ? headcount(prev, enemies) + 1 : 0);
  const w = { g: picks.map((p) => ({ e: p.e, n: Math.max(1, Math.round(n * p.share)) })), hp: +(hp0 * Math.pow(ENDLESS.hp, k)).toFixed(2) };
  // never weaker or smaller than the wave before, whatever the mix
  // (top up strength with heavies: padding with light ones would snowball the count)
  const heavy = w.g.reduce((a, x) => (enemies[x.e].cost > enemies[a.e].cost ? x : a));
  while (k > 1 && headcount(w, enemies) <= headcount(prev, enemies)) w.g[0].n++;
  while (k > 1 && strength(w, enemies) <= strength(prev, enemies)) heavy.n++;
  const span = (m.interval || 28) * 0.7; // squeeze big groups so a wave is out before the next one starts
  w.g.forEach((x, i) => { x.at = i * 2; x.gap = +Math.min(1, (span - x.at) / x.n).toFixed(3); });
  const boss = Object.keys(enemies).find((e) => enemies[e].boss);
  if (boss && k % ENDLESS.bossEvery === 0) w.g.unshift({ e: boss, n: k / ENDLESS.bossEvery, gap: 2 });
  return w;
}

// What a client needs to draw and build: content plus one theme (defaults filled in).
function bundle(C, themeId) {
  const theme = C.themes[themeId] || C.themes.neon || Object.values(C.themes)[0];
  const maps = Object.values(C.maps).sort((a, b) => (a.order || 99) - (b.order || 99))
    .map((m) => ({ id: m.id, name: m.name, desc: m.desc, waves: m.waves.length, cores: m.cores || 20, tiles: m.tiles, flight: m.flight, look: m.look, twist: m.twist, challenges: m.challenges || [] }));
  return { towers: C.towers, enemies: C.enemies, theme: theme.id, themes: C.themes, maps, research: C.research, cards: C.cards };
}

module.exports = { load, bundle, autoWaves, endlessWave, headcount, strength };
