# Defense Matrix: notes for Claude

A browser tower-defence maze game: enemies walk to your vault, grab cores and carry them back out; you build towers that also form the maze.
Inspired by the maze-building genre, but all names, art, maps and story are original. Everything gameplay-related is data in `content/`, and themes can rename and re-skin it all.
Node 20 + `ws` server; vanilla JS + Canvas client; no build step. Windows 11 host, shared over a Cloudflare tunnel. Sister project: `C:\dev\Risk-of-Evil`.
**Single player for now.** The server already runs the game (one `Game` per connection), so multiplayer means adding rooms, not a rewrite (see `docs/ROADMAP.md`).

## Longer notes
- `docs/ARCHITECTURE.md`: files, the sim, the network protocol, save/resume, scoring
- `docs/CONTENT.md`: how to add towers, enemies, maps, waves and themes (JSON only)
- `docs/TESTING.md`: the smoke sim, the headless Edge check, the `/test` page
- `docs/OPERATIONS.md`: running, the launcher and Cloudflare, data files, safety rules
- `docs/TECHTREE.md`: damage types, Level 4 forks, research and upgrade cards (all built)
- `docs/BALANCE.md`: the balance engine (scripted players, wave tuning, enemy and tower worth)
- `docs/ROADMAP.md`: what's stubbed, what's next
- `README.md`: the player-facing overview

## Hard rules
1. Ports: the live server is **3200** (Risk of Evil's live server is 3000: never touch it). Test on a temporary **3201** server, then stop only that one:
   `Get-NetTCPConnection -LocalPort 3201 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`
2. Every test server or sim sets `DM_DATA` to a scratch folder, so it never writes the real `data/`.
3. `data/` (holds `admin.key` and player data), `logs/` and `node_modules/` are never committed. The admin key is never exposed over the web.
4. Server-file changes (`server.js`, `sim.js`, `content.js`, `profiles.js`, `tests.js`, `public/shared.js`) need the launcher's **Restart game** button. Client-only changes need a page refresh. **Content JSON changes need neither**: they load at the start of the next game.
5. Run `node --check` on every edited JS file, then `tools/sims/smoke.js` and `tools/sims/techtree.js` (and `browser.js` for client changes).
6. Commit and push only when the user asks.
7. All art, sound, names and characters stay original: no copying from Defense Grid or any other game.

## Working style the user likes
Short progress updates. Plain-language reports of what changed, plus the restart or refresh reminder.
The user playtests and reviews; propose balance numbers rather than asking open questions.
