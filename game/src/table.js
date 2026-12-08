// Comet Lane — the table itself: every wall, bumper, target, lane, ramp and
// flipper, as plain geometry. The game logic reads this; the renderer draws it.
// Coordinates are the 1280x720 logical playfield from config.js.

import { BUMPER, FLIPPER, TABLE } from './config.js';

/** A wall segment the ball bounces off: {x1, y1, x2, y2}. */
function wall(x1, y1, x2, y2) {
  return { x1, y1, x2, y2 };
}

/** The top arch as a polyline of short segments, centre (cx, cy), radius r. */
function archSegments(cx, cy, r, steps) {
  const segments = [];
  let prev = null;
  for (let i = 0; i <= steps; i += 1) {
    const angle = Math.PI + (Math.PI * i) / steps;
    const point = { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
    if (prev) segments.push(wall(prev.x, prev.y, point.x, point.y));
    prev = point;
  }
  return segments;
}

export function buildTable() {
  const walls = [
    // Left and right outer walls, from the arch spring line down to the deck.
    wall(TABLE.left, TABLE.bottom, TABLE.left, TABLE.top),
    wall(TABLE.right, TABLE.top, TABLE.right, TABLE.bottom),
    // The arch closing the top of the table.
    ...archSegments(TABLE.archCenterX, TABLE.archCenterY, TABLE.archRadius, 28),
    // The divider between the playfield and the plunger lane.
    wall(TABLE.laneDividerX, TABLE.laneDividerTopY, TABLE.laneDividerX, TABLE.laneDividerBottomY),
    // The plunger lane floor the served ball rests on.
    wall(TABLE.laneDividerX, 690, TABLE.right, 690),
    // Inlane guides: they roll a falling ball onto the flippers. Each ends exactly
    // on its flipper's pivot, so no gap can wedge the ball behind a flipper.
    wall(TABLE.left, 560, 505, 645),
    wall(TABLE.laneDividerX, 575, 725, 645),
    // Slingshot triangles are solid: the hypotenuse alone is not enough, so
    // the vertical and bottom edges are walls too. The coordinates match the
    // vertices render.js draws (x1,y1)-(x2,y2)-(x1,y2+6) exactly, so the ball
    // can no longer slip through the drawn triangle's interior.
    wall(405, 465, 405, 546),
    wall(405, 546, 475, 540),
    wall(825, 465, 825, 546),
    wall(825, 546, 755, 540),
  ];

  const bumpers = [
    { x: 510, y: 430, r: BUMPER.radius, flash: 0 },
    { x: 640, y: 380, r: BUMPER.radius, flash: 0 },
    { x: 770, y: 430, r: BUMPER.radius, flash: 0 },
  ];

  // Four stand-up targets down the left wall: light them all for a bonus.
  const targets = [340, 385, 430, 475].map((y) => ({
    x: 366,
    y,
    half: 17,
    lit: false,
    flash: 0,
  }));

  // Two short posts split the top into three rollover lanes, just under the arch.
  // They sit symmetric about the centre bumper (x=640): each leaves a 43 px
  // gap to the bumper's edge, so a ball (22 px wide) can drop through the
  // middle lane from either side.
  const lanePosts = [
    wall(570, 320, 570, 390),
    wall(710, 320, 710, 390),
  ];
  // A lane is lit when the ball drops through it (crosses y=385 going down).
  // Widths are symmetric about the centre (x=640): the left lane (480-570)
  // mirrors to the right lane (710-800), so all three light about as often.
  const lanes = [
    { x1: 480, x2: 570, lit: false },
    { x1: 570, x2: 710, lit: false },
    { x1: 710, x2: 800, lit: false },
  ];

  // The ramp: an arch the ball can shoot through going up, mid-table.
  const rampGate = { y: 170, x1: 570, x2: 710 };

  // Slingshot triangles above the flippers: a segment that kicks the ball away.
  const slingshots = [
    { x1: 405, y1: 465, x2: 475, y2: 540, nx: 0.73, ny: -0.68, flash: 0 },
    { x1: 825, y1: 465, x2: 755, y2: 540, nx: -0.73, ny: -0.68, flash: 0 },
  ];

  const flippers = {
    // Left flipper: rest points down toward the drain (+0.56), fired points up (-0.5).
    // Right flipper is the mirror: rest is PI - 0.56, fired is PI + 0.5.
    left: { pivot: { ...FLIPPER.leftPivot }, angle: FLIPPER.restAngle, omega: 0, held: false },
    right: { pivot: { ...FLIPPER.rightPivot }, angle: Math.PI - FLIPPER.restAngle, omega: 0, held: false },
  };

  // Pivot posts: a round housing at each flipper's pivot, so a ball can never
  // slip behind a flipper and drain through its back. The post must NOT sit
  // centred on the pivot: a post of radius 13 there stuck above the inlane
  // guide and the flipper surface (the ball rides 11 px above them), so a
  // slow ball rolling down an inlane stopped against it at the pivot and no
  // flipper press could move it. The post is therefore smaller (r=8) and its
  // centre is 12 px below the pivot, so its top sits ~2 px below both
  // surfaces and the ball rolls over it onto the flipper. The gap it leaves
  // between the pivot and its top is 4 px, far too small for an 11 px ball
  // to slip through, so it still guards the back of the flipper. Drawing
  // (render.js) and collision (game.js) both read these same values.
  const pivotPosts = [
    { x: FLIPPER.leftPivot.x, y: FLIPPER.leftPivot.y + 12, r: 8 },
    { x: FLIPPER.rightPivot.x, y: FLIPPER.rightPivot.y + 12, r: 8 },
  ];

  return { walls, bumpers, targets, lanePosts, lanes, rampGate, slingshots, flippers, pivotPosts };
}

/** The tip of a flipper from its pivot, angle and length. */
export function flipperTip(flipper) {
  return {
    x: flipper.pivot.x + FLIPPER.length * Math.cos(flipper.angle),
    y: flipper.pivot.y + FLIPPER.length * Math.sin(flipper.angle),
  };
}
