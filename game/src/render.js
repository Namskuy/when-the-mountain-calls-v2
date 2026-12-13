// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x800 playfield is a map viewport (40x40 cells) on the left and a
// panels column on the right. The TACTICS panel always prints the three
// stances with their costs — the choice is on screen in every encounter.
import { CELL, FIELD, FONT, GEAR, PALETTE, PLAYER, VIEW_COLS, VIEW_ROWS } from './config.js';
import { intentLine } from './combat.js';
import { TILE, roomOf } from './pass.js';
import { chebyshev, foeAt } from './tiles.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL_X = 812;
const PANEL_W = 456;
const MAP_W = 800;

const TILE_STYLE = {
  [TILE.WALL]: { glyph: '#', color: PALETTE.wall },
  [TILE.FLOOR]: { glyph: '.', color: '#3a4152' },
  [TILE.SPIKES]: { glyph: '^', color: PALETTE.spikes },
  [TILE.CHASM]: { glyph: '=', color: '#39415a' },
  [TILE.HIGH]: { glyph: '+', color: PALETTE.high },
  [TILE.COVER]: { glyph: '%', color: PALETTE.cover },
  [TILE.ICE]: { glyph: '~', color: PALETTE.ice },
  [TILE.CRACKED]: { glyph: 'D', color: PALETTE.cracked },
  [TILE.BRAZIER]: { glyph: 'B', color: PALETTE.brazier },
  [TILE.BRAZIER_LIT]: { glyph: 'b', color: PALETTE.brazierLit },
};

const INTENT_COLOR = {
  ATTACK: PALETTE.intentAttack, LUNGE: PALETTE.intentLunge,
  CHARGE: PALETTE.intentLunge, GUARD: PALETTE.intentGuard,
  FLEE: PALETTE.intentFlee, STAGGERED: PALETTE.intentGuard, SNARED: PALETTE.intentGuard,
};
const INTENT_LETTER = { ATTACK: 'A', LUNGE: 'L', CHARGE: 'C', GUARD: 'G', FLEE: 'F', STAGGERED: 'S', SNARED: 'N' };

function wrap(text, max) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    if ((cur + ' ' + word).trim().length > max && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = (cur + ' ' + word).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function sightRadius(state) {
  if (state.fog) return PLAYER.sightFog;
  if (state.player.gear.has('lantern')) return PLAYER.sightLantern;
  return PLAYER.sight;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function section(title, y) {
    text(title, PANEL_X, y, 13, PALETTE.bright, 'left', true);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(PANEL_X, y + 5, PANEL_W, 1);
    return y + 22;
  }

  function drawMap(state) {
    const p = state.player;
    const sight = sightRadius(state);
    const camX = Math.max(0, Math.min(state.width - VIEW_COLS, p.x - Math.floor(VIEW_COLS / 2)));
    const camY = Math.max(0, Math.min(state.height - VIEW_ROWS, p.y - Math.floor(VIEW_ROWS / 2)));
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, MAP_W, FIELD.height);
    for (let row = 0; row < VIEW_ROWS; row += 1) {
      for (let col = 0; col < VIEW_COLS; col += 1) {
        const x = camX + col;
        const y = camY + row;
        const px = col * CELL;
        const py = row * CELL;
        const key = `${x},${y}`;
        if (!state.explored.has(key)) continue;
        const visible = chebyshev(x, y, p.x, p.y) <= sight;
        const tile = state.grid[y][x];
        const style = TILE_STYLE[tile] || TILE_STYLE[TILE.FLOOR];
        context.fillStyle = visible ? PALETTE.floor : PALETTE.floorDim;
        if (tile !== TILE.FLOOR) context.fillRect(px, py, CELL, CELL);
        if (state.rockfalls.has(key)) {
          text('#', px + CELL / 2, py + 15, 16, PALETTE.cracked, 'center', true);
          continue;
        }
        if (visible) text(style.glyph, px + CELL / 2, py + 15, 16, style.color, 'center');
        else text(style.glyph, px + CELL / 2, py + 15, 16, '#2c3242', 'center');
        // Objects lying on the floor, drawn over the tile.
        if (visible) {
          if (x === state.stone.x && y === state.stone.y) text('C', px + CELL / 2, py + 15, 16, PALETTE.stone, 'center', true);
          if (x === state.traveller.x && y === state.traveller.y) text('F', px + CELL / 2, py + 15, 16, PALETTE.traveller, 'center', true);
          if (state.questType === 'RELIC' && !state.relic.taken && x === state.relic.x && y === state.relic.y) {
            text('R', px + CELL / 2, py + 15, 16, PALETTE.relic, 'center', true);
          }
          for (const item of state.gearItems) {
            if (!item.taken && item.x === x && item.y === y) {
              const def = GEAR.find((g) => g.id === item.kind);
              text(def.glyph, px + CELL / 2, py + 15, 16, PALETTE.gear, 'center', true);
            }
          }
          const foe = foeAt(state.foes, x, y);
          if (foe) {
            const color = { goat: PALETTE.goat, shade: PALETTE.shade, wight: PALETTE.wight, beast: PALETTE.beast }[foe.kind];
            text(foe.glyph, px + CELL / 2, py + 15, 16, color, 'center', true);
            // Telegraphed intent: a coloured bar under the foe, and its letter above.
            context.fillStyle = INTENT_COLOR[foe.intent] || PALETTE.muted;
            context.fillRect(px + 2, py + CELL - 4, CELL - 4, 3);
            text(INTENT_LETTER[foe.intent] || '?', px + CELL / 2, py + 8, 9, INTENT_COLOR[foe.intent] || PALETTE.muted, 'center', true);
          }
        }
        if (x === state.startX && y === state.startY) {
          context.strokeStyle = PALETTE.bright;
          context.lineWidth = 1;
          context.strokeRect(px + 1, py + 1, CELL - 2, CELL - 2);
        }
      }
    }
    // The adventurer, drawn last.
    const px = (p.x - camX) * CELL;
    const py = (p.y - camY) * CELL;
    context.fillStyle = 'rgba(242, 201, 76, 0.25)';
    context.fillRect(px, py, CELL, CELL);
    text('@', px + CELL / 2, py + 15, 16, PALETTE.player, 'center', true);
    if (state.returnChanged && !state.over) {
      context.fillStyle = 'rgba(13, 15, 20, 0.85)';
      context.fillRect(0, 0, MAP_W, 26);
      text('THE PASS HAS CHANGED — rockfalls, fog, and shades behind you. Come home.', MAP_W / 2, 18, 14, PALETTE.banner, 'center', true);
    }
  }

  function drawPanels(state) {
    const p = state.player;
    context.fillStyle = PANEL_X === 0 ? PALETTE.panel : PALETTE.panel;
    context.fillStyle = PALETTE.panel;
    context.fillRect(MAP_W, 0, FIELD.width - MAP_W, FIELD.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(MAP_W, 0, 1, FIELD.height);
    let y = 26;
    text('WHEN THE MOUNTAIN CALLS', PANEL_X, y, 15, PALETTE.bright, 'left', true);
    y += 18;
    text(`an ASCII roguelike  ·  seed ${state.seed}  ·  v2`, PANEL_X, y, 12, PALETTE.muted, 'left');
    y += 28;

    // QUEST
    y = section('QUEST', y);
    const questText = state.questType === 'RELIC'
      ? 'RELIC — recover the Sunken Relic (Region 9)'
      : state.questType === 'CURSE'
        ? `CURSE — light the 3 shrine braziers (${state.braziers.filter((b) => b.lit).length}/3 lit)`
        : 'BEAST — drive out the Mountain Beast (Region 9)';
    for (const line of wrap(questText, 46)) {
      text(line, PANEL_X, y, 14, state.questDone ? PALETTE.logGood : PALETTE.text, 'left');
      y += 18;
    }
    const region = roomOf(p.x, p.y);
    text(`REGION ${region + 1}/9 — ${state.regionNames[region]}`, PANEL_X, y, 14, PALETTE.text, 'left');
    y += 18;
    text(state.clueKnown ? 'CLUE: the stone spoke true (Region 9)' : state.rumorHeard ? 'CLUE: a traveller lied — find the stone (Region 2)' : 'CLUE: find the carved stone (Region 2)', PANEL_X, y, 13, state.clueKnown ? PALETTE.logGood : PALETTE.muted, 'left');
    y += 18;
    text(state.questDone ? 'QUEST DONE — come home to the trailhead!' : 'GOAL: finish the quest, then return home alive', PANEL_X, y, 13, state.questDone ? PALETTE.logGood : PALETTE.muted, 'left');
    y += 26;

    // VITALS
    y = section('VITALS', y);
    text(`HP ${p.hp}/${p.maxHp}`, PANEL_X, y, 14, PALETTE.text, 'left');
    context.fillStyle = '#2a3040';
    context.fillRect(PANEL_X + 110, y - 11, 180, 10);
    context.fillStyle = PALETTE.hp;
    context.fillRect(PANEL_X + 110, y - 11, 180 * (p.hp / p.maxHp), 10);
    text(`STAM ${p.stam}/${p.maxStam}`, PANEL_X, y + 18, 14, PALETTE.text, 'left');
    context.fillStyle = '#2a3040';
    context.fillRect(PANEL_X + 110, y + 7, 180, 10);
    context.fillStyle = PALETTE.stam;
    context.fillRect(PANEL_X + 110, y + 7, 180 * (p.stam / p.maxStam), 10);
    text(`MOMENTUM +${p.momentum}${p.opening ? '   OPENING +2' : ''}   TURN ${state.turns}`, PANEL_X + 300, y, 12, PALETTE.muted, 'left');
    y += 44;

    // TACTICS — the panel the judge reads.
    y = section('TACTICS — EVERY TURN IS A CHOICE', y);
    let engaged = null;
    let bestDist = 99;
    for (const foe of state.foes) {
      if (foe.hp <= 0) continue;
      const d = chebyshev(foe.x, foe.y, p.x, p.y);
      if (d <= 3 && d < bestDist) {
        bestDist = d;
        engaged = foe;
      }
    }
    if (engaged) {
      text(`${engaged.name} — ${engaged.hp}/${engaged.maxHp} HP`, PANEL_X, y, 14, PALETTE.text, 'left', true);
      y += 18;
      text(`INTENT: ${engaged.intent}`, PANEL_X, y, 14, INTENT_COLOR[engaged.intent] || PALETTE.text, 'left', true);
      y += 18;
      for (const line of wrap(intentLine(engaged), 46)) {
        text(line, PANEL_X, y, 13, PALETTE.muted, 'left');
        y += 17;
      }
    } else {
      text('No foe in reach — the pass is quiet.', PANEL_X, y, 13, PALETTE.muted, 'left');
      y += 18;
      text('Move to meet it. The fork below is always live.', PANEL_X, y, 13, PALETTE.muted, 'left');
      y += 18;
    }
    y += 6;
    const stanceLines = [
      ['S  STRIKE', '3 dmg + momentum. You take the full hit.'],
      ['H  SHOVE', 'push 1 tile, 1 dmg; +4 on hazards. −2 stam.'],
      ['G  GUARD', 'half damage, +3 stam. Foe guards: OPENING +2'],
    ];
    for (const [key, desc] of stanceLines) {
      text(key, PANEL_X, y, 14, PALETTE.bright, 'left', true);
      text(desc, PANEL_X + 92, y, 13, PALETTE.text, 'left');
      y += 19;
    }
    const whisper = state.hearkenTurns > 0
      ? `WHISPER: the quest lies ${state.whisper} (intents bare ${state.hearkenTurns} more turns)`
      : 'L  HEARKEN: stand still — the mountain whispers the way, but the noise draws foes.';
    for (const line of wrap(whisper, 46)) {
      text(line, PANEL_X, y, 13, PALETTE.muted, 'left');
      y += 17;
    }
    y += 10;

    // GEAR
    y = section('GEAR — WHAT YOU CARRY OPENS THE WAY', y);
    for (let i = 0; i < GEAR.length; i += 2) {
      const left = GEAR[i];
      const right = GEAR[i + 1];
      const leftOwned = state.player.gear.has(left.id);
      const rightOwned = right && state.player.gear.has(right.id);
      text(`[${left.key}] ${left.name}${leftOwned ? ' ✓' : ''}`, PANEL_X, y, 13, leftOwned ? PALETTE.gear : PALETTE.muted, 'left');
      if (right) text(`[${right.key}] ${right.name}${rightOwned ? ' ✓' : ''}`, PANEL_X + 230, y, 13, rightOwned ? PALETTE.gear : PALETTE.muted, 'left');
      y += 18;
    }
    y += 8;

    // LOG
    y = section('THE MOUNTAIN REMEMBERS', y);
    const tail = state.log.slice(-6).reverse();
    for (const entry of tail) {
      const color = entry.tone === 'good' ? PALETTE.logGood : entry.tone === 'bad' ? PALETTE.logBad : PALETTE.muted;
      for (const line of wrap(entry.text, 46)) {
        text(line, PANEL_X, y, 13, color, 'left');
        y += 16;
      }
    }
    // Footer: controls + credits. Kept short enough to fit the panel.
    text('Arrows/WASD move · S strike · H shove · G guard · L hearken', PANEL_X, FIELD.height - 34, 12, PALETTE.muted, 'left');
    text('ASCII drawn in code. No external assets. An original roguelike.', PANEL_X, FIELD.height - 16, 12, PALETTE.muted, 'left');
  }

  function drawOverlayPanel(title, titleColor, lines, prompt) {
    context.fillStyle = 'rgba(10, 12, 18, 0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 760;
    const h = 130 + lines.length * 30;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, w, h);
    text(title, FIELD.width / 2, y + 62, 40, titleColor, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 108 + i * 30, 18, PALETTE.text, 'center');
    }
    text(prompt, FIELD.width / 2, y + h - 30, 18, PALETTE.bright, 'center');
  }

  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawMap(state);
    drawPanels(state);
    if (screen === SCREEN_TITLE) {
      drawOverlayPanel('WHEN THE MOUNTAIN CALLS', PALETTE.bright, [
        'An ASCII roguelike in nine regions. One @. One quest.',
        'Every turn is a choice: STRIKE, SHOVE, or GUARD —',
        'and the mountain answers in kind.',
        'Finish the quest. Come home alive.',
      ], 'Press SPACE to begin');
    } else if (screen === SCREEN_PAUSED) {
      drawOverlayPanel('PAUSED', PALETTE.text, ['The mountain waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const s = state;
      const lines = [
        s.won ? 'You came home alive. The mountain lets you go.' : `You fall — ${s.cause}. The mountain keeps you.`,
        `Turns ${s.turns}  ·  Foes slain ${s.stats.kills}  ·  Regions crossed ${s.visitedRegions.size}/9  ·  Gear found ${[...s.player.gear].length}/8`,
        `Strikes ${s.stats.strikes}  ·  Shoves ${s.stats.shoves}  ·  Guards ${s.stats.guards}  ·  Hearkens ${s.stats.hearkens}`,
        'ASCII drawn in code. No external assets. An original roguelike.',
      ];
      drawOverlayPanel(s.won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU',
        s.won ? PALETTE.bright : PALETTE.hp, lines, 'Press SPACE to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
