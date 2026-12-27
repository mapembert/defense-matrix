```
 ____  _____ _____ _____ _   _ ____  _____   __  __    _  _____ ____  _____  __
|  _ \| ____|  ___| ____| \ | / ___|| ____| |  \/  |  / \|_   _|  _ \|_ _\ \/ /
| | | |  _| | |_  |  _| |  \| \___ \|  _|   | |\/| | / _ \ | | | |_) || | \  /
| |_| | |___|  _| | |___| |\  |___) | |___  | |  | |/ ___ \| | |  _ < | | /  \
|____/|_____|_|   |_____|_| \_|____/|_____| |_|  |_/_/   \_\_| |_| \_\___/_/\_\
```
**Hold the vault. Build the maze.**

A browser tower-defence game. Raiders stream in to steal the cores from your vault and carry them back out. Your towers do two jobs: they shoot, and they *are* the walls, so where you build decides the path the enemy has to take.

```
  S . . . . # # # . . . . . . .      S  spawn / exit
  . . ▲ ▲ . # . . . ▲ ▲ ▲ . . .      C  your vault of cores
  ~~~~~~╮ . # . ▲ . . . . ╭~~~~ C    ▲  towers (also walls)
  . . ▲ ╰~~~~~~~~~~~~~~~~~╯ . .      ~  the route they're forced to walk
```

## Play
- Click a tower in the bottom bar (or press **1–9**), then click a tile. Hold **Shift** to keep building. Right-click or **Esc** cancels.
- On a touchscreen, the first tap shows the tower and its range, and a second tap on the same tile builds it. **Cancel** is at the left of the bottom bar.
- On a phone or tablet the game goes full screen when you start a map; the **Full** button switches it on or off. Browsers that don't allow it (iPhone) show an Add to Home Screen tip instead.
- You can't seal the vault off: there must always be a route, so make it a long one.
- A raider shot down while carrying a core drops it. The core floats home, unless another raider grabs it first.
- **Space** starts the first wave. **N** calls the next wave early for bonus credits. **F** switches speed (1x/2x/4x). **U** upgrades, **S** sells, **M** mutes.
- After a win, press **Continue** for endless waves: more enemies and more health every wave, until your cores are gone. Your medal is safe.
- Unspent credits earn 5% interest (up to 100) each time a new wave starts. Build now, or wait?
- Save every core for gold. The game autosaves at every wave, so you can leave and resume later.

## Features
- 17 maps (ten with their own scenery and house rule), 10 towers with 3 levels each, 6 enemy types including a boss, and overlapping waves.
- Online features: player profiles, per-map leaderboards with medals, personal bests, and resume from any device session. Share it with friends over a Cloudflare link.
- **Fully moddable:** every tower, enemy, map, wave and theme is a JSON file in `content/`. Two themes ship with it, *Neon Grid* and *Hive Garden*, and a theme can rename and re-skin everything (see `docs/CONTENT.md`).
- A test page at `/test` with sandbox scenarios.

## Run it
- Windows: double-click **`Start Defense Matrix.cmd`**. It starts the server and copies a share link.
- Anywhere: `npm start`, then open http://localhost:3200.
- Needs Node 20+.

All names, art and content are original.
