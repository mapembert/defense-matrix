# Tech tree

**Built (2026-12-24):** layers 1 (damage types), 2 (Level 4 forks) and 4 (research), plus the Flame and Boost
towers. Layer 3 (upgrade cards) is built. Rail Lance's B fork became *Wide Beam*. The live numbers are in
`content/towers.json` and `content/research.json`; this file keeps the original reasoning.

## Original proposal

Visual version: `/techtree.html` (linked from `/test`).

Goal: more "gamer crunch", meaning real choices with trade-offs, both during a game and between games, without
breaking the maze-building core or the leaderboards. All names below are generic slot names; each theme renames
them (for example Firebase Kestrel's Pulse Level 4A could be "Rotary Cannon").

## What other games teach (summary of the research)
- **Branching tiers beat linear tiers.** Bloons TD 6 gives every tower three paths, but you can take only one path to
  the top tier plus a little of a second path (a "5-2-0" tower). The crunch is *which* path, not *whether* to upgrade.
- **The meta tree must be refundable.** Kingdom Rush's star tree (5 upgrades per tower type, bought with stars
  earned on maps) has a free Reset button, so players experiment instead of fearing a wrong pick. Later entries
  split the tree into two branches that rejoin at an ultimate.
- **Meta progression should add to a good game, not replace it.** If every win needs grinding, the game turns
  repetitive. Defense Grid 2 is the cited good case: its tower modules change how towers play, not just their numbers.
- **The roguelite pattern ("pick 1 of 3 cards") gives each run a different shape** and creates synergy hunting. It
  works best when the cards change *rules* ("shots pierce") rather than adding flat +5%.

## The four layers

### 1. Damage types vs. defences (the foundation that makes every other choice matter)
Today, armour is a flat reduction, shields absorb, and flying is just a target flag. Give each tower a damage type:

| Type | Towers | vs. Armour | vs. Shield | Notes |
|---|---|---|---|---|
| Kinetic | Pulse, Lance | full armour applies | ×1.0 | the reliable all-rounder |
| Energy | Arc, Stasis | armour applies twice | **×1.75** | shield breakers |
| Explosive | Mortar, Flak | **armour halved** | ×0.6 | anti-armour, weak to shields |

So brutes and the boss want Mortar, and wardens want Arc. That makes the mixed waves a puzzle you build for.

### 2. Level 4 specialisation: one fork per tower (in game, costs credits)
Levels 1–3 stay as they are. At Level 3, a tower can buy **one** of two Level 4 forks; the other is locked for that
tower. Each fork changes behaviour, not just numbers.

| Tower | 4A | 4B | Cost |
|---|---|---|---|
| Pulse | **Overdrive**: fire rate ×2, damage ×1.2, but overheats after 4 s of firing (1.5 s cooldown) | **Penetrator**: shots pierce 2 enemies, ignore 6 armour, and *Expose* the target (+15% damage taken for 2 s) | 260 |
| Arc | **Storm Grid**: +3 chain jumps, no damage fall-off per jump, every 3rd hit stuns 0.3 s | **Shieldbreaker**: ×3 vs. shields, and stops shields from regenerating for 6 s | 320 |
| Stasis | **Deep Freeze**: slow 75%; an enemy slowed for 3 s straight freezes for 1 s (bosses only slow) | **Amplifier**: no extra slow, but enemies in the field take +20% damage and towers in range get +10% rate | 240 |
| Mortar | **Siege Battery**: damage ×1.8, splash ×1.3, leaves burning ground (10 damage per second for 2 s) | **Cluster**: each shell splits into 4 bomblets at 35% damage, fire rate ×1.3 | 400 |
| Lance | **Executioner**: kills any non-boss below 15% health outright; +50% damage vs. bosses | **Piercer**: the beam hits every enemy in a line; −20% damage per enemy passed | 480 |
| Flak | **Skyscreen**: range ×1.3; fliers it hits are *grounded* for 1.5 s, so ground towers can hit them | **Dual-purpose**: can also hit ground targets at 60% damage | 300 |

Selling keeps the usual refund (the full cost before wave 1, otherwise SELL). Level 4 is unlocked per tower in the meta
tree (layer 4), so new players see the forks gradually.

### 3. Field doctrines: pick 1 of 3 cards (in game, free)
**Built** as upgrade cards on 2026-12-25; the live set is `content/cards.json`. Below is the original design.
After waves 3, 6, 9… (and after a boss), the game pauses and offers **3 random doctrine cards; pick 1**.
A run ends up with 3–5 doctrines, so every run plays differently. Cards come in common, rare and prototype tiers.
Examples (24–30 in the full set):

| Card | Tier | Effect |
|---|---|---|
| Hollow Point | common | Kinetic: +25% damage vs. targets with 0 armour |
| Supply Drop | common | +150 credits now |
| Salvage Crews | common | Selling refunds 90% for the rest of the game |
| Forward Observer | common | Mortar range +1 tile, and Mortar minimum range −0.5 |
| Capacitor Banks | rare | Arc and Stasis: the first shot after 3 s idle deals ×3 |
| Conductive Rounds | rare | Slowed enemies take +30% from Energy damage |
| Ricochet | rare | Pulse shots bounce once to a second target at 50% |
| Thermite | rare | Explosive hits leave 1.5 s of burning ground |
| Interest | rare | At the end of each wave gain 5% of unspent credits (max 100) |
| Overclock Protocol | rare | All towers +15% rate; tower costs +10% |
| Black Budget | prototype | Level 4 forks cost 40% less |
| Twin Fork | prototype | ONE tower may take both Level 4 forks |
| Last Stand | prototype | Each core lost gives every tower +8% damage for the rest of the game |

Card picks are part of the save file, so resume still works. The daily challenge can use a fixed seed, so everyone
sees the same cards.

### 4. Research tree between games (meta, refundable)
**Currency:** *Research*, earned **once per map per medal** (bronze 1, silver +1, gold +1) plus **2 challenges per map**
worth 2 each (for example "win with no Mortar" or "lose 0 cores on wave 10+"): 7 per map, so 49 Research with the
7 maps today, and more maps add more. Research never comes from repeating the same map, so there is no grinding.
**Reset is free at any time** outside a game.

Tree layout: a **Command** trunk plus one 4-node branch per tower (6 branches), 31 nodes in all (53 Research for
everything, so even a player with all 49 must specialise).

| Branch node | Cost | Example (Pulse branch) |
|---|---|---|
| 1. Field kit | 1 | Level 1 costs 10% less |
| 2. Drill | 1 | +1 doctrine card offered (4 instead of 3) when the card affects this tower |
| 3. **Unlock Level 4** | 2 | Level 4 forks become buyable |
| 4. Mastery (needs 3) | 3 | 4A: overheat time 4 s → 6 s. 4B: pierce 2 → 3 |

| Command trunk | Cost | Effect |
|---|---|---|
| Logistics I / II | 1 / 2 | Start credits +50 / +100 |
| Early-call bonus | 1 | Early-call bonus ×1.25 |
| Recovery drones | 2 | Dropped cores float home 30% faster |
| Doctrine reroll | 2 | One reroll of a card offer per game |
| Veteran crews | 2 | Towers gain ranks at 25 / 75 / 200 kills, each +5% damage |
| Target control | 1 | Unlocks per-tower targeting: first, last, strongest, fastest, air first |

### Keeping the leaderboards fair
- Every score records the Research spent and the doctrines picked. The board shows a small "R12" tag.
- **Daily challenge** and a new **Classic** board use no research (everyone starts equal).
- Medals keep their current rules (cores kept), so research makes medals easier but not free.

## Balance targets (for the sims)
- Average-skill run on First Light, no research: silver. With 15 Research spent: gold.
- No single doctrine should raise the win rate in `tools/sims/` by more than 10 percentage points on its own.
- Each Level 4 fork should be the better pick on at least one map or wave mix (the sim compares A vs. B).
- A Level 4 tower should be worth about 1.6–1.8 Level 3 towers for credits spent, so it is a choice and not automatic.

## Build order (if approved)
1. Damage types and the armour/shield table (`towers.json`, `sim.js`), plus targeting modes. Small, and changes play the most.
2. Level 4 forks: `levels[3]` becomes `{ "a": {...}, "b": {...} }`, with new behaviour flags in `sim.js`, panel buttons,
   and tower lab cells (4 levels × 2 forks). Skins draw `lvl 3` with a `fork` argument.
3. Doctrine cards: `content/doctrines.json`, the pick screen, saves.
4. Research tree: `profiles.js` (research, spent nodes), a `/research` page, and leaderboard tags.
