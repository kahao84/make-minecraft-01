// The on-canvas HUD: hearts, sky-gems, the gravity-flip clock, altitude and compass, the hotbar,
// and the short messages that tell the climber what just happened.

import {
  BLOCKS, FLIP_PERIOD, GEM_TOTAL, HOTBAR, HOTBAR_GAP, HOTBAR_SIZE, HOTBAR_Y, LIVES, TILE, VIEW_H, VIEW_W,
} from './config.js';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.fillStyle = 'rgba(8, 15, 28, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 240, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function heart(ctx, x, y, size, filled, ghost = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.bezierCurveTo(-11, 6, -10, -4, -5, -5);
  ctx.bezierCurveTo(-2, -5.6, 0, -2.5, 0, -1);
  ctx.bezierCurveTo(0, -2.5, 2, -5.6, 5, -5);
  ctx.bezierCurveTo(10, -4, 11, 6, 0, 14);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff6b8f' : ghost ? 'rgba(255,140,170,0.25)' : 'rgba(255,255,255,0.12)';
  ctx.fill();
  if (filled) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-3, 0, 2.2, 1.6, -0.5, 0, 6.3);
    ctx.fill();
  }
  ctx.strokeStyle = filled ? 'rgba(255,210,225,0.85)' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function gemIcon(ctx, x, y, size, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  const s = size / 2;
  const grad = ctx.createLinearGradient(-s, -s, s, s);
  grad.addColorStop(0, '#ffd2f5');
  grad.addColorStop(0.5, '#ff8fe3');
  grad.addColorStop(1, '#b95cff');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s, 0);
  ctx.lineTo(0, s);
  ctx.lineTo(-s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.45, -s * 0.1);
  ctx.lineTo(0, s * 0.1);
  ctx.lineTo(-s * 0.45, -s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawHud(ctx, game) {
  const run = game.run;
  ctx.save();
  ctx.textBaseline = 'middle';

  // Hearts and gems, top left.
  panel(ctx, 24, 22, 236, 74);
  for (let i = 0; i < LIVES; i += 1) {
    heart(ctx, 44 + i * 30, 62, 22, i < run.lives, i === run.lives);
  }
  gemIcon(ctx, 158, 62, 20, 1);
  ctx.fillStyle = '#ffe6fa';
  ctx.font = '700 22px system-ui, "Segoe UI", sans-serif';
  ctx.fillText(`${run.gems}/${GEM_TOTAL}`, 176, 63);
  ctx.fillStyle = 'rgba(200, 220, 245, 0.6)';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('SKY-GEMS', 176, 45);

  // Altitude, gravity and seed, top right.
  panel(ctx, VIEW_W - 24 - 250, 22, 250, 74);
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(200, 220, 245, 0.6)';
  ctx.fillText('ALTITUDE', VIEW_W - 250, 42);
  ctx.fillStyle = '#eaf5ff';
  ctx.font = '700 22px system-ui, sans-serif';
  const alt = Math.round(game.world.h - game.player.cy);
  ctx.fillText(`${alt} m`, VIEW_W - 250, 65);
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(200, 220, 245, 0.6)';
  ctx.fillText(`SEED ${game.world.seed}`, VIEW_W - 160, 42);
  ctx.fillStyle = 'rgba(230, 245, 255, 0.85)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(game.gravity > 0 ? 'GRAVITY DOWN' : 'GRAVITY UP', VIEW_W - 160, 65);

  // Gravity arrow disc.
  const ax = VIEW_W - 74;
  const ay = 124;
  ctx.beginPath();
  ctx.arc(ax, ay, 26, 0, 6.3);
  ctx.fillStyle = 'rgba(8, 15, 28, 0.72)';
  ctx.fill();
  ctx.strokeStyle = game.gravity > 0 ? 'rgba(143,240,255,0.55)' : 'rgba(255,170,120,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.save();
  ctx.translate(ax, ay);
  if (game.gravity < 0) ctx.rotate(Math.PI);
  ctx.strokeStyle = '#8ff0ff';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(0, 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.lineTo(0, 12);
  ctx.lineTo(7, 4);
  ctx.stroke();
  ctx.restore();

  // The flip clock, top centre.
  drawFlipClock(ctx, game);

  // Pack counters and mode, bottom left — lifted under the hearts on touch screens, where the
  // on-screen movement pad covers the usual bottom-left corner.
  const statsY = game.touch ? 106 : VIEW_H - 78;
  panel(ctx, 24, statsY, 224, 56);
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(200,220,245,0.6)';
  ctx.fillText('MINED', 42, statsY + 18);
  ctx.fillText('PLACED', 142, statsY + 18);
  ctx.fillStyle = '#eaf5ff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(String(run.mined), 42, statsY + 38);
  ctx.fillText(String(run.placed), 142, statsY + 38);

  // Hotbar, bottom centre.
  drawHotbar(ctx, game);

  // Message toast under the flip clock.
  if (game.message && game.messageTime > 0) {
    const alpha = Math.min(1, game.messageTime * 2.2);
    ctx.globalAlpha = alpha;
    ctx.font = '600 16px system-ui, sans-serif';
    const width = ctx.measureText(game.message).width + 34;
    panel(ctx, VIEW_W / 2 - width / 2, 132, width, 38, 19);
    ctx.fillStyle = '#dff4ff';
    ctx.textAlign = 'center';
    ctx.fillText(game.message, VIEW_W / 2, 152);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  // The goal line, once every gem is in the pack.
  if (run.gems >= GEM_TOTAL) {
    const pulse = 0.6 + 0.4 * Math.sin(game.clock * 3);
    ctx.globalAlpha = pulse;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a9f6ff';
    ctx.fillText('All gems found — reach the Sky Anchor at the centre of the isles', VIEW_W / 2, 190);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  // A muted note and the clock, bottom right. Touch screens use the space for the jump button.
  if (!game.touch) {
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(200,220,245,0.55)';
    ctx.textAlign = 'right';
    ctx.fillText(`${game.sound.muted ? 'MUTED' : 'M MUTE'}  ·  ESC PAUSE  ·  TIME ${formatClock(run.time)}`, VIEW_W - 24, VIEW_H - 26);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawFlipClock(ctx, game) {
  const warning = game.flipTimer >= FLIP_PERIOD - game.flipWarning;
  const remaining = warning ? Math.max(0, FLIP_PERIOD - game.flipTimer) : FLIP_PERIOD - game.flipTimer;
  const frac = Math.min(1, game.flipTimer / FLIP_PERIOD);
  const w = 320;
  const x = VIEW_W / 2 - w / 2;
  const y = 26;

  ctx.globalAlpha = 1;
  panel(ctx, x, y, w, 64, 14);
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillStyle = warning ? '#ffd0a8' : 'rgba(200,220,245,0.6)';
  ctx.fillText('GRAVITY FLIP', x + 16, y + 18);

  ctx.textAlign = 'right';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = warning ? '#ffd0a8' : 'rgba(230,245,255,0.8)';
  ctx.fillText(warning ? `FLIP IN ${Math.ceil(remaining)}` : `IN ${Math.ceil(remaining)}s`, x + w - 16, y + 18);
  ctx.textAlign = 'left';

  const barX = x + 16;
  const barY = y + 32;
  const barW = w - 32;
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, 14, 7);
  ctx.fill();

  const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  if (warning) {
    const pulse = 0.6 + 0.4 * Math.sin(game.clock * 12);
    grad.addColorStop(0, `rgba(255,150,110,${0.85 * pulse})`);
    grad.addColorStop(1, `rgba(255,220,160,${0.9 * pulse})`);
  } else {
    grad.addColorStop(0, '#3fc9e8');
    grad.addColorStop(1, '#b79bff');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(barX, barY, Math.max(8, barW * frac), 14, 7);
  ctx.fill();

  ctx.fillStyle = warning ? 'rgba(255,214,180,0.85)' : 'rgba(230,245,255,0.5)';
  ctx.font = '600 9px system-ui, sans-serif';
  ctx.fillText(warning ? 'BRACE FOR THE FLIP' : '40s CYCLE · 5s WARNING', barX, y + 58);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(230,245,255,0.45)';
  ctx.fillText(game.gravity > 0 ? 'FALLING DOWN' : 'FALLING UP', x + w - 16, y + 58);
  ctx.textAlign = 'left';
}

function drawHotbar(ctx, game) {
  const slots = HOTBAR.length;
  const size = HOTBAR_SIZE;
  const gap = HOTBAR_GAP;
  const total = slots * size + (slots - 1) * gap;
  const x0 = VIEW_W / 2 - total / 2;
  const y = HOTBAR_Y;
  for (let i = 0; i < slots; i += 1) {
    const id = HOTBAR[i];
    const block = BLOCKS[id];
    const x = x0 + i * (size + gap);
    const selected = game.run.slot === i;
    ctx.fillStyle = selected ? 'rgba(28, 66, 92, 0.92)' : 'rgba(8, 15, 28, 0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#8ff0ff' : 'rgba(143, 240, 255, 0.16)';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();

    const tex = game.renderer.textures[id]?.[0];
    if (tex) {
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 1;
      ctx.drawImage(tex, x + 12, y + 8, 28, 28);
    }
    const count = game.run.pack[id] ?? 0;
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = count > 0 ? '#eaf5ff' : 'rgba(230,245,255,0.3)';
    ctx.textAlign = 'right';
    ctx.fillText(String(count), x + size - 7, y + size - 11);
    ctx.textAlign = 'left';
    ctx.font = '600 8px system-ui, sans-serif';
    ctx.fillStyle = selected ? 'rgba(180, 240, 255, 0.9)' : 'rgba(200,220,245,0.4)';
    ctx.fillText(String(i + 1), x + 7, y + size - 11);
  }

  // The mode tag, above the hotbar.
  const mode = game.placeMode ? 'PLACING' : 'MINING';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillStyle = game.placeMode ? '#ffc9a3' : 'rgba(180, 235, 255, 0.7)';
  ctx.textAlign = 'center';
  const modeHint = game.touch
    ? `${mode} · HOLD THE SKY · BUILD SWAPS · TAP A SLOT`
    : `${mode} · Q TO SWAP · WHEEL PICKS`;
  ctx.fillText(modeHint, VIEW_W / 2, y - 12);
  ctx.textAlign = 'left';
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** The tile the mouse hovers, in world tile coordinates, plus whether it is in reach. */
export function aimTile(game, mouse) {
  const worldX = (mouse.x - VIEW_W / 2) / game.viewZoom + game.camera.x * TILE;
  const worldY = (mouse.y - VIEW_H / 2) / game.viewZoom + game.camera.y * TILE;
  const tx = Math.floor(worldX / TILE);
  const ty = Math.floor(worldY / TILE);
  const reach = Math.hypot(tx + 0.5 - game.player.cx, ty + 0.5 - game.player.cy);
  return { x: tx, y: ty, reach, inReach: reach <= game.reach };
}
