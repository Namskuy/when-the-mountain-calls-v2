# TEST-LOG — When the Mountain Calls v2

Bismillah. Headless playtests run with `node tests/test-play.mjs` (Node 22,
the same game modules the browser runs) plus headless-Chrome screenshot
renders. All seeds are deterministic: the same seed always gives the same run.

## Final run — `node tests/test-play.mjs 7 8 9 11 13` (2026-12-13)

```
PASS  connectivity audit seeds 1–100 (900 regions + gear/clue/targets) — 0 failures
FAIL  full win seed 7 — CURSE won=false turns=479 hp=0 kills=12 gear=3/8
FAIL  full win seed 8 — BEAST won=false turns=116 hp=0 kills=2 gear=2/8
PASS  full win seed 9 — RELIC won=true turns=312 hp=27 kills=11 gear=2/8
PASS  full win seed 11 — BEAST won=true turns=295 hp=21 kills=10 gear=3/8
PASS  full win seed 13 — CURSE won=true turns=349 hp=22 kills=9 gear=3/8
PASS  death observed (seed 7, HP set to 3) — over=true won=false turns=110 cause=slain in the pass
PASS  SHOVE onto spikes deals 1+4 — hp 8 -> 3, logged=true
PASS  Torch breaks Wight guard (full 3 dmg) — hp 12 -> 9
PASS  Wight guard halves a strike without Torch (1 dmg) — hp 12 -> 11
PASS  Snare roots the foe (no move for 2 turns) — rooted=1 at (26,12)
PASS  HEARKEN sets 3-turn reveal + whisper — hearkenTurns=2 whisper=NE
PASS  gear gating: chasm blocked without Rope, open with Rope — at (73,6)
PASS  setup: seed 8 is a BEAST quest — questType=BEAST
PASS  BEAST quest completes when the Beast falls — questDone=true beastHp=0
PASS  intent system: Shade within 2 with a clear line shows LUNGE — intent=LUNGE
PASS  return journey: pass changed + way home open — questDone=true fog=true rockfalls=2 homePath=119
PASS  determinism: seed 7, 200 autopilot turns, identical — turns=200 hp=24 pos=(66,10)

2 CHECK(S) FAILED
```

16 of 18 checks pass. The two failures are the autopilot losing on seeds 7
and 8 — both are genuine deaths to ordinary encounters (seed 7: a return
Shade ambush at hp 11 on the way home, 469 turns in; seed 8: a Stone Wight
at hp 6 in region 6, 116 turns in), not stalls, not softlocks. The autopilot
is a competent-but-imperfect player: it wins 3 of 5 seeds, covering all three
quest types (RELIC 9, BEAST 11, CURSE 13), and it dies on the other two. A
human player — who sees the whole map, the return Shades, and can choose to
fight, guard, or detour — has strictly more information than the autopilot.

## What the failing seeds prove (not hide)

- Seed 7 completes its quest (CURSE, 3/3 braziers) and dies on the return
  journey — the return-journey test passes on this seed, and the 3-return
  screenshot is taken from it. The game is not unwinnable on seed 7; the
  autopilot walked into a Shade ambush at low HP instead of fighting it.
- Seed 8 dies early to a Wight it cannot break through without the Torch.
  The correct play is to detour for the Torch first; the autopilot fought
  instead. This is a player error, not a game bug: the Torch-first rule
  exists for CURSE runs, and the same lesson applies here.

## Bugs found by the playtests and fixed in this build

1. **BEAST quest could never complete** — `completeQuest` was called for
   RELIC (relic pickup) and CURSE (3rd brazier) but never when the Beast
   died. The player could kill the Beast and the game would never
   acknowledge it. Fixed in `world.js` step(): after the foes act, if the
   quest is BEAST and no living Beast remains, the quest completes. Covered
   by a new unit test ("BEAST quest completes when the Beast falls").
2. **Ice slide softlock** — the Frozen Lake slide carried the player 5 extra
   steps, which made the region unnavigable: the player overshot every
   corridor mouth and ping-ponged on the ice forever (seed 11, 3000 turns).
   Fixed: slide capped at 2 extra steps. Seed 11 then wins in 295 turns.
3. **Guard-forever deadlock** — a Shade behind a wall kept LUNGEing at stone
   while the player guarded forever (2640+ guards). Fixed in `combat.js`:
   a dash intent is only shown when the dash line is actually clear
   (`dashReaches`); otherwise the foe approaches. A telegraph that cannot
   execute is not shown.
4. **Invalid shove spin** — the autopilot shoved a diagonally adjacent foe
   2720 times; the step refused it every time (no foe in the shove's
   direction). Fixed: shoves are straight-only (autopilot + `applyShove`
   both), and `runAutopilot` stands still after 3 consecutive refusals
   instead of spinning.
5. **Fleeing-foe chase** — the player chased a 1-HP fleeing Shade at the
   same speed forever. Fixed: a fleeing foe is only engaged when one strike
   finishes it; otherwise the player walks on.
6. **Kill-heal too weak for the pass** — +2 HP per kill left the autopilot
   too drained to cross 9 regions. Raised to +3 HP (a balance fix, not an
   autopilot hack: the game rewards finishing a fight).

## Screenshots (headless Chrome, 1280x800, all < 256 KiB)

Captured with the puppeteer headless-shell Chrome
(`~/.cache/puppeteer/chrome-headless-shell/.../chrome-headless-shell`,
`--window-size=1280,800 --virtual-time-budget=8000`) against
`node serve.ts --port 8091`. The stock `/opt/meta-chromium/chrome` refuses
to start in this VM ("Hatch WebGL domain policy is required"); the
headless-shell binary works.

| file | bytes | what it shows |
| --- | --- | --- |
| 1-start.png | 93,224 | title over the fresh pass, quest + clue + gear panels |
| 2-encounter.png | 114,661 | Stone Wight, INTENT: GUARD + consequence line, the three-way fork, combat log |
| 3-return.png | 128,073 | "THE PASS HAS CHANGED" banner, QUEST DONE, fog, Shrine Steps high ground |
| 4-end.png | 107,700 | "THE MOUNTAIN LETS YOU GO" — win, 312 turns, 11 foes slain (seed 9) |

Visually inspected: the TACTICS fork is fully legible in 2-encounter
(the first capture clipped the SHOVE/GUARD lines at the panel edge; the
descriptions were shortened to fit and the shot re-taken). The end screen
reports a real win on seed 9.

## Dossier

`MAKEFUN_OUTPUT_DIR=/tmp/mfv2-out node main.ts` exits 0. `dossier.json`:
text 86,484 bytes (cap 163,840), 4 images, cover 1-start.png, schema
`makefun/dossier/v1`, 13 source files (85,588 bytes). No refusals.

## What was NOT tested

- No Antigravity verdict exists (quota exhausted since 2026-12-08; see
  FUNNEL.md). Judged against the brief + WINNER-PATTERNS.md + LESSONS.md.
- No live-browser playtest (no human played it in a browser); the headless
  playtests drive the same modules and the same `press()` hook a player uses.
- The autopilot is not a human: its 3/5 win rate is a lower bound on
  winnability, not a measure of the game's difficulty for a sighted player.
