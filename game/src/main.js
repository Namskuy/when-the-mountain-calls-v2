// Boot and the one loop: the game is turn-based, so the loop reads the
// queued keypresses, advances the world one turn each, and paints.
// ?seed=N fixes the pass. ?shot=start|encounter|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
//
// window.__game is the headless hook the playtests drive: the same press()
// a player's key goes through, the same world, the same snapshot.
import { BEST_KEY } from './config.js';
import { runAutopilot } from './autopilot.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null') || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    // A fresh world for a fresh run: same seed, new pass state.
    world.reset();
    screen = SCREEN_PLAY;
    announce('Playing. Finish the quest, then come home alive.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.won) {
      if (!best || world.state.turns < best.turns) {
        best = { turns: world.state.turns, seed };
        saveBest(best);
      }
    }
    announce(world.state.won
      ? `You came home alive in ${world.state.turns} turns.`
      : `You fall. The mountain keeps you. (${world.state.turns} turns.)`);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      for (const turn of input.takeTurns()) {
        world.step(turn);
        if (world.state.over) {
          endGame();
          break;
        }
      }
    } else {
      input.takeTurns();
    }
    renderer.draw(world.state, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Space to begin.');
  requestAnimationFrame(frame);
}

// Headless hooks: the playtests drive the real game through these.
window.__game = {
  world,
  press(code) {
    input.press(code);
  },
  snapshot() {
    return world.snapshot();
  },
  autopilot(turns) {
    runAutopilot(world, null, turns);
    return world.snapshot();
  },
};

if (shot) runShot(shot);
else runGame();
