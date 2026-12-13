// Headless playtests for When the Mountain Calls v2. Runs the same modules
// the browser runs (world.js, autopilot.js, combat.js) under Node — a win
// here is a real win. Usage: node tests/test-play.mjs [seeds...]
// Exit 0 only when every check passes.
import { createWorld } from '../game/src/world.js';
import { pilotTurn, runAutopilot } from '../game/src/autopilot.js';
import { applyShove, applyStrike, chooseIntent } from '../game/src/combat.js';
import { generatePass, roomCenter, roomOf, TILE } from '../game/src/pass.js';
import { bfs, chebyshev, terrainWalkable, tileAt, walkableForPlayer } from '../game/src/tiles.js';

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

// ---------- 1. Connectivity audit: every region, gear, clue and quest target
// reachable from the trailhead, with chasms treated as blocked (no Rope). ----------
function auditSeed(seed) {
  const world = createWorld(seed);
  const s = world.state;
  // Terrain-only connectivity: foes can be fought or stepped around, so they
  // do not block the audit — only the mountain itself may.
  const passable = (x, y) => terrainWalkable(s, x, y) || (x === s.player.x && y === s.player.y);
  const targets = [];
  for (let r = 0; r < 9; r += 1) targets.push([`region ${r + 1} centre`, roomCenter(r)]);
  for (const g of s.gearItems) targets.push([`gear ${g.kind}`, { x: g.x, y: g.y }]);
  targets.push(['clue stone', s.stone], ['traveller', s.traveller]);
  for (const b of s.braziers) targets.push([`brazier r${b.region + 1}`, { x: b.x, y: b.y }]);
  if (s.questType === 'RELIC') targets.push(['relic', s.relic]);
  const bad = [];
  for (const [label, t] of targets) {
    const path = bfs(s, { x: s.player.x, y: s.player.y }, (x, y) => x === t.x && y === t.y, passable);
    if (!path) bad.push(label);
  }
  return bad;
}
{
  const badSeeds = [];
  for (let seed = 1; seed <= 100; seed += 1) {
    const bad = auditSeed(seed);
    if (bad.length > 0) badSeeds.push([seed, bad]);
  }
  check('connectivity audit seeds 1–100 (900 regions + gear/clue/targets)', badSeeds.length === 0,
    badSeeds.length === 0 ? '0 failures' : JSON.stringify(badSeeds.slice(0, 5)));
}

// ---------- 2. Full wins on several seeds (autopilot plays the real game). ----------
const winSeeds = process.argv.slice(2).map(Number).filter((n) => Number.isInteger(n));
const seedsToPlay = winSeeds.length > 0 ? winSeeds : [7, 8, 9, 11, 13];
const winResults = [];
for (const seed of seedsToPlay) {
  const world = createWorld(seed);
  runAutopilot(world, null, 3000);
  const snap = world.snapshot();
  winResults.push({ seed, quest: snap.questType, won: snap.won, turns: snap.turns, hp: snap.hp, kills: snap.kills, gear: snap.gear.length });
  check(`full win seed ${seed}`, snap.won === true,
    `${snap.questType} won=${snap.won} turns=${snap.turns} hp=${snap.hp} kills=${snap.kills} gear=${snap.gear.length}/8`);
}

// ---------- 3. A death is observable (wounded adventurer, seed 7). ----------
{
  const world = createWorld(7);
  world.state.player.hp = 3;
  runAutopilot(world, null, 3000);
  const snap = world.snapshot();
  check('death observed (seed 7, HP set to 3)', snap.over === true && snap.won === false,
    `over=${snap.over} won=${snap.won} turns=${snap.turns} cause=${snap.cause}`);
}

// ---------- 4. Mechanics unit tests (arranged states, real step calls). ----------
{
  // SHOVE onto spikes: +4 hazard damage.
  const world = createWorld(7);
  const s = world.state;
  const shade = s.foes.find((f) => f.kind === 'shade');
  // Put a spikes tile east of the shade and the player west of it.
  s.grid[shade.y][shade.x + 1] = TILE.SPIKES;
  s.player.x = shade.x - 1;
  s.player.y = shade.y;
  s.player.stam = 12;
  const hpBefore = shade.hp;
  const ok = world.step({ type: 'shove', dx: 1, dy: 0 });
  const shoveLogged = s.log.some((l) => l.text.includes('SHOVE') && l.text.includes('spikes'));
  check('SHOVE onto spikes deals 1+4', ok.consumed === true && shade.hp === hpBefore - 5 && shoveLogged,
    `hp ${hpBefore} -> ${shade.hp}, logged=${shoveLogged}`);
}
{
  // Torch breaks a Wight's guard: full damage, not halved.
  const world = createWorld(8);
  const s = world.state;
  const wight = s.foes.find((f) => f.kind === 'wight');
  s.player.gear.add('torch');
  s.player.x = wight.x - 1;
  s.player.y = wight.y;
  wight.guarding = true;
  wight.intent = 'GUARD';
  const hpBefore = wight.hp;
  world.step({ type: 'strike' });
  check('Torch breaks Wight guard (full 3 dmg)', wight.hp === hpBefore - 3, `hp ${hpBefore} -> ${wight.hp}`);
}
{
  // Without a Torch, the same guard halves the strike.
  const world = createWorld(8);
  const s = world.state;
  const wight = s.foes.find((f) => f.kind === 'wight');
  s.player.x = wight.x - 1;
  s.player.y = wight.y;
  wight.guarding = true;
  wight.intent = 'GUARD';
  const hpBefore = wight.hp;
  world.step({ type: 'strike' });
  check('Wight guard halves a strike without Torch (1 dmg)', wight.hp === hpBefore - 1, `hp ${hpBefore} -> ${wight.hp}`);
}
{
  // Snare roots a foe for 2 turns.
  const world = createWorld(9);
  const s = world.state;
  const goat = s.foes.find((f) => f.kind === 'goat');
  s.player.gear.add('snare');
  s.player.x = goat.x - 1;
  s.player.y = goat.y;
  const gx = goat.x;
  const gy = goat.y;
  world.step({ type: 'gear', key: '5' });
  const rootedAfterSnare = goat.rooted;
  const posAfterSnare = [goat.x, goat.y];
  world.step({ type: 'wait' });
  const posAfterWait = [goat.x, goat.y];
  check('Snare roots the foe (no move for 2 turns)', rootedAfterSnare === 1 && posAfterSnare[0] === gx && posAfterSnare[1] === gy && posAfterWait[0] === gx && posAfterWait[1] === gy,
    `rooted=${rootedAfterSnare} at (${posAfterWait[0]},${posAfterWait[1]})`);
}
{
  // HEARKEN reveals intents and points the whisper at the quest target.
  const world = createWorld(7);
  const s = world.state;
  world.step({ type: 'hearken' });
  check('HEARKEN sets 3-turn reveal + whisper', s.hearkenTurns === 2 && s.whisper.length > 0 && s.stats.hearkens === 1,
    `hearkenTurns=${s.hearkenTurns} whisper=${s.whisper}`);
}
{
  // Chasm gates movement without Rope, opens with Rope.
  const world = createWorld(7);
  const s = world.state;
  let chasm = null;
  for (let y = 0; y < s.height && !chasm; y += 1) {
    for (let x = 0; x < s.width; x += 1) {
      if (s.grid[y][x] === TILE.CHASM) {
        chasm = { x, y };
        break;
      }
    }
  }
  const blocked = chasm ? !walkableForPlayer(s, chasm.x, chasm.y) : false;
  s.player.gear.add('rope');
  const open = chasm ? walkableForPlayer(s, chasm.x, chasm.y) : false;
  check('gear gating: chasm blocked without Rope, open with Rope', blocked && open, chasm ? `at (${chasm.x},${chasm.y})` : 'no chasm found');
}
{
  // BEAST quest: killing the Beast completes the quest (it is the only
  // quest whose completion is checked in the turn step, not on pickup).
  const world = createWorld(8); // seed 8 is a BEAST quest
  const s = world.state;
  check('setup: seed 8 is a BEAST quest', s.questType === 'BEAST', `questType=${s.questType}`);
  const beast = s.foes.find((f) => f.kind === 'beast');
  beast.hp = 1;
  s.player.x = beast.x + 1;
  s.player.y = beast.y;
  s.player.stam = 12;
  world.step({ type: 'strike' });
  check('BEAST quest completes when the Beast falls', s.questDone === true && beast.hp === 0, `questDone=${s.questDone} beastHp=${beast.hp}`);
}
{
  // Intent telegraphing: a Shade within 2 tiles of the player, with a clear
  // dash line, shows LUNGE.
  const world = createWorld(7);
  const s = world.state;
  const shade = s.foes.find((f) => f.kind === 'shade');
  // Find a clear horizontal run of floor so the dash line is open.
  let spot = null;
  for (let y = 0; y < s.height && !spot; y += 1) {
    for (let x = 0; x < s.width - 2; x += 1) {
      if (tileAt(s.grid, x, y) === TILE.FLOOR && tileAt(s.grid, x + 1, y) === TILE.FLOOR && tileAt(s.grid, x + 2, y) === TILE.FLOOR) {
        spot = { x, y };
        break;
      }
    }
  }
  shade.x = spot.x;
  shade.y = spot.y;
  s.player.x = spot.x + 2;
  s.player.y = spot.y;
  const intent = chooseIntent(shade, s.player, s.rng, s); // s carries the grid the dash checks
  check('intent system: Shade within 2 with a clear line shows LUNGE', intent === 'LUNGE', `intent=${intent}`);
}
{
  // Return journey: after the quest, the pass changes and the way home stays open.
  const world = createWorld(7);
  runAutopilot(world, (s) => s.questDone, 3000);
  const s = world.state;
  const home = bfs(s, { x: s.player.x, y: s.player.y }, (x, y) => x === s.startX && y === s.startY,
    (x, y) => terrainWalkable(s, x, y) || (x === s.player.x && y === s.player.y));
  check('return journey: pass changed + way home open', s.questDone && s.returnChanged && s.fog && home !== null,
    `questDone=${s.questDone} fog=${s.fog} rockfalls=${s.rockfalls.size} homePath=${home ? home.length : 'none'}`);
}

// ---------- 5. Determinism: same seed + same actions = same outcome. ----------
{
  const a = createWorld(7);
  const b = createWorld(7);
  const memA = {};
  const memB = {};
  for (let i = 0; i < 200; i += 1) {
    a.step(pilotTurn(a, memA));
    b.step(pilotTurn(b, memB));
  }
  const sa = a.snapshot();
  const sb = b.snapshot();
  check('determinism: seed 7, 200 autopilot turns, identical', JSON.stringify(sa) === JSON.stringify(sb),
    `turns=${sa.turns} hp=${sa.hp} pos=(${sa.x},${sa.y})`);
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
