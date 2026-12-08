// Comet Lane — every tuning number, colour and table measurement in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The table itself lives in
// the middle (x 340..940); the side panels carry the score and the lights.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Table outline: the playfield walls, the plunger lane and the flipper deck. */
export const TABLE = {
  left: 350,
  right: 930,
  /** The spring line: where the side walls meet the top arch. */
  top: 300,
  bottom: 700,
  /** The divider between the playfield and the plunger lane (right side). */
  laneDividerX: 880,
  laneDividerTopY: 205,
  /** Down to the lane floor: a shorter divider left a gap under the right
      inlane guide through which a ball with leftward speed could slip out
      of the lane and drain. */
  laneDividerBottomY: 690,
  /** Top arch: centre and radius of the semicircle closing the table (top at y=10). */
  archCenterX: 640,
  archCenterY: 300,
  archRadius: 290,
  /** Where a served ball rests before the plunger fires it. */
  plungerX: 905,
  plungerRestY: 645,
};

export const BALL = {
  radius: 11,
  gravity: 1150,
  /** Speed kept after a wall bounce (1 keeps it all). */
  wallBounce: 0.42,
  /** Rolling drag, per second. */
  drag: 0.12,
  /** Fastest the ball is ever allowed to move. */
  maxSpeed: 1500,
};

export const FLIPPER = {
  length: 96,
  /** Rest angle (tip down toward the drain) and fired angle (tip up), in radians from horizontal. */
  restAngle: 0.56,
  /** Fired angle magnitude: the left flipper fires to -fireAngle, the right to PI + fireAngle. */
  fireAngle: 0.5,
  /** How fast a flipper sweeps up, radians per second. */
  swingSpeed: 22,
  /** How fast it falls back, radians per second. */
  returnSpeed: 9,
  leftPivot: { x: 505, y: 645 },
  rightPivot: { x: 725, y: 645 },
};

export const PLUNGER = {
  /** Charge builds from 0 to 1 in this many seconds of holding. */
  chargeSeconds: 1.1,
  minLaunchSpeed: 620,
  maxLaunchSpeed: 1480,
};

export const BUMPER = {
  radius: 27,
  /** Extra speed a bumper kick gives the ball. */
  kick: 420,
  points: 100,
  /** Seconds a bumper stays lit after a hit. */
  flashSeconds: 0.45,
};

export const TARGET = {
  points: 150,
  /** Lighting all four targets at once pays this bonus and relights the row. */
  rowBonus: 1000,
};

export const LANE = {
  points: 50,
  /** Lighting all three top lanes raises the multiplier by one (to a cap). */
  maxMultiplier: 5,
};

export const RAMP = {
  points: 250,
};

export const SLINGSHOT = {
  points: 10,
  kick: 260,
};

export const GAME = {
  ballsPerGame: 3,
  /** A drain with the ball saver lit costs no ball; the saver lasts this long after launch. */
  ballSaverSeconds: 5,
};

export const PALETTE = {
  backdrop: '#0b0e1a',
  panel: '#141830',
  panelEdge: '#2a2f52',
  table: '#171b33',
  tableEdge: '#3d4480',
  wall: '#8f96ff',
  lane: '#232850',
  text: '#eef1ff',
  muted: '#9aa1c7',
  gold: '#ffd94d',
  comet: '#7df9ff',
  pink: '#ff5fa2',
  green: '#5dff8f',
  orange: '#ff9a3d',
  ball: '#f4f6ff',
  flipper: '#ffd94d',
  danger: '#ff5f5f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'comet-lane.best';
