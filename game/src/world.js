// The world's state and one keyboard turn: the player's action, then every
// foe's. No drawing and no browser in it — the same module runs in the page
// and in the Node playtests, so a test win is a real win.
import { AGGRO, FOE, PLAYER } from './config.js';
import { applyGuard, applyShove, applyStrike, chooseIntent, executeFoe } from './combat.js';
import { generatePass, roomCenter, roomOf, TILE } from './pass.js';
import { makeRng } from './random.js';
import { bfs, chebyshev, foeAt, terrainWalkable, tileAt, walkableForPlayer } from './tiles.js';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function createWorld(seed) {
  const pass = generatePass(seed);
  const rng = makeRng(seed * 7919 + 13);
  let state;
  function build() {
    const fresh = {
    seed,
    grid: pass.grid.map((row) => row.slice()),
    width: pass.width,
    height: pass.height,
    startX: pass.start.x,
    startY: pass.start.y,
    regionNames: pass.regionNames,
    player: {
      x: pass.start.x, y: pass.start.y,
      hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      stam: PLAYER.maxStam, maxStam: PLAYER.maxStam,
      momentum: 0, opening: false, guarded: false,
      gear: new Set(), rations: 0,
    },
    foes: pass.foes.map((f) => ({ ...f })),
    gearItems: pass.gearItems.map((g) => ({ ...g })),
    braziers: pass.braziers.map((b) => ({ ...b })),
    stone: { ...pass.stone },
    traveller: { ...pass.traveller },
    relic: { ...pass.relic },
    cracked: pass.cracked.map((c) => ({ ...c })),
    questType: pass.questType,
    questDone: false,
    clueKnown: false,
    rumorHeard: false,
    log: [],
    turns: 0,
    over: false,
    won: false,
    cause: '',
    returnChanged: false,
    fog: false,
    hearkenTurns: 0,
    whisper: '',
    rockfalls: new Set(),
    explored: new Set(),
    visitedRegions: new Set([0]),
    stats: { kills: 0, strikes: 0, shoves: 0, guards: 0, hearkens: 0, steps: 0 },
    rng,
  };
    for (const foe of fresh.foes) foe.intent = chooseIntent(foe, fresh.player, rng, fresh); // fresh carries the grid the dash checks
    log(fresh, `Seed ${seed}. Quest: ${questTitle(fresh)}. Reach the summit, then come home alive.`, '');
    log(fresh, 'Foes guard their own region — cross a border to shed a pursuer. Every turn: STRIKE, SHOVE, or GUARD.', '');
    markExplored(fresh);
    return fresh;
  }
  state = build();
  return {
    get state() { return state; },
    step,
    snapshot,
    reset() { state = build(); },
  };

  // ---- internals ----

  function log(s, text, tone) {
    s.log.push({ text, tone: tone || '' });
    if (s.log.length > 60) s.log.shift();
  }

  function questTitle(s) {
    if (s.questType === 'RELIC') return 'RELIC — recover the Sunken Relic (Region 9)';
    if (s.questType === 'CURSE') return 'CURSE — light the 3 shrine braziers (Regions 3, 6, 9)';
    return 'BEAST — drive out the Mountain Beast (Region 9)';
  }

  function sightRadius(s) {
    if (s.fog) return PLAYER.sightFog;
    if (s.player.gear.has('lantern')) return PLAYER.sightLantern;
    return PLAYER.sight;
  }

  function markExplored(s) {
    const r = sightRadius(s);
    const p = s.player;
    for (let y = p.y - r; y <= p.y + r; y += 1) {
      for (let x = p.x - r; x <= p.x + r; x += 1) {
        if (chebyshev(x, y, p.x, p.y) <= r) s.explored.add(`${x},${y}`);
      }
    }
  }

  function currentRegion(s) {
    return roomOf(s.player.x, s.player.y);
  }

  function engagedFoe(s) {
    const p = s.player;
    let best = null;
    let bestDist = 99;
    for (const foe of s.foes) {
      if (foe.hp <= 0) continue;
      const d = chebyshev(foe.x, foe.y, p.x, p.y);
      if (d <= 3 && d < bestDist) {
        bestDist = d;
        best = foe;
      }
    }
    return best;
  }

  function questTargetPos(s) {
    if (!s.questDone) {
      if (s.questType === 'RELIC') return { x: s.relic.x, y: s.relic.y, label: 'the Sunken Relic' };
      if (s.questType === 'CURSE') {
        const unlit = s.braziers.filter((b) => !b.lit);
        const b = unlit[0];
        return { x: b.x, y: b.y, label: `an unlit brazier (Region ${b.region + 1})` };
      }
      const beast = s.foes.find((f) => f.kind === 'beast' && f.hp > 0);
      if (beast) return { x: beast.x, y: beast.y, label: 'the Mountain Beast' };
    }
    return { x: pass.start.x, y: pass.start.y, label: 'the trailhead — home' };
  }

  function compassTo(s, target) {
    const p = s.player;
    const dx = Math.sign(target.x - p.x);
    const dy = Math.sign(target.y - p.y);
    if (dx === 0 && dy === 0) return 'here';
    const idx = (dy + 1) * 3 + (dx + 1);
    return COMPASS[[7, 0, 1, 6, -1, 2, 5, 4, 3][idx]];
  }

  function checkClueAndRumor(s) {
    const p = s.player;
    if (!s.clueKnown && chebyshev(p.x, p.y, s.stone.x, s.stone.y) <= 1) {
      s.clueKnown = true;
      const target = questTargetPos(s);
      log(s, `The carved stone reads: "${target.label.toUpperCase()} — SEEK IT IN REGION ${roomOf(target.x, target.y) + 1}." The true clue.`, 'good');
    }
    if (!s.rumorHeard && chebyshev(p.x, p.y, s.traveller.x, s.traveller.y) <= 1) {
      s.rumorHeard = true;
      const wrong = [1, 2, 3, 4, 5, 6, 7, 8].filter((r) => r !== roomOf(questTargetPos(s).x, questTargetPos(s).y));
      const lie = wrong[Math.floor(s.rng.random() * wrong.length)];
      log(s, `A frozen traveller croaks: "The way is through Region ${lie + 1}, I swear it." A false rumor — trust the stone, not the cold.`, '');
    }
  }

  function pickupHere(s) {
    const p = s.player;
    for (const item of s.gearItems) {
      if (!item.taken && item.x === p.x && item.y === p.y) {
        item.taken = true;
        p.gear.add(item.kind);
        if (item.kind === 'rations') p.rations = 2;
        const gearName = item.kind === 'rations' ? 'Rations (2 charges)' : item.kind[0].toUpperCase() + item.kind.slice(1);
        log(s, `You take the ${gearName}.`, 'good');
      }
    }
    if (s.questType === 'RELIC' && !s.relic.taken && p.x === s.relic.x && p.y === s.relic.y) {
      s.relic.taken = true;
      log(s, 'You lift the Sunken Relic — it is warm as a held breath.', 'good');
      completeQuest(s);
    }
  }

  function completeQuest(s) {
    if (s.questDone) return;
    s.questDone = true;
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + 10);
    log(s, 'QUEST COMPLETE — +10 HP. Now come home alive. The mountain stirs behind you...', 'good');
    changeThePass(s);
  }

  function changeThePass(s) {
    s.returnChanged = true;
    s.fog = true;
    // Rockfalls block two corridor tiles in the gaps between regions.
    const gapTiles = [];
    for (let y = 0; y < s.height; y += 1) {
      for (let x = 0; x < s.width; x += 1) {
        const inGapX = (x >= 30 && x < 34) || (x >= 64 && x < 68);
        const inGapY = (y >= 20 && y < 24) || (y >= 44 && y < 48);
        if ((inGapX || inGapY) && s.grid[y][x] === TILE.FLOOR) gapTiles.push({ x, y });
      }
    }
    const shuffled = s.rng.shuffle(gapTiles);
    for (let i = 0; i < 2 && i < shuffled.length; i += 1) {
      const t = shuffled[i];
      s.grid[t.y][t.x] = TILE.WALL;
      s.rockfalls.add(`${t.x},${t.y}`);
    }
    // The shaking mountain throws the cracked walls open — shortcuts appear.
    for (const c of s.cracked) {
      if (s.grid[c.y][c.x] === TILE.CRACKED) s.grid[c.y][c.x] = TILE.FLOOR;
    }
    // A Shade moves into each visited region.
    for (const r of s.visitedRegions) {
      const c = roomCenter(r);
      for (let tries = 0; tries < 40; tries += 1) {
        const x = c.x + s.rng.int(-8, 9);
        const y = c.y + s.rng.int(-5, 6);
        if (tileAt(s.grid, x, y) !== TILE.FLOOR) continue;
        if (chebyshev(x, y, s.player.x, s.player.y) < 4) continue;
        if (foeAt(s.foes, x, y)) continue;
        const def = FOE.shade;
        const shade = {
          x, y, kind: 'shade', glyph: def.glyph, name: def.name, hp: def.hp, maxHp: def.hp,
          intent: 'ATTACK', guarding: false, rooted: 0, staggered: 0, aggro: true, region: r,
          attackedLastTurn: false,
        };
        shade.intent = chooseIntent(shade, s.player, s.rng, s); // s carries the grid the dash checks
        s.foes.push(shade);
        break;
      }
    }
    log(s, 'THE PASS HAS CHANGED — rockfalls block old corridors, cracked walls gape open, fog rolls in, and shades stir in every region you crossed.', 'bad');
    // Repair pass: the way home must stay crossable. If a rockfall sealed
    // the only route, the mountain relents and a way opens. (Foes do not
    // block the repair check — they can be fought or stepped around.)
    const home = bfs(s, { x: s.player.x, y: s.player.y }, (x, y) => x === pass.start.x && y === pass.start.y,
      (x, y) => terrainWalkable(s, x, y) || (x === s.player.x && y === s.player.y));
    if (!home) {
      for (const key of s.rockfalls) {
        const [x, y] = key.split(',').map(Number);
        s.grid[y][x] = TILE.FLOOR;
        s.rockfalls.delete(key);
        const again = bfs(s, { x: s.player.x, y: s.player.y }, (x, y) => x === pass.start.x && y === pass.start.y,
          (ax, ay) => terrainWalkable(s, ax, ay) || (ax === s.player.x && ay === s.player.y));
        if (again) {
          log(s, 'A rockfall shifts — a narrow way home opens.', '');
          break;
        }
      }
    }
  }

  function movePlayer(s, dx, dy) {
    const p = s.player;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const foe = foeAt(s.foes, nx, ny);
    if (foe) {
      applyStrike(s, foe);
      return true;
    }
    if (!walkableForPlayer(s, nx, ny)) {
      const tile = tileAt(s.grid, nx, ny);
      if (tile === TILE.CHASM) log(s, 'The chasm yawns — you need Rope to cross it.', 'bad');
      else if (tile === TILE.CRACKED) log(s, 'A cracked wall. The Pick (3) could break it.', '');
      else log(s, 'The mountain will not let you pass that way.', '');
      return false;
    }
    p.x = nx;
    p.y = ny;
    s.stats.steps += 1;
    // Ice slides you onward in the same direction — but only a short way.
    // A long slide would rob the player of every choice on the Frozen Lake;
    // two extra steps is a shove, not a loss of control.
    let slides = 0;
    while (tileAt(s.grid, p.x, p.y) === TILE.ICE && slides < 2) {
      const sx = p.x + dx;
      const sy = p.y + dy;
      if (!walkableForPlayer(s, sx, sy)) break;
      p.x = sx;
      p.y = sy;
      slides += 1;
    }
    if (slides > 0) log(s, `The ice carries you ${slides} step${slides > 1 ? 's' : ''} onward.`, '');
    const tile = tileAt(s.grid, p.x, p.y);
    if (tile === TILE.SPIKES) {
      p.hp -= 1;
      p.momentum = 0;
      log(s, 'The spikes bite — 1 dmg.', 'bad');
    }
    s.visitedRegions.add(currentRegion(s));
    pickupHere(s);
    checkClueAndRumor(s);
    return true;
  }

  function useGear(s, key) {
    const p = s.player;
    const kinds = { 1: 'rope', 2: 'lantern', 3: 'pick', 4: 'ward', 5: 'snare', 6: 'torch', 7: 'horn', 8: 'rations' };
    const kind = kinds[key];
    if (!kind) return false;
    if (!p.gear.has(kind)) {
      log(s, `You do not carry that gear yet — it lies somewhere in the pass.`, 'bad');
      return false;
    }
    if (kind === 'pick') {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (tileAt(s.grid, p.x + dx, p.y + dy) === TILE.CRACKED) {
          s.grid[p.y + dy][p.x + dx] = TILE.FLOOR;
          log(s, 'Your Pick rings — the cracked wall gives way. A shortcut opens.', 'good');
          return true;
        }
      }
      log(s, 'No cracked wall within reach of your Pick.', '');
      return false;
    }
    if (kind === 'snare') {
      const foe = engagedFoe(s);
      if (foe && chebyshev(foe.x, foe.y, p.x, p.y) <= 1) {
        foe.rooted = 2;
        foe.intent = 'SNARED';
        log(s, `Your Snare snaps shut on the ${foe.name} — rooted 2 turns.`, 'good');
        return true;
      }
      log(s, 'No foe close enough to snare.', '');
      return false;
    }
    if (kind === 'torch') {
      for (const b of s.braziers) {
        if (!b.lit && chebyshev(b.x, b.y, p.x, p.y) <= 1) {
          b.lit = true;
          s.grid[b.y][b.x] = TILE.BRAZIER_LIT;
          log(s, `Your Torch catches the brazier — flame climbs the dark (Region ${b.region + 1}).`, 'good');
          const lit = s.braziers.filter((x) => x.lit).length;
          if (s.questType === 'CURSE') {
            if (lit === 3) completeQuest(s);
            else log(s, `${lit} of 3 braziers burn.`, '');
          } else {
            p.hp = Math.min(p.maxHp, p.hp + 2);
            log(s, 'The warmth steadies you. +2 HP.', 'good');
          }
          return true;
        }
      }
      log(s, 'No unlit brazier within reach of your Torch.', '');
      return false;
    }
    if (kind === 'horn') {
      const beast = s.foes.find((f) => f.kind === 'beast' && f.hp > 0 && chebyshev(f.x, f.y, p.x, p.y) <= 3);
      if (beast) {
        beast.staggered = 2;
        beast.intent = 'STAGGERED';
        log(s, 'Your Horn sounds — the Mountain Beast reels, staggered 2 turns!', 'good');
        return true;
      }
      const near = s.foes.filter((f) => f.kind === 'goat' && f.hp > 0 && chebyshev(f.x, f.y, p.x, p.y) <= 3);
      if (near.length > 0) {
        for (const g of near) g.intent = 'FLEE';
        log(s, 'Your Horn sounds — the goats scatter.', 'good');
        return true;
      }
      log(s, 'The Horn echoes off the stone. Nothing answers.', '');
      return false;
    }
    if (kind === 'rations') {
      if (p.rations <= 0) {
        log(s, 'Your Rations are spent.', 'bad');
        return false;
      }
      if (p.hp >= p.maxHp) {
        log(s, 'You are already hale — save the Rations.', '');
        return false;
      }
      p.rations -= 1;
      p.hp = Math.min(p.maxHp, p.hp + 6);
      log(s, `You eat — +6 HP. (${p.rations} charge${p.rations === 1 ? '' : 's'} left.)`, 'good');
      return true;
    }
    log(s, `The ${kind} is already at work — it needs no keypress.`, '');
    return false;
  }

  function foesAct(s) {
    const p = s.player;
    for (const foe of s.foes) {
      if (foe.hp <= 0) continue;
      if (!foe.aggro && chebyshev(foe.x, foe.y, p.x, p.y) <= AGGRO) foe.aggro = true;
      if (!foe.aggro) continue;
      executeFoe(s, foe);
      if (p.hp <= 0) break;
    }
    p.guarded = false;
  }

  /** One keyboard turn. Returns { consumed } — a refused action spends no turn. */
  function step(action) {
    const s = state;
    if (s.over) return { consumed: false };
    const p = s.player;
    let consumed = false;
    if (action.type === 'move') {
      consumed = movePlayer(s, action.dx, action.dy);
    } else if (action.type === 'strike') {
      const foe = engagedFoe(s);
      if (foe && chebyshev(foe.x, foe.y, p.x, p.y) <= 1) consumed = applyStrike(s, foe);
      else {
        log(s, 'No foe within reach of your strike.', '');
        return { consumed: false };
      }
    } else if (action.type === 'shove') {
      const foe = foeAt(s.foes, p.x + action.dx, p.y + action.dy);
      if (foe) consumed = applyShove(s, foe, action.dx, action.dy);
      else {
        log(s, 'Nothing to shove in that direction.', '');
        return { consumed: false };
      }
    } else if (action.type === 'guard') {
      consumed = applyGuard(s, engagedFoe(s));
    } else if (action.type === 'hearken') {
      s.hearkenTurns = 3;
      s.stats.hearkens += 1;
      const target = questTargetPos(s);
      s.whisper = compassTo(s, target);
      log(s, `You HEARKEN. The mountain whispers: ${target.label} lies ${s.whisper}. Every intent in this region is laid bare for 3 turns — but the noise draws near foes.`, 'good');
      for (const foe of s.foes) {
        if (foe.hp > 0 && chebyshev(foe.x, foe.y, p.x, p.y) <= 3) foe.aggro = true;
      }
      consumed = true;
    } else if (action.type === 'gear') {
      consumed = useGear(s, action.key);
    } else if (action.type === 'wait') {
      consumed = true;
    }
    if (!consumed) return { consumed: false };
    s.turns += 1;
    if (s.hearkenTurns > 0) s.hearkenTurns -= 1;
    foesAct(s);
    markExplored(s);
    if (p.hp <= 0) {
      s.over = true;
      s.won = false;
      s.cause = 'slain in the pass';
      log(s, `You fall. The mountain keeps you. (${s.turns} turns.)`, 'bad');
      return { consumed: true };
    }
    // The Beast is driven out: its death completes the quest. (Checked
    // here, not in the strike, so a Beast that dies on spikes or a chasm
    // during the foes' own turn counts too.)
    if (!s.questDone && s.questType === 'BEAST' && !s.foes.some((f) => f.kind === 'beast' && f.hp > 0)) {
      log(s, 'The Mountain Beast is driven out — the pass breathes again.', 'good');
      completeQuest(s);
    }
    if (s.questDone && p.x === pass.start.x && p.y === pass.start.y) {
      s.over = true;
      s.won = true;
      s.cause = 'came home alive';
      log(s, `You stand at the trailhead, alive, the quest done. The mountain lets you go. (${s.turns} turns.)`, 'good');
    }
    return { consumed: true };
  }

  /** A small JSON summary for headless drivers and tests. */
  function snapshot() {
    const s = state;
    const p = s.player;
    const target = questTargetPos(s);
    return {
      seed: s.seed, turns: s.turns, over: s.over, won: s.won, cause: s.cause,
      x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, stam: p.stam,
      momentum: p.momentum, opening: p.opening,
      region: currentRegion(s) + 1, regionName: s.regionNames[currentRegion(s)],
      questType: s.questType, questDone: s.questDone,
      clueKnown: s.clueKnown, rumorHeard: s.rumorHeard,
      gear: [...p.gear].sort(), rations: p.rations,
      foesAlive: s.foes.filter((f) => f.hp > 0).length,
      kills: s.stats.kills, strikes: s.stats.strikes, shoves: s.stats.shoves,
      guards: s.stats.guards, hearkens: s.stats.hearkens, steps: s.stats.steps,
      target: target.label, targetRegion: roomOf(target.x, target.y) + 1,
      braziersLit: s.braziers.filter((b) => b.lit).length,
      returnChanged: s.returnChanged, fog: s.fog,
      logTail: s.log.slice(-4).map((l) => l.text),
    };
  }
}
