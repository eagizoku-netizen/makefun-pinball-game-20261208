// Comet Lane — the renderer: one canvas, one draw per frame. It paints the table
// (walls, bumpers, targets, lanes, ramp, slingshots, flippers, ball, plunger),
// the side panels (score, balls, multiplier, lights, help) and the screen
// overlays (title, serve hint, game over, paused). Nothing here changes the game.

import { BALL, FLIPPER, PALETTE, TABLE } from './config.js';
import { flipperTip } from './table.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SERVE = 'serve';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_PAUSED = 'paused';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trail = [];

  function drawTableShape(state) {
    const table = state.table;
    ctx.beginPath();
    ctx.moveTo(TABLE.left, TABLE.bottom);
    ctx.lineTo(TABLE.left, TABLE.top);
    for (let i = 0; i <= 28; i += 1) {
      const angle = Math.PI + (Math.PI * i) / 28;
      ctx.lineTo(
        TABLE.archCenterX + TABLE.archRadius * Math.cos(angle),
        TABLE.archCenterY + TABLE.archRadius * Math.sin(angle),
      );
    }
    ctx.lineTo(TABLE.right, TABLE.bottom);
    ctx.closePath();
    ctx.fillStyle = PALETTE.table;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.tableEdge;
    ctx.stroke();
    // Faint stars scattered on the playfield, for depth.
    ctx.fillStyle = 'rgba(238, 241, 255, 0.16)';
    const stars = [
      [420, 200, 2], [700, 130, 2], [820, 230, 1.5], [450, 420, 1.5],
      [830, 420, 2], [560, 620, 1.5], [700, 600, 2], [640, 480, 1.5],
    ];
    for (const [x, y, r] of stars) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    void table;
  }

  function drawWalls() {
    ctx.lineCap = 'round';
    // Outer walls glow faintly so the table edge reads at a glance.
    ctx.strokeStyle = PALETTE.wall;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TABLE.left, TABLE.bottom);
    ctx.lineTo(TABLE.left, TABLE.top);
    for (let i = 0; i <= 28; i += 1) {
      const angle = Math.PI + (Math.PI * i) / 28;
      ctx.lineTo(
        TABLE.archCenterX + TABLE.archRadius * Math.cos(angle),
        TABLE.archCenterY + TABLE.archRadius * Math.sin(angle),
      );
    }
    ctx.lineTo(TABLE.right, TABLE.bottom);
    ctx.stroke();
    // Plunger lane divider and the inlane guides.
    ctx.strokeStyle = PALETTE.lane;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(TABLE.laneDividerX, TABLE.laneDividerTopY);
    ctx.lineTo(TABLE.laneDividerX, TABLE.laneDividerBottomY);
    ctx.moveTo(TABLE.left, 560);
    ctx.lineTo(480, 640);
    ctx.moveTo(TABLE.laneDividerX, 575);
    ctx.lineTo(745, 650);
    ctx.stroke();
    // The drain, labelled, between the flippers.
    ctx.fillStyle = PALETTE.danger;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DRAIN', 615, 714);
  }

  function drawRamp(state) {
    const gate = state.table.rampGate;
    // An arched bridge over the gate: the ball shoots up through it.
    ctx.strokeStyle = state.rampCooldown > 0 ? PALETTE.gold : PALETTE.pink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(640, gate.y + 26, 70, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.muted;
    ctx.beginPath();
    ctx.moveTo(574, gate.y + 52);
    ctx.lineTo(574, gate.y + 84);
    ctx.moveTo(706, gate.y + 52);
    ctx.lineTo(706, gate.y + 84);
    ctx.stroke();
    ctx.fillStyle = PALETTE.pink;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RAMP 250', 640, gate.y + 104);
  }

  function drawLanes(state) {
    // The lane posts and their lights between them, high enough to clear the
    // bumpers below: each light sits in the middle of its lane, 40 px or more
    // from every bumper centre, so no bumper can paint over one.
    ctx.strokeStyle = PALETTE.wall;
    ctx.lineWidth = 4;
    for (const post of state.table.lanePosts) {
      ctx.beginPath();
      ctx.moveTo(post.x1, post.y1);
      ctx.lineTo(post.x2, post.y2);
      ctx.stroke();
    }
    state.table.lanes.forEach((lane) => {
      const x = (lane.x1 + lane.x2) / 2;
      const y = 340;
      if (lane.lit) {
        ctx.shadowColor = PALETTE.gold;
        ctx.shadowBlur = 16;
      }
      ctx.fillStyle = lane.lit ? PALETTE.gold : '#3a4066';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LANES', 610, 430);
  }

  function drawBumpers(state) {
    for (const bumper of state.table.bumpers) {
      const lit = bumper.flash > 0;
      if (lit) {
        ctx.shadowColor = PALETTE.comet;
        ctx.shadowBlur = 22;
      }
      const gradient = ctx.createRadialGradient(
        bumper.x - 8, bumper.y - 10, 2, bumper.x, bumper.y, bumper.r,
      );
      gradient.addColorStop(0, lit ? '#ffffff' : '#cfe9ff');
      gradient.addColorStop(0.55, lit ? PALETTE.comet : '#5aa8e8');
      gradient.addColorStop(1, lit ? '#2f7fc4' : '#2c4a7a');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(bumper.x, bumper.y, bumper.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3;
      ctx.strokeStyle = lit ? '#ffffff' : PALETTE.wall;
      ctx.stroke();
      ctx.fillStyle = 'rgba(11, 14, 26, 0.75)';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('100', bumper.x, bumper.y + 4);
    }
  }

  function drawTargets(state) {
    for (const target of state.table.targets) {
      const lit = target.lit || target.flash > 0;
      if (lit) {
        ctx.shadowColor = PALETTE.gold;
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = lit ? PALETTE.gold : '#39406e';
      roundRect(ctx, target.x - 9, target.y - target.half, 18, target.half * 2, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = PALETTE.wall;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.save();
    // Right of the targets, clear of the left wall (x=350).
    ctx.translate(392, 410);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('TARGETS', 0, 0);
    ctx.restore();
  }

  function drawSlingshots(state) {
    for (const sling of state.table.slingshots) {
      const lit = sling.flash > 0;
      ctx.fillStyle = lit ? PALETTE.orange : '#2c3157';
      ctx.strokeStyle = PALETTE.wall;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sling.x1, sling.y1);
      ctx.lineTo(sling.x2, sling.y2);
      ctx.lineTo(sling.x1, sling.y2 + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawFlipper(flipper, post) {
    const tip = flipperTip(flipper);
    ctx.strokeStyle = PALETTE.flipper;
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(flipper.pivot.x, flipper.pivot.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    // The pivot post: the round housing the flipper turns on. Its centre and
    // radius come from the table, the same values the collision uses, so the
    // drawn post and the solid post always agree.
    const gradient = ctx.createRadialGradient(
      post.x - 3, post.y - 4, 1, post.x, post.y, post.r,
    );
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.6, '#c9cede');
    gradient.addColorStop(1, '#6a7092');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(post.x, post.y, post.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(11, 14, 26, 0.6)';
    ctx.stroke();
  }

  function drawPlunger(state) {
    const laneX = TABLE.plungerX;
    // The spring under the ball. It only reaches up to the ball while the
    // ball is actually in the lane; otherwise it rests at its short length,
    // so it never stretches across the table after the ball.
    const ballInLane = state.ball.x > 880 && state.ball.y > 600;
    const springTop = ballInLane ? state.ball.y + 16 : 645;
    ctx.strokeStyle = PALETTE.muted;
    ctx.lineWidth = 3;
    ctx.beginPath();
    let y = 690;
    ctx.moveTo(laneX - 12, y);
    while (y > springTop) {
      ctx.lineTo(laneX + 12, y - 8);
      ctx.lineTo(laneX - 12, y - 16);
      y -= 16;
    }
    ctx.stroke();
    // Charge meter on the lane's right edge.
    const charge = state.plunger.charge;
    ctx.fillStyle = '#2c3157';
    roundRect(ctx, 918, 560, 10, 120, 4);
    ctx.fill();
    if (charge > 0) {
      ctx.fillStyle = charge > 0.85 ? PALETTE.danger : charge > 0.5 ? PALETTE.gold : PALETTE.green;
      const height = 120 * charge;
      roundRect(ctx, 918, 680 - height, 10, height, 4);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PLUNGER', 905, 552);
  }

  function drawBall(state) {
    const ball = state.ball;
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 7) trail.shift();
    ctx.fillStyle = 'rgba(125, 249, 255, 0.25)';
    for (let i = 0; i < trail.length; i += 1) {
      const point = trail[i];
      ctx.beginPath();
      ctx.arc(point.x, point.y, (ball.r * (i + 1)) / trail.length / 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    const gradient = ctx.createRadialGradient(ball.x - 4, ball.y - 5, 1, ball.x, ball.y, ball.r);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.6, PALETTE.ball);
    gradient.addColorStop(1, '#8b93b8');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(11, 14, 26, 0.6)';
    ctx.stroke();
  }

  function drawPanel(state, best) {
    // Left panel: title, score, best, balls, multiplier.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 16, 16, 308, 688, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.comet;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('COMET', 36, 72);
    ctx.fillText('LANE', 36, 108);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('P I N B A L L', 36, 134);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('SCORE', 36, 196);
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(String(state.score).padStart(6, '0'), 36, 244);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('BEST', 36, 292);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(Math.max(best, state.best)).padStart(6, '0'), 36, 324);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('BALLS', 36, 376);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < state.ballsLeft ? PALETTE.ball : '#333a5e';
      ctx.beginPath();
      ctx.arc(48 + i * 32, 400, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('MULTIPLIER', 36, 452);
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = state.multiplier > 1 ? PALETTE.pink : PALETTE.text;
    ctx.fillText(`x${state.multiplier}`, 36, 492);
    if (state.ballSaver > 0 && state.screen === SCREEN_PLAY) {
      ctx.fillStyle = PALETTE.green;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(`BALL SAVER ${Math.ceil(state.ballSaver)}s`, 36, 536);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px system-ui, sans-serif';
    const help = [
      'Z / Left: left flipper',
      'Slash / Right: right flipper',
      'SPACE hold: plunger',
      'P: pause    R: restart',
      'Click a side to flip',
    ];
    help.forEach((line, i) => ctx.fillText(line, 36, 590 + i * 24));

    // Right panel: lights and the combo board.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 956, 16, 308, 688, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('TARGETS — light all 4', 976, 60);
    state.table.targets.forEach((target, i) => {
      ctx.fillStyle = target.lit ? PALETTE.gold : '#333a5e';
      ctx.beginPath();
      ctx.arc(992 + i * 34, 88, 10, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('LANES — light all 3', 976, 140);
    state.table.lanes.forEach((lane, i) => {
      ctx.fillStyle = lane.lit ? PALETTE.gold : '#333a5e';
      ctx.beginPath();
      ctx.arc(992 + i * 34, 168, 10, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('RAMP — shoot the arch', 976, 220);
    ctx.fillStyle = state.rampCooldown > 0 ? PALETTE.pink : '#333a5e';
    ctx.beginPath();
    ctx.arc(992, 248, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('SCORING', 976, 308);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px system-ui, sans-serif';
    const scoring = [
      'Bumper  100', 'Target  150', 'Lane  50', 'Ramp  250',
      'Slingshot  10', 'Target row  +1000', 'All lanes  x multiplier',
    ];
    scoring.forEach((line, i) => ctx.fillText(line, 976, 336 + i * 24));
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Keep the ball alive with', 976, 560);
    ctx.fillText('the flippers. Three balls', 976, 580);
    ctx.fillText('per game — chase the', 976, 600);
    ctx.fillText('best score.', 976, 620);
  }

  function drawMessage(state) {
    if (!state.message) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.messageTime);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    // y=480: the "RAMP SHOT! +250" line clears the bumpers' "100" (y=384/434)
    // and the "LANES" label (y=430) with room to spare; at y=420 it
    // overlapped them. The longest line ("TARGET ROW COMPLETE! +1000")
    // can still graze the left slingshot's top corner by a few px.
    ctx.fillText(state.message, 640, 480);
    ctx.restore();
  }

  function veil(alpha) {
    ctx.fillStyle = `rgba(8, 10, 24, ${alpha})`;
    ctx.fillRect(340, 10, 600, 700);
  }

  function drawTitle(state, best) {
    veil(0.72);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.comet;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('COMET LANE', 640, 260);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('A PINBALL GAME', 640, 302);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE OR CLICK TO START', 640, 380);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Flip with Z and Slash  •  hold SPACE to launch', 640, 420);
    ctx.fillText('Light the targets, ride the lanes, shoot the ramp.', 640, 448);
    if (best > 0) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(`BEST  ${String(best).padStart(6, '0')}`, 640, 500);
    }
    void state;
  }

  function drawServeHint(state) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('HOLD SPACE TO CHARGE — RELEASE TO LAUNCH', 640, 560);
    void state;
  }

  function drawOver(state, best) {
    veil(0.78);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.pink;
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('GAME OVER', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('FINAL SCORE', 640, 310);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(String(state.score).padStart(6, '0'), 640, 372);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    const bestLine = state.score > best && state.score > 0 ? `NEW BEST!  ${String(best).padStart(6, '0')}` : `BEST  ${String(best).padStart(6, '0')}`;
    ctx.fillText(bestLine, 640, 420);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`Bumpers ${state.stats.bumperHits}  •  Targets ${state.stats.targetHits}  •  Ramps ${state.stats.rampHits}  •  Launches ${state.stats.launches}`, 640, 462);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', 640, 520);
  }

  function drawPaused() {
    veil(0.6);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 340);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to resume', 640, 380);
  }

  function draw(state, screen, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, 1280, 720);
    drawPanel(state, best);
    drawTableShape(state);
    drawWalls();
    drawRamp(state);
    drawLanes(state);
    drawBumpers(state);
    drawTargets(state);
    drawSlingshots(state);
    drawPlunger(state);
    drawFlipper(state.table.flippers.left, state.table.pivotPosts[0]);
    drawFlipper(state.table.flippers.right, state.table.pivotPosts[1]);
    // On the game-over screen the drained ball is gone; drawing it would
    // leave it sitting on top of the results text.
    if (screen !== SCREEN_OVER) drawBall(state);
    drawMessage(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_SERVE) drawServeHint(state);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw };
}
