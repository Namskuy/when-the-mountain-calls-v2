// The seeded mountain pass: nine connected regions (trailhead -> summit),
// corridors, terrain signatures, gear, foes, quest targets, the true clue
// and the false rumor. Pure data: no drawing, no input, no browser in it.
import { FOE, GAP, PASS_H, PASS_W, ROOM_H, ROOM_W } from './config.js';
import { makeRng } from './random.js';

export const TILE = {
  WALL: '#', FLOOR: '.', SPIKES: '^', CHASM: '=', HIGH: '+', COVER: '%',
  ICE: '~', CRACKED: 'D', BRAZIER: 'B', BRAZIER_LIT: 'b',
};

const REGION_NAMES = [
  'Trailhead', 'Whispering Shelf', 'Ember Steps', 'The Frozen Traveller',
  'The Narrows', 'Chasm Crossing', 'The Frozen Lake', 'Shrine Steps',
  "The Beast's Den",
];

export function roomOrigin(index) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return { x: col * (ROOM_W + GAP), y: row * (ROOM_H + GAP) };
}

export function roomCenter(index) {
  const o = roomOrigin(index);
  return { x: o.x + Math.floor(ROOM_W / 2), y: o.y + Math.floor(ROOM_H / 2) };
}

export function roomOf(x, y) {
  const col = Math.min(2, Math.floor(x / (ROOM_W + GAP)));
  const row = Math.min(2, Math.floor(y / (ROOM_H + GAP)));
  return row * 3 + col;
}

/** Carve a 2-wide L corridor between two points (room centres). */
function carveCorridor(grid, ax, ay, bx, by) {
  let x = ax;
  let y = ay;
  const carve = (cx, cy) => {
    for (let dy = 0; dy < 2; dy += 1) {
      for (let dx = 0; dx < 2; dx += 1) {
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx > 0 && gy > 0 && gx < PASS_W - 1 && gy < PASS_H - 1) grid[gy][gx] = TILE.FLOOR;
      }
    }
  };
  while (x !== bx) {
    carve(x, y);
    x += Math.sign(bx - x);
  }
  while (y !== by) {
    carve(x, y);
    y += Math.sign(by - y);
  }
  carve(x, y);
}

function scatter(rng, grid, region, tile, count, avoid) {
  const o = roomOrigin(region);
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 400) {
    guard += 1;
    const x = o.x + 1 + rng.int(0, ROOM_W - 2);
    const y = o.y + 1 + rng.int(0, ROOM_H - 2);
    if (grid[y][x] !== TILE.FLOOR) continue;
    if (avoid && avoid.some((p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1)) continue;
    grid[y][x] = tile;
    placed += 1;
  }
  return placed;
}

function randomFloor(rng, grid, region, avoid, minDistFrom) {
  const o = roomOrigin(region);
  for (let guard = 0; guard < 400; guard += 1) {
    const x = o.x + 1 + rng.int(0, ROOM_W - 2);
    const y = o.y + 1 + rng.int(0, ROOM_H - 2);
    if (grid[y][x] !== TILE.FLOOR) continue;
    if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
    if (minDistFrom && Math.abs(minDistFrom.x - x) + Math.abs(minDistFrom.y - y) < 4) continue;
    return { x, y };
  }
  return roomCenter(region);
}

export function generatePass(seed) {
  const rng = makeRng(seed);
  const grid = [];
  for (let y = 0; y < PASS_H; y += 1) grid.push(new Array(PASS_W).fill(TILE.WALL));

  // Carve the nine rooms.
  for (let r = 0; r < 9; r += 1) {
    const o = roomOrigin(r);
    for (let y = o.y; y < o.y + ROOM_H; y += 1) {
      for (let x = o.x; x < o.x + ROOM_W; x += 1) grid[y][x] = TILE.FLOOR;
    }
  }
  // Connect neighbours: right and down, so the whole pass is one graph.
  for (let r = 0; r < 9; r += 1) {
    const c = roomCenter(r);
    if (r % 3 < 2) {
      const n = roomCenter(r + 1);
      carveCorridor(grid, c.x, c.y, n.x, n.y);
    }
    if (r < 6) {
      const n = roomCenter(r + 3);
      carveCorridor(grid, c.x, c.y, n.x, n.y);
    }
  }

  const questTypes = ['RELIC', 'CURSE', 'BEAST'];
  const questType = questTypes[seed % 3];
  const start = roomCenter(0);
  const summit = roomCenter(8);

  // Special places: the true clue (region 2), the false rumor (region 4).
  const stone = { x: roomOrigin(1).x + 4, y: roomOrigin(1).y + 3 };
  const traveller = { x: roomOrigin(3).x + ROOM_W - 5, y: roomOrigin(3).y + 4 };

  // Braziers in regions 3, 6, 9 (the CURSE quest's three lights).
  const braziers = [2, 5, 8].map((r) => {
    const o = roomOrigin(r);
    const p = { x: o.x + ROOM_W - 4, y: o.y + 3, lit: false, region: r };
    grid[p.y][p.x] = TILE.BRAZIER;
    return p;
  });

  // The relic, in the summit region (RELIC quest only).
  const relic = { x: summit.x + 6, y: summit.y - 3, taken: false };

  // Named set-pieces: terrain that makes a different stance the right answer.
  // Region 5, The Narrows: a band of spikes with one safe lane through it.
  {
    const o = roomOrigin(4);
    const midY = o.y + Math.floor(ROOM_H / 2);
    for (let x = o.x + 2; x < o.x + ROOM_W - 2; x += 1) {
      if (Math.abs(x - (o.x + Math.floor(ROOM_W / 2))) > 1) grid[midY][x] = TILE.SPIKES;
    }
    scatter(rng, grid, 4, TILE.COVER, 5, [stone, traveller]);
  }
  // Region 7, The Frozen Lake: a sheet of ice.
  {
    const o = roomOrigin(6);
    for (let y = o.y + 5; y < o.y + 14; y += 1) {
      for (let x = o.x + 6; x < o.x + ROOM_W - 6; x += 1) {
        if (grid[y][x] === TILE.FLOOR) grid[y][x] = TILE.ICE;
      }
    }
    scatter(rng, grid, 6, TILE.SPIKES, 4);
  }
  // Region 8, Shrine Steps: terraces of high ground.
  {
    const o = roomOrigin(7);
    for (const row of [4, 9, 14]) {
      for (let x = o.x + 3; x < o.x + ROOM_W - 3; x += 1) {
        if (grid[o.y + row][x] === TILE.FLOOR) grid[o.y + row][x] = TILE.HIGH;
      }
    }
  }
  // Region 9, the summit: a ring of high ground around the centre.
  {
    const c = summit;
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === 4 && grid[c.y + dy][c.x + dx] === TILE.FLOOR) {
          grid[c.y + dy][c.x + dx] = TILE.HIGH;
        }
      }
    }
  }
  // Chasm patches (regions 3 and 6): scattered, never sealing a room —
  // they sit clear of special tiles, of the room's corridor mouths, and of
  // the room centres the audit walks to.
  const roomCentres = [];
  for (let r = 0; r < 9; r += 1) roomCentres.push(roomCenter(r));
  const avoidChasm = [stone, traveller, start, summit, relic, ...braziers, ...roomCentres];
  scatter(rng, grid, 2, TILE.CHASM, 5, avoidChasm);
  scatter(rng, grid, 5, TILE.CHASM, 6, avoidChasm);
  scatter(rng, grid, 2, TILE.SPIKES, 5, avoidChasm);
  scatter(rng, grid, 5, TILE.SPIKES, 4, avoidChasm);
  scatter(rng, grid, 0, TILE.COVER, 4);
  scatter(rng, grid, 8, TILE.COVER, 3);

  // Cracked walls: a wall segment splitting regions 2 and 6, one cracked
  // tile each. The Pick opens them early; the return journey shakes them
  // open on its own. They are shortcuts, never the only way through.
  const cracked = [];
  function splitter(region, xOff) {
    const o = roomOrigin(region);
    const x = o.x + xOff;
    for (let y = o.y + 2; y < o.y + ROOM_H - 2; y += 1) {
      if (y === o.y + Math.floor(ROOM_H / 2)) {
        grid[y][x] = TILE.CRACKED;
        cracked.push({ x, y });
      } else {
        grid[y][x] = TILE.WALL;
      }
    }
  }
  splitter(1, 14);
  splitter(5, 16);

  // Gear: one piece per region, regions 2..9, shuffled by seed.
  const gearKinds = ['rope', 'lantern', 'pick', 'ward', 'snare', 'torch', 'horn', 'rations'];
  const shuffledGear = rng.shuffle(gearKinds);
  const gearItems = [];
  const taken = [start, summit, stone, traveller, relic, ...braziers];
  for (let i = 0; i < 8; i += 1) {
    const region = i + 1;
    const p = randomFloor(rng, grid, region, taken);
    gearItems.push({ x: p.x, y: p.y, kind: shuffledGear[i], taken: false, region });
    taken.push(p);
  }

  // Foes: types by region depth, positions seeded.
  const foePlan = [
    ['goat', 'goat'],
    ['goat', 'shade'],
    ['shade', 'goat'],
    ['wight'],
    ['shade', 'shade'],
    ['wight', 'shade'],
    ['goat', 'goat', 'shade'],
    ['wight', 'shade'],
    questType === 'BEAST' ? ['beast', 'wight'] : ['wight', 'wight'],
  ];
  const foes = [];
  const centres = [];
  for (let r = 0; r < 9; r += 1) centres.push(roomCenter(r));
  for (let r = 0; r < 9; r += 1) {
    for (const kind of foePlan[r]) {
      const p = randomFloor(rng, grid, r, [...taken, ...centres], r === 0 ? start : null);
      const def = FOE[kind];
      foes.push({
        x: p.x, y: p.y, kind, glyph: def.glyph, name: def.name,
        hp: def.hp, maxHp: def.hp, intent: 'ATTACK', guarding: false,
        rooted: 0, staggered: 0, aggro: false, region: r, attackedLastTurn: false,
      });
      taken.push(p);
    }
  }

  return {
    seed, grid, width: PASS_W, height: PASS_H, questType,
    start, summit, stone, traveller, braziers, relic, cracked,
    gearItems, foes, regionNames: REGION_NAMES,
  };
}
