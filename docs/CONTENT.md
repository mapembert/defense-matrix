# Adding content (no code needed)

All gameplay lives in `content/`. Edits apply at the **start of the next game**, with no restart. If a file is broken, the server console (or the launcher's log in `logs/`) says why. The smoke test (`tools/sims/smoke.js`) checks everything loads.

## Towers: `content/towers.json`
```json
"pulse": { "cost": 100, "kind": "shot", "dmg": 11, "range": 3.0, "rate": 2.0, "ground": true, "air": true,
           "levels": [{}, { "cost": 90, "dmg": 1.7, "range": 1.1 }, { "cost": 180, "dmg": 1.6, "rate": 1.2 }] }
```
- `kind` picks the behaviour:
  - `shot`: single target, instant.
  - `chain`: jumps to `chain` more enemies, each hop doing 75% of the last.
  - `pulse`: hits everything in range and slows it by `slow`.
  - `shell`: a lobbed splash shell with `flight` seconds of travel and a `min` range.
  - `rail`: pierces everything in a line out to full range.
  - `flak`: splash, usually air-only.
  - `flame`: a short cone (`fx.cone`, radians) that sets enemies burning for `burn` per second over `fx.burnT` s.
  - `boost`: no weapon. Towers within `range` deal `boost` more damage (the best boost wins; boosts don't stack).
- `min`: a blind spot in tiles, nothing closer is hit. `kind: "radar"`: a tower with no gun that exposes flyers within its `range`. `airExposed: true`: can hit flyers, but only exposed ones (used with `"air": false`). `coreGlow: true` in `rules.json` also exposes any flyer carrying a core.
- `type` is the damage type: `kinetic`, `energy` (armour counts ×2, ×1.75 into shields), `explosive` (armour ×0.5,
  ×0.6 into shields), `fire` (ignores armour, ×0.5 into shields) or `none` (support). See `SH.TYPES` in `shared.js`.
- `fork` is Level 4: `{ "cost": 260, "a": {...}, "b": {...} }`. Each side has `name`, `up` (list of lines), optional
  `down`, `mtext` (the Mastery line), and its changes: `mult` (multiplies stats), `add`, `set`, `fx` (behaviour
  switches read by `sim.js`, such as `pierce`, `overheat`, `execute`, `grounds`, `cluster`), plus `mastery` with the
  same four fields. The player must own the tower's *Unlock Level 4* research to buy a fork.
- `levels[0]` is the base. Each later level costs `cost` and multiplies `dmg`, `range`, `rate` and `splash`. `chain` adds, and `slow` and `lead` replace.
- `turn`: how fast the gun swings, in degrees a second (later levels multiply it; leave it out for instant). It only fires once it points at its target.
- `bombs` (kind `scatter`): how many small bombs each burst throws in a ring out to `range`; each hits within `splash`. Later levels add to it.
  Its forks use `fx.mines` (bombs that miss stay as mines, this many at once) and `fx.stun` (seconds).
- `lead: 1` (mortars): aim where the target will be when the shell lands, following its route. The mortar gets this at Level 2.
- The order in the file is the order in the build bar and the hotkeys (1–9).
- Names and colours come from the theme, not from here.
- Optional `"sfx"`: the synth sound it fires with (`laser`, `arc`, `stasis`, `mortar`, `rail`, `flak`). By default it follows `kind`.
- See every tower at every level, firing, at `/towers` (a page refresh shows JSON edits).

## Enemies: `content/enemies.json`
```json
"brute": { "hp": 300, "speed": 0.9, "armor": 6, "bounty": 18, "shape": "square", "size": 0.40, "cost": 14, "from": 3 }
```
- Optional fields: `shield` (regenerating), `fly`, `carry` (cores taken at once), and `boss` (used for auto waves' boss slots).
- `shape` is one of `circle`, `tri`, `square`, `diamond`, `hex`.
- `cost` and `from` feed the auto wave builder: `cost` is the budget points per enemy, and `from` is the first wave index it can appear in.

## Maps: `content/maps/<id>.json`
- `tiles` is a list of equal-length strings, using the tile letters:

  | Letter | Tile |
  |---|---|
  | `.` | floor (walk and build) |
  | `-` | path (walk only) |
  | `o` | ledge (build only) |
  | `#` | wall |
  | `S` | spawn/exit (one or more) |
  | `X` | exit only (optional). If a map has any, thieves leave only by an `X`, and `S` is just the way in |
  | `C` | vault (one or more tiles) |

- Other fields: `name`, `desc`, `order` (menu position), `credits`, `cores`, `interval` (seconds between waves), and the optional `earlyBonus`.
- `challenges`: up to two per map, each worth 2 research once met in a win. Each is `{ "id", "name", ... }` with one rule:
  `no: ["mortar"]` (never build that tower), `maxTowers: 12`, `maxLvl: 2` (no tower above Level 2) or `early: 8`
  (call 8 waves early). `{tower}` in a name becomes the theme's tower name, as in `"No {mortar}"`.
- Waves are either hand-written or generated:
  - Hand-written: `"waves": [{ "g": [{ "e": "drone", "n": 10, "gap": 0.8, "at": 0, "s": 0 }], "hp": 1.2, "next": 30 }]`. Here `at` is the delay into the wave, `s` the spawn index (round-robin when left out), `hp` the HP multiplier, and `next` overrides `interval`.
  - Generated: `"auto": { "count": 20, "budget": 40, "growth": 16, "hpGrowth": 0.11, "boss": 10, "seed": 7, "air": 1.5 }`. This is deterministic, so leaderboards stay fair. Change `seed` for a different set.
- `flight`: the airship routes, one entry per gate in reading order: `{ "in": [[x, y], ...], "out": [[x, y], ...] }`, points in tiles to pass through from the
  gate to the vault, and from the vault to the way out. The game draws a smooth curve through them, so four points round a spot make a loop. Left out, routes bow gently.
- `look`: the map's own scenery, `{ "wall", "path", "colors" }`. `wall`: ice, metal, rock, shell, water, hedge, cloud, sand or lava. `path`: ice, belt, planks, metal or dirt.
  `colors` replace the theme's `floor`, `line`, `path`, `wall`, `wallTop` and `pad`. Left out, the theme draws the map.
- `twist`: a house rule, `{ "name", "text", "effect" }`. `effect` is the same as an upgrade card's, and lasts all game.
- `auto.mix`: which enemies like this map, such as `{ "glider": 5, "brute": 0.5 }` (1 = as often as normal).
- The loader refuses a map whose spawns can't reach the vault.

## Shared rules: `content/rules.json`
- `interest`: `{ "rate": 0.05, "cap": 100 }`. Each time a wave starts (from wave 2 on), unspent credits earn `rate`, up to `cap`.
  It isn't score. A map can override it with its own `interest`; `rate: 0` turns it off.
- `circle`: seconds an enemy circles an empty vault, hoping for a dropped core, before it leaves (0 = leave at once).

## Upgrade cards: `content/cards.json`
- Every third wave the player picks 1 of 3. The fields are explained in the file's `_doc`. A new card made of the existing effects needs only JSON;
  a new kind of `rule` needs code in `sim.js`. Check a new card with `node tools/balance/run.js cards`.

## Research: `content/research.json`
- `earn`: research per map for bronze, silver and gold (counted once, best medal), and per challenge.
- `command`: account-wide nodes, each `{ id, name, desc, cost, req? }`. The ids are read by `sim.js` (`log1`, `log2`,
  `early`, `drones`, `salvage`, `vet`, `spot`), so a new one needs code.
- `branch`: the four nodes every tower gets (`<tower>.1` Field kit, `.2` Drill, `.3` Unlock Level 4, `.4` Mastery),
  each needing the one before. A new tower gets its branch automatically.
- Players spend at `/research`; reset is free.

## Themes: `content/themes/<id>.json`
- A theme can rename and recolour everything. Its fields:
  - `name`, `title`, `tagline`.
  - `words`: what to call core(s), credits, wave and vault. The garden theme calls them seeds, nectar, swarm and seed vault.
  - `palette`: tile and UI colours (`route` = the walkers' line, `air` = the flyers' line).
  - `towers` and `enemies`: a `name` and `color` for each.
- **Sprites:** add `"sprites": { "pulse": "pulse.png", "drone": "drone.png" }` and put the images in `content/themes/<id>/`. They replace the procedural drawing.
  - Tower sprites point "up" and rotate to aim.
  - Enemy sprites are drawn at `size × 2` tiles.
- **Sounds:** add `"sounds": { "tower:pulse": "zap.ogg", "die": "pop.ogg" }` and put the files in `content/themes/<id>/`. A key is a sound name (open the sound board in a lab to hear them all) or `tower:<id>` for one tower. A file replaces the synth sound; anything not listed stays synthesised.
- **Skins (code-drawn art):** add `"skin": "skin.js"` and put the script in `content/themes/<id>/`. Iron Armada and Aether Foundry are full examples. The script calls:
  ```js
  ART.skin('<id>', {
    towers:  { pulse: { draw(x, s, lvl, ang, now, K) {...}, reach: 0.6 }, ... }, // at the tile centre; s = tile size; reach = muzzle distance in tiles
    enemies: { drone: { draw(x, r, now, o, K) {...}, side: true }, ... },    // facing +x; turned to the heading, or with side:true mirrored when walking left
    tile(x, c, px, py, s, i, j, palette) {...},                             // c is the map character; return false to use the default tile
    sfx: { 'tower:pulse'(out, t, { L, size, flight }, kit) {...}, boom() {...}, die() {...} } // kit.osc / kit.nz / kit.fm; return the reverb amount
  });
  ```
  - `K` is `ART.kit`: drawing helpers (`C` circle, `E` ellipse, `RR` rounded rect, `P` polygon, `L` line, `glow`, `gear`, `jag`, `shadow`, `rgba`, `mix`, `hash`).
  - Anything a skin leaves out falls back to sprites or the built-in shapes and sounds. Sprite files win over a skin.
  - The labs and the game all draw through the skin. Check a new skin in `/towers` and `/enemies`.
- **Music:** `"music"` holds the theme's song: tracks, patterns and which moods each plays in. Build it in the Music lab (`/music`) and paste the copied JSON. See [MUSIC.md](MUSIC.md).
- A new theme appears in the menu's Theme list automatically.

## Tests: `tests.js`
Add `{ k, name, desc, map, credits?, god?, cores?, startWave?, waves? }`. This one does need a **Restart game**, because tests.js is server code.
