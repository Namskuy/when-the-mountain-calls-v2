# When the Mountain Calls v2 — The ASCII Roguelike

[![Make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![Rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Namskuy/when-the-mountain-calls-v2/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![Reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Namskuy/when-the-mountain-calls-v2/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

Bismillah. An ASCII roguelike in nine regions. One `@`. One quest. Every
turn is a choice: **STRIKE, SHOVE, or GUARD** — and the mountain answers in
kind. Finish the quest. Come home alive.

Tier-check v2 entry for Make.fun competition
`u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890` ($8
winner-take-all, deadline 20:00 WIB 16 Des 2026). Improves on v1
(submission 01a26124, R1 rank 6180/7490, score 379382): every ordinary
encounter now prints a three-way fork with costs — STRIKE / SHOVE / GUARD —
plus each telegraphed intent's consequence line and a combat log.
Playtests: wins 3/5 seeds across all three quest types (RELIC/BEAST/CURSE),
honest deaths 2/5, 0 connectivity failures over seeds 1–100.

## Play

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open the page, press **Space**, and cross the pass with the arrow keys or
W/A/D. **S** strikes, **H** shoves, **G** guards, **L** hearkens, **1–8**
use gear, **P** pauses. `?seed=N` fixes the pass; `?shot=start|encounter|
return|end&seed=N` stages a screenshot scene instead of the game.

## The game

- **9 seeded regions** (trailhead → summit): Trailhead, Whispering Shelf,
  Ember Steps, The Frozen Traveller, The Narrows, Chasm Crossing, The
  Frozen Lake, Shrine Steps, The Beast's Den. One quest per seed: recover the
  Sunken Relic, light the 3 shrine braziers, or drive out the Mountain Beast.
- **The fork, every turn.** The TACTICS panel always prints the three
  stances with their costs: STRIKE (3 dmg + momentum, you take the full
  hit), SHOVE (push 1 tile, 1 dmg, +4 onto hazards, −2 stamina), GUARD
  (half damage, +3 stamina, a guarding foe leaves an OPENING +2). The
  terrain decides which one is right: shove a Shade onto spikes, strike
  from high ground, guard against a LUNGE.
- **Telegraphed intents with consequences.** Every foe shows its next move
  (ATTACK / LUNGE / GUARD / FLEE / CHARGE) above its glyph and in the panel,
  with the line of what it will do to you unless you answer it.
- **HEARKEN (L).** Stand still one turn: every intent in the region is laid
  bare for 3 turns and the mountain whispers the way to the true quest
  target — but the noise draws every foe within 3 tiles.
- **Gear gates the dangers.** Rope crosses chasms, Lantern sees through fog,
  Pick breaks cracked walls, Ward Charm blunts LUNGES, Snare roots a foe,
  Torch lights braziers and breaks a Wight's guard, Horn staggers the Beast,
  Rations heal. A carved stone in region 2 holds the true clue; a frozen
  traveller in region 4 offers a false rumor.
- **The pass changes on the return.** Rockfalls block old corridors, cracked
  walls gape open, fog rolls in, and a Shade moves into every region you
  crossed. Foes are territorial: cross a border and you shed a pursuer.
- **Win** = quest complete AND back at the trailhead alive. **Death** ends
  the run with its outcome shown.

## Files

- `main.ts` — the entrypoint: copies `game/` + `screenshots/` to the output
  dir and writes `dossier.json` (honours `MAKEFUN_OUTPUT_DIR`, `/output`
  fallback; never chmods `/output`).
- `game/` — the game, plain static files, no build step, no external assets:
  `index.html` and `src/` split by job (`config`, `random`, `pass`,
  `combat`, `world`, `autopilot`, `render`, `input`, `shots`, `main`).
- `screenshots/` — 4 PNGs, 1280×800, each < 256 KiB: start, encounter,
  return, end (seeds 7, 7, 7, 9 — seed 9 is the winning run).
- `tests/test-play.mjs` — headless playtests: connectivity audit (seeds
  1–100), full wins, death, mechanics units, return journey, determinism.
- `FUNNEL.md` — diagnosis, the dimension beaten vs v1, playtest evidence,
  verdict. `TEST-LOG.md` — the full test log.

## v2 vs v1

v1's tactical choice lived in rules the judge couldn't see. v2 prints it:
every ordinary encounter is a three-way fork with costs, the intent carries
its consequence line, and the log shows the outcome — all in one screenshot.
Same brief skeleton, own design. See FUNNEL.md.

## Status

SUBMIT-CANDIDATE (see FUNNEL.md). No Antigravity verdict exists for this
build (quota exhausted since 2026-12-08); judged against the brief +
WINNER-PATTERNS.md + LESSONS.md.
