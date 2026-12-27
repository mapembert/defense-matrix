// Test scenarios for the /test page. Test games are never saved or scored.
// opt fields: map, credits, god (escaped cores come back), cores, startWave (0-based), waves (override list), allTech (the whole research tree)
'use strict';
const TESTS = [
  { k: 'sandbox', name: 'Sandbox', desc: 'First Light with 99,999 credits and all research (every Level 4). Cores can\'t be lost.', map: 'first-light', credits: 99999, god: true, allTech: true },
  { k: 'maze', name: 'Maze builder', desc: 'Twin Gates, 5,000 credits, nothing spawns until you press Start.', map: 'twin-gates', credits: 5000, god: true, allTech: true },
  { k: 'boss', name: 'Boss wave', desc: 'Jump to the last wave of First Light (the Colossus) with 4,000 credits.', map: 'first-light', credits: 4000, startWave: 9, god: true, allTech: true },
  { k: 'air', name: 'Air raid', desc: 'Long Haul with only flyers: 30 of them, 3,000 credits.', map: 'long-haul', credits: 3000, god: true,
    waves: [{ g: [{ e: 'glider', n: 15, gap: 0.6 }] }, { g: [{ e: 'glider', n: 15, gap: 0.4 }], hp: 1.5 }] },
  { k: 'cards', name: 'Cards and boss', desc: 'Twelve quick waves: a card pick every third one, then a boss warning and a weak boss (tests the big moments).', map: 'first-light', credits: 6000, god: true,
    waves: Array.from({ length: 12 }, (_, i) => ({ g: i === 7 ? [{ e: 'colossus', n: 1 }] : [{ e: 'drone', n: 8, gap: 0.2 }], hp: i === 7 ? 0.3 : 1, next: 6 })) },
  { k: 'theft', name: 'Core theft', desc: 'No towers, no credits, 3 cores: watch them get stolen (tests the lose screen).', map: 'first-light', credits: 0, cores: 3,
    waves: [{ g: [{ e: 'skitter', n: 4, gap: 0.5 }] }] },
  { k: 'quickwin', name: 'Quick win', desc: 'Two drones and plenty of credits (tests the win screen).', map: 'first-light', credits: 2000,
    waves: [{ g: [{ e: 'drone', n: 2, gap: 1 }] }] },
];
module.exports = { TESTS, find: (k) => TESTS.find((t) => t.k === k) || null };
