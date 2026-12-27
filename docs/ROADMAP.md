# Roadmap

## Stubbed and working now
- Single-player games on 7 maps, 6 towers with 3 levels each, 6 enemies including a boss, and 2 themes.
- The maze rule, core theft and float-home, overlapping waves, early-call bonus, 1x/2x/4x speed, and pause.
- Endless mode: **Continue** after a win, with waves that grow for ever.
- 17 maps. Ten have their own scenery, enemy mix and house rule (`look`, `auto.mix`, `twist`).
- Upgrade cards (23), boss warnings, the wave preview, retry after a loss (practice), kill streaks, close calls and boss kills in slow motion.
- Online: the server runs the game, browsers just draw it.
  - Profiles by browser token.
  - Per-map leaderboards with medals.
  - Personal bests.
  - Autosave and resume, which also survives a server restart or a dropped connection.
  - Cloudflare sharing.
  - The `/test` page.

## Next candidates
- **Multiplayer:** rooms with codes (like Risk of Evil), several connections per `Game`, a shared or split credit pool, and per-player tower colours.
- Profile recovery phrase (as in Risk of Evil), so a player can move to another browser.
- Tower specialisations at level 3 (a branch choice), and a global upgrade/research tree between maps. Full proposal: `docs/TECHTREE.md`.
- A map editor page that writes `content/maps/*.json`.
- Theme sounds and music (files in `content/themes/<id>/`).
- More enemy behaviours: splitters, healers, burrowers that skip a stretch of maze, and shield-breakers.
- (Once there are about 50 maps, the user's call) A campaign: map unlocks by medal, plus story text per map.
- (Also waiting for about 50 maps) Daily challenge (a fixed seed and modifiers) with its own leaderboard.
