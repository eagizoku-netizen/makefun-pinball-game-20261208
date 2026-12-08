// Comet Lane — boot and the one loop: input is read every frame, the game
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. The game moves between four screens:
// title, serve, play and game over, plus a pause overlay.
//
// ?seed=N fixes the random seed. ?shot=title|play|score|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, SCREEN_OVER, SCREEN_PLAY, SCREEN_SERVE, SCREEN_TITLE } from './game.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
// The drawing buffer is the logical playfield: CSS scales it to the window.
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    game.startGame();
    // Space (and a click in the plunger lane) both starts the game and holds
    // the plunger: consume that press, or a quick tap would fire a weak
    // launch and waste the first ball's saver.
    input.disarmPlunger();
    screen = SCREEN_SERVE;
    announce('Playing. Three balls. Hold Space to launch.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (game.state.score > best) {
      best = game.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${game.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startGame();
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_SERVE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = game.state.screen === SCREEN_SERVE ? SCREEN_SERVE : SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function playSounds() {
    for (const event of game.takeEvents()) {
      // 'over' is handled by endGame, not by the sound table, so play its
      // sound here; otherwise the game-over jingle never sounds.
      if (event === 'over') {
        endGame();
        audio.play('over');
      } else audio.play(event);
    }
    // A flipper press gets a click of its own, from the held keys.
    const controls = input.controls();
    if ((controls.left && !playSounds.leftWas) || (controls.right && !playSounds.rightWas)) audio.play('flip');
    playSounds.leftWas = controls.left;
    playSounds.rightWas = controls.right;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_SERVE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_SERVE || screen === SCREEN_PLAY)) {
        game.step(STEP, input.controls());
        accumulator -= STEP;
        if (game.state.screen === SCREEN_OVER && screen !== SCREEN_OVER) {
          screen = SCREEN_OVER;
          break;
        }
        if (game.state.screen === SCREEN_PLAY && screen === SCREEN_SERVE) screen = SCREEN_PLAY;
        if (game.state.screen === SCREEN_SERVE && screen === SCREEN_PLAY) screen = SCREEN_SERVE;
      }
      playSounds();
    } else {
      accumulator = 0;
    }
    renderer.draw(game.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the ball drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_SERVE)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Comet Lane pinball. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
