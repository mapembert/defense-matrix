# Music

Each theme carries its own song in the `"music"` key of `content/themes/<id>.json`. `public/music.js` (`MUSIC`) plays it.
It is a small pattern sequencer on Web Audio: no library, no sample files. Strudel inspired it, but the code is our own.

## How the game uses it
The game picks a **mood** and the song switches on the next bar:

| Mood | When |
|---|---|
| `calm` | Menu, and the build phase between waves |
| `wave` | A wave is running |
| `danger` | An enemy is carrying a core, or the vault holds less than 35% of its cores |
| `boss` | A boss is alive |

When the mood rises, a filter sweep and a crash cover the change. The music fades out on the win or lose screen.
The **Music** button in the HUD (hotkey **B**) toggles it. The volume is saved in the browser.

## Song format
```json
"music": {
  "name": "Overclock", "bpm": 140, "scale": "a:minor",
  "moods": { "calm": ["pad"], "wave": ["kick", "bass", "pad"], "danger": [...], "boss": [...] },
  "tracks": {
    "kick": { "s": "kick!4", "pump": 0.45 },
    "bass": { "inst": "supersaw", "n": "[~ 0 0 0]*4", "add": ["<0 5 2 6>", "-7,-14"], "lpf": 0.45, "env": 1.5, "duck": true }
  }
}
```
A track plays in every mood whose list names it.

### Track keys
| Key | Meaning |
|---|---|
| `n` + `inst` | A note pattern. Numbers are scale degrees (0 is the root); note names (`c4`, `eb3`) also work |
| `s` | A drum pattern: `kick snare clap hat ohat shaker rim tom wood crash riser pulse` |
| `add` | Transpose patterns in scale steps, applied in turn. A comma stacks them: `"-7,-14"` adds two octaves down |
| `scale`, `oct` | Override the song scale (`"d:dorian"`); shift octaves |
| `vel` | A velocity pattern, e.g. `"[0.4 1]*4"` |
| `gain`, `pan` | Volume (default 0.8); pan is a number, `"rand"` or `"sine"` |
| `lpf`, `q`, `env` | Filter: up to 1.5 maps to `(x*12)^4` Hz, above that it is Hz. `[low, high, bars]` sweeps it. `env` is the filter envelope amount |
| `att`, `dec`, `sus`, `rel`, `clip` | Envelope, and the note length as a share of its step |
| `seg` | Repeats each note in N even steps |
| `gate` | `[density, seed, length]` gives a trance gate: a seeded random on/off chop |
| `delay`, `rev` | Echo and reverb sends |
| `duck`, `pump` | `duck` lets the kick push the track down (sidechain); `pump` (true or a depth) makes the track do the pushing |
| `fm`, `fmh`, `note` | FM amount and ratio for `bell kalimba marimba pulse`, which also take a `[low, high, bars]` sweep; `note` sets drum pitch |
| `detune` | Supersaw spread |

Instruments: `supersaw saw square tri sine sub bass acid pluck pad organ flute bell kalimba marimba pulse`.

## Pattern language
| Pattern | Meaning |
|---|---|
| `0 2 4 7` | The steps share one bar |
| `[0 2]` | Squeezes the group into one step |
| `<0 5 2 6>` | One per bar, in turn |
| `0, 4` / `[0,2,4]` | Plays together |
| `x*4` / `x/2` | Faster or slower |
| `x!3` | Repeats the step |
| `x@3` | Makes the step 3 times as long |
| `~` | A rest |
| `x?` | Plays half the time |

## Music lab (`/music`, on the `/test` page)
- **Play and moods:** play the current theme's song and switch moods (keys 1 to 4).
- **Live edits:** change any track while it plays: its pattern (Enter applies, errors show in red), transpose, volume, filter, echo and space.
- **Track controls:** mute (M), solo (S), and which moods it plays in (C, W, D, B).
- **Views:** an oscilloscope and a scrolling piano roll.
- **Copy song** copies the edited song as JSON. Paste it over `"music"` in the theme file; it needs no restart.
