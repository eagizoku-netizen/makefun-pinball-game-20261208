// Comet Lane — the game itself: screens, scoring rules, the plunger, the drain
// and the ball's life. Physics lives in physics.js, the table in table.js; this
// file decides what a hit is worth and when a ball is lost or saved.

import { BALL, BUMPER, GAME, LANE, PLUNGER, RAMP, SLINGSHOT, TABLE, TARGET } from './config.js';
import { buildTable, flipperTip } from './table.js';
import { clampSpeed, closestOnSegment, collideCircle, collideFlipper, collideSegment, stepFlipper } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SERVE = 'serve';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const LANE_CROSS_Y = 385;
// Fine steps for the ball and the flippers together: at the flipper's 22 rad/s
// swing one sub-step turns it by ~0.046 rad (tip ~4.4 px), less than the ball
// radius, so a firing flipper can no longer sweep past the ball in one jump.
const SUBSTEPS = 8;

export function createGame(random) {
  const table = buildTable();
  const state = {
    screen: SCREEN_TITLE,
    score: 0,
    best: 0,
    ballsLeft: GAME.ballsPerGame,
    multiplier: 1,
    ball: { x: TABLE.plungerX, y: TABLE.plungerRestY, vx: 0, vy: 0, r: BALL.radius },
    plunger: { charge: 0, charging: false },
    ballSaver: 0,
    // True when the next launch should start a ball saver (set by serveBall).
    saverPending: true,
    // True once the ball has left the plunger lane on this launch (see step):
    // the lane is the rectangle right of the divider and below its top.
    leftLane: false,
    // True when the launch that put this ball in play carried a ball saver.
    launchHadSaver: false,
    rampCooldown: 0,
    message: '',
    messageTime: 0,
    stats: { bumperHits: 0, targetHits: 0, rampHits: 0, launches: 0 },
    events: [],
    table,
  };

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTime = seconds;
  }

  function addPoints(base) {
    state.score += base * state.multiplier;
  }

  function resetTableLights() {
    for (const bumper of table.bumpers) bumper.flash = 0;
    for (const target of table.targets) {
      target.lit = false;
      target.flash = 0;
      target.cooldown = 0;
    }
    for (const lane of table.lanes) lane.lit = false;
    for (const sling of table.slingshots) sling.flash = 0;
    state.multiplier = 1;
    state.rampCooldown = 0;
  }

  function reset() {
    state.score = 0;
    state.ballsLeft = GAME.ballsPerGame;
    state.multiplier = 1;
    state.plunger.charge = 0;
    state.plunger.charging = false;
    state.ballSaver = 0;
    state.saverPending = true;
    state.leftLane = false;
    state.launchHadSaver = false;
    state.stats = { bumperHits: 0, targetHits: 0, rampHits: 0, launches: 0 };
    state.message = '';
    state.messageTime = 0;
    resetTableLights();
    parkBall();
    state.screen = SCREEN_TITLE;
  }

  function parkBall() {
    state.ball.x = TABLE.plungerX;
    state.ball.y = TABLE.plungerRestY;
    state.ball.vx = 0;
    state.ball.vy = 0;
  }

  function serveBall(saverSeconds = GAME.ballSaverSeconds) {
    parkBall();
    state.plunger.charge = 0;
    state.plunger.charging = false;
    // The saver is only armed here; it starts counting at launch, so waiting
    // with the ball parked no longer eats it. No saver is live while serving.
    state.saverPending = saverSeconds > 0;
    state.ballSaver = 0;
    state.stillTime = 0;
    state.screen = SCREEN_SERVE;
  }

  function launchBall() {
    const charge = state.plunger.charge;
    const speed = PLUNGER.minLaunchSpeed + charge * (PLUNGER.maxLaunchSpeed - PLUNGER.minLaunchSpeed);
    state.ball.vy = -speed;
    state.ball.vx = 0;
    state.plunger.charge = 0;
    state.ballSaver = state.saverPending ? GAME.ballSaverSeconds : 0;
    // The saver is spent by launching. It comes back only if the ball never
    // got out of the plunger lane (see step, below): a saved ball's re-serve
    // launches with no saver, so there is still no second save.
    state.launchHadSaver = state.saverPending;
    state.leftLane = false;
    state.saverPending = false;
    state.stats.launches += 1;
    state.events.push('launch');
    state.screen = SCREEN_PLAY;
  }

  function startGame() {
    reset();
    serveBall();
  }

  function drainBall() {
    if (state.ballSaver > 0) {
      showMessage('BALL SAVED!', 1.6);
      state.events.push('saved');
      // The saver is spent: the re-served ball gets no second save.
      serveBall(0);
      return;
    }
    state.ballsLeft -= 1;
    state.events.push('drain');
    if (state.ballsLeft > 0) {
      showMessage(`BALL ${GAME.ballsPerGame - state.ballsLeft} LOST — ${state.ballsLeft} LEFT`, 1.6);
      serveBall();
    } else {
      state.screen = SCREEN_OVER;
      state.events.push('over');
      if (state.score > state.best) state.best = state.score;
    }
  }

  function hitBumper(bumper) {
    if (bumper.cooldown > 0) return;
    bumper.cooldown = 0.2;
    bumper.flash = BUMPER.flashSeconds;
    state.stats.bumperHits += 1;
    addPoints(BUMPER.points);
    state.events.push('bumper');
    // A whisper of sideways variety so no two bumper hits play out the same.
    state.ball.vx += (random() - 0.5) * 60;
  }

  function hitTarget(target) {
    if (target.cooldown > 0) return;
    target.cooldown = 0.3;
    target.flash = 0.4;
    state.stats.targetHits += 1;
    addPoints(TARGET.points);
    state.events.push('target');
    if (!target.lit) {
      target.lit = true;
      if (table.targets.every((entry) => entry.lit)) {
        addPoints(TARGET.rowBonus);
        showMessage(`TARGET ROW COMPLETE! +${TARGET.rowBonus * state.multiplier}`, 1.8);
        state.events.push('bonus');
        for (const entry of table.targets) entry.lit = false;
      }
    }
  }

  function hitSlingshot(sling) {
    if (sling.cooldown > 0) return;
    sling.cooldown = 0.25;
    sling.flash = 0.3;
    addPoints(SLINGSHOT.points);
    state.ball.vx += sling.nx * SLINGSHOT.kick;
    state.ball.vy += sling.ny * SLINGSHOT.kick;
    state.events.push('sling');
  }

  function crossLane(ball) {
    for (const lane of table.lanes) {
      if (ball.x >= lane.x1 && ball.x < lane.x2 && !lane.lit) {
        lane.lit = true;
        addPoints(LANE.points);
        state.events.push('lane');
        if (table.lanes.every((entry) => entry.lit)) {
          if (state.multiplier < LANE.maxMultiplier) {
            state.multiplier += 1;
            showMessage(`MULTIPLIER x${state.multiplier}!`, 1.8);
          } else {
            addPoints(500);
            showMessage('MAX MULTIPLIER — BONUS +500', 1.8);
          }
          state.events.push('bonus');
          for (const entry of table.lanes) entry.lit = false;
        }
        return;
      }
    }
  }

  function crossRamp(ball) {
    if (state.rampCooldown > 0) return;
    state.rampCooldown = 0.6;
    state.stats.rampHits += 1;
    addPoints(RAMP.points);
    showMessage(`RAMP SHOT! +${RAMP.points * state.multiplier}`, 1.4);
    state.events.push('ramp');
  }

  function decayTimers(dt) {
    for (const bumper of table.bumpers) {
      bumper.flash = Math.max(0, bumper.flash - dt);
      bumper.cooldown = Math.max(0, (bumper.cooldown ?? 0) - dt);
    }
    for (const target of table.targets) {
      target.flash = Math.max(0, target.flash - dt);
      target.cooldown = Math.max(0, (target.cooldown ?? 0) - dt);
    }
    for (const sling of table.slingshots) {
      sling.flash = Math.max(0, sling.flash - dt);
      sling.cooldown = Math.max(0, (sling.cooldown ?? 0) - dt);
    }
    state.rampCooldown = Math.max(0, state.rampCooldown - dt);
    state.ballSaver = Math.max(0, state.ballSaver - dt);
    state.messageTime = Math.max(0, state.messageTime - dt);
    if (state.messageTime === 0) state.message = '';
  }

  function stepBall(dt, controls) {
    const ball = state.ball;
    const sub = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i += 1) {
      // The flippers turn inside the same fine steps as the ball, a little at
      // a time, so the collision check sees every intermediate angle.
      stepFlipper(table.flippers.left, 'left', !!controls.left, sub);
      stepFlipper(table.flippers.right, 'right', !!controls.right, sub);
      const prevY = ball.y;
      ball.vy += BALL.gravity * sub;
      ball.vx *= 1 - BALL.drag * sub;
      ball.vy *= 1 - BALL.drag * sub;
      ball.x += ball.vx * sub;
      ball.y += ball.vy * sub;
      clampSpeed(ball);
      for (const seg of table.walls) collideSegment(ball, seg, BALL.wallBounce);
      for (const seg of table.lanePosts) collideSegment(ball, seg, BALL.wallBounce);
      for (const post of table.pivotPosts) collideCircle(ball, post.x, post.y, post.r, BALL.wallBounce, 0);
      for (const bumper of table.bumpers) {
        if (collideCircle(ball, bumper.x, bumper.y, bumper.r, BALL.wallBounce, BUMPER.kick)) hitBumper(bumper);
      }
      for (const target of table.targets) {
        if (collideSegment(ball, { x1: target.x, y1: target.y - target.half, x2: target.x, y2: target.y + target.half }, BALL.wallBounce)) hitTarget(target);
      }
      for (const sling of table.slingshots) {
        if (collideSegment(ball, sling, BALL.wallBounce)) hitSlingshot(sling);
      }
      collideFlipper(ball, table.flippers.left);
      collideFlipper(ball, table.flippers.right);
      // Rollover lanes: the ball dropping through a lane lights it.
      if (prevY < LANE_CROSS_Y && ball.y >= LANE_CROSS_Y && ball.vy > 0 && ball.x < TABLE.laneDividerX) crossLane(ball);
      // The ramp: the ball shooting up through the arch gate scores.
      if (prevY > table.rampGate.y && ball.y <= table.rampGate.y && ball.vy < 0 && ball.x >= table.rampGate.x1 && ball.x <= table.rampGate.x2) crossRamp(ball);
    }
  }

  /** True when the ball is resting on a flipper the player is holding up
   * (a catch): the still-ball nudge must not fire it off. */
  function ballCaughtOnFlipper(ball, controls) {
    for (const [side, held] of [['left', controls.left], ['right', controls.right]]) {
      if (!held) continue;
      const flipper = table.flippers[side];
      const tip = flipperTip(flipper);
      const closest = closestOnSegment(ball.x, ball.y, flipper.pivot.x, flipper.pivot.y, tip.x, tip.y);
      if (Math.hypot(ball.x - closest.x, ball.y - closest.y) <= ball.r + 6) return true;
    }
    return false;
  }

  function step(dt, controls) {
    decayTimers(dt);

    if (state.screen === SCREEN_SERVE) {
      // The flippers answer in serve too; the ball is parked in the lane,
      // far from them, so one whole-step turn here cannot tunnel anything.
      stepFlipper(table.flippers.left, 'left', !!controls.left, dt);
      stepFlipper(table.flippers.right, 'right', !!controls.right, dt);
      if (controls.plunger) {
        state.plunger.charging = true;
        state.plunger.charge = Math.min(1, state.plunger.charge + dt / PLUNGER.chargeSeconds);
        parkBall();
      } else if (state.plunger.charging) {
        // Let go: launch, and do not park the ball again — it is already flying.
        state.plunger.charging = false;
        launchBall();
      } else {
        parkBall();
      }
      return;
    }
    if (state.screen !== SCREEN_PLAY) return;

    stepBall(dt, controls);

    // The lane is the rectangle right of the divider and below its top
    // (y=205): once the ball crosses either edge it is out in play.
    const ball = state.ball;
    if (ball.x <= TABLE.laneDividerX || ball.y < TABLE.laneDividerTopY) state.leftLane = true;
    // A ball that fell back down the plunger lane is served again. If it
    // never got out of the lane, this launch never reached play, so it
    // returns as the ball's first launch and a saver it carried is restored.
    // A ball that did get out — or one re-served after a save, whose launch
    // carried no saver — is served again with none, so a saved ball still
    // gets no second save.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (ball.x > TABLE.laneDividerX && ball.y > 600 && speed < 60) {
      serveBall(state.launchHadSaver && !state.leftLane ? GAME.ballSaverSeconds : 0);
      return;
    }
    // A ball that has sat almost still for a while is nudged loose, so no
    // pocket or balance point can soft-lock the game. A ball the player is
    // deliberately catching on a raised flipper is left alone.
    if (speed < 40 && !ballCaughtOnFlipper(ball, controls)) {
      state.stillTime = (state.stillTime ?? 0) + dt;
      if (state.stillTime > 2.5) {
        ball.vy -= 260;
        ball.vx += (random() - 0.5) * 240;
        state.stillTime = 0;
      }
    } else {
      state.stillTime = 0;
    }
    if (ball.y - ball.r > TABLE.bottom) drainBall();
  }

  reset();

  return {
    state,
    reset,
    startGame,
    serveBall,
    step,
    /** One-shot event names since the last call (sounds, announcements). */
    takeEvents() {
      const taken = state.events;
      state.events = [];
      return taken;
    },
  };
}
