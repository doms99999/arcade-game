// The screenshot scenes behind ?shot=early|cover|boss|over. Each one plays
// the real rules forward from a fresh world, steered by an autopilot that
// aims with bullet lead, kites at fighting range, dodges ember fire and
// dashes out of trouble — so every frame is what a real game looks like and
// the same seed always gives the same frame. The game-over scene banks a
// score with the strong pilot, then hands over to a careless one, as a
// tired player's last wave goes.
import { FIELD, LAVA_POOLS, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const MAX_STEPS = 60 * 240;

function nearestEnemy(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const enemy of state.enemies) {
    const dx = enemy.x - p.x;
    const dy = enemy.y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = enemy; }
  }
  return best;
}

function aimPoint(state, target) {
  const p = state.player;
  if (!target) return { x: p.x, y: p.y - 120 };
  const dist = Math.hypot(target.x - p.x, target.y - p.y);
  const lead = dist / 720;
  return { x: target.x + target.vx * lead, y: target.y + target.vy * lead };
}

/** The strong pilot: kites, dodges, dashes and hunts pickups between kills. */
function strongPilot(state) {
  const p = state.player;
  const target = nearestEnemy(state);
  const aim = aimPoint(state, target);
  let mx = 0;
  let my = 0;
  if (target) {
    const dx = p.x - target.x;
    const dy = p.y - target.y;
    const dist = Math.hypot(dx, dy) || 1;
    const want = 215;
    const radial = dist < want ? 1 : -0.45;
    const orbit = Math.sin(state.timeAlive * 0.7) > 0 ? 1 : -1;
    mx += (dx / dist) * radial + (-dy / dist) * 0.75 * orbit;
    my += (dy / dist) * radial + (dx / dist) * 0.75 * orbit;
  }
  // Dodge ember fire: sidestep any bullet closing inside the graze ring.
  let danger = 0;
  for (const b of state.ebullets) {
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const d = Math.hypot(dx, dy);
    if (d < 95) {
      const closing = (b.vx * dx + b.vy * dy) / (d || 1);
      if (closing > 40) {
        mx += (-b.vy / 260) * 1.6;
        my += (b.vx / 260) * 1.6;
        danger = Math.max(danger, 95 - d);
      }
    }
  }
  // Keep well off the lava: pools are hard terrain, not a suggestion.
  for (const pool of LAVA_POOLS) {
    const dx = p.x - pool.x;
    const dy = p.y - pool.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < pool.r * state.lavaScale + 78) {
      mx += (dx / d) * 3.2;
      my += (dy / d) * 3.2;
    }
  }
  // Hold the middle ground: a spring toward the caldera's heart keeps the
  // fight framed instead of pinned to a wall.
  mx += (FIELD.width / 2 - p.x) / 900;
  my += (400 - p.y) / 900;
  if (p.x < 170) mx += 1.6;
  if (p.x > FIELD.width - 170) mx -= 1.6;
  if (p.y < 210) my += 1.6;
  if (p.y > FIELD.height - 160) my -= 1.6;
  // Drift to the nearest pickup when nothing is pressing.
  if (!target || Math.hypot(target.x - p.x, target.y - p.y) > 260) {
    let bestPickup = null;
    let bestD = Infinity;
    for (const item of state.pickups) {
      const d = Math.hypot(item.x - p.x, item.y - p.y);
      if (d < bestD) { bestD = d; bestPickup = item; }
    }
    if (bestPickup && bestD > 24) {
      mx += (bestPickup.x - p.x) / bestD;
      my += (bestPickup.y - p.y) / bestD;
    }
  }
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const surrounded = state.enemies.filter(
    (e) => Math.hypot(e.x - p.x, e.y - p.y) < 120,
  ).length;
  return {
    mx, my, aimX: aim.x, aimY: aim.y,
    firing: Boolean(target),
    dash: danger > 55 || (target && Math.hypot(target.x - p.x, target.y - p.y) < 64),
    bomb: surrounded >= 5 && state.lives <= 1,
    confirm: false, pause: false, restart: false, mute: false,
  };
}

/** The careless pilot: stands its ground, fires in bursts, never dodges fire. */
function weakPilot(state) {
  const p = state.player;
  const target = nearestEnemy(state);
  const aim = aimPoint(state, target);
  let mx = Math.sin(state.timeAlive * 0.9) * 0.35;
  let my = Math.cos(state.timeAlive * 0.7) * 0.3;
  // Even a tired warden steps out of the lava: the spirits earn this kill.
  for (const pool of LAVA_POOLS) {
    const dx = p.x - pool.x;
    const dy = p.y - pool.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < pool.r * state.lavaScale + 30) {
      mx += (dx / d) * 1.6;
      my += (dy / d) * 1.6;
    }
  }
  return {
    mx, my,
    aimX: aim.x, aimY: aim.y,
    firing: Boolean(target) && Math.sin(state.timeAlive * 2.2) > -0.2,
    dash: false, bomb: false,
    confirm: false, pause: false, restart: false, mute: false,
  };
}

function playUntil(world, pilot, done, maxSteps) {
  for (let i = 0; i < maxSteps; i += 1) {
    if (done(world.state)) return true;
    world.step(pilot(world.state));
    if (world.state.over) return done(world.state);
  }
  return done(world.state);
}

function stageEarly(world) {
  // Wave 2, mid-lesson: imps and the first moths on screen together, bolts
  // in flight, the control strip still up — dense enough to read at
  // thumbnail size, simple enough to teach the rule at a glance. The pilot
  // holds fire while the wave gathers, then opens up into the crowd.
  const gatherPilot = (state) => {
    const input = strongPilot(state);
    if (state.wave === 2 && state.enemies.length < 6) input.firing = false;
    return input;
  };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    world.reset();
    const reached = playUntil(world, gatherPilot, (s) => {
      const clearOfLava = LAVA_POOLS.every((pool) => {
        const d = Math.hypot(s.player.x - pool.x, s.player.y - pool.y);
        return d > pool.r * s.lavaScale + 30;
      });
      const kinds = new Set(s.enemies.map((e) => e.kind));
      return s.wave === 2 && s.waveState === 'active' && s.enemies.length >= 5
        && kinds.size >= 2 && s.bullets.length >= 4 && s.kills >= 6 && clearOfLava;
    }, 60 * 60);
    if (reached && world.state.wave === 2) return SCREEN_PLAY;
  }
  return SCREEN_PLAY;
}

function stageCover(world) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    world.reset();
    const reached = playUntil(world, strongPilot, (s) => {
      const kinds = new Set(s.enemies.map((e) => e.kind));
      const p = s.player;
      const central = Math.abs(p.x - FIELD.width / 2) < 300 && p.y > 250 && p.y < 560;
      // The cover must prove the scoring system, not just show it: a high
      // chain with a risk floater (graze, phase kill, point blank) live
      // on screen, a bolt stream in flight, and nothing touching the HUD.
      const riskFloater = s.floaters.some((f) => (
        f.life > 0.35 && (f.text.includes('GRAZE') || f.text.includes('PHASE') || f.text.includes('POINT'))
      ));
      const hudClear = s.enemies.every((e) => !(e.x < 300 && e.y > 620) && e.y > 150);
      return s.wave >= 7 && s.waveState === 'active' && s.enemies.length >= 9
        && kinds.size >= 4 && s.ebullets.length >= 2 && central
        && s.multiplier >= 7 && riskFloater && s.bullets.length >= 5
        && hudClear && s.score > 6000 && p.alive;
    }, MAX_STEPS);
    if (reached && !world.state.over) return SCREEN_PLAY;
  }
  return SCREEN_PLAY;
}

function stageBoss(world) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    world.reset();
    // Run in from wave 6 so the score, weapon and chain on the HUD are
    // earned by play, not staged numbers.
    world.startWave(6);
    const reached = playUntil(world, strongPilot, (s) => {
      if (!(s.wave === 8 && s.boss && s.player.alive && s.boss.hp < s.boss.maxHp * 0.8
        && s.boss.hp > s.boss.maxHp * 0.45 && s.ebullets.length >= 8
        && s.enemies.length >= 3 && s.boss.y > 245)) return false;
      // The warden's bolts should be flying at the Maw, not past it.
      const toBoss = Math.atan2(s.boss.y - s.player.y, s.boss.x - s.player.x);
      let diff = Math.abs(toBoss - s.player.angle) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      return diff < 0.35 && s.bullets.length >= 4;
    }, MAX_STEPS);
    if (reached && !world.state.over) {
      world.state.lives = Math.min(world.state.lives, 2);
      return SCREEN_PLAY;
    }
  }
  return SCREEN_PLAY;
}

function stageOver(world) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    world.reset();
    playUntil(world, strongPilot, (s) => s.score > 11000 || s.wave >= 4, MAX_STEPS);
    if (world.state.over) continue;
    playUntil(world, weakPilot, (s) => s.over, MAX_STEPS);
    if (world.state.over && world.state.score >= 8000) return SCREEN_OVER;
  }
  return SCREEN_OVER;
}

/** Stage one screenshot scene; returns the screen the renderer should draw. */
export function stageShot(name, world) {
  if (name === 'title') return SCREEN_TITLE;
  if (name === 'early') return stageEarly(world);
  if (name === 'cover') return stageCover(world);
  if (name === 'boss') return stageBoss(world);
  if (name === 'over') return stageOver(world);
  return SCREEN_TITLE;
}

export { STEP };
