// Player data: profiles, per-map leaderboards and resumable saves.
// Files live in data/ (or DM_DATA for tests): profiles.json, scores.json, saves.json, admin.key, backups/.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SHARED = require('./public/shared.js');

const DIR = process.env.DM_DATA || path.join(__dirname, 'data');
fs.mkdirSync(path.join(DIR, 'backups'), { recursive: true });
const FILE = (n) => path.join(DIR, n);
const TOP = 20;

function read(n, def) { try { return JSON.parse(fs.readFileSync(FILE(n), 'utf8')); } catch (e) { return def; } }
const db = { profiles: read('profiles.json', {}), scores: read('scores.json', {}), saves: read('saves.json', {}) };
const dirty = new Set();
function mark(n) { dirty.add(n); }
function flush() { // write each changed file atomically (temp file + rename)
  for (const n of dirty) { const f = FILE(n + '.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(db[n])); fs.renameSync(f + '.tmp', f); }
  dirty.clear();
}
setInterval(flush, 2000).unref();
process.on('exit', flush);

function adminKey() { // created once; used by the launcher's Clear leaderboards button. Never sent to players.
  const f = FILE('admin.key');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(24).toString('hex'));
  return fs.readFileSync(f, 'utf8').trim();
}

const cleanName = (s) => String(s || '').replace(/[^\w .\-']/g, '').trim().slice(0, 16) || 'Defender';

// Profiles are keyed by a random token kept in the player's browser (localStorage).
function login(token, name) {
  let p = token && db.profiles[token];
  if (!p) { token = crypto.randomBytes(16).toString('hex'); p = db.profiles[token] = { name: cleanName(name), created: Date.now(), games: 0, wins: 0, best: {} }; mark('profiles'); }
  if (name && cleanName(name) !== p.name) { p.name = cleanName(name); mark('profiles'); }
  return { token, p };
}
function pub(token) { const p = db.profiles[token]; return p && { name: p.name, games: p.games, wins: p.wins, best: p.best, save: saveInfo(token), ch: p.ch || {}, tech: p.tech || [] }; }

// ---------- research ----------
// Points are earned once per map: 1 per medal step (bronze 1, silver 2, gold 3) and 2 per challenge met.
// Medals already won before research existed count too (from the personal bests).
const RANK = { bronze: 1, silver: 2, gold: 3 };
function research(token, C) {
  const p = db.profiles[token]; if (!p) return null;
  const R = C.research, maps = {};
  let earned = 0;
  for (const id of Object.keys(C.maps)) {
    const m = (p.medals || {})[id] || 0, b = p.best[id], medal = Math.max(m, b ? RANK[b.medal] || 0 : 0);
    const ch = ((p.ch || {})[id] || []).filter((c) => (C.maps[id].challenges || []).some((x) => x.id === c));
    const pts = (medal ? R.earn[['', 'bronze', 'silver', 'gold'][medal]] : 0) + ch.length * R.earn.challenge;
    maps[id] = { medal, ch, pts }; earned += pts;
  }
  const kept = SHARED.techClean(C.techNodes, p.tech || [], earned);
  return { earned, spent: kept.spent, tech: kept.list, maps };
}
function setTech(token, C, list) { // keeps only what is affordable and whose prerequisites are owned
  const p = db.profiles[token]; if (!p) return null;
  const r = research(token, C);
  p.tech = SHARED.techClean(C.techNodes, Array.isArray(list) ? list.map(String) : [], r.earned).list; mark('profiles');
  return research(token, C);
}

function record(token, mapId, theme, r) { // r = Game.result(); returns the leaderboard rank (1-based) or 0
  const p = db.profiles[token]; if (!p || r.test || r.rewound) return 0; // a rewound game is practice
  if (!r.endless) { p.games++; if (r.won) p.wins++; } // playing on after a win is the same game
  const b = p.best[mapId];
  if (!b || r.score > b.score) p.best[mapId] = { score: r.score, medal: r.medal, cores: r.cores, waves: r.waves };
  if (r.won && RANK[r.medal]) { p.medals = p.medals || {}; p.medals[mapId] = Math.max(p.medals[mapId] || 0, RANK[r.medal]); }
  if (r.ch && r.ch.length) { p.ch = p.ch || {}; p.ch[mapId] = [...new Set([...(p.ch[mapId] || []), ...r.ch])]; }
  mark('profiles');
  const list = db.scores[mapId] || (db.scores[mapId] = []);
  // an endless run replaces its own entry, so one run never fills the board
  const old = r.endless && r.run ? list.findIndex((e) => e.run === r.run) : -1;
  if (old >= 0) { if (list[old].score >= r.score && list[old].waves >= r.waves) return old + 1; list.splice(old, 1); }
  const entry = { run: r.run, name: p.name, score: r.score, medal: r.medal, cores: r.cores, total: r.total, waves: r.waves, of: r.of, theme, r: r.research || 0, date: Date.now(), who: token.slice(0, 6) };
  list.push(entry); list.sort((a, b) => b.score - a.score); list.splice(TOP); mark('scores');
  return list.indexOf(entry) + 1;
}
function board(mapId) { return (db.scores[mapId] || []).map(({ who, run, ...e }) => e); }

function putSave(token, sv) { db.saves[token] = sv; mark('saves'); }
function getSave(token) { return db.saves[token] || null; }
function dropSave(token) { if (db.saves[token]) { delete db.saves[token]; mark('saves'); } }
function saveInfo(token) { const s = db.saves[token]; return s ? { map: s.map, theme: s.theme, wave: s.wave + 1, at: s.at } : null; }

function clearScores() { // backup, then empty every board (profiles and their personal bests are kept)
  flush();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  if (fs.existsSync(FILE('scores.json'))) fs.copyFileSync(FILE('scores.json'), path.join(DIR, 'backups', 'scores-' + stamp + '.json'));
  const n = Object.values(db.scores).reduce((a, l) => a + l.length, 0);
  db.scores = {}; mark('scores'); flush();
  return n;
}

module.exports = { DIR, adminKey, login, pub, research, setTech, record, board, putSave, getSave, dropSave, clearScores, flush };
