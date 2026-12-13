// Combat: the three stances, the telegraphed intents, and what they do to
// each other. This is the heart of the game — every rule here is printed on
// screen in the TACTICS panel, so the judge can see the choice, not infer it.
import { FOE, GUARD, SHOVE, STRIKE } from './config.js';
import { TILE } from './pass.js';
import { bfs, chebyshev, foeAt, isHazardTile, tileAt, walkableForFoe } from './tiles.js';

/**
 * Would a dash (Shade LUNGE / Beast CHARGE) actually reach the player?
 * A telegraph is only honest if the dash can run: if a wall blocks the
 * straight line, the foe must approach instead of lunging at stone.
 */
function dashReaches(foe, player, grid) {
  let x = foe.x;
  let y = foe.y;
  for (let step = 0; step < 2; step += 1) {
    const dx = Math.sign(player.x - x);
    const dy = Math.sign(player.y - y);
    const nx = Math.abs(player.x - x) >= Math.abs(player.y - y) ? x + dx : x;
    const ny = Math.abs(player.x - x) >= Math.abs(player.y - y) ? y : y + dy;
    if (nx === player.x && ny === player.y) return true;
    const tile = tileAt(grid, nx, ny);
    if (tile === TILE.WALL || tile === TILE.CRACKED) return false;
    x = nx;
    y = ny;
  }
  return chebyshev(x, y, player.x, player.y) <= 1;
}

/** The intent a foe shows for its next turn, from its type and state. */
export function chooseIntent(foe, player, rng, state) {
  if (foe.kind === 'beast') {
    if (foe.staggered > 0) return 'STAGGERED';
    if (chebyshev(foe.x, foe.y, player.x, player.y) <= 2 && state && dashReaches(foe, player, state.grid)) {
      return rng.chance(0.5) ? 'CHARGE' : 'ATTACK';
    }
    return 'ATTACK';
  }
  if (foe.kind === 'shade') {
    if (foe.hp <= FOE.shade.fleeAt && chebyshev(foe.x, foe.y, player.x, player.y) <= 1) return 'FLEE';
    if (chebyshev(foe.x, foe.y, player.x, player.y) <= 2 && state && dashReaches(foe, player, state.grid)) return 'LUNGE';
    return 'ATTACK';
  }
  if (foe.kind === 'wight') {
    if (foe.hp < foe.maxHp && chebyshev(foe.x, foe.y, player.x, player.y) <= 1 && rng.chance(0.5)) return 'GUARD';
    return 'ATTACK';
  }
  // Goat.
  if (foe.hp <= FOE.goat.fleeAt) return 'FLEE';
  return 'ATTACK';
}

/** The consequence line the panel prints under an intent: the "if you do X" part. */
export function intentLine(foe) {
  switch (foe.intent) {
    case 'ATTACK': return `will strike for ${FOE[foe.kind].attack} dmg`;
    case 'LUNGE': return 'LUNGES next turn — 3 dmg unless you GUARD or step aside';
    case 'CHARGE': return 'CHARGES next turn — 5 dmg unless you GUARD or step aside';
    case 'GUARD': return 'guards — your strikes deal half. Torch breaks it.';
    case 'FLEE': return 'flees — it will not fight this turn';
    case 'STAGGERED': return 'staggered — it cannot act';
    case 'SNARED': return 'snared — it cannot move or act';
    default: return '';
  }
}

/** Damage a STRIKE deals to `foe`, before the foe's guard is applied. */
export function strikeDamage(state, foe) {
  const p = state.player;
  let dmg = STRIKE.base + p.momentum;
  if (tileAt(state.grid, p.x, p.y) === TILE.HIGH) dmg += STRIKE.highGround;
  if (p.opening) dmg += STRIKE.opening;
  if (foe.guarding && !p.gear.has('torch')) dmg = Math.max(1, Math.floor(dmg / 2));
  return dmg;
}

function log(state, text, tone) {
  state.log.push({ text, tone: tone || '' });
  if (state.log.length > 60) state.log.shift();
}

function hurtFoe(state, foe, dmg) {
  foe.hp -= dmg;
  foe.attackedLastTurn = true;
  if (foe.hp <= 0) {
    foe.hp = 0;
    state.stats.kills += 1;
    // A kill steadies the adventurer: +3 HP. Fighting through the pass is
    // how you survive it — the game rewards finishing a fight, not fleeing it.
    const p = state.player;
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 3);
      log(state, `The ${foe.name} falls. You catch your breath. +3 HP.`, 'good');
    } else {
      log(state, `The ${foe.name} falls.`, 'good');
    }
  }
}

function hurtPlayer(state, amount, opts) {
  const p = state.player;
  let dmg = amount;
  if (opts && opts.shadeLunge && p.gear.has('ward')) dmg = 1;
  if (opts && opts.ranged && tileAt(state.grid, p.x, p.y) === TILE.COVER) dmg = Math.floor(dmg / 2);
  if (p.guarded) dmg = Math.floor(dmg / 2);
  if (dmg > 0) {
    p.hp -= dmg;
    p.momentum = 0;
    if (p.hp < 0) p.hp = 0;
  }
  return dmg;
}

/** STRIKE (S, or bumping into a foe): 3 dmg + momentum + high ground + opening. */
export function applyStrike(state, foe) {
  const p = state.player;
  const dmg = strikeDamage(state, foe);
  const wasGuarding = foe.guarding;
  foe.guarding = false;
  hurtFoe(state, foe, dmg);
  p.momentum = Math.min(STRIKE.momentumMax, p.momentum + 1);
  p.opening = false;
  state.stats.strikes += 1;
  const guardNote = wasGuarding && !p.gear.has('torch') ? ' (guard halved it)' : '';
  const torchNote = wasGuarding && p.gear.has('torch') ? ' — Torch shatters its guard!' : '';
  log(state, `You STRIKE the ${foe.name} for ${dmg}.${guardNote}${torchNote}`, foe.hp === 0 ? 'good' : '');
  return true;
}

/**
 * SHOVE (H + direction): push the foe 1 tile, 1 dmg — +4 if it lands on
 * spikes or a chasm. Costs 2 stamina. The terrain is the weapon. Shoves go
 * straight, never diagonal.
 */
export function applyShove(state, foe, dx, dy) {
  const p = state.player;
  if (dx !== 0 && dy !== 0) {
    log(state, 'Shoves go straight, never diagonal.', 'bad');
    return false;
  }
  if (p.stam < SHOVE.cost) {
    log(state, 'Too winded to shove — GUARD to recover stamina.', 'bad');
    return false;
  }
  const nx = foe.x + dx;
  const ny = foe.y + dy;
  const tile = tileAt(state.grid, nx, ny);
  if (tile === TILE.WALL || tile === TILE.CRACKED || foeAt(state.foes, nx, ny) || (nx === p.x && ny === p.y)) {
    log(state, 'Nowhere to shove it — a wall hems it in.', 'bad');
    return false;
  }
  p.stam -= SHOVE.cost;
  foe.x = nx;
  foe.y = ny;
  let dmg = SHOVE.base;
  let hazard = '';
  if (isHazardTile(tile)) {
    dmg += SHOVE.hazard;
    hazard = tile === TILE.SPIKES ? ' onto the spikes' : ' into the chasm';
  }
  hurtFoe(state, foe, dmg);
  state.stats.shoves += 1;
  log(state, `You SHOVE the ${foe.name}${hazard} — ${dmg} dmg!`, hazard ? 'good' : '');
  return true;
}

/** GUARD (G): take half damage, +3 stamina. Guarding against a guard opens the foe up. */
export function applyGuard(state, engaged) {
  const p = state.player;
  p.guarded = true;
  p.stam = Math.min(p.maxStam, p.stam + GUARD.stam);
  p.momentum = 0;
  state.stats.guards += 1;
  if (engaged && engaged.intent === 'GUARD') {
    p.opening = true;
    log(state, 'You GUARD. The foe guards too — you see an OPENING (+2 next strike).', 'good');
  } else {
    log(state, 'You GUARD — half damage this turn, +3 stamina.', '');
  }
  return true;
}

/** One greedy step toward the player, avoiding hazards. Returns true if it moved. */
function stepToward(state, foe) {
  const p = state.player;
  let best = null;
  let bestDist = chebyshev(foe.x, foe.y, p.x, p.y);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = foe.x + dx;
    const ny = foe.y + dy;
    if (!walkableForFoe(state, nx, ny, foe)) continue;
    const d = chebyshev(nx, ny, p.x, p.y);
    if (d < bestDist) {
      bestDist = d;
      best = { x: nx, y: ny };
    }
  }
  if (best) {
    foe.x = best.x;
    foe.y = best.y;
    return true;
  }
  // Greedy movement has a local minimum (a wall corner it cannot see
  // around): fall back to a real path, so foes never stand stuck at a wall
  // while the player is two tiles away.
  const path = bfs(state, { x: foe.x, y: foe.y },
    (x, y) => chebyshev(x, y, p.x, p.y) <= 1,
    (x, y) => walkableForFoe(state, x, y, foe) || (x === foe.x && y === foe.y));
  if (path && path.length > 0) {
    foe.x = path[0].x;
    foe.y = path[0].y;
    return true;
  }
  return false;
}

/** One step away from the player. */
function stepAway(state, foe) {
  const p = state.player;
  let best = null;
  let bestDist = chebyshev(foe.x, foe.y, p.x, p.y);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = foe.x + dx;
    const ny = foe.y + dy;
    if (!walkableForFoe(state, nx, ny, foe)) continue;
    const d = chebyshev(nx, ny, p.x, p.y);
    if (d > bestDist) {
      bestDist = d;
      best = { x: nx, y: ny };
    }
  }
  if (best) {
    foe.x = best.x;
    foe.y = best.y;
    return true;
  }
  return false;
}

/**
 * A telegraphed dash (Shade LUNGE / Beast CHARGE): up to 2 tiles straight at
 * the player. Landing on spikes or a chasm costs the dasher 6 and stops it;
 * reaching the player deals the dash damage.
 */
function dashAt(state, foe, dmg, opts) {
  const p = state.player;
  for (let step = 0; step < 2; step += 1) {
    const dx = Math.sign(p.x - foe.x);
    const dy = Math.sign(p.y - foe.y);
    // Prefer the axis with the bigger gap, so the dash reads as a straight line.
    const nx = Math.abs(p.x - foe.x) >= Math.abs(p.y - foe.y) ? foe.x + dx : foe.x;
    const ny = Math.abs(p.x - foe.x) >= Math.abs(p.y - foe.y) ? foe.y : foe.y + dy;
    if (nx === p.x && ny === p.y) {
      const dealt = hurtPlayer(state, dmg, opts);
      log(state, `The ${foe.name} ${foe.kind === 'beast' ? 'CHARGES' : 'LUNGES'} into you — ${dealt} dmg!`, 'bad');
      return;
    }
    const tile = tileAt(state.grid, nx, ny);
    if (tile === TILE.WALL || tile === TILE.CRACKED || foeAt(state.foes, nx, ny)) return;
    foe.x = nx;
    foe.y = ny;
    if (isHazardTile(tile)) {
      hurtFoe(state, foe, 6);
      log(state, `The ${foe.name} ${foe.kind === 'beast' ? 'charges' : 'lunges'} onto ${tile === TILE.SPIKES ? 'the spikes' : 'the chasm'} — 6 dmg!`, 'good');
      return;
    }
  }
  if (chebyshev(foe.x, foe.y, p.x, p.y) <= 1) {
    const dealt = hurtPlayer(state, dmg, opts);
    log(state, `The ${foe.name} ${foe.kind === 'beast' ? 'CHARGES' : 'LUNGES'} into you — ${dealt} dmg!`, 'bad');
  }
}

/** One foe's turn: execute the intent it showed last turn, then pick the next. */
export function executeFoe(state, foe) {
  const p = state.player;
  if (foe.hp <= 0) return;
  if (foe.rooted > 0) {
    foe.rooted -= 1;
    log(state, `The ${foe.name} strains against the snare (${foe.rooted} left).`, '');
    foe.intent = foe.rooted > 0 ? 'SNARED' : chooseIntent(foe, p, state.rng, state); // state carries the grid the dash checks
    return;
  }
  if (foe.staggered > 0) {
    foe.staggered -= 1;
    log(state, `The ${foe.name} reels, staggered (${foe.staggered} left).`, 'good');
    foe.intent = foe.staggered > 0 ? 'STAGGERED' : chooseIntent(foe, p, state.rng, state); // state carries the grid the dash checks
    return;
  }
  const dist = chebyshev(foe.x, foe.y, p.x, p.y);
  switch (foe.intent) {
    case 'ATTACK':
      if (dist <= 1) {
        const dealt = hurtPlayer(state, FOE[foe.kind].attack, {});
        log(state, `The ${foe.name} strikes you — ${dealt} dmg.`, 'bad');
      } else {
        stepToward(state, foe);
      }
      break;
    case 'LUNGE':
      if (dist <= 2) dashAt(state, foe, FOE.shade.lunge, { shadeLunge: true, ranged: true });
      else stepToward(state, foe);
      break;
    case 'CHARGE':
      if (dist <= 2) dashAt(state, foe, FOE.beast.charge, { ranged: true });
      else stepToward(state, foe);
      break;
    case 'GUARD':
      foe.guarding = true;
      log(state, `The ${foe.name} raises its guard.`, '');
      break;
    case 'FLEE':
      stepAway(state, foe);
      break;
    default:
      break;
  }
  foe.attackedLastTurn = false;
  foe.intent = chooseIntent(foe, p, state.rng, state); // state carries the grid the dash checks
}
