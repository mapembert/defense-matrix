# Operations

## Running
- First time: `npm install` (or keep the bundled `node_modules/ws`).
- **Double-click `Start Defense Matrix.cmd`**, or run `launch.ps1`. Either one starts the server on port 3200 plus a Cloudflare quick tunnel, and copies the share link to the clipboard.
  - **Restart game** restarts only the server, so the link stays the same and players reconnect and resume.
  - **Clear leaderboards** empties every map board. It saves a backup first and keeps profiles.
  - Closing the window stops everything.
- Without the launcher: `npm start` (port 3200, or set `PORT`). The launcher writes its logs to `logs/`.
- It can run alongside Risk of Evil (port 3000). Each game has its own tunnel link.

## Data (`data/`, never committed)
- `profiles.json`: name, games, wins and per-map bests, keyed by a random browser token.
- `scores.json`: the top 20 per map. `saves.json`: one resumable game per profile.
- `admin.key`: created on first run, and used only by the launcher. Never print it or send it anywhere.
- `backups/`: leaderboards from before each clear.
- Players keep their profile through the token in their browser's localStorage. There is no password, and no recovery yet (see the roadmap).

## Git
Not a git repository yet. If you make it one, keep `.gitignore` (data/, logs/, node_modules/, screenshots).
