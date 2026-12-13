// Every tuning number and colour in one place. The playfield is a fixed
// 1280x800 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. Map viewport is 40x40 cells of 20px
// (800px wide); the right 480px is the panels column.

export const FIELD = { width: 1280, height: 800 };
export const CELL = 20;
export const VIEW_COLS = 40;
export const VIEW_ROWS = 40;
export const MAP_W = 800;

// The pass: 9 rooms in a 3x3 grid, 30x20 cells each, 4-cell gaps for
// corridors. Total 98 wide, 68 tall.
export const ROOM_W = 30;
export const ROOM_H = 20;
export const GAP = 4;
export const PASS_W = 3 * ROOM_W + 2 * GAP;
export const PASS_H = 3 * ROOM_H + 2 * GAP;

export const PLAYER = { maxHp: 30, maxStam: 12, sight: 9, sightFog: 6, sightLantern: 12 };
export const AGGRO = 6;

// Stance tuning: the three-way fork. STRIKE builds momentum; SHOVE spends
// stamina to weaponise terrain; GUARD recovers stamina and can open a foe up.
export const STRIKE = { base: 3, momentumMax: 3, highGround: 1, opening: 2 };
export const SHOVE = { base: 1, hazard: 4, cost: 2 };
export const GUARD = { stam: 3 };

export const FOE = {
  goat: { glyph: 'g', name: 'Crag Goat', hp: 6, attack: 2, fleeAt: 2 },
  shade: { glyph: 'S', name: 'Shade', hp: 8, attack: 2, lunge: 3, fleeAt: 2 },
  wight: { glyph: 'W', name: 'Stone Wight', hp: 12, attack: 2 },
  beast: { glyph: 'M', name: 'Mountain Beast', hp: 20, attack: 4, charge: 5 },
};

export const GEAR = [
  { key: '1', id: 'rope', name: 'Rope', glyph: 'r', hint: 'cross chasms' },
  { key: '2', id: 'lantern', name: 'Lantern', glyph: 'L', hint: 'see farther' },
  { key: '3', id: 'pick', name: 'Pick', glyph: 'P', hint: 'break cracked walls' },
  { key: '4', id: 'ward', name: 'Ward Charm', glyph: 'w', hint: 'blunts a Shade lunge' },
  { key: '5', id: 'snare', name: 'Snare', glyph: 'n', hint: 'root a foe 2 turns' },
  { key: '6', id: 'torch', name: 'Torch', glyph: 'T', hint: 'light braziers, break guard' },
  { key: '7', id: 'horn', name: 'Horn', glyph: 'H', hint: 'stagger the Beast' },
  { key: '8', id: 'rations', name: 'Rations', glyph: 'e', hint: 'heal 6, 2 charges' },
];

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#161a23',
  panelEdge: '#2a3040',
  text: '#e8e4d8',
  muted: '#8b93a3',
  bright: '#f2c94c',
  hp: '#e5534b',
  stam: '#4fc3f7',
  floor: '#232936',
  floorDim: '#161a24',
  wall: '#4a5266',
  wallDim: '#232833',
  spikes: '#e5534b',
  chasm: '#0a0c12',
  high: '#8a6d3b',
  cover: '#3f6b4f',
  ice: '#7fc4d6',
  cracked: '#6b5a3e',
  brazier: '#f28c28',
  brazierLit: '#ffd166',
  stone: '#c9b458',
  traveller: '#9ec7e8',
  relic: '#ffd166',
  gear: '#7fe0a8',
  player: '#ffd166',
  goat: '#d8c9a3',
  shade: '#b48ce8',
  wight: '#9aa5b1',
  beast: '#e5534b',
  intentAttack: '#e5534b',
  intentLunge: '#f28c28',
  intentGuard: '#4fc3f7',
  intentFlee: '#8b93a3',
  logGood: '#7fe0a8',
  logBad: '#e5534b',
  banner: '#ffd166',
};

export const FONT = '"IBM Plex Mono", ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls-v2.best';
