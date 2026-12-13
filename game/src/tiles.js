// Shared grid helpers: tiles, occupancy, walkability and pathfinding.
// Every module that touches the pass uses these, so the rules agree.
import { TILE, roomOf } from './pass.js';

export function tileAt(grid, x, y) {
  if (y < 0 || y >= grid.length || x < 0 || x >= grid[0].length) return TILE.WALL;
  return grid[y][x];
}

export function foeAt(foes, x, y) {
  for (const foe of foes) if (foe.hp > 0 && foe.x === x && foe.y === y) return foe;
  return null;
}

export function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function isHazardTile(tile) {
  return tile === TILE.SPIKES || tile === TILE.CHASM;
}

/** Can anything stand on (x, y), ignoring who is there? Chasms need the Rope. */
export function terrainWalkable(w, x, y) {
  const tile = tileAt(w.grid, x, y);
  if (tile === TILE.WALL || tile === TILE.CRACKED) return false;
  if (tile === TILE.CHASM && !w.player.gear.has('rope')) return false;
  return true;
}

/** Can the player stand on (x, y)? Chasms need the Rope. */
export function walkableForPlayer(w, x, y) {
  if (!terrainWalkable(w, x, y)) return false;
  if (foeAt(w.foes, x, y)) return false;
  return true;
}

/**
 * Can a foe walk onto (x, y)? Foes never walk onto hazards on their own —
 * and a foe never leaves its home region: each region's foes guard their
 * own ground, so retreating across a border sheds a pursuer.
 */
export function walkableForFoe(w, x, y, foe) {
  const tile = tileAt(w.grid, x, y);
  if (tile === TILE.WALL || tile === TILE.CRACKED || isHazardTile(tile)) return false;
  if (foe && roomOf(x, y) !== foe.region) return false;
  if (foeAt(w.foes, x, y)) return false;
  if (w.player.x === x && w.player.y === y) return false;
  return true;
}

/**
 * Breadth-first path from `from` to the nearest tile `isGoal` accepts.
 * `passable(x, y)` decides which tiles the search may cross. Returns the
 * list of steps (without the start) or null when nothing reaches.
 */
export function bfs(w, from, isGoal, passable) {
  const key = (x, y) => `${x},${y}`;
  const seen = new Set([key(from.x, from.y)]);
  const prev = new Map();
  const queue = [from];
  let found = null;
  while (queue.length > 0) {
    const cur = queue.shift();
    if (isGoal(cur.x, cur.y)) {
      found = cur;
      break;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (seen.has(key(nx, ny))) continue;
      if (!passable(nx, ny)) continue;
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!found) return null;
  const path = [];
  let cur = found;
  while (!(cur.x === from.x && cur.y === from.y)) {
    path.unshift(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return path;
}
