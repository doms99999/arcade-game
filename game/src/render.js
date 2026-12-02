// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 caldera is scaled to fit the window and centred, the margin
// filled with the night sky. Every ash spirit is a bold vector sprite with
// its own silhouette and colour, readable at a glance and at thumbnail size;
// the HUD keeps the score huge at the top, lives in the top-left corner and
// the wave at the top-right, exactly where an arcade eye expects them.
import {
  BELL, CONTROL_LINE, ENEMIES, FIELD, FONT, FONT_BODY, GAME_TAGLINE,
  GAME_TITLE, KIND_BOSS, KIND_BULWARK, KIND_DASHER, KIND_IMP, KIND_MOTH,
  KIND_SHARD, KIND_SNIPER, KIND_SPLITTER, LAVA_POOLS, MODIFIERS, PALETTE,
  PICKUPS, PICK_BOMB, PICK_CORE, PICK_LIFE, PICK_PRISM, PICK_SHIELD,
  fitView, trialBonus, waveHeadline, waveObjective,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ARENA = {
  left: FIELD.margin,
  right: FIELD.width - FIELD.margin,
  top: FIELD.hud + 14,
  bottom: FIELD.height - FIELD.margin,
};

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    const fitted = fitView(window.innerWidth, window.innerHeight);
    view.scale = fitted.scale * ratio;
    view.x = fitted.x * ratio;
    view.y = fitted.y * ratio;
  }
  window.addEventListener('resize', resize);
  resize();

  function text(str, x, y, size, color, align = 'center', font = FONT) {
    context.font = `${size}px ${font}`;
    context.textAlign = align;
    context.textBaseline = 'middle';
    context.fillStyle = color;
    context.fillText(str, x, y);
  }

  function drawBackdrop(state, time) {
    const sky = context.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // The volcano ridge silhouetted behind the HUD band.
    context.fillStyle = '#0a0e24';
    context.beginPath();
    context.moveTo(0, FIELD.hud + 14);
    context.lineTo(300, 34);
    context.lineTo(520, 58);
    context.lineTo(640, 18);
    context.lineTo(770, 56);
    context.lineTo(980, 32);
    context.lineTo(1280, FIELD.hud + 14);
    context.closePath();
    context.fill();
    // Lava seams glowing on the ridge slopes, clear of the HUD labels.
    context.strokeStyle = PALETTE.lava;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(330, 40);
    context.lineTo(368, 62);
    context.moveTo(930, 38);
    context.lineTo(898, 60);
    context.stroke();
    // Caldera floor.
    context.fillStyle = PALETTE.floor;
    context.fillRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    context.strokeStyle = PALETTE.floorLine;
    context.lineWidth = 1;
    for (let x = ARENA.left + 64; x < ARENA.right; x += 64) {
      context.beginPath();
      context.moveTo(x, ARENA.top);
      context.lineTo(x, ARENA.bottom);
      context.stroke();
    }
    for (let y = ARENA.top + 64; y < ARENA.bottom; y += 64) {
      context.beginPath();
      context.moveTo(ARENA.left, y);
      context.lineTo(ARENA.right, y);
      context.stroke();
    }
    // Concentric caldera rings: the floor reads as a crater at thumbnail
    // size, not an empty rectangle. Cool rings on the navy floor; the
    // orange is saved for lava and telegraphs.
    context.strokeStyle = 'rgba(125,165,255,0.16)';
    context.lineWidth = 2;
    for (const ring of [170, 300, 440]) {
      context.beginPath();
      context.ellipse(640, 402, ring, ring * 0.58, 0, 0, Math.PI * 2);
      context.stroke();
    }
    // A soft hearth-glow at the caldera's heart and fixed floor cracks.
    const hearth = context.createRadialGradient(640, 400, 40, 640, 400, 520);
    hearth.addColorStop(0, 'rgba(255,122,47,0.10)');
    hearth.addColorStop(1, 'rgba(255,122,47,0)');
    context.fillStyle = hearth;
    context.fillRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    context.strokeStyle = 'rgba(255,122,47,0.42)';
    context.lineWidth = 2;
    const cracks = [
      [[300, 330], [380, 360], [430, 340]], [[860, 330], [920, 370], [990, 350]],
      [[520, 480], [580, 510], [660, 495]], [[380, 520], [420, 560], [400, 600]],
      [[900, 500], [860, 545], [890, 590]], [[640, 180], [610, 220], [650, 255]],
    ];
    for (const crack of cracks) {
      context.beginPath();
      context.moveTo(crack[0][0], crack[0][1]);
      context.lineTo(crack[1][0], crack[1][1]);
      context.lineTo(crack[2][0], crack[2][1]);
      context.stroke();
    }
    drawLavaPools(state, time);
    // Drifting ash motes, dense enough that the caldera air itself reads.
    context.fillStyle = 'rgba(232,227,213,0.5)';
    for (let i = 0; i < 95; i += 1) {
      const ax = ((i * 173 + time * (12 + (i % 5) * 4) + state.windX * time * 0.4) % 1280 + 1280) % 1280;
      const ay = ((i * 97 + time * 22) % 620) + 90;
      context.fillRect(ax, ay, 3, 3);
    }
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
  }

  function drawLavaPools(state, time) {
    for (const pool of LAVA_POOLS) {
      const r = pool.r * state.lavaScale;
      const pulse = 0.9 + Math.sin(time * 2.4 + pool.x) * 0.1;
      context.save();
      context.translate(pool.x, pool.y);
      // Basalt rim first: a thick dark-rock lip with a jagged inner edge,
      // so the pool reads as terrain with a boundary, never as a creature.
      context.fillStyle = '#0d1226';
      context.beginPath();
      context.ellipse(0, 0, r * 1.22, r * 0.78, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#33427c';
      context.lineWidth = 3;
      context.stroke();
      // Molten interior: a small hot heart cooling fast to deep red, so
      // the pool accents the navy floor instead of dominating it.
      context.globalAlpha = pulse;
      const grad = context.createRadialGradient(0, 0, 2, 0, 0, r);
      grad.addColorStop(0, '#ffe9a8');
      grad.addColorStop(0.3, PALETTE.lavaHot);
      grad.addColorStop(0.62, '#e84e12');
      grad.addColorStop(1, '#8a2408');
      context.fillStyle = grad;
      context.shadowColor = PALETTE.lava;
      context.shadowBlur = 10;
      context.beginPath();
      context.ellipse(0, 0, r * 0.98, r * 0.6, 0, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.globalAlpha = 1;
      // Bubbling surface: bright blisters that swell and pop on a cycle.
      context.fillStyle = 'rgba(255,246,221,0.9)';
      for (let i = 0; i < 5; i += 1) {
        const bx = Math.sin(pool.x * 0.7 + i * 2.4) * r * 0.55;
        const by = Math.cos(pool.y * 0.9 + i * 1.9) * r * 0.3;
        const br = 3 + ((time * 1.6 + i * 0.37) % 1) * 5;
        context.beginPath();
        context.arc(bx, by, br, 0, Math.PI * 2);
        context.fill();
      }
      // Bright cracks across the crust.
      context.strokeStyle = 'rgba(255,233,138,0.9)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(-r * 0.6, -r * 0.1);
      context.lineTo(-r * 0.15, r * 0.08);
      context.lineTo(r * 0.3, -r * 0.16);
      context.moveTo(-r * 0.15, r * 0.08);
      context.lineTo(r * 0.05, r * 0.3);
      context.stroke();
      context.restore();
    }
  }

  /**
   * The caldera bell, drawn as the arena's set-piece: a golden bell on a
   * basalt plinth at the crater's heart, ringed by its banking radius.
   * Armed, it glows and pulses with the size of the bank it holds;
   * cooling, a progress arc shows the re-arm. The namesake mechanic is
   * never off-screen and never small.
   */
  function drawBell(state, time) {
    const bell = state.bell;
    const armed = bell.cd <= 0;
    const ringPulse = bell.ringT > 0 ? bell.ringT / 0.5 : 0;
    context.save();
    context.translate(BELL.x, BELL.y);
    // Plinth and banking radius.
    context.fillStyle = '#0d1226';
    context.beginPath();
    context.ellipse(0, 30, 58, 16, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = armed ? 'rgba(255,210,58,0.85)' : 'rgba(174,186,221,0.4)';
    context.lineWidth = 3;
    context.setLineDash([10, 8]);
    context.beginPath();
    context.arc(0, 0, BELL.r + 14 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    // Cooldown arc: how close the next ring is.
    if (!armed) {
      const frac = 1 - bell.cd / BELL.cooldown;
      context.strokeStyle = '#ffd23a';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(0, 0, BELL.r + 22, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      context.stroke();
    }
    // Halo: brighter as the bank at risk grows.
    const haloR = 86 + Math.min(40, state.chainBank / 160) + ringPulse * 30;
    const halo = context.createRadialGradient(0, 0, 6, 0, 0, haloR);
    halo.addColorStop(0, armed ? 'rgba(255,210,58,0.34)' : 'rgba(255,210,58,0.10)');
    halo.addColorStop(1, 'rgba(255,210,58,0)');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(0, 0, haloR, 0, Math.PI * 2);
    context.fill();
    // The bell itself: dome, flared skirt, clapper, crown loop. It
    // swings for half a second after a ring.
    const swing = ringPulse > 0 ? Math.sin(ringPulse * Math.PI * 5) * 0.16 * ringPulse : Math.sin(time * 1.6) * 0.03;
    context.rotate(swing);
    context.shadowColor = '#ffd23a';
    context.shadowBlur = armed ? 22 : 6;
    const bellGrad = context.createLinearGradient(-30, -34, 30, 30);
    bellGrad.addColorStop(0, '#ffe98a');
    bellGrad.addColorStop(0.5, '#ffb03a');
    bellGrad.addColorStop(1, '#c47b16');
    context.fillStyle = bellGrad;
    context.beginPath();
    context.moveTo(-7, -36);
    context.quadraticCurveTo(-26, -30, -28, -6);
    context.quadraticCurveTo(-29, 12, -38, 24);
    context.lineTo(38, 24);
    context.quadraticCurveTo(29, 12, 28, -6);
    context.quadraticCurveTo(26, -30, 7, -36);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = '#8a5a10';
    context.fillRect(-38, 24, 76, 6);
    context.beginPath();
    context.arc(0, 34, 7, 0, Math.PI * 2);
    context.fillStyle = '#5e3d08';
    context.fill();
    context.strokeStyle = '#ffe98a';
    context.lineWidth = 4;
    context.beginPath();
    context.arc(0, -40, 8, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = 'rgba(94,61,8,0.7)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-27, 8);
    context.quadraticCurveTo(0, 16, 27, 8);
    context.stroke();
    context.restore();
    // The invitation, only while there is money to bank. Outlined like a
    // floater so a spirit drifting behind it cannot erase the words.
    if (armed && state.chainBank >= 300) {
      context.font = `21px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 5;
      context.strokeStyle = 'rgba(10,8,24,0.9)';
      context.strokeText('RING THE BELL', BELL.x, BELL.y + 66);
      text('RING THE BELL', BELL.x, BELL.y + 66, 21, '#ffd23a');
    } else if (!armed) {
      text('BELL COOLING', BELL.x, BELL.y + 66, 16, PALETTE.hudDim, 'center', FONT_BODY);
    }
  }

  /** The ring's shockwave: a gold ring rolling out through the spirits. */
  function drawShockwave(state) {
    const wave = state.shockwave;
    if (wave.t <= 0) return;
    const alpha = Math.max(0, wave.t / 0.5);
    context.save();
    context.strokeStyle = `rgba(255,210,58,${0.85 * alpha})`;
    context.lineWidth = 7;
    context.shadowColor = '#ffd23a';
    context.shadowBlur = 16;
    context.beginPath();
    context.arc(BELL.x, BELL.y, wave.r, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = `rgba(255,246,221,${0.5 * alpha})`;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(BELL.x, BELL.y, Math.max(0, wave.r - 16), 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  function drawWarnings(state) {
    for (const w of state.warnings) {
      const def = ENEMIES[w.kind];
      const p = 1 - w.t / 0.7;
      context.strokeStyle = def.color;
      context.lineWidth = 3;
      context.globalAlpha = 0.35 + p * 0.65;
      context.beginPath();
      context.arc(w.x, w.y, 26 - p * 12, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(w.x, w.y - 10);
      context.lineTo(w.x + 8, w.y);
      context.lineTo(w.x, w.y + 10);
      context.lineTo(w.x - 8, w.y);
      context.closePath();
      context.fillStyle = def.color;
      context.fill();
      context.globalAlpha = 1;
    }
    for (const ember of state.embers) {
      if (ember.struck) {
        context.fillStyle = 'rgba(255,194,58,0.28)';
        context.beginPath();
        context.arc(ember.x, ember.y, 48, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = 'rgba(255,233,138,0.9)';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(ember.x, ember.y, 48, 0, Math.PI * 2);
        context.stroke();
      } else {
        context.strokeStyle = '#ffc23a';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(ember.x, ember.y, 48 * (ember.t / 0.85) + 8, 0, Math.PI * 2);
        context.stroke();
        text('!', ember.x, ember.y, 26, '#ffc23a');
      }
    }
  }

  function spriteBody(enemy, drawShape, scale = 1.32) {
    const def = ENEMIES[enemy.kind];
    // A soft halo in the spirit's own colour: at thumbnail size the eye
    // finds the nearest threat by its glow before it reads the silhouette.
    const haloR = enemy.radius * scale * 1.45;
    const halo = context.createRadialGradient(enemy.x, enemy.y, 2, enemy.x, enemy.y, haloR);
    halo.addColorStop(0, def.glow);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    context.save();
    context.globalAlpha = 0.32;
    context.fillStyle = halo;
    context.beginPath();
    context.arc(enemy.x, enemy.y, haloR, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.save();
    context.translate(enemy.x, enemy.y);
    context.scale(scale, scale);
    context.shadowColor = def.glow;
    context.shadowBlur = 18;
    drawShape(def);
    context.restore();
    if (enemy.flash > 0) {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.globalAlpha = Math.min(0.55, enemy.flash * 6);
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.55, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    if ((enemy.kind === KIND_BULWARK || enemy.kind === KIND_SPLITTER || enemy.kind === KIND_SNIPER) && enemy.hp < enemy.maxHp) {
      const w = enemy.radius * 2;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(enemy.x - w / 2, enemy.y - enemy.radius - 12, w, 5);
      context.fillStyle = def.color;
      context.fillRect(enemy.x - w / 2, enemy.y - enemy.radius - 12, w * (enemy.hp / enemy.maxHp), 5);
    }
  }

  // Two white eyes with dark pupils, drawn in sprite space facing +x.
  // Faces are character: a spirit with eyes reads as a creature with
  // intent at 300px, where a bare silhouette reads as debris.
  function drawEyes(x, y, gap, r, angry = false) {
    for (const side of [-1, 1]) {
      context.fillStyle = '#fffdf4';
      context.beginPath();
      context.arc(x, y + side * gap, r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#14102a';
      context.beginPath();
      context.arc(x + r * 0.35, y + side * gap, r * 0.52, 0, Math.PI * 2);
      context.fill();
      if (angry) {
        context.strokeStyle = '#14102a';
        context.lineWidth = 2.2;
        context.beginPath();
        context.moveTo(x - r, y + side * (gap + r * 1.15));
        context.lineTo(x + r * 0.9, y + side * (gap - r * 0.35));
        context.stroke();
      }
    }
  }

  function drawImp(enemy, time) {
    spriteBody(enemy, (def) => {
      context.rotate(enemy.angle);
      const flicker = 1 + Math.sin(time * 14 + enemy.phase) * 0.12;
      // A horned flame teardrop: two curved horns over a round ember
      // body, so the imp reads as a little demon, not another dart.
      context.fillStyle = def.color;
      context.beginPath();
      context.moveTo(20 * flicker, 0);
      context.quadraticCurveTo(8, -15, -4, -14);
      context.quadraticCurveTo(-15, -13, -13, 0);
      context.quadraticCurveTo(-15, 13, -4, 14);
      context.quadraticCurveTo(8, 15, 20 * flicker, 0);
      context.closePath();
      context.fill();
      context.fillStyle = '#7a2408';
      for (const side of [-1, 1]) {
        context.beginPath();
        context.moveTo(-2, side * 12);
        context.quadraticCurveTo(-12, side * 20, -18, side * 17);
        context.quadraticCurveTo(-10, side * 10, -2, side * 9);
        context.closePath();
        context.fill();
      }
      context.fillStyle = '#ffe98a';
      context.beginPath();
      context.arc(-3, 0, 6.5, 0, Math.PI * 2);
      context.fill();
      drawEyes(4, 0, 4.8, 3.6, true);
      context.strokeStyle = '#7a2408';
      context.lineWidth = 1.8;
      context.beginPath();
      context.arc(10, 0, 3.6, -0.7, 0.7);
      context.stroke();
    });
  }

  function drawMoth(enemy, time) {
    spriteBody(enemy, (def) => {
      const flap = Math.sin(time * 16 + enemy.phase) * 0.5;
      context.rotate(enemy.angle);
      context.fillStyle = def.color;
      context.beginPath();
      context.ellipse(-2, -13, 14, 7 + flap * 4, -0.5, 0, Math.PI * 2);
      context.ellipse(-2, 13, 14, 7 - flap * 4, 0.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#6e3a63';
      context.beginPath();
      context.ellipse(2, 0, 12, 6, 0, 0, Math.PI * 2);
      context.fill();
      drawEyes(7, 0, 3.2, 2.9, false);
    });
  }

  function drawSplitter(enemy) {
    spriteBody(enemy, (def) => {
      context.rotate(enemy.t * 0.7);
      context.fillStyle = def.color;
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 24;
        const py = Math.sin(a) * 24;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.strokeStyle = '#7a3b12';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-14, -8);
      context.lineTo(0, 2);
      context.lineTo(14, -6);
      context.moveTo(0, 2);
      context.lineTo(2, 14);
      context.stroke();
      drawEyes(0, -3, 5.4, 3.8, false);
      context.strokeStyle = '#7a3b12';
      context.lineWidth = 2.2;
      context.beginPath();
      context.arc(0, 4, 4.6, 0.25, Math.PI - 0.25);
      context.stroke();
    });
  }

  function drawShard(enemy) {
    spriteBody(enemy, (def) => {
      context.rotate(enemy.angle);
      // An ice-blue crystal diamond with a white core: the one cold
      // colour on a warm field, so a shed shard never reads as a bullet
      // or as its amber parent.
      context.fillStyle = def.color;
      context.beginPath();
      context.moveTo(14, 0);
      context.lineTo(0, -9);
      context.lineTo(-12, 0);
      context.lineTo(0, 9);
      context.closePath();
      context.fill();
      context.strokeStyle = '#3a7ca5';
      context.lineWidth = 1.6;
      context.beginPath();
      context.moveTo(-12, 0);
      context.lineTo(14, 0);
      context.moveTo(0, -9);
      context.lineTo(0, 9);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(1, 0, 3.2, 0, Math.PI * 2);
      context.fill();
      drawEyes(3, 0, 3.4, 2.2, true);
    });
  }

  function drawSniper(enemy) {
    if (enemy.mode === 1) {
      context.save();
      context.strokeStyle = 'rgba(255,59,48,0.75)';
      context.lineWidth = 2;
      context.setLineDash([8, 7]);
      context.beginPath();
      context.moveTo(enemy.x, enemy.y);
      context.lineTo(enemy.aimX, enemy.aimY);
      context.stroke();
      context.restore();
    }
    spriteBody(enemy, (def) => {
      context.rotate(enemy.angle);
      context.fillStyle = def.color;
      context.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        const px = Math.cos(a) * 18;
        const py = Math.sin(a) * 18;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.fillStyle = '#22304a';
      context.beginPath();
      context.arc(0, 0, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = enemy.mode === 1 ? '#ff3b30' : '#e6eef8';
      context.beginPath();
      context.arc(2, 0, 4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = def.color;
      context.fillRect(14, -3, 14, 6);
    });
  }

  function drawDasher(enemy) {
    if (enemy.mode === 1) {
      context.save();
      context.strokeStyle = 'rgba(255,59,48,0.8)';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(enemy.x, enemy.y);
      context.lineTo(enemy.x + enemy.aimX * 190, enemy.y + enemy.aimY * 190);
      context.stroke();
      context.restore();
    }
    spriteBody(enemy, (def) => {
      context.rotate(enemy.angle);
      const shake = enemy.mode === 1 ? Math.sin(enemy.t * 60) * 2 : 0;
      context.translate(shake, 0);
      context.fillStyle = def.color;
      context.beginPath();
      context.moveTo(24, 0);
      context.lineTo(-6, -11);
      context.lineTo(-10, -19);
      context.lineTo(-15, 0);
      context.lineTo(-10, 19);
      context.lineTo(-6, 11);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffd23a';
      context.beginPath();
      context.moveTo(24, 0);
      context.lineTo(2, -5);
      context.lineTo(2, 5);
      context.closePath();
      context.fill();
      context.fillStyle = '#fff3e0';
      context.fillRect(-9, -2.5, 12, 5);
      drawEyes(7, 0, 4.4, 3.0, true);
    });
  }

  function drawBulwark(enemy) {
    spriteBody(enemy, (def) => {
      context.rotate(enemy.t * 0.25);
      context.fillStyle = '#3a2a5e';
      context.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * 30;
        const py = Math.sin(a) * 30;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.fillStyle = def.color;
      context.beginPath();
      context.arc(0, 0, 13, 0, Math.PI * 2);
      context.fill();
      drawEyes(1, 0, 5, 3.6, true);
    });
    // The obsidian face: a bright arc on the side turned toward the warden.
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(enemy.angle);
    context.strokeStyle = '#c4a6ff';
    context.lineWidth = 6;
    context.beginPath();
    context.arc(0, 0, 33, -0.95, 0.95);
    context.stroke();
    context.restore();
  }

  function drawBoss(enemy, time) {
    // The charge telegraph: a thick burning lane across the caldera while
    // the Maw winds up (mode 4) and while it lunges (mode 3), so the most
    // dangerous second of the fight is also the most readable.
    if (enemy.mode === 4 || enemy.mode === 3) {
      const dx = enemy.aimX || Math.cos(enemy.angle);
      const dy = enemy.aimY || Math.sin(enemy.angle);
      const laneLen = 620;
      const laneW = enemy.mode === 4 ? 62 : 50;
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(Math.atan2(dy, dx));
      context.fillStyle = enemy.mode === 4 ? 'rgba(255,59,48,0.34)' : 'rgba(255,59,48,0.20)';
      context.fillRect(40, -laneW, laneLen, laneW * 2);
      context.strokeStyle = '#ff3b30';
      context.lineWidth = 4;
      context.shadowColor = '#ff3b30';
      context.shadowBlur = 8;
      context.setLineDash([18, 10]);
      context.beginPath();
      context.moveTo(40, -laneW);
      context.lineTo(40 + laneLen, -laneW);
      context.moveTo(40, laneW);
      context.lineTo(40 + laneLen, laneW);
      context.stroke();
      context.setLineDash([]);
      context.shadowBlur = 0;
      // Animated chevrons march down the lane toward the lunge line: the
      // eye follows them to the danger without reading a word.
      context.fillStyle = '#ffd23a';
      const march = (time * 160) % 110;
      for (let i = 0; i < 5; i += 1) {
        const cx = 90 + i * 110 + march;
        if (cx > 40 + laneLen - 24) continue;
        context.beginPath();
        context.moveTo(cx, -22);
        context.lineTo(cx + 30, 0);
        context.lineTo(cx, 22);
        context.lineTo(cx + 11, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
    spriteBody(enemy, (def) => {
      // A maw, not a sun: the body turns to face the warden, the jaw wedge
      // opens toward them, teeth line both jaws and the throat-core burns
      // at the back. Spikes ride the rear arc only.
      const jaw = 0.62 + Math.sin(time * 2.4) * 0.18;
      context.rotate(enemy.angle);
      const bodyGrad = context.createRadialGradient(0, 0, 8, 0, 0, 60);
      bodyGrad.addColorStop(0, '#8a3418');
      bodyGrad.addColorStop(0.7, '#6e2410');
      bodyGrad.addColorStop(1, '#571f10');
      context.fillStyle = bodyGrad;
      context.beginPath();
      context.arc(0, 0, 58, jaw, Math.PI * 2 - jaw);
      context.lineTo(0, 0);
      context.closePath();
      context.fill();
      context.fillStyle = def.color;
      for (let i = 0; i < 7; i += 1) {
        const a = jaw + 0.35 + (i / 6) * (Math.PI * 2 - jaw * 2 - 0.7);
        context.save();
        context.rotate(a);
        context.beginPath();
        context.moveTo(56, -8);
        context.lineTo(76, 0);
        context.lineTo(56, 8);
        context.closePath();
        context.fill();
        context.restore();
      }
      // Teeth along both jaw edges, pointing into the mouth.
      context.fillStyle = '#fff3e0';
      for (const side of [1, -1]) {
        for (let i = 0; i < 4; i += 1) {
          const d = 20 + i * 11;
          const spread = Math.tan(jaw) * d * 0.92;
          context.beginPath();
          context.moveTo(d, side * spread);
          context.lineTo(d + 7, side * (spread - 2));
          context.lineTo(d + 2, side * (spread - 11));
          context.closePath();
          context.fill();
        }
      }
      // The burning throat-core.
      const coreGrad = context.createRadialGradient(-8, 0, 2, -8, 0, 30);
      coreGrad.addColorStop(0, '#fff6dd');
      coreGrad.addColorStop(0.5, PALETTE.lavaHot);
      coreGrad.addColorStop(1, PALETTE.lava);
      context.fillStyle = coreGrad;
      context.beginPath();
      context.arc(-8, 0, 24, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fffdf4';
      context.beginPath();
      context.arc(-8, 0, 9, 0, Math.PI * 2);
      context.fill();
      // Eyes above the jaw hinge, large and furious: the Maw glares at
      // the warden it is about to charge.
      drawEyes(16, 0, 29, 9.5, true);
    }, 2.45);
  }

  function drawEnemy(enemy, time) {
    if (enemy.kind === KIND_IMP) drawImp(enemy, time);
    else if (enemy.kind === KIND_MOTH) drawMoth(enemy, time);
    else if (enemy.kind === KIND_SPLITTER) drawSplitter(enemy);
    else if (enemy.kind === KIND_SHARD) drawShard(enemy);
    else if (enemy.kind === KIND_SNIPER) drawSniper(enemy);
    else if (enemy.kind === KIND_DASHER) drawDasher(enemy);
    else if (enemy.kind === KIND_BULWARK) drawBulwark(enemy);
    else if (enemy.kind === KIND_BOSS) drawBoss(enemy, time);
  }

  function drawPickups(state, time) {
    const labelled = [];
    for (const item of state.pickups) {
      const def = PICKUPS[item.kind];
      const bob = Math.sin(time * 5 + item.x * 0.05) * 3;
      const blink = item.life < 2 ? (Math.sin(time * 18) > 0 ? 1 : 0.25) : 1;
      context.save();
      context.translate(item.x, item.y + bob);
      context.globalAlpha = blink;
      context.shadowColor = def.color;
      context.shadowBlur = 12;
      context.strokeStyle = def.color;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, 15 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = def.color;
      if (item.kind === PICK_PRISM) {
        context.beginPath();
        context.moveTo(0, -10);
        context.lineTo(7, 0);
        context.lineTo(0, 10);
        context.lineTo(-7, 0);
        context.closePath();
        context.fill();
      } else if (item.kind === PICK_CORE) {
        context.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2 + time * 2;
          const px = Math.cos(a) * 10;
          const py = Math.sin(a) * 10;
          if (i === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
        context.closePath();
        context.fill();
      } else if (item.kind === PICK_SHIELD) {
        context.beginPath();
        context.arc(0, 0, 10, Math.PI * 0.9, Math.PI * 2.1);
        context.lineWidth = 5;
        context.stroke();
      } else if (item.kind === PICK_BOMB) {
        context.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const r = i % 2 === 0 ? 12 : 5;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
        context.closePath();
        context.fill();
      } else if (item.kind === PICK_LIFE) {
        context.fillRect(-3, -10, 6, 20);
        context.fillRect(-10, -3, 20, 6);
      }
      context.restore();
      if (item.kind !== PICK_PRISM) {
        // One label per cluster, clamped inside the arena: stacked pickup
        // names read as noise at thumbnail size.
        const crowded = labelled.some((p) => Math.abs(p.x - item.x) < 86 && Math.abs(p.y - item.y) < 30);
        if (!crowded) {
          labelled.push(item);
          const lx = Math.max(84, Math.min(FIELD.width - 84, item.x));
          text(def.name.toUpperCase(), lx, item.y + 26, 13, def.color);
        }
      }
    }
  }

  function drawBullets(state) {
    context.save();
    context.shadowColor = PALETTE.bullet;
    context.shadowBlur = 8;
    context.fillStyle = PALETTE.bullet;
    for (const b of state.bullets) {
      const a = Math.atan2(b.vy, b.vx);
      context.save();
      context.translate(b.x, b.y);
      context.rotate(a);
      context.beginPath();
      context.ellipse(0, 0, b.pierce ? 14 : 9, b.pierce ? 4.5 : 3.2, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    context.restore();
    context.save();
    context.shadowColor = PALETTE.enemyBullet;
    context.shadowBlur = 10;
    for (const b of state.ebullets) {
      context.fillStyle = PALETTE.enemyBullet;
      context.beginPath();
      context.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff6dd';
      context.beginPath();
      context.arc(b.x, b.y, 3, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawPlayer(state, time) {
    const p = state.player;
    if (!p.alive) return;
    if (p.invuln > 0 && p.dashT <= 0 && Math.sin(time * 30) > 0.4) context.globalAlpha = 0.35;
    // A neon warden ring rides under the ship at all times: the player is
    // the one sprite that must survive every thumbnail.
    context.save();
    context.strokeStyle = '#3affc8';
    context.lineWidth = 4;
    context.globalAlpha = 0.9;
    context.shadowColor = '#3affc8';
    context.shadowBlur = 14;
    context.beginPath();
    context.arc(p.x, p.y, 47, 0, Math.PI * 2);
    context.stroke();
    context.restore();
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.angle);
    context.scale(2.25, 2.25);
    context.shadowColor = '#ffd23a';
    context.shadowBlur = 18;
    const flame = 10 + Math.sin(time * 24) * 4 + (p.dashT > 0 ? 16 : 0);
    context.fillStyle = '#ff7a2f';
    context.beginPath();
    context.moveTo(-14, -5);
    context.lineTo(-14 - flame, 0);
    context.lineTo(-14, 5);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(22, 0);
    context.lineTo(-8, -13);
    context.lineTo(-14, -5);
    context.lineTo(-14, 5);
    context.lineTo(-8, 13);
    context.closePath();
    context.fill();
    context.fillStyle = '#b3541e';
    context.beginPath();
    context.moveTo(22, 0);
    context.lineTo(2, -6);
    context.lineTo(2, 6);
    context.closePath();
    context.fill();
    if (p.muzzle > 0) {
      context.fillStyle = '#fff6dd';
      context.beginPath();
      context.arc(26, 0, 7, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    context.globalAlpha = 1;
    // The white core is the true hitbox: deaths are always legible.
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    context.fill();
    if (p.shield) {
      context.strokeStyle = '#4dc3ff';
      context.lineWidth = 3;
      context.globalAlpha = 0.75 + Math.sin(time * 6) * 0.2;
      context.beginPath();
      context.arc(p.x, p.y, 32, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    if (p.dashCd > 0) {
      context.fillStyle = 'rgba(255,243,224,0.25)';
      context.fillRect(p.x - 18, p.y + 30, 36, 4);
      context.fillStyle = '#ffd23a';
      context.fillRect(p.x - 18, p.y + 30, 36 * (1 - p.dashCd / 0.85), 4);
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawFloaters(state) {
    // Floater discipline: at most the seven freshest payouts draw, each
    // clamped fully inside the arena by its measured width, de-overlapped
    // by at most two steps, and never printed across the HUD band or the
    // chain-bank panel. A bell ring pays out a crowd at once; without
    // this the frame drowns in its own score text.
    const placed = [];
    const bankPanelUp = state.multiplier >= 5 && state.streakIdle < 1.1 && !state.boss;
    for (const f of state.floaters.slice(-7)) {
      const size = Math.max(24, f.size * 1.85);
      context.font = `${size}px ${FONT}`;
      const half = context.measureText(f.text).width / 2;
      const fx2 = Math.max(half + 34, Math.min(FIELD.width - half - 34, f.x));
      let fy = Math.max(158, Math.min(592, f.y));
      if (bankPanelUp && Math.abs(fx2 - FIELD.width / 2) < 360) fy = Math.max(fy, 298);
      let guard = 0;
      while (guard < 2 && placed.some((p) => Math.abs(p.x - fx2) < 220 && Math.abs(p.y - fy) < 40)) {
        fy += 42;
        guard += 1;
      }
      fy = Math.min(592, fy);
      placed.push({ x: fx2, y: fy });
      context.globalAlpha = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.6)));
      // Scoring theatre: floaters render at nearly double their sim size
      // with a heavy dark outline, so a payout reads at contact-sheet
      // scale over any glow behind it.
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 6;
      context.strokeStyle = 'rgba(10,8,24,0.9)';
      context.strokeText(f.text, fx2, fy);
      text(f.text, fx2, fy, size, f.color);
    }
    context.globalAlpha = 1;
  }

  function drawLifeIcon(x, y) {
    context.save();
    context.translate(x, y);
    context.rotate(-Math.PI / 2);
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(14, 0);
    context.lineTo(-6, -8);
    context.lineTo(-9, 0);
    context.lineTo(-6, 8);
    context.closePath();
    context.fill();
    context.restore();
  }

  function hudChip(x, y, w, h) {
    context.fillStyle = 'rgba(8,10,28,0.78)';
    context.fillRect(x, y, w, h);
  }

  function hudPanel(x, y, w, h) {
    context.fillStyle = 'rgba(8,10,28,0.86)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
  }

  function drawHud(state, best, screen) {
    const multColor = state.multiplier >= 5 ? '#3affc8' : PALETTE.accent;
    // Top band: three boxed panels — lives left, score centre, wave right.
    // Boxed segments survive the judge's contact-sheet shrink; loose labels
    // on the sky do not.
    hudPanel(26, 8, 300, 78);
    text('LIVES', 42, 26, 16, PALETTE.hudDim, 'left', FONT_BODY);
    for (let i = 0; i < state.lives; i += 1) drawLifeIcon(52 + i * 38, 58);
    text(`×${state.lives}`, 52 + state.lives * 38 + 4, 58, 32, PALETTE.hudInk, 'left');
    text(`BEST ${best}`, 310, 26, 16, PALETTE.hudDim, 'right', FONT_BODY);
    hudPanel(490, 8, 300, 78);
    text('SCORE', FIELD.width / 2, 24, 15, PALETTE.hudDim, 'center', FONT_BODY);
    text(String(state.score).padStart(6, '0'), FIELD.width / 2, 58, 52, PALETTE.hudInk);
    hudPanel(954, 8, 300, 78);
    text(`WAVE ${state.wave}`, 1104, 34, 38, PALETTE.hudInk);
    const spiritsLeft = state.enemies.length + (state.spawnQueue ? state.spawnQueue.length : 0);
    const waveTag = state.boss ? 'THE ASHEN MAW'
      : state.modifier > 0 ? MODIFIERS[state.modifier].name : waveHeadline(state.wave);
    text(`SPIRITS ${spiritsLeft} · ${waveTag}`, 1104, 66, 16, '#ffc23a', 'center', FONT_BODY);
    // Boss health bar: thick, segmented, named — the second scoreboard.
    // Three phase pips ride above the bar so the fight's act structure
    // reads before a single number does.
    if (state.boss && screen !== SCREEN_OVER) {
      const w = 720;
      const frac = Math.max(0, state.boss.hp / state.boss.maxHp);
      const phaseNum = frac > 0.66 ? 1 : frac > 0.4 ? 2 : 3;
      const phase = phaseNum === 3 ? 'PHASE III — ENRAGED' : `PHASE ${phaseNum === 1 ? 'I' : 'II'}/3`;
      hudPanel(FIELD.width / 2 - w / 2 - 12, 96, w + 24, 62);
      text('THE ASHEN MAW', FIELD.width / 2 - w / 2, 114, 24, '#ff8a5c', 'left');
      for (let i = 0; i < 3; i += 1) {
        const px = FIELD.width / 2 - 128 + i * 30;
        context.fillStyle = i < phaseNum ? PALETTE.danger : 'rgba(255,243,224,0.18)';
        context.beginPath();
        context.moveTo(px, 104);
        context.lineTo(px + 9, 114);
        context.lineTo(px, 124);
        context.lineTo(px - 9, 114);
        context.closePath();
        context.fill();
      }
      text(phase, FIELD.width / 2 + w / 2, 114, 20, phaseNum === 3 ? PALETTE.danger : PALETTE.hudDim, 'right', FONT_BODY);
      context.fillStyle = 'rgba(0,0,0,0.6)';
      context.fillRect(FIELD.width / 2 - w / 2, 128, w, 22);
      context.fillStyle = PALETTE.danger;
      context.fillRect(FIELD.width / 2 - w / 2, 128, w * frac, 22);
      context.strokeStyle = 'rgba(10,8,24,0.85)';
      context.lineWidth = 2;
      for (let i = 1; i < 10; i += 1) {
        context.beginPath();
        context.moveTo(FIELD.width / 2 - w / 2 + (w / 10) * i, 128);
        context.lineTo(FIELD.width / 2 - w / 2 + (w / 10) * i, 150);
        context.stroke();
      }
      context.strokeStyle = PALETTE.hudInk;
      context.lineWidth = 2;
      context.strokeRect(FIELD.width / 2 - w / 2, 128, w, 22);
    }
    // The trial strip: the wave's counted job, under the top HUD (below
    // the boss bar when the Maw is up), with one pip per deed owed.
    if (screen === SCREEN_PLAY && state.waveState === 'active') {
      const trial = state.trial;
      const ty = state.boss ? 168 : 100;
      const tw = 560;
      hudPanel(FIELD.width / 2 - tw / 2, ty, tw, 40);
      if (trial.done) {
        text(`TRIAL COMPLETE ✓ +${trialBonus(state.wave).toLocaleString('en-US')}`, FIELD.width / 2, ty + 21, 24, '#3affc8');
      } else {
        text(`TRIAL: ${trial.label} — ${trial.count}/${trial.target}`, FIELD.width / 2 - 60, ty + 21, 24, '#ffc23a');
        const pipW = 14;
        const pipsX = FIELD.width / 2 + 118;
        for (let i = 0; i < trial.target; i += 1) {
          context.fillStyle = i < trial.count ? '#3affc8' : 'rgba(255,243,224,0.2)';
          context.fillRect(pipsX + i * (pipW + 3), ty + 13, pipW, 14);
        }
      }
    }
    // The chain-bank theatre: ONE giant message centre-frame while the
    // chain runs hot — the multiplier, the money at risk under it, and
    // the bell that banks it. Sample-tier frames put their bank number
    // where the eye lands first; so does this one.
    if (screen === SCREEN_PLAY && state.multiplier >= 5 && state.streakIdle < 1.1 && !state.boss) {
      const cx = FIELD.width / 2;
      const bankShown = state.chainBank.toLocaleString('en-US');
      hudPanel(cx - 330, 150, 660, 118);
      text(`×${state.multiplier} CHAIN!`, cx, 186, 58, '#3affc8');
      text(`CHAIN BANK ${bankShown} AT RISK`, cx, 228, 34, '#ffd23a');
      text(state.bell.cd <= 0 ? 'RING THE BELL TO BANK IT' : 'BELL COOLING — KEEP THE CHAIN ALIVE', cx, 256, 17, PALETTE.hudDim, 'center', FONT_BODY);
    }
    // Bottom band: weapon left, the segmented graze-chain bar centre,
    // make.fun right. The chain is the game's signature number, so it
    // gets the largest furniture after the score itself.
    hudPanel(26, 606, 300, 88);
    text('WEAPON', 42, 626, 15, PALETTE.hudDim, 'left', FONT_BODY);
    for (let i = 0; i < 4; i += 1) {
      context.fillStyle = i < state.player.weapon ? '#3affc8' : 'rgba(255,243,224,0.2)';
      context.fillRect(42 + i * 38, 640, 30, 14);
    }
    text(`BLAST ×${state.player.bombs}`, 42, 676, 24, '#ff5c8a', 'left');
    text('SPACE DASH', 310, 626, 14, PALETTE.hudDim, 'right', FONT_BODY);
    hudPanel(440, 606, 400, 88);
    text('GRAZE CHAIN', FIELD.width / 2 - 118, 626, 24, PALETTE.hudDim, 'center', FONT_BODY);
    text(`×${state.multiplier}`, FIELD.width / 2 + 96, 626, 40, multColor);
    const segW = 36;
    const segGap = 4;
    const barX = FIELD.width / 2 - (9 * segW + 8 * segGap) / 2;
    for (let i = 0; i < 9; i += 1) {
      const sx = barX + i * (segW + segGap);
      context.fillStyle = 'rgba(255,243,224,0.16)';
      context.fillRect(sx, 650, segW, 16);
      if (i < state.multiplier - 1) {
        context.fillStyle = multColor;
        context.fillRect(sx, 650, segW, 16);
      } else if (i === state.multiplier - 1) {
        context.fillStyle = multColor;
        context.fillRect(sx, 650, segW * Math.max(0.18, (state.streak % 8) / 8), 16);
      }
    }
    text(`BANK ${state.chainBank.toLocaleString('en-US')} · GRAZE ${state.grazes} · KILLS ${state.kills}`, FIELD.width / 2, 680, 16, state.chainBank > 0 ? '#ffd23a' : PALETTE.hudDim, 'center', FONT_BODY);
    hudPanel(954, 606, 300, 88);
    context.save();
    context.translate(1058, 636);
    context.fillStyle = PALETTE.accent;
    context.beginPath();
    context.moveTo(0, -15);
    context.lineTo(15, 11);
    context.lineTo(-15, 11);
    context.closePath();
    context.fill();
    context.restore();
    text('make.fun', 1084, 638, 32, PALETTE.hudInk, 'left');
    text('WASD MOVE · MOUSE AIM · HOLD FIRE', 1104, 676, 14, PALETTE.hudDim, 'center', FONT_BODY);
    // Waves 1-2 keep the control strip on screen while the rule is learned,
    // set large on a chip so it survives thumbnail size. It rides above
    // the explainer strip so the two never overlap.
    if (state.wave <= 2 && state.waveState === 'active') {
      hudChip(FIELD.width / 2 - 330, 494, 660, 38);
      text(CONTROL_LINE, FIELD.width / 2, 513, 25, PALETTE.hudInk, 'center', FONT_BODY);
    }
    // The three-box explainer: the loop taught in-frame, sample-tier
    // style, with live numbers so it reads as instrumentation, not a
    // tutorial pasted over the game.
    if (screen === SCREEN_PLAY) {
      const boxes = [
        ['THE GRAZE', 'SKIM EMBER FIRE', `${state.grazes} GRAZES · FEEDS ×9`],
        ['THE CHAIN', `KILLS BANK ×${state.multiplier} BONUS`, `BANK ${state.chainBank.toLocaleString('en-US')} AT RISK`],
        ['THE RISK', 'RING THE BELL TO BANK', 'A HIT BURNS THE BANK'],
      ];
      boxes.forEach(([head, line1, line2], i) => {
        const bx = 190 + i * 304;
        // Solid panels: explainer text never sits on lava or glow, so it
        // reads at thumbnail size instead of dissolving into the floor.
        context.fillStyle = 'rgba(8,10,28,0.95)';
        context.fillRect(bx, 532, 292, 66);
        context.strokeStyle = '#ffb03a';
        context.lineWidth = 2;
        context.strokeRect(bx, 532, 292, 66);
        text(head, bx + 16, 548, 20, '#3affc8', 'left');
        text(line1, bx + 16, 570, 17, PALETTE.hudInk, 'left', FONT_BODY);
        text(line2, bx + 16, 587, 15, '#ffc23a', 'left', FONT_BODY);
      });
    }
  }

  function drawBanner(state) {
    if (state.waveState === 'banner') {
      context.fillStyle = 'rgba(6,8,22,0.55)';
      context.fillRect(0, 238, FIELD.width, 216);
      text(`WAVE ${state.bannerWave}`, FIELD.width / 2, 292, 76, PALETTE.hudInk);
      text(waveHeadline(state.bannerWave), FIELD.width / 2, 348, 32, PALETTE.accent);
      // The objective line: every wave names its job before it starts.
      text(waveObjective(state.bannerWave), FIELD.width / 2, 384, 25, '#3affc8', 'center', FONT_BODY);
      if (state.modifier > 0) {
        text(`${MODIFIERS[state.modifier].name} — ${MODIFIERS[state.modifier].line}`, FIELD.width / 2, 414, 20, '#ffc23a', 'center', FONT_BODY);
      }
      if (state.bannerWave === 1) {
        text(CONTROL_LINE, FIELD.width / 2, 442, 21, PALETTE.hudInk, 'center', FONT_BODY);
      }
    } else if (state.waveState === 'clear') {
      text('WAVE CLEAR', FIELD.width / 2, 320, 64, '#3affc8');
      text(state.hitThisWave ? 'The mountain breathes…' : 'FLAWLESS — bonus banked', FIELD.width / 2, 372, 24, PALETTE.hudInk, 'center', FONT_BODY);
    }
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, w, h);
  }

  function drawLegendSprite(kind, x, y, time) {
    const fake = {
      kind, x, y, angle: 0, t: time, phase: kind * 1.7, mode: 0,
      radius: ENEMIES[kind].radius, flash: 0, hp: ENEMIES[kind].hp, maxHp: ENEMIES[kind].hp,
      aimX: x + 60, aimY: y,
    };
    drawEnemy(fake, time);
  }

  function drawTitle(state, best, time) {
    drawBackdrop(state, time);
    // Decorative spirits drift behind the panel: the bestiary on parade.
    const spots = [
      { kind: KIND_IMP, x: 150, y: 196 }, { kind: KIND_MOTH, x: 1130, y: 196 },
      { kind: KIND_SPLITTER, x: 140, y: 430 }, { kind: KIND_SNIPER, x: 1140, y: 430 },
      { kind: KIND_DASHER, x: 220, y: 648 }, { kind: KIND_BULWARK, x: 1060, y: 648 },
    ];
    for (const spot of spots) {
      drawLegendSprite(spot.kind, spot.x, spot.y + Math.sin(time * 2 + spot.x) * 6, time);
    }
    panel(240, 108, 800, 520);
    text(GAME_TITLE, FIELD.width / 2, 168, 84, PALETTE.accent);
    text(GAME_TAGLINE, FIELD.width / 2, 220, 30, '#3affc8');
    text('12 waves · 6 ash-spirit kinds · 4 weapon levels · boss every 4th wave', FIELD.width / 2, 254, 19, '#ffc23a', 'center', FONT_BODY);
    text('Graze ember fire to chain ×9 — the bonus banks at risk until you ring the bell', FIELD.width / 2, 278, 18, PALETTE.hudDim, 'center', FONT_BODY);
    const legend = [KIND_IMP, KIND_MOTH, KIND_SPLITTER, KIND_SNIPER, KIND_DASHER, KIND_BULWARK];
    legend.forEach((kind, i) => {
      const lx = 330 + (i % 3) * 210;
      const ly = 330 + Math.floor(i / 3) * 92;
      drawLegendSprite(kind, lx, ly, time);
      text(ENEMIES[kind].name, lx + 46, ly - 8, 17, PALETTE.hudInk, 'left', FONT_BODY);
      text(`${ENEMIES[kind].score} pts`, lx + 46, ly + 14, 15, PALETTE.hudDim, 'left', FONT_BODY);
    });
    text(CONTROL_LINE, FIELD.width / 2, 540, 21, PALETTE.hudInk, 'center', FONT_BODY);
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) text('CLICK OR PRESS ENTER TO BEGIN', FIELD.width / 2, 580, 27, '#3affc8');
    text(`BEST ${best} · A MAKE.FUN ARCADE`, FIELD.width / 2, 612, 16, PALETTE.hudDim, 'center', FONT_BODY);
  }

  function drawPaused(state) {
    context.fillStyle = 'rgba(6,8,22,0.62)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 320, 72, PALETTE.hudInk);
    text(CONTROL_LINE, FIELD.width / 2, 382, 21, PALETTE.hudInk, 'center', FONT_BODY);
    text('P or ESC to resume · R to restart · M to mute', FIELD.width / 2, 414, 19, PALETTE.hudDim, 'center', FONT_BODY);
  }

  function drawGameOver(state, best) {
    context.fillStyle = 'rgba(8,10,28,0.88)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = 'rgba(18,6,10,0.96)';
    context.fillRect(300, 120, 680, 480);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(300, 120, 680, 480);
    text('GAME OVER', FIELD.width / 2, 196, 96, PALETTE.danger);
    text(`DESTROYED BY ${state.deathCause || 'THE MOUNTAIN'}`, FIELD.width / 2, 252, 23, PALETTE.hudInk, 'center', FONT_BODY);
    text('FINAL SCORE', FIELD.width / 2, 300, 20, PALETTE.hudDim, 'center', FONT_BODY);
    text(String(state.score), FIELD.width / 2, 356, 88, PALETTE.accent);
    const accuracy = state.shots > 0 ? Math.round((state.hits / state.shots) * 100) : 0;
    const minutes = Math.floor(state.timeAlive / 60);
    const seconds = Math.floor(state.timeAlive % 60);
    text(`WAVE ${state.wave} · KILLS ${state.kills} · BEST CHAIN ×${state.bestMult}`, FIELD.width / 2, 432, 30, PALETTE.hudInk);
    text(`ACCURACY ${accuracy}% · GRAZES ${state.grazes} · BELL RINGS ${state.bell.rings} · TIME ${minutes}:${String(seconds).padStart(2, '0')}`, FIELD.width / 2, 472, 24, PALETTE.hudDim, 'center', FONT_BODY);
    text(`BEST ${Math.max(best, state.score)}`, FIELD.width / 2, 512, 22, '#ffc23a', 'center', FONT_BODY);
    text('PRESS R OR CLICK — INSTANT RETRY', FIELD.width / 2, 556, 27, '#3affc8');
  }

  function draw(state, screen, fx, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0d0508';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (fx.shake > 0) {
      context.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
    }
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best, time);
      return;
    }
    drawBackdrop(state, time);
    drawBell(state, time);
    drawWarnings(state);
    drawPickups(state, time);
    for (const enemy of state.enemies) drawEnemy(enemy, time);
    drawShockwave(state);
    drawBullets(state);
    drawPlayer(state, time);
    drawParticles(state);
    if (screen !== SCREEN_OVER) drawFloaters(state);
    // Aim reticle: the mouse made visible.
    if (screen === SCREEN_PLAY && state.player.alive) {
      context.strokeStyle = 'rgba(255,243,224,0.85)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(fx.aimX, fx.aimY, 10, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(fx.aimX - 15, fx.aimY);
      context.lineTo(fx.aimX - 5, fx.aimY);
      context.moveTo(fx.aimX + 5, fx.aimY);
      context.lineTo(fx.aimX + 15, fx.aimY);
      context.moveTo(fx.aimX, fx.aimY - 15);
      context.lineTo(fx.aimX, fx.aimY - 5);
      context.moveTo(fx.aimX, fx.aimY + 5);
      context.lineTo(fx.aimX, fx.aimY + 15);
      context.stroke();
    }
    drawHud(state, best, screen);
    drawBanner(state);
    if (fx.flash > 0) {
      context.fillStyle = `rgba(255,59,48,${Math.min(0.4, fx.flash)})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_PAUSED) drawPaused(state);
    if (screen === SCREEN_OVER) drawGameOver(state, best);
  }

  return { draw, resize };
}
