// Comet Lane — the physics: a ball against wall segments, round bumpers and the
// two flippers. Everything here is pure numbers, no drawing and no browser calls,
// so the same code can be stepped headlessly for testing.

import { BALL, FLIPPER } from './config.js';

/** Closest point on segment (x1,y1)-(x2,y2) to (px,py), and how far along it is. */
export function closestOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + t * dx, y: y1 + t * dy, t };
}

/**
 * Bounce `ball` off a wall segment. Returns the hit normal, or null when the ball
 * is clear of the segment. The ball is pushed out of the wall and its velocity
 * along the normal is reflected with the wall's bounce.
 */
export function collideSegment(ball, seg, restitution) {
  const closest = closestOnSegment(ball.x, ball.y, seg.x1, seg.y1, seg.x2, seg.y2);
  let nx = ball.x - closest.x;
  let ny = ball.y - closest.y;
  const dist = Math.hypot(nx, ny);
  if (dist >= ball.r || dist === 0) return null;
  nx /= dist;
  ny /= dist;
  ball.x += nx * (ball.r - dist);
  ball.y += ny * (ball.r - dist);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  return { nx, ny };
}

/**
 * Bounce `ball` off a round bumper. On a hit the ball is pushed out and kicked
 * away along the normal with at least `kick` speed; returns true on a hit.
 */
export function collideCircle(ball, cx, cy, cr, restitution, kick) {
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const dist = Math.hypot(nx, ny);
  const minDist = ball.r + cr;
  if (dist >= minDist || dist === 0) return false;
  nx /= dist;
  ny /= dist;
  ball.x += nx * (minDist - dist);
  ball.y += ny * (minDist - dist);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  const along = ball.vx * nx + ball.vy * ny;
  if (along < kick) {
    const add = kick - along;
    ball.vx += nx * add;
    ball.vy += ny * add;
  }
  return speed >= 0;
}

/**
 * Move one flipper one step toward its target angle and report its angular
 * velocity. `side` is 'left' or 'right'; the two flippers sweep in opposite
 * directions, so each has its own rest and fired angle.
 */
export function stepFlipper(flipper, side, held, dt) {
  const rest = side === 'left' ? FLIPPER.restAngle : Math.PI - FLIPPER.restAngle;
  const fired = side === 'left' ? -FLIPPER.fireAngle : Math.PI + FLIPPER.fireAngle;
  const target = held ? fired : rest;
  const speed = held ? FLIPPER.swingSpeed : FLIPPER.returnSpeed;
  const before = flipper.angle;
  const diff = target - flipper.angle;
  const step = Math.max(-speed * dt, Math.min(speed * dt, diff));
  flipper.angle += step;
  flipper.omega = (flipper.angle - before) / dt;
  flipper.held = held;
  return flipper.omega;
}

/**
 * Collide the ball with a flipper treated as a moving segment from its pivot to
 * its tip. The flipper's surface velocity at the contact point is added, so a
 * firing flipper throws the ball up the table. Returns true on a hit.
 */
export function collideFlipper(ball, flipper) {
  const tip = {
    x: flipper.pivot.x + FLIPPER.length * Math.cos(flipper.angle),
    y: flipper.pivot.y + FLIPPER.length * Math.sin(flipper.angle),
  };
  const closest = closestOnSegment(ball.x, ball.y, flipper.pivot.x, flipper.pivot.y, tip.x, tip.y);
  let nx = ball.x - closest.x;
  let ny = ball.y - closest.y;
  const dist = Math.hypot(nx, ny);
  if (dist >= ball.r || dist === 0) return false;
  nx /= dist;
  ny /= dist;
  ball.x += nx * (ball.r - dist);
  ball.y += ny * (ball.r - dist);
  // Surface velocity of the flipper at the contact point: omega cross radius.
  const rx = closest.x - flipper.pivot.x;
  const ry = closest.y - flipper.pivot.y;
  const surfaceVx = -flipper.omega * ry;
  const surfaceVy = flipper.omega * rx;
  const relVx = ball.vx - surfaceVx;
  const relVy = ball.vy - surfaceVy;
  const vn = relVx * nx + relVy * ny;
  if (vn < 0) {
    const restitution = 0.25;
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  return true;
}

/** Keep the ball under its speed cap. */
export function clampSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
}
