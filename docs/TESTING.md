# Testing

Never test against the live server (3200), or Risk of Evil's (3000). Always set `DM_DATA` to a scratch folder.

1. **Syntax:** `node --check <file>` for each edited JS file.
2. **Rules (headless, no server):** `DM_DATA=<scratch> node tools/sims/smoke.js`. It runs 24 checks:
   - content loads, and auto waves are deterministic
   - the maze rule refuses a full wall
   - the refund
   - theft leading to a loss
   - drop and float-home
   - a full defended win
   - autosave and resume
   - profiles and leaderboards
   Then `DM_DATA=<scratch> node tools/sims/techtree.js`: 44 checks for damage types, aim modes, flame and boost,
   every Level 4 fork (stats and behaviour), the research lock, research points and budget, save/restore of forks,
   and a full game won with forks.
3. **Real client (headless Edge):**
   - Start a test server: `PORT=3201 DM_DATA=<scratch> node server.js`.
   - Run `node tools/sims/browser.js`, or run its four parts at the same time (about a minute): `browser.js game`, `labs`, `ends` and `touch`. It clicks through the menu, builds, runs a wave, saves and resumes, switches theme, opens the test page, and checks the lose and win screens, then hovers a cell in each lab, plays the Music lab in boss mood, hovers the Theme ideas cards and plays one song, and checks the game music follows the wave. It also blocks a pinch-zoom, and on an emulated tablet checks tap to preview, tap again to build, Cancel (`dm-touch.png`) and full screen (with a stand-in for the browser's own call, which headless Edge refuses: check the real thing on a phone). It saves screenshots `tools/sims/dm-*.png` (git-ignored) and reports a JS error count, which must be 0.
   - Stop port 3201. The script uses CDP port 9334 (parts use 9335 to 9338); set `EDGE=` if Edge lives elsewhere.
4. **By hand:** `http://localhost:3200/test` is the test landing page:
   - **Towers** (`/towers`): every tower, one row each, levels left to right, same tile scale. Hover a cell and dummies walk through its range; it fires with real stats, effects and sound.
   - **Enemies** (`/enemies`): each enemy walks a lane at real speed, steals a core and runs; click to shoot it.
   - **Music** (`/music`): the theme's song. Switch moods, mute or solo tracks, edit patterns live, and copy the song JSON. See MUSIC.md.
   - **Theme ideas** (`/themes`): ten candidate themes drawn in `public/themes-lab.js`. Each card shows one tower and one enemy with their own floor, path, effects, sounds and a short song. It is a sketchbook: a theme the user picks becomes a real `content/themes/*.json` plus art.
   - Both have a theme picker, volume and a **Sound board** with every sound (towers at levels 1–3).
   - Below them, sandbox games. Nothing here is saved or scored.
