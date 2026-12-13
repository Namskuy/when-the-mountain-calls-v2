// The screenshot scenes behind ?shot=start|encounter|return|end. Each one
// plays the real rules forward from a fresh world, steered by the autopilot,
// so the frame is what a real game looks like and the same seed always gives
// the same frame.
import { pilotTurn, runAutopilot } from './autopilot.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { chebyshev } from './tiles.js';

/** The foe the player is fighting, if one is adjacent. */
function adjacentFoe(state) {
  const p = state.player;
  for (const foe of state.foes) {
    if (foe.hp > 0 && chebyshev(foe.x, foe.y, p.x, p.y) <= 1) return foe;
  }
  return null;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over the fresh pass. encounter: mid-fight, a foe adjacent
 * with a telegraphed intent and a combat line in the log. return: the quest
 * done, a few turns into the changed pass. end: the run's outcome.
 */
export function stageShot(name, world) {
  if (name === 'encounter') {
    runAutopilot(world, (s) => {
      const foe = adjacentFoe(s);
      return s.turns >= 10 && foe !== null && (s.stats.strikes + s.stats.shoves) > 0 && s.log.length > 3;
    }, 800);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    let doneAt = -1;
    runAutopilot(world, (s) => {
      if (s.questDone && doneAt < 0) doneAt = s.turns;
      return doneAt >= 0 && s.turns >= doneAt + 6;
    }, 3000);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    runAutopilot(world, (s) => s.over, 3000);
    return { screen: SCREEN_OVER };
  }
  return { screen: SCREEN_TITLE };
}
