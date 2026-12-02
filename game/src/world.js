// The caldera's rules and state, with no drawing and no browser in it: the
// warden, the six ash-spirit kinds and the Ashen Maw, bullets, pickups,
// lava, wave modifiers and the graze-chain scoring that pays for risk.
// step() advances one fixed 1/60 s step and returns what happened as event
// bit flags, so the caller can play sounds and shake the screen without the
// world knowing about either.
import {
  BELL, ENEMIES, FIELD, KIND_BOSS, KIND_BULWARK, KIND_DASHER, KIND_IMP,
  KIND_MOTH, KIND_SHARD, KIND_SNIPER, KIND_SPLITTER, LAVA_POOLS, LIVES,
  MAX_BOMBS, MOD_ASH_STORM, MOD_EMBER_RAIN, MOD_LAVA_SURGE, MULT_MAX,
  PICKUPS, PICK_BOMB, PICK_CORE, PICK_LIFE, PICK_PRISM, PICK_SHIELD,
  PLAYER, START_BOMBS, STEP, WEAPON_MAX, trialBonus, waveModifier,
  waveRecipe, waveTrial,
} from './config.js';
import { chance, range } from './random.js';

export const EV_SHOOT = 1;
export const EV_KILL = 2;
export const EV_BIGKILL = 4;
export const EV_HIT = 8;
export const EV_GRAZE = 16;
export const EV_PICKUP = 32;
export const EV_POWER = 64;
export const EV_WAVE_CLEAR = 128;
export const EV_BOSS = 256;
export const EV_OVER = 512;
export const EV_BOMB = 1024;
export const EV_DASH = 2048;
export const EV_PHASE_KILL = 4096;
export const EV_SHIELD_SAVE = 8192;
export const EV_BELL = 16384;
export const EV_TRIAL = 32768;

const ARENA = {
  left: FIELD.margin,
  right: FIELD.width - FIELD.margin,
  top: FIELD.hud + 14,
  bottom: FIELD.height - FIELD.margin,
};

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: 470, vx: 0, vy: 0, angle: -Math.PI / 2,
    fireCd: 0, dashCd: 0, dashT: 0, dashDx: 0, dashDy: -1,
    invuln: 0, weapon: 1, shield: false, bombs: START_BOMBS,
    alive: true, burnCd: 0, muzzle: 0,
  };
  const state = {
    player,
    enemies: [], bullets: [], ebullets: [], pickups: [],
    particles: [], floaters: [], warnings: [], embers: [],
    score: 0, lives: LIVES, wave: 0, streak: 0, multiplier: 1,
    streakIdle: 0, bestMult: 1, kills: 0, shots: 0, hits: 0,
    grazes: 0, phaseKills: 0, timeAlive: 0, nextLifeAt: 15000,
    waveState: 'banner', waveTimer: 0, waveTime: 0, hitThisWave: false,
    modifier: 0, windX: 0, lavaScale: 1, boss: null,
    deathCause: '', lastKillKind: -1, over: false, spawnQueue: [],
    bannerWave: 1, emberTimer: 0, shakeHint: 0,
    // The chain bank: multiplier bonus waiting at risk for the bell.
    chainBank: 0, bankBest: 0, lastBanked: 0,
    bell: { cd: 0, ringT: 0, rings: 0 },
    shockwave: { t: 0, r: 0, hitIds: [] },
    trial: { kind: 'graze', target: 10, label: 'GRAZE 10', count: 0, done: false },
  };
  let nextId = 1;

  function reset() {
    player.x = FIELD.width / 2;
    player.y = 470;
    player.vx = player.vy = 0;
    player.angle = -Math.PI / 2;
    player.fireCd = player.dashCd = player.dashT = player.invuln = 0;
    player.weapon = 1;
    player.shield = false;
    player.bombs = START_BOMBS;
    player.alive = true;
    player.burnCd = 0;
    state.enemies.length = 0;
    state.bullets.length = 0;
    state.ebullets.length = 0;
    state.pickups.length = 0;
    state.particles.length = 0;
    state.floaters.length = 0;
    state.warnings.length = 0;
    state.embers.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.streak = 0;
    state.multiplier = 1;
    state.bestMult = 1;
    state.kills = 0;
    state.shots = 0;
    state.hits = 0;
    state.grazes = 0;
    state.phaseKills = 0;
    state.timeAlive = 0;
    state.nextLifeAt = 15000;
    state.over = false;
    state.deathCause = '';
    state.chainBank = 0;
    state.bankBest = 0;
    state.lastBanked = 0;
    state.bell.cd = 0;
    state.bell.ringT = 0;
    state.bell.rings = 0;
    state.shockwave.t = 0;
    state.shockwave.r = 0;
    state.shockwave.hitIds.length = 0;
    startWave(1);
  }

  function startWave(wave) {
    state.wave = wave;
    state.bannerWave = wave;
    state.modifier = waveModifier(wave);
    state.waveState = 'banner';
    state.waveTimer = 2.0;
    state.waveTime = 0;
    state.hitThisWave = false;
    state.boss = null;
    state.emberTimer = 1.4;
    const trial = waveTrial(wave);
    state.trial = { ...trial, count: 0, done: false };
    const recipe = waveRecipe(wave);
    state.spawnQueue = [];
    for (const group of recipe.groups) {
      for (let i = 0; i < group.count; i += 1) {
        state.spawnQueue.push({ at: group.delay + i * group.gap, kind: group.kind });
      }
    }
    state.spawnQueue.sort((a, b) => a.at - b.at);
    if (recipe.boss) state.spawnQueue.unshift({ at: 0.6, kind: KIND_BOSS });
  }

  function burst(x, y, color, count, speed, size, life) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const s = speed * (0.3 + random() * 0.9);
      state.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: life * (0.5 + random() * 0.8), maxLife: life,
        size: size * (0.5 + random()), color,
      });
    }
    if (state.particles.length > 700) state.particles.splice(0, state.particles.length - 700);
  }

  function floater(x, y, text, color, size) {
    state.floaters.push({ x, y, text, color, size, life: 0.95, maxLife: 0.95 });
    if (state.floaters.length > 40) state.floaters.shift();
  }

  function addScore(base, x, y, label) {
    const gained = Math.round(base * state.multiplier);
    // The split payout: the base lands in the score at once, the
    // multiplier bonus piles into the chain bank at risk. The floater
    // still names the full multiplied value, so the chain reads as money
    // on screen — money the bell has not banked yet.
    state.score += base;
    state.chainBank += gained - base;
    if (state.chainBank > state.bankBest) state.bankBest = state.chainBank;
    const shown = gained.toLocaleString('en-US');
    if (label) floater(x, y - 24, `${label} +${shown}`, '#ffd23a', 30);
    else if (gained >= 100) {
      floater(x, y - 18, state.multiplier > 1 ? `+${shown} ×${state.multiplier}` : `+${shown}`, '#ffe9b0', 24);
    }
    if (state.score >= state.nextLifeAt) {
      state.nextLifeAt += 15000;
      if (state.lives < 5) {
        state.lives += 1;
        floater(player.x, player.y - 34, 'SECOND BREATH +1', '#7dff6a', 24);
      }
    }
    return gained;
  }

  /** Pay the chain bank into the score (bell ring or wave clear). */
  function bankChain(x, y, label) {
    const amount = state.chainBank;
    if (amount <= 0) return 0;
    state.score += amount;
    state.lastBanked = amount;
    state.chainBank = 0;
    floater(x, y, `${label} +${amount.toLocaleString('en-US')}`, '#ffd23a', 34);
    return amount;
  }

  /** Count one trial deed; completing the trial pays its bonus at once. */
  function trialProgress(kind, events) {
    const trial = state.trial;
    if (trial.done || trial.kind !== kind) return;
    trial.count += 1;
    if (trial.count >= trial.target) {
      trial.done = true;
      const bonus = trialBonus(state.wave);
      state.score += bonus;
      floater(FIELD.width / 2, 250, `TRIAL COMPLETE +${bonus.toLocaleString('en-US')}`, '#3affc8', 30);
      burst(player.x, player.y, '#3affc8', 18, 220, 4, 0.5);
      events.value |= EV_TRIAL;
    }
  }

  function chainKill() {
    state.streak += 1;
    state.streakIdle = 0;
    state.multiplier = Math.min(MULT_MAX, 1 + Math.floor(state.streak / 8));
    if (state.multiplier > state.bestMult) state.bestMult = state.multiplier;
  }

  function spawnPoint() {
    for (let tries = 0; tries < 12; tries += 1) {
      const edge = Math.floor(random() * 4);
      let x = 0;
      let y = 0;
      if (edge === 0) { x = range(random, ARENA.left + 30, ARENA.right - 30); y = ARENA.top + 24; }
      else if (edge === 1) { x = range(random, ARENA.left + 30, ARENA.right - 30); y = ARENA.bottom - 24; }
      else if (edge === 2) { x = ARENA.left + 24; y = range(random, ARENA.top + 30, ARENA.bottom - 30); }
      else { x = ARENA.right - 24; y = range(random, ARENA.top + 30, ARENA.bottom - 30); }
      if (dist2(x, y, player.x, player.y) > 240 * 240) return { x, y };
    }
    return { x: ARENA.left + 40, y: ARENA.top + 40 };
  }

  function spawnEnemy(kind, x, y) {
    const def = ENEMIES[kind];
    const hpScale = 1 + Math.max(0, state.wave - 8) * 0.08;
    const enemy = {
      id: nextId, kind, x, y, vx: 0, vy: 0,
      hp: Math.round(def.hp * (kind === KIND_BOSS ? 1 + (state.wave / 4 - 1) * 0.55 : hpScale)),
      radius: def.radius, angle: 0, t: 0, phase: random() * Math.PI * 2,
      fireCd: range(random, 1.2, 2.4), mode: 0, modeT: 0,
      aimX: 0, aimY: 0, flash: 0, grazed: false, burnTick: 0, dead: false,
    };
    enemy.maxHp = enemy.hp;
    nextId += 1;
    state.enemies.push(enemy);
    if (kind === KIND_BOSS) state.boss = enemy;
    burst(x, y, def.color, 10, 130, 4, 0.4);
    return enemy;
  }

  function dropPickup(x, y, kind) {
    const def = PICKUPS[kind];
    const a = random() * Math.PI * 2;
    state.pickups.push({
      kind, x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60,
      life: def.life, t: 0,
    });
  }

  function rollDrops(enemy) {
    const k = enemy.kind;
    if (k === KIND_BULWARK) { dropPickup(enemy.x, enemy.y, PICK_CORE); return; }
    if (k === KIND_BOSS) {
      dropPickup(enemy.x - 30, enemy.y, PICK_CORE);
      dropPickup(enemy.x + 30, enemy.y, PICK_SHIELD);
      dropPickup(enemy.x, enemy.y + 30, PICK_BOMB);
      return;
    }
    if (chance(random, 0.16)) dropPickup(enemy.x, enemy.y, PICK_PRISM);
    else if (chance(random, 0.045)) dropPickup(enemy.x, enemy.y, PICK_CORE);
    else if (chance(random, 0.03)) dropPickup(enemy.x, enemy.y, PICK_SHIELD);
    else if (chance(random, 0.025)) dropPickup(enemy.x, enemy.y, PICK_BOMB);
    else if (chance(random, 0.006)) dropPickup(enemy.x, enemy.y, PICK_LIFE);
  }

  function killEnemy(enemy, byDash, events) {
    if (enemy.dead) return;
    enemy.dead = true;
    enemy.hp = 0;
    const def = ENEMIES[enemy.kind];
    state.kills += 1;
    state.lastKillKind = enemy.kind;
    chainKill();
    const near = dist2(enemy.x, enemy.y, player.x, player.y) < 115 * 115;
    let base = def.score;
    let label = '';
    if (byDash) {
      base *= 3;
      label = 'PHASE KILL';
      state.phaseKills += 1;
      events.value |= EV_PHASE_KILL;
      trialProgress('phase', events);
    } else if (near && enemy.kind !== KIND_SHARD) {
      base *= 2;
      label = 'POINT BLANK ×2';
      trialProgress('pointblank', events);
    }
    addScore(base, enemy.x, enemy.y, label);
    burst(enemy.x, enemy.y, def.color, enemy.kind === KIND_BOSS ? 90 : 16, 240, 5, 0.55);
    burst(enemy.x, enemy.y, '#fff3e0', 6, 150, 3, 0.35);
    if (enemy.kind === KIND_SPLITTER) {
      for (let i = 0; i < 3; i += 1) {
        const shard = spawnEnemy(KIND_SHARD, enemy.x, enemy.y);
        const a = (i / 3) * Math.PI * 2 + random() * 0.6;
        shard.vx = Math.cos(a) * 230;
        shard.vy = Math.sin(a) * 230;
      }
    }
    rollDrops(enemy);
    if (enemy.kind === KIND_BOSS) state.boss = null;
    events.value |= EV_KILL;
    if (enemy.kind === KIND_BULWARK || enemy.kind === KIND_BOSS || enemy.kind === KIND_SPLITTER) {
      events.value |= EV_BIGKILL;
    }
  }

  function hurtPlayer(cause, events) {
    if (!player.alive || player.invuln > 0 || player.dashT > 0) return;
    state.hitThisWave = true;
    if (player.shield) {
      player.shield = false;
      player.invuln = 1.6;
      floater(player.x, player.y - 30, 'WARD HELD', '#4dc3ff', 24);
      burst(player.x, player.y, '#4dc3ff', 22, 260, 4, 0.5);
      events.value |= EV_SHIELD_SAVE;
      return;
    }
    state.lives -= 1;
    state.streak = 0;
    state.multiplier = 1;
    // The risk made real: a hull breach burns the unbanked chain bonus.
    // (A shield save above keeps the bank — the ward held, the chain lives.)
    if (state.chainBank > 0) {
      floater(player.x, player.y - 58, `CHAIN BANK LOST −${state.chainBank.toLocaleString('en-US')}`, '#ff3b30', 26);
      state.chainBank = 0;
    }
    player.weapon = Math.max(1, player.weapon - 1);
    state.deathCause = cause;
    burst(player.x, player.y, '#ffe9b0', 34, 320, 5, 0.7);
    burst(player.x, player.y, '#ff7a2f', 20, 220, 6, 0.6);
    events.value |= EV_HIT;
    if (state.lives <= 0) {
      player.alive = false;
      state.over = true;
      events.value |= EV_OVER;
    } else {
      player.invuln = PLAYER.invulnerable;
      floater(player.x, player.y - 36, `HULL BREACHED — ${cause}`, '#ff3b30', 23);
    }
  }

  function fireWeapons(events) {
    const a = player.angle;
    const speed = PLAYER.bulletSpeed;
    const spawn = (angle, offset, pierce) => {
      const px = player.x + Math.cos(a) * 18 - Math.sin(a) * offset;
      const py = player.y + Math.sin(a) * 18 + Math.cos(a) * offset;
      state.bullets.push({
        x: px, y: py, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 1.1, pierce, hitIds: [],
      });
      state.shots += 1;
    };
    if (player.weapon === 1) spawn(a, 0, false);
    else if (player.weapon === 2) { spawn(a, -8, false); spawn(a, 8, false); }
    else if (player.weapon === 3) { spawn(a, 0, false); spawn(a - 0.11, -6, false); spawn(a + 0.11, 6, false); }
    else { spawn(a, 0, true); spawn(a - 0.07, -9, false); spawn(a + 0.07, 9, false); }
    player.muzzle = 0.05;
    events.value |= EV_SHOOT;
  }

  function stepPlayer(input, events) {
    const p = player;
    p.fireCd -= STEP;
    p.dashCd -= STEP;
    p.invuln -= STEP;
    p.muzzle -= STEP;
    p.burnCd -= STEP;
    const dx = input.aimX - p.x;
    const dy = input.aimY - p.y;
    if (dx * dx + dy * dy > 4) p.angle = Math.atan2(dy, dx);

    if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
      let mx = input.mx;
      let my = input.my;
      if (mx === 0 && my === 0) { mx = Math.cos(p.angle); my = Math.sin(p.angle); }
      const len = Math.hypot(mx, my) || 1;
      p.dashDx = mx / len;
      p.dashDy = my / len;
      p.dashT = PLAYER.dashTime;
      p.dashCd = PLAYER.dashCooldown;
      events.value |= EV_DASH;
    }
    if (input.bomb && p.bombs > 0) {
      p.bombs -= 1;
      events.value |= EV_BOMB;
      state.ebullets.length = 0;
      burst(p.x, p.y, '#fff3e0', 60, 520, 6, 0.7);
      for (const enemy of state.enemies) {
        if (enemy.kind === KIND_BOSS) enemy.hp -= 30;
        else enemy.hp = 0;
      }
      floater(p.x, p.y - 44, 'BLAST CHARM', '#ff5c8a', 26);
    }

    if (p.dashT > 0) {
      p.dashT -= STEP;
      p.vx = p.dashDx * PLAYER.dashSpeed;
      p.vy = p.dashDy * PLAYER.dashSpeed;
      state.particles.push({
        x: p.x, y: p.y, vx: -p.dashDx * 40, vy: -p.dashDy * 40,
        life: 0.3, maxLife: 0.3, size: 9, color: '#ffd23a',
      });
    } else {
      const len = Math.hypot(input.mx, input.my);
      const tx = len > 0 ? (input.mx / len) * PLAYER.speed : 0;
      const ty = len > 0 ? (input.my / len) * PLAYER.speed : 0;
      const accel = PLAYER.accel * STEP;
      p.vx += clamp(tx - p.vx, -accel, accel);
      p.vy += clamp(ty - p.vy, -accel, accel);
    }
    p.x = clamp(p.x + (p.vx + state.windX * 0.45) * STEP, ARENA.left + 12, ARENA.right - 12);
    p.y = clamp(p.y + p.vy * STEP, ARENA.top + 12, ARENA.bottom - 12);

    if (input.firing && p.fireCd <= 0 && p.dashT <= 0) {
      fireWeapons(events);
      p.fireCd = PLAYER.fireInterval;
    }

    // Lava burns the warden too: standing in a pool is a slow, clear death.
    for (const pool of LAVA_POOLS) {
      const r = pool.r * state.lavaScale;
      if (dist2(p.x, p.y, pool.x, pool.y) < r * r && p.burnCd <= 0) {
        p.burnCd = 0.85;
        hurtPlayer('THE LAVA', events);
        break;
      }
    }
  }

  function stepEnemy(enemy, events) {
    const p = player;
    enemy.t += STEP;
    enemy.flash -= STEP;
    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    enemy.angle = Math.atan2(dy, dx);
    const def = ENEMIES[enemy.kind];
    let vx = 0;
    let vy = 0;

    if (enemy.kind === KIND_IMP) {
      const wobble = Math.sin(enemy.t * 5 + enemy.phase) * 0.35;
      vx = (ux - uy * wobble) * def.speed;
      vy = (uy + ux * wobble) * def.speed;
    } else if (enemy.kind === KIND_MOTH) {
      const weave = Math.sin(enemy.t * 3.4 + enemy.phase) * 150;
      vx = ux * def.speed - uy * weave;
      vy = uy * def.speed + ux * weave;
    } else if (enemy.kind === KIND_SPLITTER) {
      vx = ux * def.speed;
      vy = uy * def.speed;
    } else if (enemy.kind === KIND_SHARD) {
      enemy.vx += ux * 520 * STEP;
      enemy.vy += uy * 520 * STEP;
      const sp = Math.hypot(enemy.vx, enemy.vy);
      if (sp > def.speed) { enemy.vx = (enemy.vx / sp) * def.speed; enemy.vy = (enemy.vy / sp) * def.speed; }
      vx = enemy.vx;
      vy = enemy.vy;
    } else if (enemy.kind === KIND_SNIPER) {
      const want = 360;
      const radial = dist > want + 30 ? 1 : dist < want - 30 ? -0.8 : 0;
      vx = ux * def.speed * radial - uy * 26;
      vy = uy * def.speed * radial + ux * 26;
      enemy.fireCd -= STEP;
      if (enemy.mode === 0 && enemy.fireCd <= 0 && dist < 640) {
        enemy.mode = 1;
        enemy.modeT = 0.55;
        enemy.aimX = p.x;
        enemy.aimY = p.y;
      } else if (enemy.mode === 1) {
        enemy.modeT -= STEP;
        enemy.aimX = p.x;
        enemy.aimY = p.y;
        if (enemy.modeT <= 0) {
          enemy.mode = 0;
          enemy.fireCd = range(random, 2.0, 2.7);
          const a = Math.atan2(enemy.aimY - enemy.y, enemy.aimX - enemy.x);
          state.ebullets.push({
            x: enemy.x, y: enemy.y, vx: Math.cos(a) * 268, vy: Math.sin(a) * 268,
            life: 4, grazed: false, radius: 7,
          });
        }
      }
    } else if (enemy.kind === KIND_DASHER) {
      enemy.modeT -= STEP;
      if (enemy.mode === 0) {
        vx = ux * def.speed;
        vy = uy * def.speed;
        if (dist < 300 && enemy.modeT <= 0) {
          enemy.mode = 1;
          enemy.modeT = 0.55;
          enemy.aimX = ux;
          enemy.aimY = uy;
          enemy.grazed = false;
        }
      } else if (enemy.mode === 1) {
        vx = ux * 22;
        vy = uy * 22;
        enemy.aimX = ux;
        enemy.aimY = uy;
        if (enemy.modeT <= 0) {
          enemy.mode = 2;
          enemy.modeT = 0.4;
          enemy.vx = enemy.aimX * 640;
          enemy.vy = enemy.aimY * 640;
        }
      } else if (enemy.mode === 2) {
        vx = enemy.vx;
        vy = enemy.vy;
        if (!enemy.grazed && dist < PLAYER.grazeRadius + enemy.radius && dist > PLAYER.hitRadius + enemy.radius) {
          enemy.grazed = true;
          registerGraze(enemy.x, enemy.y, events);
        }
        if (enemy.modeT <= 0) { enemy.mode = 3; enemy.modeT = 0.85; }
      } else {
        vx = ux * 30;
        vy = uy * 30;
        if (enemy.modeT <= 0) enemy.mode = 0;
      }
    } else if (enemy.kind === KIND_BULWARK) {
      vx = ux * def.speed;
      vy = uy * def.speed;
    } else if (enemy.kind === KIND_BOSS) {
      stepBoss(enemy, events);
      vx = enemy.vx;
      vy = enemy.vy;
    }

    // Keep sprites inside the arena walls: a spirit half over the border
    // reads as a clipping bug, so the clamp respects the sprite's bulk.
    const inset = Math.min(30, enemy.radius * 0.72);
    enemy.x = clamp(enemy.x + (vx + state.windX * 0.3) * STEP, ARENA.left + inset, ARENA.right - inset);
    enemy.y = clamp(enemy.y + vy * STEP, ARENA.top + inset, ARENA.bottom - inset);
    if (enemy.kind !== KIND_SHARD && enemy.kind !== KIND_BOSS) { enemy.vx = vx; enemy.vy = vy; }

    // Lava sears spirits as well: baiting a bulwark into a pool is a real tactic.
    enemy.burnTick -= STEP;
    for (const pool of LAVA_POOLS) {
      const r = pool.r * state.lavaScale;
      if (dist2(enemy.x, enemy.y, pool.x, pool.y) < r * r && enemy.burnTick <= 0) {
        enemy.burnTick = 0.5;
        enemy.hp -= 1;
        burst(enemy.x, enemy.y, '#ff5c1f', 3, 90, 3, 0.3);
        break;
      }
    }

    // Contact with the warden.
    if (p.alive && dist < enemy.radius + PLAYER.hitRadius + 4) {
      if (p.dashT > 0) {
        if (enemy.kind === KIND_BOSS) enemy.hp -= 8;
        else if (enemy.kind === KIND_BULWARK) enemy.hp -= 6;
        else enemy.hp = 0;
        if (enemy.hp <= 0) killEnemy(enemy, true, events);
        else burst(enemy.x, enemy.y, '#ffd23a', 8, 200, 4, 0.3);
      } else {
        hurtPlayer(def.name.toUpperCase(), events);
        enemy.hp -= 1;
      }
    }
  }

  function stepBoss(enemy, events) {
    const p = player;
    const enraged = enemy.hp < enemy.maxHp * 0.4;
    enemy.modeT -= STEP;
    if (enemy.mode === 4) {
      // Telegraph: hold still on the locked lane, then lunge down it.
      enemy.vx = 0;
      enemy.vy = 0;
      if (enemy.modeT <= 0) {
        enemy.mode = 3;
        enemy.modeT = 0.75;
        enemy.vx = enemy.aimX * 520;
        enemy.vy = enemy.aimY * 520;
      }
      return;
    }
    if (enemy.mode === 3) {
      // Charge: a straight lunge across the caldera, telegraphed first.
      if (enemy.modeT <= 0) { enemy.mode = 0; enemy.modeT = 1.2; enemy.vx = 0; enemy.vy = 0; }
      return;
    }
    const anchorX = FIELD.width / 2 + Math.sin(enemy.t * 0.45) * 240;
    const anchorY = 296 + Math.sin(enemy.t * 0.8) * 34;
    enemy.vx = (anchorX - enemy.x) * 1.6;
    enemy.vy = (anchorY - enemy.y) * 1.6;
    enemy.fireCd -= STEP;
    if (enemy.fireCd <= 0) {
      const cycle = Math.floor(enemy.t / 2.1) % 3;
      if (cycle === 0) {
        // A true radial curtain: dense enough to fill the caldera, slow
        // enough to thread. The boss frame should read as a bullet ring
        // with a maw at its heart.
        const count = enraged ? 26 : 20;
        const offset = random() * Math.PI * 2;
        for (let i = 0; i < count; i += 1) {
          const a = offset + (i / count) * Math.PI * 2;
          state.ebullets.push({
            x: enemy.x, y: enemy.y, vx: Math.cos(a) * 168, vy: Math.sin(a) * 168,
            life: 5, grazed: false, radius: 7,
          });
        }
        enemy.fireCd = enraged ? 2.4 : 3.1;
      } else if (cycle === 1) {
        const base = Math.atan2(p.y - enemy.y, p.x - enemy.x);
        for (let i = -3; i <= 3; i += 1) {
          const a = base + i * 0.12;
          state.ebullets.push({
            x: enemy.x, y: enemy.y, vx: Math.cos(a) * 290, vy: Math.sin(a) * 290,
            life: 4, grazed: false, radius: 7,
          });
        }
        enemy.fireCd = enraged ? 1.7 : 2.2;
      } else {
        spawnEnemy(KIND_IMP, enemy.x - 60, enemy.y + 30);
        spawnEnemy(KIND_IMP, enemy.x + 60, enemy.y + 30);
        enemy.fireCd = 2.6;
      }
    }
    if (enraged && enemy.modeT <= 0) {
      // Telegraph first: the Maw locks its lane for 0.55s (mode 4, drawn
      // as a burning band by the renderer), then lunges down it. A charge
      // the warden can read is a charge the warden can dodge.
      enemy.mode = 4;
      enemy.modeT = 0.55;
      const a = Math.atan2(p.y - enemy.y, p.x - enemy.x);
      enemy.aimX = Math.cos(a);
      enemy.aimY = Math.sin(a);
      enemy.vx = 0;
      enemy.vy = 0;
      floater(enemy.x, enemy.y + 98, 'THE MAW CHARGES', '#ff3b30', 30);
      events.value |= EV_BIGKILL;
    }
  }

  function registerGraze(x, y, events) {
    state.grazes += 1;
    trialProgress('graze', events);
    chainKill();
    addScore(10, x, y, '');
    floater(player.x, player.y - 30, 'GRAZE +10', '#3affc8', 22);
    burst(player.x, player.y, '#3affc8', 4, 120, 2.5, 0.25);
    events.value |= EV_GRAZE;
  }

  function stepBullets(events) {
    const p = player;
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const b = state.bullets[i];
      b.x += b.vx * STEP;
      b.y += b.vy * STEP;
      b.life -= STEP;
      let dead = b.life <= 0 || b.x < ARENA.left - 20 || b.x > ARENA.right + 20 || b.y < ARENA.top - 30 || b.y > ARENA.bottom + 20;
      if (!dead) {
        for (const enemy of state.enemies) {
          if (enemy.dead || enemy.hp <= 0) continue;
          if (b.hitIds.includes(enemy.id)) continue;
          const rr = enemy.radius + PLAYER.bulletRadius;
          if (dist2(b.x, b.y, enemy.x, enemy.y) < rr * rr) {
            state.hits += 1;
            enemy.flash = 0.08;
            // The bulwark's obsidian face turns frontal fire aside: flank it, dash it, or bomb it.
            if (enemy.kind === KIND_BULWARK) {
              const facing = Math.atan2(p.y - enemy.y, p.x - enemy.x);
              const incoming = Math.atan2(-b.vy, -b.vx);
              let diff = Math.abs(((incoming - facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
              if (diff < 0.9) {
                burst(b.x, b.y, '#c4a6ff', 4, 140, 3, 0.2);
                dead = true;
                break;
              }
            }
            enemy.hp -= b.pierce ? 2 : 1;
            burst(b.x, b.y, ENEMIES[enemy.kind].color, 3, 120, 3, 0.2);
            if (enemy.hp <= 0) killEnemy(enemy, false, events);
            if (b.pierce) b.hitIds.push(enemy.id);
            else { dead = true; break; }
          }
        }
      }
      if (dead) state.bullets.splice(i, 1);
    }
    for (let i = state.ebullets.length - 1; i >= 0; i -= 1) {
      const b = state.ebullets[i];
      b.x += (b.vx + state.windX * 0.18) * STEP;
      b.y += b.vy * STEP;
      b.life -= STEP;
      let dead = b.life <= 0 || b.x < ARENA.left - 24 || b.x > ARENA.right + 24 || b.y < ARENA.top - 34 || b.y > ARENA.bottom + 24;
      if (!dead && p.alive) {
        const d2 = dist2(b.x, b.y, p.x, p.y);
        const hitR = b.radius + PLAYER.hitRadius;
        if (d2 < hitR * hitR) {
          hurtPlayer('EMBER FIRE', events);
          dead = true;
        } else if (!b.grazed && d2 < PLAYER.grazeRadius * PLAYER.grazeRadius && p.dashT <= 0) {
          b.grazed = true;
          registerGraze(b.x, b.y, events);
        }
      }
      if (dead) state.ebullets.splice(i, 1);
    }
  }

  function stepPickups(events) {
    const p = player;
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const item = state.pickups[i];
      item.t += STEP;
      item.life -= STEP;
      const d2 = dist2(item.x, item.y, p.x, p.y);
      if (d2 < PLAYER.magnetRadius * PLAYER.magnetRadius && p.alive) {
        const d = Math.sqrt(d2) || 1;
        item.vx += ((p.x - item.x) / d) * 1500 * STEP;
        item.vy += ((p.y - item.y) / d) * 1500 * STEP;
      } else {
        item.vx *= 0.92;
        item.vy *= 0.92;
      }
      item.x += item.vx * STEP;
      item.y += item.vy * STEP;
      let taken = false;
      if (p.alive && d2 < 30 * 30) {
        taken = true;
        events.value |= EV_PICKUP;
        if (item.kind === PICK_PRISM) {
          addScore(50, item.x, item.y, '');
        } else if (item.kind === PICK_CORE) {
          if (p.weapon < WEAPON_MAX) {
            p.weapon += 1;
            floater(p.x, p.y - 34, `SUN CORE — WEAPON ${p.weapon}`, '#3affc8', 23);
          } else addScore(400, item.x, item.y, 'CORE +400');
          events.value |= EV_POWER;
        } else if (item.kind === PICK_SHIELD) {
          p.shield = true;
          floater(p.x, p.y - 34, 'WARD SHIELD', '#4dc3ff', 23);
          events.value |= EV_POWER;
        } else if (item.kind === PICK_BOMB) {
          p.bombs = Math.min(MAX_BOMBS, p.bombs + 1);
          floater(p.x, p.y - 34, 'BLAST CHARM +1', '#ff5c8a', 23);
          events.value |= EV_POWER;
        } else if (item.kind === PICK_LIFE) {
          state.lives = Math.min(5, state.lives + 1);
          floater(p.x, p.y - 34, 'SECOND BREATH +1', '#7dff6a', 24);
          events.value |= EV_POWER;
        }
        burst(item.x, item.y, PICKUPS[item.kind].color, 10, 160, 3.5, 0.35);
      }
      if (taken || item.life <= 0) state.pickups.splice(i, 1);
    }
  }

  /**
   * The bell at the caldera's heart. Touching it while it is armed rings
   * it: the chain bank pays out and a shockwave rolls outward, searing
   * and shoving every spirit it crosses. The bell then cools for a few
   * seconds — banking is a trip the warden must plan, not a button.
   */
  function stepBell(events) {
    const bell = state.bell;
    bell.cd -= STEP;
    bell.ringT -= STEP;
    const wave = state.shockwave;
    if (wave.t > 0) {
      wave.t -= STEP;
      wave.r = BELL.shockRadius * (1 - Math.max(0, wave.t) / 0.5);
      for (const enemy of state.enemies) {
        if (enemy.dead || enemy.hp <= 0 || wave.hitIds.includes(enemy.id)) continue;
        const d = Math.hypot(enemy.x - BELL.x, enemy.y - BELL.y);
        if (Math.abs(d - wave.r) < 46) {
          wave.hitIds.push(enemy.id);
          enemy.hp -= enemy.kind === KIND_BOSS ? BELL.bossDamage : BELL.shockDamage;
          enemy.flash = 0.12;
          const ux = (enemy.x - BELL.x) / (d || 1);
          const uy = (enemy.y - BELL.y) / (d || 1);
          enemy.x = clamp(enemy.x + ux * 30, ARENA.left + 16, ARENA.right - 16);
          enemy.y = clamp(enemy.y + uy * 30, ARENA.top + 16, ARENA.bottom - 16);
          burst(enemy.x, enemy.y, '#ffd23a', 6, 180, 3.5, 0.3);
        }
      }
    }
    if (!player.alive || bell.cd > 0) return;
    const d = Math.hypot(player.x - BELL.x, player.y - BELL.y);
    if (d < BELL.r + 16) {
      bell.cd = BELL.cooldown;
      bell.ringT = 0.5;
      bell.rings += 1;
      wave.t = 0.5;
      wave.r = 0;
      wave.hitIds.length = 0;
      bankChain(BELL.x, BELL.y - 74, 'BELL BANKED');
      burst(BELL.x, BELL.y, '#ffd23a', 26, 300, 4.5, 0.55);
      burst(BELL.x, BELL.y, '#fff6dd', 12, 190, 3, 0.4);
      events.value |= EV_BELL;
    }
  }

  function stepSpawns(events) {
    state.waveTime += STEP;
    while (state.spawnQueue.length > 0 && state.spawnQueue[0].at <= state.waveTime) {
      const next = state.spawnQueue.shift();
      if (next.kind === KIND_BOSS) {
        spawnEnemy(KIND_BOSS, FIELD.width / 2, 190);
        events.value |= EV_BOSS;
      } else {
        const point = spawnPoint();
        state.warnings.push({ kind: next.kind, x: point.x, y: point.y, t: 0.7 });
      }
    }
    for (let i = state.warnings.length - 1; i >= 0; i -= 1) {
      const w = state.warnings[i];
      w.t -= STEP;
      if (w.t <= 0) {
        spawnEnemy(w.kind, w.x, w.y);
        state.warnings.splice(i, 1);
      }
    }
  }

  function stepModifier(events) {
    state.windX = state.modifier === MOD_ASH_STORM ? Math.sin(state.timeAlive * 0.55) * 95 : 0;
    state.lavaScale = state.modifier === MOD_LAVA_SURGE
      ? 1.22 + Math.sin(state.timeAlive * 0.8) * 0.24
      : 1;
    if (state.modifier === MOD_EMBER_RAIN && state.waveState === 'active') {
      state.emberTimer -= STEP;
      if (state.emberTimer <= 0) {
        state.emberTimer = 1.05;
        state.embers.push({
          x: range(random, ARENA.left + 60, ARENA.right - 60),
          y: range(random, ARENA.top + 60, ARENA.bottom - 60),
          t: 0.85, struck: false,
        });
      }
    }
    for (let i = state.embers.length - 1; i >= 0; i -= 1) {
      const ember = state.embers[i];
      ember.t -= STEP;
      if (ember.t <= 0 && !ember.struck) {
        ember.struck = true;
        ember.t = 0.22;
        burst(ember.x, ember.y, '#ffc23a', 14, 240, 4, 0.4);
        if (player.alive && dist2(ember.x, ember.y, player.x, player.y) < 48 * 48) {
          hurtPlayer('EMBER RAIN', events);
        }
        for (const enemy of state.enemies) {
          if (dist2(ember.x, ember.y, enemy.x, enemy.y) < 52 * 52) enemy.hp -= 3;
        }
      } else if (ember.t <= 0) {
        state.embers.splice(i, 1);
      }
    }
  }

  function step(input) {
    const events = { value: 0 };
    if (state.over) {
      stepFx();
      return events.value;
    }
    state.timeAlive += STEP;
    state.streakIdle += STEP;
    if (state.streakIdle > 1.7 && state.streak > 0) {
      state.streak = Math.max(0, state.streak - 1);
      state.streakIdle = 1.35;
      state.multiplier = Math.min(MULT_MAX, 1 + Math.floor(state.streak / 8));
    }
    stepModifier(events);
    if (state.waveState === 'banner') {
      state.waveTimer -= STEP;
      stepPlayer(input, events);
      stepBell(events);
      if (state.waveTimer <= 0) state.waveState = 'active';
    } else if (state.waveState === 'active') {
      stepSpawns(events);
      stepPlayer(input, events);
      for (const enemy of state.enemies) {
        if (enemy.hp > 0) stepEnemy(enemy, events);
      }
      // Sweep the dead: bomb, lava and ember kills are scored here; bullet
      // and dash kills already scored at the moment they landed (dead flag).
      for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
        if (state.enemies[i].hp <= 0) {
          if (!state.enemies[i].dead) killEnemy(state.enemies[i], false, events);
          state.enemies.splice(i, 1);
        }
      }
      stepBullets(events);
      stepPickups(events);
      stepBell(events);
      if (state.spawnQueue.length === 0 && state.warnings.length === 0 && state.enemies.length === 0 && !state.over) {
        state.waveState = 'clear';
        state.waveTimer = 2.3;
        // A cleared wave banks whatever the bell never got to: the chain
        // survived the wave, so the mountain pays it out.
        bankChain(FIELD.width / 2, 356, 'CHAIN BANKED');
        const clearBonus = 150 * state.wave + (state.hitThisWave ? 0 : 400);
        addScore(clearBonus, FIELD.width / 2, 300, state.hitThisWave ? 'WAVE CLEAR' : 'FLAWLESS WAVE +500');
        events.value |= EV_WAVE_CLEAR;
      }
    } else if (state.waveState === 'clear') {
      state.waveTimer -= STEP;
      stepPlayer(input, events);
      stepPickups(events);
      stepBell(events);
      if (state.waveTimer <= 0) startWave(state.wave + 1);
    }
    stepFx();
    return events.value;
  }

  function stepFx() {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= STEP;
      p.x += p.vx * STEP;
      p.y += p.vy * STEP;
      p.vx *= 0.94;
      p.vy *= 0.94;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= STEP;
      f.y -= 42 * STEP;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }
  }

  reset();
  return { state, reset, startWave, step };
}
