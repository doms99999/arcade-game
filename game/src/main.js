// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over. Hit-stop freezes the world for a beat
// on big kills, screen shake and a red flash answer every hull breach, and
// restarts are instant — R or a click, same frame, no menus in between.
//
// ?seed=N fixes the waves. ?shot=title|early|cover|boss|over (with &seed=N)
// stages that scene instead of running the loop, paints it and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EV_BELL, EV_BIGKILL, EV_BOMB, EV_BOSS, EV_DASH, EV_GRAZE, EV_HIT, EV_KILL,
  EV_OVER, EV_PHASE_KILL, EV_PICKUP, EV_POWER, EV_SHIELD_SAVE, EV_SHOOT,
  EV_TRIAL, EV_WAVE_CLEAR, createWorld,
} from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const fx = { shake: 0, flash: 0, aimX: 640, aimY: 300 };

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

let best = readBest();
let screen = SCREEN_TITLE;
let hitstop = 0;
let clock = 0;

function announce(message) {
  if (status) status.textContent = message;
}

function reactToEvents(events) {
  if (events & EV_SHOOT) audio.shoot();
  if (events & EV_KILL) {
    audio.explosion(Boolean(events & EV_BIGKILL));
    fx.shake = Math.max(fx.shake, events & EV_BIGKILL ? 8 : 2.5);
    if (events & EV_BIGKILL) hitstop = Math.max(hitstop, 0.045);
  }
  if (events & EV_PHASE_KILL) hitstop = Math.max(hitstop, 0.03);
  if (events & EV_GRAZE) audio.graze();
  if (events & EV_PICKUP) audio.pickup();
  if (events & EV_POWER) audio.powerUp();
  if (events & EV_DASH) audio.dash();
  if (events & EV_BOMB) {
    audio.bomb();
    fx.shake = Math.max(fx.shake, 16);
    hitstop = Math.max(hitstop, 0.07);
  }
  if (events & EV_SHIELD_SAVE) audio.powerUp();
  if (events & EV_BELL) {
    audio.powerUp();
    fx.shake = Math.max(fx.shake, 5);
    announce(`Bell rung. Chain bank paid. Score ${world.state.score}.`);
  }
  if (events & EV_TRIAL) {
    audio.waveClear();
    announce(`Trial complete. Score ${world.state.score}.`);
  }
  if (events & EV_HIT) {
    audio.playerHit();
    fx.shake = Math.max(fx.shake, 15);
    fx.flash = 0.4;
    announce(`Hull breached by ${world.state.deathCause}. ${world.state.lives} lives left.`);
  }
  if (events & EV_BOSS) {
    audio.bossAlarm();
    announce('The Ashen Maw rises.');
  }
  if (events & EV_WAVE_CLEAR) {
    audio.waveClear();
    announce(`Wave ${world.state.wave} clear. Score ${world.state.score}.`);
  }
  if (events & EV_OVER) {
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}.`);
  }
}

function startGame() {
  world.reset();
  screen = SCREEN_PLAY;
  fx.shake = 0;
  fx.flash = 0;
  hitstop = 0;
  audio.unlock();
  announce('Wave 1. Ember imps inbound.');
}

if (shot) {
  screen = stageShot(shot, world);
  const state = world.state;
  fx.aimX = state.player.x + Math.cos(state.player.angle) * 150;
  fx.aimY = state.player.y + Math.sin(state.player.angle) * 150;
  // A returning player's best, ahead of the staged score, as a real
  // profile would show mid-run.
  const shotBest = state.score + 12450;
  renderer.draw(state, screen, fx, shotBest, state.timeAlive);
  renderer.draw(state, screen, fx, shotBest, state.timeAlive);
  window.__merapiWarden = { world, screen };
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let frameTime = (now - last) / 1000;
    last = now;
    if (frameTime > MAX_FRAME) frameTime = MAX_FRAME;
    clock += frameTime;
    const pressed = input.poll();
    fx.aimX = pressed.aimX;
    fx.aimY = pressed.aimY;
    if (pressed.mute) audio.toggleMute();

    if (screen === SCREEN_TITLE) {
      if (pressed.confirm || pressed.restart) startGame();
    } else if (screen === SCREEN_PLAY) {
      if (pressed.pause) {
        screen = SCREEN_PAUSED;
      } else {
        if (hitstop > 0) {
          hitstop -= frameTime;
        } else {
          accumulator += frameTime;
          while (accumulator >= STEP) {
            accumulator -= STEP;
            const events = world.step(pressed);
            reactToEvents(events);
            if (world.state.over) {
              screen = SCREEN_OVER;
              break;
            }
          }
        }
        if (pressed.restart) startGame();
      }
    } else if (screen === SCREEN_PAUSED) {
      if (pressed.pause || pressed.confirm) screen = SCREEN_PLAY;
      if (pressed.restart) startGame();
    } else if (screen === SCREEN_OVER) {
      world.step(pressed);
      if (pressed.restart || pressed.confirm) startGame();
    }

    fx.shake *= Math.pow(0.0015, frameTime);
    if (fx.shake < 0.2) fx.shake = 0;
    fx.flash = Math.max(0, fx.flash - frameTime * 1.4);
    audio.updateMusic(frameTime, screen === SCREEN_PLAY);
    renderer.draw(world.state, screen, fx, best, clock);
  }
  requestAnimationFrame(frame);
  window.__merapiWarden = { world, get screen() { return screen; } };
}
