# Architecture

## Files

| File | Role |
|---|---|
| `server.js` | HTTP static server + WebSocket. Routes: `/`, `/test`, `/towers`, `/enemies`, `/music`, `/themes`, `/research`, `/techtree`, `/selfplay` (with `/selfplay.json`, `/engine/sim.js`, `/engine/bots.js`), `/tests.json`, `/content.json` (content bundle for the labs), `/health`, `/content/themes/<theme>/<image>`, `/admin/clear-scores` (POST, needs `data/admin.key`, refused through the tunnel). Runs every game at 30 ticks/s and sends snapshots at 15/s. |
| `sim.js` | `Game`: the authoritative simulation. Waves, enemies, cores, towers, damage, scoring, save/restore. No I/O. |
| `content.js` | Loads `content/*.json`, checks maps (spawns reach the vault, enemy names exist), builds deterministic auto waves, and bundles content + themes for the client. Re-read at every game start. |
| `profiles.js` | `data/profiles.json`, `scores.json`, `saves.json`, `admin.key`, `backups/`. Atomic writes every 2 s. `DM_DATA` redirects it all. |
| `tests.js` | The `/test` scenarios (sandbox credits, boss wave, air raid, lose and win screens). |
| `public/shared.js` | Used by both sides: map parsing, the 8-way path field, `canBuild` (the maze rule), route tracing, tower stats per level. |
| `public/client.js` | Menu, HUD, build bar, tower panel, input, map rendering. Draws towers, enemies and effects through `art.js`. |
| `public/art.js` | `ART`: the shared look and sound of play. Draws each tower per level, each enemy, the effects (`makeFx`), and `ART.fire` turns one tower shot into visuals + its sound. The game and both labs use it, so what you see in a lab is what you get in play. A theme with `"skin"` loads `content/themes/<id>/skin.js`, which registers its own tower, enemy, tile and sound drawing with `ART.skin` (see CONTENT.md). |
| `public/audio.js` | `SFX`: Web Audio synthesis (no library, no files): oscillators, filtered noise, FM, envelopes, a compressor and a generated reverb. Sounds scale with tower level, are panned by screen position, and are throttled (max 28 at once). Theme sound files override any of them. |
| `public/music.js` | `MUSIC`: a pattern sequencer and synth for the theme songs. It parses mini-notation and schedules notes 0.16 s ahead. It has its own delay, reverb and sidechain bus into the SFX compressor. Moods are calm, wave, danger and boss; `client.js` picks the mood from each snapshot. See MUSIC.md. |
| `public/music-lab.js`, `music.html` | The Music lab (`/music`): play, switch moods, edit tracks live, copy the song JSON. |
| `public/lab.js`, `towers-lab.js`, `enemies-lab.js`, `lab.css` | The tower and enemy labs (`/towers`, `/enemies`): a shared bar (theme, volume, sound board) and a small local copy of the combat rules for the test dummies. |
| `public/research.html`, `research.js` | The Research page: spends research over the game socket (`tech`), shows each tower's forks and where points come from. |
| `launch.ps1`, `Start Defense Matrix.cmd` | The Windows launcher (server on 3200 + Cloudflare quick tunnel). |

## Rules of play (sim.js)
- Tiles: `.` floor (walk and build), `-` path (walk only), `o` pad (build only), `#` wall, `S` spawn/exit, `C` vault.
- Enemies follow a distance field to the vault (`fv`), take cores (`carry`, the boss takes 2), then follow the field to the nearest spawn (`fe`) and escape.
- A killed carrier drops its cores. They float back to the vault at 1.2 tiles/s, and any empty-handed enemy within 0.5 tiles can grab one.
- With the vault empty, enemies circle it for `circle` seconds (`content/rules.json`, 5), grab any core that floats home, and otherwise leave with nothing.
- Flyers ignore the maze and fly straight.
- Building is refused if it would cut every route or trap an enemy (`SH.canBuild`). Enemies always walk tile-centre to tile-centre, so a tower can never land on one.
- Waves overlap: the next wave starts `interval` seconds after the last one. Calling it early pays `earlyBonus` (3) credits per second skipped. Wave 1 waits for the player.
- Damage: a shield absorbs first and regenerates after 2.5 s without hits. Armour subtracts flat damage, but at least 25% always gets through.
- The game is lost when no cores are left anywhere (vault + floating + carried). It is won when every wave has spawned and every enemy is gone.
- Score = credits earned from kills + 50 per wave cleared + 300 per core saved (wins only). Medal: gold for all cores, silver for at least half, bronze otherwise.
- **Endless:** after a win, `keepPlaying()` returns to a build phase and `CONTENT.endlessWave` makes the waves from then on.
  Enemy count, health (x1.08, compounding) and total strength rise every wave; bosses come every 5th extra wave, one more each time.
  The numbers are in `ENDLESS` (`content.js`). It ends when every core is lost. The win's medal and challenges stay, and kills and
  waves (+50 each) add to its score. Each run has a `run` id, so it updates its own leaderboard entry (at every wave start and at the end).
- Interest: at each wave start from wave 2, unspent credits earn 5% up to 100 (`content/rules.json`), paid just after the autosave so a resume can't collect it twice.
- Selling refunds 75% (85% with Salvage crews), or 100% before wave 1.
- Damage types (`SH.TYPES`) scale armour and shield damage. Status: burn (damage over time, refreshed by the best
  source), exposed (takes more damage), stunned, frozen (3 s of cold from Deep Freeze), grounded (a flyer hit by
  Skyscreen walks briefly and ground towers can hit it).
- Flyers follow a map's `flight` routes (`G.flight` in `SH.parseMap`: `in` and `out` curves per gate); one that changes its mind joins the new route
  at the closest point. Pulse, Stasis and Flak hit them anywhere. Lance, Arc and Flame need them exposed: inside a Radar Mast's circle, or carrying a core
  (`coreGlow` in `rules.json`). The Mortar never hits air.
- **Questions:** `startWave()` first calls `ask()`, which can set `g.hold` (pick a card every third wave, or a boss warning 3 waves ahead). Nothing moves until
  `answer()`. The card offer depends only on the run id and the wave, so it can't be rerolled. `opt.live` (a person is playing) turns on warnings, slow motion and
  rewind points; `opt.cards` alone gives the bots cards. `SH.cardMods` / `cardStats` / `towerCost` apply the cards on both sides.
- **Rewind:** a live game keeps a save per wave in `g.marks` (memory only). After a loss, `retryPoints()` picks up to three; a rewound game has `rewound: true`, and
  `PROF.record` never scores it.
- Messages: server to client `hold`, `next` (the coming waves); client to server `answer`, `rewind`.
- Level 4 is a fork: `upgrade(id, fork)` needs the tower's `<k>.3` research. `SH.towerStats(def, lvl, fork, mastered)`
  gives the stats; the fork's `fx` switches change behaviour in `towerTick`.
- Research (`content/research.json`) is earned once per map from the best medal plus met challenges
  (`profiles.research`). The owned list is copied into the game at start (`opt.tech`) and saved with it, so a resumed
  game keeps the research it started with. Test scenarios with `allTech` own everything.

## Network protocol (JSON over WebSocket)
Client → server: `hello {token,name,theme}`, `name`, `theme`, `board {map}`, `start {map | test}`, `resume`, `quit`, `abandon`, `build {k,x,y}`, `up {id, fork?}`, `research`, `tech {list}`, `sell {id}`, `aim {id,m}`, `speed {v:1|2|4}`, `pause {on}`, `next`, `keep` (play on after a win).

Server → client:
- `welcome {token, prof, content, research}`, `research {research}`, `prof`, `board`, `start {map, test, content, cores}`, `end {r, rank, prof, board}`, `endless` (the reply to `keep`), `err {msg}`.
- `tw`: the tower list, sent when it changes.
- `s` (snapshot): state, credits, vault, wave, next timer, speed, pause, and `en` (enemies). Each enemy is `[id, kind, x*100, y*100, hp%, shield% or -1, carry, slowed, status]` (status bits: 1 burning, 2 stunned or frozen, 4 grounded, 8 exposed). The tower list is `[id, k, x, y, lvl, aim, fork, spent, rank, kills]`. Also `fc` (floating cores), `ta` (tower angles), and `fx` (event tuples: `shot`, `flak`, `rail`, `pulse`, `shell`, `chain`, `boom`, `die`, `steal`, `escape`, `ret`, `build`, `up`, `sell`, `wave`, `bonus`, `end`).

## Save and resume
- Each wave start autosaves (`Game.save`). The save holds the towers, levels, credits, the wave index, and all remaining cores counted as in the vault.
- Quitting or disconnecting keeps the save. Before wave 1, the board is saved as it stands.
- Resume rebuilds the board and restarts that wave from its beginning.
- Finishing a game deletes the save; **Continue** writes a new one, and endless waves autosave as usual. Starting a new game asks first, because its first wave overwrites the save.
- Test games are never saved or scored.
