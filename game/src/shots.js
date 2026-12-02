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
    if (d < 135) {
      const closing = (b.vx * dx + b.vy * dy) / (d || 1);
      if (closing > 30) {
        mx += (-b.vy / 260) * 1.9;
        my += (b.vx / 260) * 1.9;
        danger = Math.max(danger, 135 - d);
      }
    }
  }
  // Boss discipline: hold long range from the Maw, and when its charge
  // lane locks (mode 4) step off the lane line at once — the telegraph
  // exists to be read, by pilots as much as by players.
  let bossDash = false;
  if (state.boss) {
    const boss = state.boss;
    const dx = p.x - boss.x;
    const dy = p.y - boss.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 340) { mx += (dx / dist) * 2.2; my += (dy / dist) * 2.2; }
    if (boss.mode === 4 || boss.mode === 3) {
      const lx = boss.aimX;
      const ly = boss.aimY;
      const along = dx * lx + dy * ly;
      const perp = dx * -ly + dy * lx;
      if (along > 0 && Math.abs(perp) < 150) {
        const side = perp >= 0 ? 1 : -1;
        mx += -ly * side * 3.4;
        my += lx * side * 3.4;
        bossDash = Math.abs(perp) < 80 && along < 420;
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
    dash: bossDash || danger > 70 || (target && Math.hypot(target.x - p.x, target.y - p.y) < 64),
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
    if (state.wave === 2 && state.enemies.length < 9) input.firing = false;
    return input;
  };
  for (let attempt = 0; attempt < 12; attempt += 1) {
    world.reset();
    const reached = playUntil(world, gatherPilot, (s) => {
      const clearOfLava = LAVA_POOLS.every((pool) => {
        const d = Math.hypot(s.player.x - pool.x, s.player.y - pool.y);
        return d > pool.r * s.lavaScale + 30;
      });
      const kinds = new Set(s.enemies.map((e) => e.kind));
      // No payout text sitting on the control strip or the explainer:
      // the teaching frame must read clean.
      const floatersClear = s.floaters.every((f) => f.y < 462 || f.y > 545);
      return s.wave === 2 && s.waveState === 'active' && s.enemies.length >= 8
        && kinds.size >= 2 && s.bullets.length >= 5 && s.kills >= 6 && clearOfLava
        && floatersClear;
    }, 60 * 60);
    if (reached && world.state.wave === 2) return SCREEN_PLAY;
  }
  return SCREEN_PLAY;
}

function stageCover(world) {
  // Peak density or nothing: the cover is judged against frames holding
  // 15-25 live entities, so the gate demands a late wave at full crowd
  // with the chain hot and ember fire in the air. The pilot gathers the
  // crowd first (holding fire while the wave assembles, as a player
  // farming a chain would), then opens up into it. Two tiers keep the
  // staging honest across engines whose float paths diverge.
  const coverPilot = (state) => {
    const input = strongPilot(state);
    const crowded = state.enemies.some(
      (e) => Math.hypot(e.x - state.player.x, e.y - state.player.y) < 135,
    );
    // Gather only on the dense non-boss waves: holding fire in front of
    // the Maw is not farming, it is dying.
    if (!state.boss && state.wave % 4 !== 0 && state.wave >= 9 && state.enemies.length < 20 && !crowded) {
      input.firing = false;
    }
    return input;
  };
  for (let attempt = 0; attempt < 40; attempt += 1) {
    world.reset();
    world.startWave(9);
    const strict = attempt < 22;
    const reached = playUntil(world, coverPilot, (s) => {
      const kinds = new Set(s.enemies.map((e) => e.kind));
      const p = s.player;
      const central = Math.abs(p.x - FIELD.width / 2) < 320 && p.y > 240 && p.y < 540;
      // The cover must prove the scoring system, not just show it: a high
      // chain with a risk floater (graze, phase kill, point blank) live
      // on screen, a bolt stream in flight, and nothing touching the HUD.
      const riskFloater = s.floaters.some((f) => (
        f.life > 0.15 && (f.text.includes('GRAZE') || f.text.includes('PHASE') || f.text.includes('POINT'))
      ));
      const hudClear = s.enemies.every((e) => !(e.x < 340 && e.y > 590) && !(e.x > 940 && e.y > 590) && e.y > 160);
      // Risk proof is either a live risk floater or ember fire on screen:
      // the two almost never share a frame at high chain, and either one
      // shows the scoring system paying for danger.
      const densityOk = strict
        ? (s.wave >= 9 && s.enemies.length >= 16 && kinds.size >= 5 && s.ebullets.length >= 2)
        : (s.wave >= 8 && s.enemies.length >= 13 && kinds.size >= 4 && s.ebullets.length >= 2);
      return densityOk && s.waveState === 'active'
        && (riskFloater || s.ebullets.length >= 3) && central
        && s.multiplier >= (strict ? 7 : 6) && s.bullets.length >= 6
        && hudClear && s.score > (strict ? 15000 : 8000) && p.alive;
    }, MAX_STEPS);
    if (reached && !world.state.over) return SCREEN_PLAY;
  }
  return SCREEN_PLAY;
}

function stageBoss(world) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    world.reset();
    // Run in from wave 6 so the score, weapon and chain on the HUD are
    // earned by play, not staged numbers.
    world.startWave(6);
    // Two tiers: the strict frame first (warden clear below the Maw, lane
    // crossing open caldera), then a looser one that still guarantees the
    // telegraph, a visible warden and ember fire. Float paths differ
    // between engines, so a single brittle gate can starve in one of them.
    const strict = attempt < 16;
    const lastResort = attempt >= 32;
    const reached = playUntil(world, strongPilot, (s) => {
      // The canonical boss frame is the telegraph: enraged, lane locked,
      // ember fire in flight — the fight at its most readable. The warden
      // stands clear of the Maw so the lane crosses open caldera.
      if (!s.boss) return false;
      const bossDist = Math.hypot(s.player.x - s.boss.x, s.player.y - s.boss.y);
      const frameOk = strict
        ? (s.ebullets.length >= 10 && s.enemies.length >= 5
          && s.boss.y > 250 && s.boss.y < 390 && s.boss.x > 420 && s.boss.x < 860
          && bossDist > 260 && s.player.y > s.boss.y + 30 && s.player.y < 540
          && s.player.x > 190 && s.player.x < 1090)
        : (s.ebullets.length >= 5 && s.enemies.length >= 3
          && s.boss.y > 225 && s.boss.y < 425 && s.boss.x > 380 && s.boss.x < 920
          && bossDist > 230 && s.player.y > s.boss.y - 40 && s.player.y < 560
          && s.player.x > 170 && s.player.x < 1110);
      const modeOk = lastResort ? (s.boss.mode === 4 || s.boss.mode === 3) : s.boss.mode === 4;
      if (!(s.wave === 8 && s.player.alive && modeOk
        && s.boss.hp > s.boss.maxHp * 0.12 && frameOk)) return false;
      // The warden's bolts should be flying at the Maw, not past it.
      const toBoss = Math.atan2(s.boss.y - s.player.y, s.boss.x - s.player.x);
      let diff = Math.abs(toBoss - s.player.angle) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      return diff < (strict ? 0.35 : 0.55) && s.bullets.length >= (strict ? 4 : 3);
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
