# The balance engine

`tools/balance/` plays thousands of real games with scripted players and turns the results into proposed numbers.
It uses the game's own rules (`sim.js`), so it can't drift from the real game. It needs no server, reads no player data,
and **never edits `content/`**: it prints proposals, and also saves them in `tools/balance/out/` (git-ignored).

| Command (`node tools/balance/run.js ...`) | Answers |
|---|---|
| `play` | How does every strategy do on every map, and which waves lose games? |
| `tune` | Which wave numbers hit the win rates in `targets.json`? Checked again on new games. |
| `enemies` | What is each enemy worth (`cost` in `enemies.json`, which sets how many a generated wave gets)? |
| `towers` | How much worse do games go without each tower? |

**Watch it:** the self-play page (`/selfplay`, linked from `/test`) lets you pick a map and see all twelve strategies play it at once.
Click a board for full size. It runs the same `sim.js` and `bots.js` in the browser, so match N there is `--seed N` here.
Once `tune` has run, its Difficulty menu can also show the proposed waves. `web.js` feeds the page.

**Score:** `score()` in `bots.js` is 100 per core kept (scaled to a 20-core vault) + credits banked (up to 500) + 50 per wave cleared; cores and credits count only
if the vault holds. On the page, set the waves per game, the matches in a series, and one map or all of them. In the engine: `play --waves 40`.

**Trials:** `trials.json` holds ideas tried with the bots only (the wall block, the Rail Lance's blind spot). Watch one with the Trial menu on `/selfplay`,
or run `play --trial wall`. To make one real, move its patch into `content/`, and give it a name, colour and art in the themes.

Options: `--maps a,b`, `--strats a,b`, `--games N` (per map and strategy), `--tech none|mid|full`, `--heat 1.2`, `--seed N`.
It uses 70% of the CPU cores at low priority; set `WORKERS=n` to change that. About 25 games a second on 11 cores.

## How it works
- **Strategies** (`bots.js`) are data: what to buy, where to build, when to upgrade, how much to maze, whether to call
  waves early. Add one by adding a line to `STRATEGIES`. The bots judge towers from their JSON stats.
- **Heat** is one difficulty dial per map. It scales `growth` and `hpGrowth` (and `budget` by its square root), or the
  health of hand-written waves. `tune` searches for the heat that meets the target, then prints the real numbers.
- **Targets** (`targets.json`) are the average over all twelve strategies, some of which play badly or cheaply on purpose.
- Every game is repeatable: the same map, strategy and seed always give the same result.

## Limits
- Bots don't sell towers, change aim modes, or react to one thief the way a person does. Treat results as a guide, then playtest.
- Changing enemy `cost` changes every generated wave, so run `tune` again afterwards.
- Changed waves make old leaderboard scores for that map not comparable.

Check the engine itself with `node tools/sims/balance.js`.
