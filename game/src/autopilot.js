// The autopilot: plays the real game, one turn at a time, the way a careful
// player would — seek the objective, collect gear on the way, answer each
// telegraphed intent with the stance that fits it. It drives the screenshot
// scenes and the headless playtests, so a staged frame is a real game state.
import { FOE } from './config.js';
import { strikeDamage } from './combat.js';
import { TILE, roomOf } from './pass.js';
import { bfs, chebyshev, foeAt, tileAt, walkableForPlayer } from './tiles.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function adjacentFoe(state) {
  const p = state.player;
  let best = null;
  let bestDist = 99;
  for (const foe of state.foes) {
    if (foe.hp <= 0) continue;
    const d = chebyshev(foe.x, foe.y, p.x, p.y);
    if (d <= 1 && d < bestDist) {
      bestDist = d;
      best = foe;
    }
  }
  return best;
}

function nearestFoeWithin(state, n) {
  const p = state.player;
  let best = null;
  let bestDist = 99;
  for (const foe of state.foes) {
    if (foe.hp <= 0) continue;
    const d = chebyshev(foe.x, foe.y, p.x, p.y);
    if (d <= n && d < bestDist) {
      bestDist = d;
      best = foe;
    }
  }
  return best;
}

/** A shove direction that lands `foe` on spikes or a chasm, or null. Only
 * an orthogonally adjacent foe can be shoved — the shove goes straight
 * away from the player, so the foe must sit in that line. */
function hazardShove(state, foe) {
  const p = state.player;
  const dx = Math.sign(foe.x - p.x);
  const dy = Math.sign(foe.y - p.y);
  if ((dx !== 0 && dy !== 0) || (dx === 0 && dy === 0)) return null;
  const nx = foe.x + dx;
  const ny = foe.y + dy;
  const tile = tileAt(state.grid, nx, ny);
  if ((tile === TILE.SPIKES || tile === TILE.CHASM) && !foeAt(state.foes, nx, ny)) {
    return { dx, dy };
  }
  return null;
}

function expectedHit(state, foe) {
  const p = state.player;
  let dmg = FOE[foe.kind].attack;
  if (foe.intent === 'LUNGE') dmg = p.gear.has('ward') ? 1 : FOE.shade.lunge;
  if (foe.intent === 'CHARGE') dmg = FOE.beast.charge;
  if (foe.intent === 'GUARD' || foe.intent === 'FLEE') dmg = 0;
  if (foe.intent === 'LUNGE' || foe.intent === 'CHARGE') {
    if (tileAt(state.grid, p.x, p.y) === TILE.COVER) dmg = Math.floor(dmg / 2);
  }
  return dmg;
}

/** The stance for this foe, this turn. Returns {type:'strike'|'shove'|'guard'}. */
function chooseStance(state, foe) {
  const p = state.player;
  const shove = hazardShove(state, foe);
  if (shove && p.stam >= 2) return { type: 'shove', dx: shove.dx, dy: shove.dy };
  // Crowded: two or more foes within reach. Shove the engaged one away to
  // break the pack — a pushed foe cannot hit you next turn. Straight only:
  // a diagonally adjacent foe cannot be shoved. Never shove a foe that is
  // winding up a LUNGE or CHARGE: it will dash straight back into range
  // and hit you anyway — strike it instead.
  const crowd = state.foes.filter((f) => f.hp > 0 && chebyshev(f.x, f.y, p.x, p.y) <= 2).length;
  if (crowd >= 2 && p.stam >= 2 && foe.intent !== 'LUNGE' && foe.intent !== 'CHARGE') {
    const dx = Math.sign(foe.x - p.x);
    const dy = Math.sign(foe.y - p.y);
    if (dx === 0 || dy === 0) {
      const nx = foe.x + dx;
      const ny = foe.y + dy;
      const tile = tileAt(state.grid, nx, ny);
      if (tile !== TILE.WALL && tile !== TILE.CRACKED && !foeAt(state.foes, nx, ny) && !(nx === p.x && ny === p.y)) {
        return { type: 'shove', dx, dy };
      }
    }
  }
  if (foe.intent === 'GUARD' && !p.gear.has('torch')) {
    // Guarding against a guard opens it up — take the OPENING, then strike.
    if (!p.opening) return { type: 'guard' };
    return { type: 'strike' };
  }
  const hit = expectedHit(state, foe);
  // A killing strike heals +2 and removes a damage source — at lethal HP,
  // finishing the foe beats guarding against it.
  if (strikeDamage(state, foe) >= foe.hp) return { type: 'strike' };
  // Guard only when the incoming hit would kill you unguarded: guarding
  // forever while a foe chips at you is a slow death — strike and finish
  // the fight instead.
  if (hit > 0 && p.hp - hit <= 0) return { type: 'guard' };
  return { type: 'strike' };
}

function questTarget(state) {
  if (!state.questDone) {
    if (state.questType === 'RELIC') return { x: state.relic.x, y: state.relic.y };
    if (state.questType === 'CURSE') {
      const b = state.braziers.find((x) => !x.lit);
      if (b) return { x: b.x, y: b.y };
    }
    const beast = state.foes.find((f) => f.kind === 'beast' && f.hp > 0);
    if (beast) return { x: beast.x, y: beast.y };
  }
  return { x: state.startX, y: state.startY };
}

function nearestGear(state) {
  const p = state.player;
  let best = null;
  let bestDist = 99;
  for (const item of state.gearItems) {
    if (item.taken) continue;
    const d = chebyshev(item.x, item.y, p.x, p.y);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best ? { item: best, dist: bestDist } : null;
}

/** Path to `target`. Foes are routed around, not through — a fight is a
 * choice, not a toll. Only when no way around exists does the path step
 * onto a foe (a bump-attack) to fight through. */
function pathTo(state, target) {
  const p = state.player;
  const around = bfs(state, { x: p.x, y: p.y },
    (x, y) => x === target.x && y === target.y,
    (x, y) => {
      if (x === p.x && y === p.y) return true;
      if (foeAt(state.foes, x, y)) return false;
      return walkableForPlayer(state, x, y);
    });
  if (around) return around;
  return bfs(state, { x: p.x, y: p.y },
    (x, y) => x === target.x && y === target.y,
    (x, y) => {
      if (x === p.x && y === p.y) return true;
      if (foeAt(state.foes, x, y)) return true;
      return walkableForPlayer(state, x, y);
    });
}

function stepAlong(state, path) {
  const p = state.player;
  const next = path[0];
  return { type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) };
}

/**
 * One autopilot turn. `memory` is a small object the caller keeps between
 * turns ({lastProgress} — the turn of the last milestone — plus a short
 * position history used to spot a two-step oscillation and break it).
 */
export function pilotTurn(world, memory) {
  const state = world.state;
  const p = state.player;
  if (state.over) return null;
  const mem = memory || {};
  if (mem.lastProgress === undefined) mem.lastProgress = 0;
  if (!mem.history) mem.history = [];
  // A two-step oscillation (A, B, A, B) means two objectives are pulling
  // in opposite directions: break it by ignoring every detour for a while
  // and walking straight at the quest.
  mem.history.push({ x: p.x, y: p.y });
  if (mem.history.length > 6) mem.history.shift();
  const h = mem.history;
  if (h.length >= 4) {
    const n = h.length;
    if (h[n - 1].x === h[n - 3].x && h[n - 1].y === h[n - 3].y && h[n - 2].x === h[n - 4].x && h[n - 2].y === h[n - 4].y) {
      mem.breakLoop = 10;
    }
  }
  if (mem.breakLoop > 0) mem.breakLoop -= 1;
  const breakingLoop = mem.breakLoop > 0;
  const sinceProgress = state.turns - mem.lastProgress;
  if (state.stats.kills + state.stats.shoves + state.gearItems.filter((g) => g.taken).length > (mem.progressScore || 0)) {
    mem.progressScore = state.stats.kills + state.stats.shoves + state.gearItems.filter((g) => g.taken).length;
    mem.lastProgress = state.turns;
  }

  // Emergency rations.
  if (p.hp <= 12 && p.rations > 0) return { type: 'gear', key: '8' };

  // The Beast: sound the Horn before trading blows, and snare it when it
  // is on us — a rooted Beast cannot charge.
  const beast = state.foes.find((f) => f.kind === 'beast' && f.hp > 0 && chebyshev(f.x, f.y, p.x, p.y) <= 3);
  if (beast && p.gear.has('horn') && beast.staggered === 0) return { type: 'gear', key: '7' };
  if (beast && p.gear.has('snare') && beast.rooted === 0 && chebyshev(beast.x, beast.y, p.x, p.y) <= 1) {
    return { type: 'gear', key: '5' };
  }

  // Light a brazier we stand beside.
  if (p.gear.has('torch')) {
    for (const b of state.braziers) {
      if (!b.lit && chebyshev(b.x, b.y, p.x, p.y) <= 1) return { type: 'gear', key: '6' };
    }
  }

  // Crowded and hurt: break contact instead of trading blows. Stepping
  // away costs the foes their turn — they must close in again before
  // they can hit. Two adjacent foes at low HP, or two foes within reach
  // at lethal HP, both mean: leave. A lone foe at very low HP also means
  // leave — kiting beats trading when one hit kills you.
  // A retreat is sticky: once you decide to leave, keep leaving for a few
  // turns, or the quest path will pull you straight back into the same foe.
  // But never retreat from a dasher winding up a LUNGE/CHARGE: it is as
  // fast as you and will lunge you in the back — the dasher branch below
  // answers that with a GUARD instead.
  const dasherNear = state.foes.some((f) => f.hp > 0 && (f.intent === 'LUNGE' || f.intent === 'CHARGE') && chebyshev(f.x, f.y, p.x, p.y) <= 2);
  const adjacentCount = state.foes.filter((f) => f.hp > 0 && chebyshev(f.x, f.y, p.x, p.y) <= 1).length;
  const nearCount = state.foes.filter((f) => f.hp > 0 && chebyshev(f.x, f.y, p.x, p.y) <= 2).length;
  if (!dasherNear && ((adjacentCount >= 2 && p.hp < 15) || (nearCount >= 2 && p.hp <= 6) || (adjacentCount >= 1 && p.hp <= 4))) {
    mem.retreating = 6;
  }
  if (mem.retreating > 0) {
    mem.retreating -= 1;
    let best = null;
    let bestScore = -1;
    for (const [dx, dy] of DIRS) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!walkableForPlayer(state, nx, ny)) continue;
      const minD = Math.min(...state.foes.filter((f) => f.hp > 0).map((f) => chebyshev(nx, ny, f.x, f.y)));
      if (minD > bestScore) {
        bestScore = minD;
        best = { type: 'move', dx, dy };
      }
    }
    if (best && bestScore >= 2) return best;
    mem.retreating = 0;
  }

  // A foe is on us: answer its intent with the right stance — unless it is
  // fleeing and one strike would not finish it. Chasing a wounded foe at
  // the same speed catches nothing; but a fleeing foe one strike from
  // death is worth finishing (+3 HP for the kill).
  const foe = adjacentFoe(state);
  if (foe && !(foe.intent === 'FLEE' && strikeDamage(state, foe) < foe.hp)) {
    return chooseStance(state, foe);
  }

  // A Shade or the Beast is winding up a dash: step out of its line — but
  // only if the sidestep also carries us closer to the objective. Dodging
  // sideways forever is worse than guarding: a sidestep that costs progress
  // becomes an oscillation, so anything else answers with a GUARD.
  // (Skipped while breaking an oscillation: the sidestep is a detour.)
  if (!breakingLoop) {
    const dasher = nearestFoeWithin(state, 2);
    if (dasher && (dasher.intent === 'LUNGE' || dasher.intent === 'CHARGE')) {
      // Hurt: do not run from a dasher — it is as fast as you and will
      // lunge you every other turn while you flee. Stand, take half the
      // hit on a GUARD, and let it come to you so you can strike it.
      if (p.hp <= 15) return { type: 'guard' };
      const target = questTarget(state);
      const here = pathTo(state, target);
      const hereDist = here ? here.length : 9999;
      for (const [dx, dy] of DIRS) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (!walkableForPlayer(state, nx, ny)) continue;
        if (chebyshev(nx, ny, dasher.x, dasher.y) <= chebyshev(p.x, p.y, dasher.x, dasher.y)) continue;
        const detour = bfs(state, { x: nx, y: ny }, (x, y) => x === target.x && y === target.y,
          (x, y) => walkableForPlayer(state, x, y) || foeAt(state.foes, x, y) || (x === nx && y === ny));
        const detourDist = detour ? detour.length : 9999;
        if (detourDist < hereDist) return { type: 'move', dx, dy };
      }
      return { type: 'guard' };
    }
  }

  // The true clue first, if we are in its region and have not read it.
  // (Skipped while breaking an oscillation: it is a detour.)
  if (!breakingLoop && !state.clueKnown && roomOf(p.x, p.y) === 1) {
    const path = pathTo(state, { x: state.stone.x, y: state.stone.y });
    if (path && path.length > 0) return stepAlong(state, path);
  }

  // Hurt and unhealed: Rations come before the quest — but only when they
  // are close. Marching across the mountain wounded to fetch a meal is
  // more dangerous than the meal is worth.
  if (p.hp < 15) {
    const rations = state.gearItems.find((g) => g.kind === 'rations' && !g.taken);
    if (rations && chebyshev(rations.x, rations.y, p.x, p.y) <= 12) {
      const path = pathTo(state, { x: rations.x, y: rations.y });
      if (path && path.length > 0) return stepAlong(state, path);
    }
  }

  // What the quest needs before it can progress: a CURSE run is stuck at a
  // brazier without a Torch, and a BEAST run should not meet the Beast
  // without a Horn — so the needed gear becomes the objective first.
  if (state.questType === 'CURSE' && !p.gear.has('torch')) {
    const torch = state.gearItems.find((g) => g.kind === 'torch' && !g.taken);
    if (torch) {
      const path = pathTo(state, { x: torch.x, y: torch.y });
      if (path && path.length > 0) return stepAlong(state, path);
    }
  }
  if (state.questType === 'BEAST' && !p.gear.has('horn')) {
    const horn = state.gearItems.find((g) => g.kind === 'horn' && !g.taken);
    if (horn) {
      const path = pathTo(state, { x: horn.x, y: horn.y });
      if (path && path.length > 0) return stepAlong(state, path);
    }
  }

  // Gear on the way: detour for anything close, or for anything at all when
  // we have been stuck a long while (a detour breaks a loop).
  // (Skipped while breaking an oscillation: it is a detour.)
  const gear = nearestGear(state);
  if (!breakingLoop && gear && (gear.dist <= 8 || sinceProgress > 60)) {
    const path = pathTo(state, { x: gear.item.x, y: gear.item.y });
    if (path && path.length > 0) return stepAlong(state, path);
  }

  // The quest, then home.
  const target = questTarget(state);
  const path = pathTo(state, target);
  if (path && path.length > 0) return stepAlong(state, path);

  // No path: a cracked wall may be in the way, or we are lost.
  if (p.gear.has('pick')) {
    for (const [dx, dy] of DIRS) {
      if (tileAt(state.grid, p.x + dx, p.y + dy) === TILE.CRACKED) return { type: 'gear', key: '3' };
    }
  }
  if (state.hearkenTurns === 0) return { type: 'hearken' };
  return { type: 'wait' };
}

/** Run the autopilot until `stop(state)` is true or `maxTurns` elapse. Returns the world. */
export function runAutopilot(world, stop, maxTurns) {
  const memory = {};
  let turns = 0;
  let refusedStreak = 0;
  while (!world.state.over && turns < (maxTurns || 3000)) {
    if (stop && stop(world.state)) break;
    const action = pilotTurn(world, memory);
    if (!action) break;
    const result = world.step(action);
    if (!result.consumed) {
      // A refused action spends no turn: three in a row means the pilot is
      // asking for something the world will never allow, so stand still
      // instead of spinning forever.
      refusedStreak += 1;
      if (refusedStreak >= 3) {
        world.step({ type: 'wait' });
        refusedStreak = 0;
      }
    } else {
      refusedStreak = 0;
    }
    turns += 1;
  }
  return world;
}
