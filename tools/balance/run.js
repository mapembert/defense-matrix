// The balance engine: scripted players play thousands of real games. It only proposes numbers; it never edits content/.
//   node tools/balance/run.js play     how every strategy does on every map, and where games are lost
//   node tools/balance/run.js tune     finds the wave numbers that hit the win rates in targets.json
//   node tools/balance/run.js enemies  what each enemy is really worth (its "cost" in generated waves)
//   node tools/balance/run.js towers   what each tower is worth: play without it and see how much worse it goes
//   node tools/balance/run.js cards    what each upgrade card is worth on its own, given at wave 3
// Options: --maps a,b  --strats a,b  --games N (per map and strategy)  --tech none|mid|full  --heat 1.2  --seed N  --trial name (play only, from trials.json)
//   --waves N (play only: cut the maps short, or carry them on with endless-mode waves)
// WORKERS=n sets the number of CPU cores used. Results also go to tools/balance/out/<command>.json.
'use strict';
const fs = require('fs'), path = require('path');
const pool = require('./pool.js');
const { STRATEGIES } = require('./bots.js');
const { base, heatMap } = require('./play.js');
const TARGETS = JSON.parse(fs.readFileSync(path.join(__dirname, 'targets.json'), 'utf8'));

const [cmd, ...rest] = process.argv.slice(2), opt = {};
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
const list = (v, all, what) => { const l = v ? v.split(',') : all; for (const x of l) if (!all.includes(x)) throw new Error(`unknown ${what} "${x}" (${all.join(', ')})`); return l; };
const maps = list(opt.maps, Object.values(base.maps).sort((a, b) => a.order - b.order).map((m) => m.id), 'map');
const strats = list(opt.strats, Object.keys(STRATEGIES), 'strategy');
const seed0 = +opt.seed || 1, games = (d) => +opt.games || d;
const target = (m) => ({ ...TARGETS.default, ...TARGETS.maps[m] });
const tech = (m) => opt.tech || target(m).tech;
const mean = (l, f = (x) => x) => (l.length ? l.reduce((a, x) => a + f(x), 0) / l.length : 0);
const pct = (v) => Math.round(v * 100) + '%';
const table = (rows) => { const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length))); rows.forEach((r, k) => { console.log(r.map((c, i) => (i ? String(c).padStart(w[i]) : String(c).padEnd(w[i]))).join('  ')); if (!k) console.log(w.map((n) => '-'.repeat(n)).join('  ')); }); };
const save = (name, data) => { const d = path.join(__dirname, 'out'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name + '.json'), JSON.stringify({ at: new Date().toISOString(), opt, ...data }, null, 1)); };
// 0..1: how far a game got, plus the cores kept. Moves even when every game is won or every game is lost.
const progress = (r) => (r.won ? 0.5 + r.cores / 2 : 0.5 * (r.waves - 1) / r.of);
const jobsFor = (mapList, n, seed, extra) => mapList.flatMap((map) => strats.flatMap((strat) => Array.from({ length: n }, (_, i) => ({ map, strat, seed: seed + i, tech: tech(map), ...(extra ? extra(map) : {}) }))));

async function doPlay() {
  const heat = +opt.heat || 1, n = games(20), trials = JSON.parse(fs.readFileSync(path.join(__dirname, 'trials.json'), 'utf8'));
  if (opt.trial && !trials[opt.trial]) throw new Error(`unknown trial "${opt.trial}"`);
  const over = opt.trial ? trials[opt.trial].patch : null;
  const r = await pool.run(jobsFor(maps, n, seed0, (m) => ({ waves: +opt.waves || 0, ...(heat === 1 && !over ? {} : { patch: { ...over, heat: heat === 1 ? {} : { [m]: heat } } }) })));
  console.log(`\nWin rate by strategy (${n} games each, heat ${heat})`);
  table([['strategy', 'tier', ...maps, 'all'], ...strats.map((s) => [s, STRATEGIES[s].tier, ...maps.map((m) => pct(mean(r.filter((x) => x.strat === s && x.map === m), (x) => +x.won))), pct(mean(r.filter((x) => x.strat === s), (x) => +x.won))]),
    ['ALL', '', ...maps.map((m) => pct(mean(r.filter((x) => x.map === m), (x) => +x.won))), pct(mean(r, (x) => +x.won))], ['target', '', ...maps.map((m) => pct(target(m).win)), '']]);
  console.log('\nOverall score (100 per core kept, 1 per credit banked up to 500, 50 per wave cleared)');
  const by = strats.map((s) => { const q = r.filter((x) => x.strat === s), avg = mean(q, (x) => x.score), sd = Math.sqrt(mean(q, (x) => (x.score - avg) ** 2) / q.length) * 1.96; return { s, q, avg, sd }; }).sort((a, b) => b.avg - a.avg);
  table([['player', 'score', 'margin (95%)', 'held', 'cores kept', 'credits banked'], ...by.map((x) => [x.s, Math.round(x.avg), '±' + Math.round(x.sd), pct(mean(x.q, (g) => +g.won)), pct(mean(x.q, (g) => g.cores)), Math.round(mean(x.q, (g) => g.money))])]);
  console.log('\nWhere it goes wrong');
  table([['map', 'cores kept in wins', 'gold', 'losing wave (middle)', 'hardest waves (share of cores lost)', 'minutes'], ...maps.map((m) => {
    const q = r.filter((x) => x.map === m), w = q.filter((x) => x.won), l = q.filter((x) => !x.won).map((x) => x.waves).sort((a, b) => a - b), by = {};
    for (const x of q) x.waveLost.forEach((v, i) => { if (v) by[i] = (by[i] || 0) + v; });
    const tot = Object.values(by).reduce((a, b) => a + b, 0) || 1, top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i, v]) => `${i} (${pct(v / tot)})`).join(', ');
    return [m, pct(mean(w, (x) => x.cores)), pct(mean(q, (x) => +(x.medal === 'gold'))), l.length ? l[l.length >> 1] : '-', top || '-', mean(q, (x) => x.time / 60).toFixed(1)];
  })]);
  save(opt.trial ? 'play-' + opt.trial : opt.waves ? 'play-waves' : 'play', { heat, results: r }); // the self-play cards read play.json, so trials stay out of it
  return r;
}

// Bisects each map's heat until the average win rate meets its target, then checks the answer on fresh seeds.
async function doTune() {
  const n = games(12), st = {}; for (const m of maps) st[m] = { lo: 0.35, hi: 3.5, tried: [] };
  const rate = async (heats, seed, k) => { const r = await pool.run(jobsFor(maps, k, seed, (m) => ({ patch: { heat: { [m]: heats[m] } } }))); return Object.fromEntries(maps.map((m) => [m, mean(r.filter((x) => x.map === m), (x) => +x.won)])); };
  const now = await rate(Object.fromEntries(maps.map((m) => [m, 1])), seed0 + 5000, n * 2);
  for (let step = 0; step < 7; step++) {
    const h = Object.fromEntries(maps.map((m) => [m, +Math.sqrt(st[m].lo * st[m].hi).toFixed(3)])), w = await rate(h, seed0, n);
    for (const m of maps) { st[m].tried.push([h[m], w[m]]); if (w[m] > target(m).win) st[m].lo = h[m]; else st[m].hi = h[m]; }
    console.log(`step ${step + 1}/7  ` + maps.map((m) => `${m} x${h[m]}: ${pct(w[m])}`).join('  '));
  }
  const best = Object.fromEntries(maps.map((m) => [m, +Math.sqrt(st[m].lo * st[m].hi).toFixed(2)])), check = await rate(best, seed0 + 5000, n * 2);
  const out = maps.map((m) => { const src = JSON.parse(fs.readFileSync(path.join(__dirname, '../../content/maps', m + '.json'), 'utf8')), was = JSON.parse(JSON.stringify(src)), now2 = heatMap(src, best[m]);
    return { map: m, target: target(m).win, before: now[m], heat: best[m], after: check[m], from: was.auto || was.waves.map((w) => w.hp || 1), to: now2.auto || now2.waves.map((w) => w.hp), tried: st[m].tried }; });
  console.log(`\nProposed wave numbers (checked on ${n * 2 * strats.length} new games per map)`);
  const f = (a) => (Array.isArray(a) ? 'hp ' + a.join(' ') : `budget ${a.budget} growth ${a.growth} hpGrowth ${a.hpGrowth}`);
  table([['map', 'target', 'now', 'with change', 'now', 'proposed'], ...out.map((o) => [o.map, pct(o.target), pct(o.before), pct(o.after), f(o.from), f(o.to)])]);
  save('tune', { maps: out });
}

// Finds how many of each enemy it takes to steal 3 cores from the same ready-made defences. Fewer needed = worth more.
async function doEnemies() {
  const E = base.enemies, kinds = Object.keys(E).filter((k) => !E[k].boss), ns = [3, 4, 6, 8, 11, 15, 21, 29, 40, 56, 78, 110, 150, 210, 300];
  const use = opt.strats ? strats : ['gate', 'vault', 'tall', 'counter', 'heavy'], where = opt.maps ? maps : maps.filter((m) => m !== 'first-light'), k = games(3), defs = [];
  for (const map of where) for (const strat of use) for (let i = 0; i < k; i++) for (const credits of [600, 1100]) defs.push({ map, strat, seed: seed0 + i, credits });
  const jobs = defs.flatMap((d, di) => kinds.flatMap((enemy) => ns.map((n) => ({ ...d, di, enemy, n, hp: 2 })))), r = await pool.run(jobs);
  const need = (di, e) => { for (let i = 0; i < jobs.length; i += ns.length) if (jobs[i].di === di && jobs[i].enemy === e) { const j = ns.findIndex((_, q) => r[i + q].lost >= 3); return j < 0 ? 420 : ns[j]; } };
  // a defence that stops 300 of something tells us nothing about it; say how often that happens
  const ref = kinds.includes('drone') ? 'drone' : kinds[0], med = (l) => l.sort((a, b) => a - b)[l.length >> 1], rows = [['enemy', 'needed to steal 3 (middle)', 'cost now', 'measured cost', 'middle half of defences', 'never got through']], data = {};
  for (const e of kinds) {
    const ratio = defs.filter((_, di) => need(di, ref) < 420).map((d) => defs.indexOf(d)).map((di) => need(di, ref) / need(di, e) * E[ref].cost).sort((a, b) => a - b), q = (p) => +ratio[Math.floor((ratio.length - 1) * p)].toFixed(1);
    data[e] = { need: med(defs.map((_, di) => need(di, e))), cost: E[e].cost, measured: q(0.5), low: q(0.25), high: q(0.75), never: mean(defs.map((_, di) => +(need(di, e) === 420))) };
    rows.push([e, data[e].need >= 420 ? '300+' : data[e].need, E[e].cost, q(0.5), `${q(0.25)} to ${q(0.75)}`, pct(data[e].never)]);
  }
  console.log(`\nEnemy weights, from ${jobs.length} waves against ${defs.length} defences (${ref} fixed at ${E[ref].cost})`); table(rows); save('enemies', { enemies: data });
}

// Plays with every tower, then with one banned at a time, at a heat where games are close.
async function doTowers() {
  const T = Object.keys(base.towers), n = games(6), use = opt.strats ? strats : ['gate', 'vault', 'mazer', 'counter', 'support'], heat = +opt.heat || 1.6;
  const jobs = [null, ...T].flatMap((ban) => maps.flatMap((map) => use.flatMap((strat) => Array.from({ length: n }, (_, i) => ({ map, strat, seed: seed0 + i, tech: tech(map), ban: ban ? [ban] : [], tag: ban, patch: { heat: { [map]: heat } } })))));
  const r = await pool.run(jobs), of = (b) => r.filter((_, i) => jobs[i].tag === b), all = of(null), spent = {}, dmg = {};
  for (const x of all) { for (const k in x.spent) spent[k] = (spent[k] || 0) + x.spent[k]; for (const k in x.dmg) dmg[k] = (dmg[k] || 0) + x.dmg[k]; }
  const tot = Object.values(spent).reduce((a, b) => a + b, 0), avg = Object.values(dmg).reduce((a, b) => a + b, 0) / tot, data = {};
  const rows = [['tower', 'share of credits', 'damage per credit (1 = average)', 'win rate without it', 'change', 'margin (95%)']];
  for (const k of T) {
    const w = of(k), diff = w.map((x, i) => progress(x) - progress(all[i])), win = mean(w, (x) => +x.won), sd = w.map((x, i) => +x.won - +all[i].won), m = mean(sd), se = Math.sqrt(mean(sd, (v) => (v - m) ** 2) / sd.length) * 1.96;
    data[k] = { share: (spent[k] || 0) / tot, dpc: spent[k] ? (dmg[k] || 0) / spent[k] / avg : 0, winWithout: win, change: m, margin: se, progress: mean(diff) };
    rows.push([k, pct(data[k].share), data[k].dpc.toFixed(2), pct(win), (m > 0 ? '+' : '') + pct(m), '±' + pct(se)]);
  }
  console.log(`\nTower worth: ${jobs.length} games at heat ${heat}. Win rate with every tower: ${pct(mean(all, (x) => +x.won))}`); table(rows);
  console.log('A big drop = the bots depend on it. A rise = it was a poor buy. Stasis works by slowing, so judge it by the change, not damage.');
  save('towers', { heat, towers: data });
}

// Plays with no cards, then with one card at a time.
async function doCards() {
  const ids = Object.keys(base.cards), n = games(4), use = opt.strats ? strats : ['gate', 'vault', 'mazer', 'counter', 'mixer'], tags = [null, ...ids];
  const jobs = tags.flatMap((id) => maps.flatMap((map) => use.flatMap((strat) => Array.from({ length: n }, (_, i) => ({ map, strat, seed: seed0 + i, tech: tech(map), cards: false, grant: id, tag: id, patch: { heat: { [map]: +opt.heat || 1.4 } } })))));
  const r = await pool.run(jobs), of = (id) => r.filter((_, i) => jobs[i].tag === id), none = of(null), rows = [['card', 'tier', 'win rate', 'change', 'margin (95%)', 'progress change']], data = {};
  for (const id of ids) {
    const w = of(id), d = w.map((x, i) => +x.won - +none[i].won), m = mean(d), se = Math.sqrt(mean(d, (v) => (v - m) ** 2) / d.length) * 1.96, pr = mean(w.map((x, i) => progress(x) - progress(none[i])));
    data[id] = { win: mean(w, (x) => +x.won), change: m, margin: se, progress: pr };
  }
  for (const id of ids.sort((a, b) => data[b].progress - data[a].progress)) { const x = data[id]; rows.push([id, base.cards[id].tier, pct(x.win), (x.change > 0 ? '+' : '') + pct(x.change), '±' + pct(x.margin), (x.progress > 0 ? '+' : '') + (x.progress * 100).toFixed(1)]); }
  console.log(`\nCard worth: ${jobs.length} games. Win rate with no card: ${pct(mean(none, (x) => +x.won))}`); table(rows); save('cards', { cards: data });
}

(async () => {
  const t = Date.now(), run = { play: doPlay, tune: doTune, enemies: doEnemies, towers: doTowers, cards: doCards }[cmd];
  if (!run) { console.log(fs.readFileSync(__filename, 'utf8').split("'use strict'")[0].replace(/^\/\/ ?/gm, '')); return; }
  await run(); console.log(`\n${((Date.now() - t) / 1000).toFixed(0)} s on ${pool.size} cores`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => pool.stop());
