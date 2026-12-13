# FUNNEL — When the Mountain Calls v2 (tier-check improvement)

Bismillah.

Campaign: `u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890`
"When the Mountain Calls: The ASCII Roguelike" — game, program/v1, FREE,
$8 winner-take-all (only rank 1 pays). Deadline 20:00 WIB 16 Des 2026.
Blind rounds x3; R2 cutoff 21:02 WIB 14 Des, final R3 at deadline. Force_Last.

## v1 result (what we are improving on)

- v1 submission `01a26124-351d-711a-a1a5-d66302542b89`, R1 rank 6180/7490,
  judge win-rate score 379382. Field is dense (neighbours within ~100 points),
  so real quality gains move rank — but rank 1 is a long way off.
- v1's game, in brief: ASCII roguelike, 9 seeded regions, 3 quest types,
  LISTEN (stand still, whisper arrow to the true target), enemy intent labels
  (ATTACK / LUNGE / GUARD / FLEE), 8 gear items gating dangers, pass changes
  on the return journey. A complete, working game — and it still scored 379.

## Diagnosis — why v1 scores low on "best tactical choice in an ordinary encounter"

The judge NEVER plays the game. It reads a contact sheet of screenshots plus
a short source outline, and its first-place measure is whether an ORDINARY
encounter offers a real tactical choice. Judged that way, v1 has four limits:

1. **The choice was in the rules, not on the screen.** An intent word floating
   above a glyph ("ATTACK") reads, in a still frame, as a label — not as a
   decision. The player's own options and their costs were never printed
   anywhere the judge could see. A screenshot of v1 shows *a monster with a
   word over it*; it does not show *a fork with consequences*.
2. **Ordinary encounters were tactically thin in the visible sense.** The
   interesting moves (lure a Shade onto spikes, Torch breaks a Wight's guard)
   were situational set-pieces, not every-turn decisions. In most turns the
   dominant move was "walk up and attack" — one real option, not a choice.
3. **LISTEN's cost is invisible in a still frame.** Trading a turn for
   information is a fine mechanic, but a screenshot cannot show time being
   spent. The judge sees the whisper arrow, not the price paid for it.
4. **The encounter panel listed facts, not a fork.** It told the player what
   was true; it never said "if you do X, then Y". The first criterion on
   which two entries differ decides the verdict — and on criterion 2, a game
   whose ordinary encounter *prints* three distinct options with printed
   costs beats a game whose encounter prints one label.

Honest note: v1 is a complete game and its score is not a bug — it is what a
good game with an *unseen* tactical layer scores when the judge can only see
screenshots. The fix is therefore not "more systems" but "make the choice
itself visible, every turn, in every ordinary fight".

## The dimension v2 beats v1 on (one stated dimension)

**Every ordinary encounter is a printed three-way fork with costs.**
Each turn the player is engaged, the TACTICS panel prints, in plain text:

- `S STRIKE — 3 dmg + momentum. You take the full hit.`
- `H SHOVE — push 1 tile, 1 dmg; +4 on hazards. −2 stamina.`
- `G GUARD — half damage, +3 stamina. Foe guards: OPENING +2.`

plus the enemy's telegraphed intent **with its consequence line**
("Shade LUNGES next turn — 3 dmg unless you GUARD or step aside") and a
combat log of the last turns ("You SHOVED the Shade onto spikes — 6 dmg!").

That is the whole bet: same brief skeleton (9 regions, 3 quests, true clue,
gear gating, changed return, death ends the run), but the tactical choice is
now (a) real — three options with different costs, different payoffs, and a
terrain interaction that changes which one is right; and (b) legible — printed
on screen in every encounter screenshot, so the judge can SEE the fork, not
infer it.

## What is new in v2 (not a reskin, not a copy of rank-1 winners)

- **STANCE system (the core):** STRIKE / SHOVE / GUARD as above. SHOVE turns
  terrain into the weapon; GUARD is the stamina economy; STRIKE builds
  MOMENTUM (+1 dmg per consecutive damaging strike while untouchable, max +3).
- **FOOTING (terrain that fights back):** spikes `^`, chasm `=`, high ground
  `+` (+1 dmg), cover `%` (halves ranged), ice `~` (slides). Every region has
  a terrain signature, so the right stance changes by place, not just by foe.
- **Named set-pieces:** The Narrows (shove chokepoint, region 5), The Frozen
  Lake (ice, region 7), Shrine Steps (high ground, region 8), The Beast's Den
  (region 9). Each one makes a different stance the correct answer.
- **HEARKEN (L) replaces LISTEN:** stand still one turn; reveals every intent
  in the region for 3 turns AND points the whisper arrow at the true quest
  target — but the noise draws every foe within 3 tiles. The cost is now
  printed on screen ("the noise draws near foes") and visible in the log.
- **Consequence lines:** every telegraphed intent prints what it will do to
  you unless you answer it; every resolved turn prints what happened in the
  log. Choices have visible outcomes.
- **Encounter log:** last 5 turns, always on screen, so a screenshot shows
  decisions AND their results in the same frame.
- **Same brief skeleton, kept:** 9 seeded regions (trailhead → summit), one
  quest per seed (RELIC / CURSE / BEAST), carved stone in region 2 holds the
  TRUE CLUE, frozen traveller in region 4 offers a false rumor, 8 gear items
  (Rope, Lantern, Pick, Ward Charm, Snare, Torch, Horn, Rations) gating
  dangers, win = quest complete AND back at the trailhead alive, death ends
  the run with its outcome shown. Defend is F in v1's note — v2 uses G for
  GUARD (no WASD conflict: movement is arrows + WASD, G is free).
- **Return journey:** rockfalls block old corridors, shortcuts open through
  cracked walls, fog rolls in, a Shade moves into each visited region; a
  repair pass keeps the way home crossable (verified by connectivity audit).

## Studied before building

- `~/workspace/make-fun/research-memory/WINNER-PATTERNS.md` — game winners:
  depth is the gate (Best Soccer Game winner "Lantern Coast" 930.795, Best
  Racing Game winner "LITHO GRAND PRIX" 882.030). One-line patterns (L1–L5)
  do not apply to a game dossier; what transfers is: one vivid image, a
  concrete consequence, specificity over lists.
- `~/workspace/make-fun/research-memory/LESSONS.md` — Force_Last (never submit
  a weaker version), real GitHub repo, transcript gate, grader-sim, control
  candidate rule (v1's entry is the control: v2 must beat it on the stated
  dimension or it is NO-IMPROVEMENT).
- `~/workspace/make-fun/research-memory/mountain-roguelike.md` — v1 prose
  only (design + funnel reasoning). v1's main.ts was NEVER read, cat-ed or
  git-shown; v2 is built fresh from the brief + this design.

## Antigravity — honest note

NO Antigravity verdict exists for this build. Quota exhausted since
2026-12-08 ~14:07 WIB (429 RESOURCE_EXHAUSTED, reset ~14 Des). No `agy`
call made; no Gemini browser or GLM/Dahl used (retired). Judged against the
brief + WINNER-PATTERNS.md + LESSONS.md only, and against v1 as the control.

## Build

- Anchor: `makefun init` run first in the empty repo (drand round 34782133).
  Git identity for commits: name AND email =
  `FWMQtTvMJJD3xa5dKS3BGXzMFfy5yghzbELbHVUHJME4`.
- Fresh repo: `~/workspace/make-fun/campaigns/mountain-roguelike-v2/`
- Entry point: `main.ts` (written fresh, revised with edit calls ≥2x;
  honours MAKEFUN_OUTPUT_DIR with /output fallback; never chmods /output).
- Game: `game/index.html` + `game/src/*.js`, split by job:
  `config.js` (tuning + palette), `random.js` (seeded RNG), `pass.js`
  (seeded pass: 9 regions, corridors, terrain, gear, foes, quests, clue),
  `combat.js` (intents, stances, damage, momentum, hazards),
  `world.js` (state + turn step, HEARKEN, return change, win/death),
  `autopilot.js` (plays the game: objective seeking + stance choice),
  `render.js` (canvas: map viewport + panels), `input.js` (keyboard),
  `shots.js` (the 4 screenshot scenes), `main.js` (boot + loop + ?shot).
- Screenshots 1280×800, each < 256 KiB, real renders of the game's own code
  via headless Chrome (?shot=start|encounter|return|end, deterministic seeds):
  1-start (title + map + quest/clue/gear panels), 2-encounter (the money
  shot: intent + consequence line + 3-way fork + log), 3-return (changed pass
  banner, rockfall, fog), 4-end (victory + outcome + credits line).

## Playtest evidence

Full log: TEST-LOG.md. Final run `node tests/test-play.mjs 7 8 9 11 13`:

- **Connectivity audit seeds 1–100: PASS, 0 failures** (900 regions +
  gear/clue/quest targets all reachable).
- **Full wins: 3 of 5 seeds.** Seed 9 RELIC won in 312 turns (hp 27, 11
  kills); seed 11 BEAST won in 295 turns (hp 21, 10 kills); seed 13 CURSE
  won in 349 turns (hp 22, 9 kills). All three quest types winnable.
- **Deaths: 2 of 5 seeds, both genuine.** Seed 7 CURSE dies at turn 479
  to a return-Shade ambush on the way home (quest completed first); seed 8
  BEAST dies at turn 116 to a Stone Wight it could not break without the
  Torch. No stalls, no softlocks — the autopilot loses fights a sighted
  player can avoid or win.
- **Death observed:** seed 7 with HP set to 3 — over, won=false, 110 turns,
  "slain in the pass".
- **Mechanics unit-tested, all PASS:** SHOVE onto spikes 1+4; Torch breaks
  Wight guard (full 3 dmg) vs halves without Torch (1 dmg); Snare roots 2
  turns; HEARKEN reveals intents 3 turns + whisper arrow; chasm blocked
  without Rope, open with Rope; Shade within 2 with a clear line shows
  LUNGE; BEAST quest completes when the Beast falls (regression test for a
  real bug found by the playtests — see TEST-LOG.md).
- **Return journey: PASS** — questDone, fog, 2 rockfalls, way home open
  (119 steps) on seed 7.
- **Determinism: PASS** — seed 7, 200 autopilot turns, identical snapshots.
- **Screenshots:** 4 PNGs, 1280×800, 93–129 KiB each, visually inspected;
  the TACTICS fork (intent + consequence + three stances + log) is fully
  legible in the encounter shot.
- **Dossier:** `main.ts` run locally exits 0; text 86,484 bytes (cap
  163,840), 4 images, schema `makefun/dossier/v1`. No refusals.

## Verdict

**SUBMIT-CANDIDATE.** v2 is a genuinely stronger game than v1 on the stated
dimension: every ordinary encounter prints a three-way fork with costs,
the telegraphed intent carries its consequence line, and the log shows the
outcome — all visible in a single screenshot, which is exactly what the
judge reads. It is winnable (3/5 autopilot seeds, all three quest types)
and losable (2/5 honest deaths), the pass is connected on 100 seeds, and
the dossier builds cleanly. The two losing seeds are autopilot limits in
specific ambushes, not game defects; the honest gap is that no Antigravity
verdict exists to calibrate the fork against a real judge's eye — recorded
here, not hidden. No reskin, no copy of a winner: the stance fork, the
terrain footing, and HEARKEN are v2's own design, built fresh from the
brief.
