// Comet Lane — the screenshot scenes behind ?shot=title|play|score|end. Each one
// plays the real rules forward from a fresh game for a fixed time, steered by a
// simple autopilot (charge the plunger, then flip when the ball drops toward a
// flipper), so the frame is what a short game really looks like and the same
// seed always gives the same frame.

import { STEP, TABLE } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { SCREEN_SERVE } from './game.js';
import { flipperTip } from './table.js';
import { closestOnSegment } from './physics.js';

const PLAY_SECONDS = 240;
const SCORE_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 900;
/** The play scene's pilot flips in time; the end scene's never flips, so it drains. */
const SCORE_MIN = 600;

/** A cover-worthy frame: a real score, the ball on the table above the
 * flippers (not riding back down the plunger lane), and something lit — a
 * raised multiplier, a ramp hit, lit targets/lanes, or a bonus announcement
 * still clearly visible. A "BALL n LOST" message is not lively: bonus
 * announcements all end in '!', a lost ball does not. */
function coverReady(g) {
  const s = g.state;
  if (s.screen !== SCREEN_PLAY || s.ball.y >= 520 || s.ball.x >= TABLE.laneDividerX || s.score < 600) return false;
  const litTargets = s.table.targets.filter((t) => t.lit).length;
  const litLanes = s.table.lanes.filter((l) => l.lit).length;
  return (
    s.multiplier >= 2
    || s.stats.rampHits >= 1
    || litTargets >= 2
    || litLanes >= 2
    || (s.message.includes('!') && s.messageTime > 0.5)
  );
}

/** True when a bonus announcement (ramp, row, multiplier, save) is on screen
 * and still clearly visible. */
function bonusShowing(s) {
  return s.message.includes('!') && s.messageTime > 0.5;
}

/** A strong cover frame: a real score plus depth — a raised multiplier, a
 * bonus announcement still clearly visible, or three lit targets. */
function strongCoverReady(g) {
  const s = g.state;
  if (s.screen !== SCREEN_PLAY || s.ball.y >= 520 || s.ball.x >= TABLE.laneDividerX || s.score < 600) return false;
  const litTargets = s.table.targets.filter((t) => t.lit).length;
  return s.multiplier >= 2 || bonusShowing(s) || litTargets >= 3;
}

/** True when the ball is resting on a flipper the pilot is holding up: holding
 * it longer only parks the ball there, so let the flipper drop and re-fire
 * instead of trapping the ball in a catch that never ends. */
function ballCaughtOnFlipper(game, side) {
  const flipper = game.state.table.flippers[side];
  if (!flipper.held) return false;
  const tip = flipperTip(flipper);
  const closest = closestOnSegment(game.state.ball.x, game.state.ball.y, flipper.pivot.x, flipper.pivot.y, tip.x, tip.y);
  return Math.hypot(game.state.ball.x - closest.x, game.state.ball.y - closest.y) <= game.state.ball.r + 6;
}

/** Watches for a stalled game: no score and almost no ball movement for a
 * while. Returns true when the scene should be abandoned and started over. */
function stagnationWatcher() {
  let ref = null;
  return (g, elapsed) => {
    const s = g.state;
    if (s.screen !== SCREEN_PLAY) {
      ref = null;
      return false;
    }
    if (!ref || s.score !== ref.score || Math.hypot(s.ball.x - ref.x, s.ball.y - ref.y) > 40) {
      ref = { score: s.score, x: s.ball.x, y: s.ball.y, elapsed };
      return false;
    }
    return elapsed - ref.elapsed > 25;
  };
}

/** Controls for one step of the autopilot. `flips` false means launch only. */
function pilotControls(game, flips) {
  const state = game.state;
  const controls = { left: false, right: false, plunger: false };
  if (state.screen === SCREEN_SERVE) {
    // Hold the plunger until it is most of the way charged, then let go.
    controls.plunger = state.plunger.charge < 0.75;
    return controls;
  }
  if (!flips || state.screen !== SCREEN_PLAY) return controls;
  const ball = state.ball;
  // Flip in the strike zone: the ball falling onto a flipper. Flip a slow
  // roller too, before it slides off the tip into the drain. Flipping too
  // early leaves the flipper up with the ball rolling off its back.
  if (ball.y > 500 && ball.y < 670) {
    const falling = ball.vy > 120;
    // A slow roller is flipped anywhere over a flipper, so a ball cradled
    // above a pivot does not sit there forever — except a ball caught on
    // a flipper already held up: let that flipper drop and re-fire instead
    // of holding the catch (and the ball) in place.
    const rollingNearTip = ball.y > 600 && ball.vy > -50 && ball.vy <= 120;
    if (falling) {
      if (ball.x >= 460 && ball.x <= 620) controls.left = true;
      if (ball.x >= 610 && ball.x <= 770) controls.right = true;
    } else if (rollingNearTip) {
      if (ball.x >= 460 && ball.x <= 625 && !ballCaughtOnFlipper(game, 'left')) controls.left = true;
      if (ball.x >= 615 && ball.x <= 790 && !ballCaughtOnFlipper(game, 'right')) controls.right = true;
    }
  }
  return controls;
}

/**
 * Step the game forward `seconds` with the autopilot. `until` receives the
 * game and the seconds played so far and returns 'stop' to take the frame,
 * 'abort' to abandon this attempt, or nothing to keep playing. Returns
 * 'stop', 'abort', or 'timeout'.
 */
function playForward(game, seconds, flips, until) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    game.step(STEP, pilotControls(game, flips));
    if (until) {
      const verdict = until(game, i * STEP);
      if (verdict) return verdict;
    }
  }
  return 'timeout';
}

/**
 * Set `game` to the named scene (title, play, score or end; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, game) {
  game.reset();
  if (name === 'play') {
    // Stop on a strong frame when one shows; a raised multiplier, a ramp
    // shot or a bonus announcement takes a while to appear, so the merely
    // lively frame is only accepted after 150 s and a solid score after
    // 200 s. The pilot may drain all three balls, or stall on a cradled
    // ball, before any of those shows, so start over rather than
    // photographing a game-over screen as the cover.
    let lively = false;
    for (let attempt = 0; attempt < 5 && !lively; attempt += 1) {
      game.startGame();
      const stalled = stagnationWatcher();
      const outcome = playForward(game, PLAY_SECONDS, true, (g, elapsed) => {
        if (strongCoverReady(g)) {
          lively = true;
          return 'stop';
        }
        if (stalled(g, elapsed)) return 'abort';
        if (elapsed > 150 && coverReady(g)) {
          lively = true;
          return 'stop';
        }
        // Fallback after 200 s: a solid score with the ball on the table,
        // and not in the middle of a lost-ball announcement.
        const s = g.state;
        if (elapsed > 200 && s.screen === SCREEN_PLAY && s.ball.y < 520 && s.ball.x < TABLE.laneDividerX
          && s.score >= 300 && !/^BALL \d/.test(s.message)) return 'stop';
        return null;
      });
      if (outcome === 'stop') break;
      if (outcome === 'timeout' && game.state.screen !== SCREEN_OVER) break;
    }
    // Last resort: never hand the cover a drained game. Prefer a lively
    // frame, and take any score after a minute.
    if (game.state.screen !== SCREEN_PLAY) {
      game.startGame();
      playForward(game, 120, true, (g, elapsed) => {
        const s = g.state;
        if (s.screen !== SCREEN_PLAY || s.ball.y >= 520 || s.ball.x >= TABLE.laneDividerX) return null;
        if (coverReady(g)) return 'stop';
        if (elapsed > 60 && s.score > 0) return 'stop';
        return null;
      });
    }
    return { screen: SCREEN_PLAY, best: game.state.score };
  }
  if (name === 'score') {
    // A different moment from the cover, not just a later score: the cover
    // stops at the first lively frame, so this scene only stops at least
    // five seconds after the first lively frame (same seed, same pilot, so
    // the trajectory is the same up to that frame). The stop condition is
    // a scoring moment actually visible in the frame — a bonus announcement
    // on screen (ramp / target row / multiplier / save), or the ramp arch
    // lit gold just after a ramp shot — and nothing else. Earlier
    // fallbacks (three lit targets, a solid score, a lit bumper) stopped
    // at frames with the same lights as the cover, so they are gone: a
    // frame with no scoring moment is not a score frame. The limit is
    // 300 s per attempt because a bonus can take a while to appear; every
    // seed tried (1–60) reaches one within five attempts.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      game.startGame();
      const stalled = stagnationWatcher();
      let firstLivelyAt = null;
      const outcome = playForward(game, SCORE_LIMIT_SECONDS, true, (g, elapsed) => {
        const s = g.state;
        if (stalled(g, elapsed)) return 'abort';
        // Not while the ball is riding the plunger lane (including the
        // launch instant, when it still sits at its rest spot).
        if (s.screen !== SCREEN_PLAY || s.score < SCORE_MIN || s.ball.x >= TABLE.laneDividerX) return null;
        if (firstLivelyAt === null && coverReady(g)) firstLivelyAt = elapsed;
        const afterFirst = firstLivelyAt !== null && elapsed - firstLivelyAt > 5;
        // Only a visible scoring moment stops this scene: a bonus
        // announcement still on screen, or the ramp arch lit gold just
        // after a ramp shot. The old first stop (multiplier>=2 / rampHits>=1)
        // was sticky, so it could fire long after the moment had passed and
        // the frame looked no different from the cover.
        if (afterFirst && (bonusShowing(s) || s.rampCooldown > 0)) return 'stop';
        return null;
      });
      if (outcome === 'stop') break;
      if (outcome === 'timeout' && game.state.screen !== SCREEN_OVER) break;
    }
    if (game.state.screen !== SCREEN_PLAY) {
      game.startGame();
      playForward(game, 120, true, (g, elapsed) => {
        const s = g.state;
        if (s.screen !== SCREEN_PLAY || s.ball.y >= 520 || s.ball.x >= TABLE.laneDividerX) return null;
        if (s.score >= SCORE_MIN) return 'stop';
        if (elapsed > 60 && s.score > 0) return 'stop';
        return null;
      });
    }
    return { screen: SCREEN_PLAY, best: game.state.score };
  }
  if (name === 'end') {
    game.startGame();
    playForward(game, END_LIMIT_SECONDS, false, (g) => (g.state.screen === SCREEN_OVER ? 'stop' : null));
    if (game.state.screen !== SCREEN_OVER) {
      // The weak pilot should have drained three balls; if the ball somehow
      // survived, close the game out so the results screen still shows.
      game.state.screen = SCREEN_OVER;
    }
    return { screen: SCREEN_OVER, best: game.state.score };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
