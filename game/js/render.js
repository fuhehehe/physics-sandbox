// render.js — draws the yard: sky, hills, ground, bodies with material
// texture, the star line, the green pad, particles and the spawn ghost.
// All art is drawn with canvas paths and gradients; no image assets.

import { FLOOR_Y, GAP_X0, GAP_X1, PAD, STAR_Y, WORLD_H, WORLD_W } from './world.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.clouds = [
      { x: 120, y: 90, s: 1.1, v: 6 },
      { x: 520, y: 60, s: 0.8, v: 9 },
      { x: 900, y: 110, s: 1.3, v: 5 },
      { x: 1150, y: 55, s: 0.7, v: 11 },
    ];
  }

  draw(yard, particles, ghost, drag, time) {
    const ctx = this.ctx;
    ctx.save();
    if (yard.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * yard.shake, (Math.random() - 0.5) * yard.shake);
    }
    this.drawSky(ctx, time);
    this.drawGround(ctx);
    this.drawStarLine(ctx, yard, time);
    this.drawPad(ctx, time);
    for (const b of yard.world.bodies) {
      if (b.static && (b.kind === 'floor' || b.kind === 'wall')) continue;
      this.drawBody(ctx, b, time);
    }
    this.drawSprings(ctx, yard);
    particles.draw(ctx);
    if (ghost) this.drawGhost(ctx, ghost);
    if (drag) this.drawDrag(ctx, drag);
    ctx.restore();
  }

  drawSky(ctx, time) {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    g.addColorStop(0, '#6db9f2');
    g.addColorStop(0.55, '#a8dcf5');
    g.addColorStop(1, '#eef9ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // sun
    ctx.save();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(1120, 95, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,63,0.5)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 0.05;
      ctx.beginPath();
      ctx.moveTo(1120 + Math.cos(a) * 56, 95 + Math.sin(a) * 56);
      ctx.lineTo(1120 + Math.cos(a) * 72, 95 + Math.sin(a) * 72);
      ctx.stroke();
    }
    ctx.restore();

    // drifting clouds
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const c of this.clouds) {
      const x = ((c.x + time * c.v) % (WORLD_W + 220)) - 110;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 52 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 34 * c.s, c.y + 6, 36 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 36 * c.s, c.y + 7, 30 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // distant hills
    ctx.fillStyle = '#8fc97e';
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    for (let x = 0; x <= WORLD_W; x += 16) {
      ctx.lineTo(x, FLOOR_Y - 46 - Math.sin(x * 0.006 + 1.2) * 26);
    }
    ctx.lineTo(WORLD_W, FLOOR_Y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6fb365';
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    for (let x = 0; x <= WORLD_W; x += 16) {
      ctx.lineTo(x, FLOOR_Y - 18 - Math.sin(x * 0.011 + 4) * 14);
    }
    ctx.lineTo(WORLD_W, FLOOR_Y);
    ctx.closePath();
    ctx.fill();
  }

  drawGround(ctx) {
    // dirt body with a grass cap, split by the gap
    for (const [x0, x1] of [[0, GAP_X0], [GAP_X1, WORLD_W]]) {
      const g = ctx.createLinearGradient(0, FLOOR_Y, 0, WORLD_H);
      g.addColorStop(0, '#9c6b3f');
      g.addColorStop(1, '#6e4525');
      ctx.fillStyle = g;
      ctx.fillRect(x0, FLOOR_Y, x1 - x0, WORLD_H - FLOOR_Y);
      // dirt speckles
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let x = x0 + 12; x < x1; x += 34) {
        ctx.beginPath();
        ctx.arc(x, FLOOR_Y + 22 + ((x * 7) % 26), 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#5da24a';
      ctx.fillRect(x0, FLOOR_Y, x1 - x0, 10);
      ctx.fillStyle = '#79c25f';
      ctx.fillRect(x0, FLOOR_Y, x1 - x0, 4);
    }
    // the pit under the gap
    const pg = ctx.createLinearGradient(0, FLOOR_Y, 0, WORLD_H);
    pg.addColorStop(0, '#241a12');
    pg.addColorStop(1, '#120d08');
    ctx.fillStyle = pg;
    ctx.fillRect(GAP_X0, FLOOR_Y, GAP_X1 - GAP_X0, WORLD_H - FLOOR_Y);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE GAP', (GAP_X0 + GAP_X1) / 2, FLOOR_Y + 34);
  }

  drawStarLine(ctx, yard, time) {
    const pulse = 0.55 + Math.sin(time * 3) * 0.25;
    ctx.save();
    ctx.strokeStyle = `rgba(255,210,63,${pulse})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(0, STAR_Y);
    ctx.lineTo(WORLD_W, STAR_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    // star badge at the left
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2;
    this.star(ctx, 46, STAR_Y, 16, time * 0.4);
    ctx.fillStyle = '#5a4300';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STAR LINE — stack past here!', 70, STAR_Y + 4);
    ctx.restore();
    // best-height flag at the highest point anything has reached
    if (yard.bestHeight !== null && yard.bestHeight < FLOOR_Y - 30) {
      ctx.save();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(60, yard.bestHeight - 14);
      ctx.lineTo(60, yard.bestHeight + 4);
      ctx.lineTo(70, yard.bestHeight - 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('BEST', 74, yard.bestHeight + 2);
      ctx.restore();
    }
  }

  star(ctx, x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawPad(ctx, time) {
    const glow = 0.5 + Math.sin(time * 4) * 0.2;
    ctx.save();
    ctx.fillStyle = `rgba(46,204,113,${0.35 + glow * 0.25})`;
    ctx.fillRect(PAD.x0, PAD.y - 8, PAD.x1 - PAD.x0, 8);
    ctx.strokeStyle = '#27ae60';
    ctx.lineWidth = 3;
    ctx.strokeRect(PAD.x0, PAD.y - 8, PAD.x1 - PAD.x0, 8);
    ctx.fillStyle = '#1e8449';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GOAL PAD', (PAD.x0 + PAD.x1) / 2, PAD.y - 16);
    ctx.restore();
  }

  drawBody(ctx, b, time) {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.shape === 'circle') {
      this.drawRound(ctx, b, time);
    } else {
      ctx.rotate(b.angle);
      this.drawPoly(ctx, b, time);
    }
    ctx.restore();
    if (b.kind === 'tnt' && b.fuse > 0) this.drawFuse(ctx, b, time);
  }

  drawRound(ctx, b, time) {
    const r = b.radius;
    if (b.kind === 'pin') {
      ctx.fillStyle = '#dfe4ec';
      ctx.strokeStyle = '#8a93a3';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8a93a3';
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (b.kind === 'fan') {
      ctx.fillStyle = '#2f6db3';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1d4a7a';
      ctx.lineWidth = 3;
      ctx.stroke();
      // three blades, spinning, aimed along the body's angle
      ctx.save();
      ctx.rotate(b.angle);
      ctx.fillStyle = '#bfe3ff';
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i / 3) * Math.PI * 2 + time * 7);
        ctx.beginPath();
        ctx.ellipse(r * 0.52, 0, r * 0.42, r * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      ctx.fillStyle = '#dfe4ec';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (b.kind === 'wheel') {
      ctx.fillStyle = '#2f333d';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#565d6b';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, r - 5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#c7ccd6';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a93a3';
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
        ctx.stroke();
      }
      // tread marks so spin reads
      ctx.fillStyle = '#1d2027';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2), 3, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    // ball / boulder: shaded sphere
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
    g.addColorStop(0, lighten(b.color, 0.45));
    g.addColorStop(0.6, b.color);
    g.addColorStop(1, darken(b.color, 0.35));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (b.kind === 'boulder') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (const [dx, dy, s] of [[-0.3, 0.1, 5], [0.25, -0.2, 4], [0.1, 0.35, 6], [0.4, 0.15, 3]]) {
        ctx.beginPath(); ctx.arc(dx * r, dy * r, s, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // shine + seam so rolling reads
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0.4, 2.2); ctx.stroke();
    }
  }

  drawPoly(ctx, b, time) {
    const { w, h } = b;
    if (b.kind === 'glass') {
      ctx.fillStyle = 'rgba(191,232,255,0.55)';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 8, h / 2 - 2);
      ctx.lineTo(w / 2 - 8, -h / 2 + 2);
      ctx.stroke();
      return;
    }
    if (b.kind === 'crown') {
      // flat-bottomed crown: sits stably on the tower, gold with gems
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-20, 12); ctx.lineTo(-20, -8); ctx.lineTo(-10, 2); ctx.lineTo(0, -12);
      ctx.lineTo(10, 2); ctx.lineTo(20, -8); ctx.lineTo(20, 12); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff5d8f';
      ctx.beginPath(); ctx.arc(0, 3, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4ecdc4';
      ctx.beginPath(); ctx.arc(-12, 5, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(12, 5, 2.5, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (b.kind === 'tnt') {
      ctx.fillStyle = '#d92626';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = '#7f1414';
      ctx.lineWidth = 3;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 1);
      ctx.textBaseline = 'alphabetic';
      return;
    }
    // wood: warm fill, grain lines, edge
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, lighten(b.color, 0.2));
    g.addColorStop(1, darken(b.color, 0.18));
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(60,35,10,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(90,55,20,0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -h / 6);
    ctx.lineTo(w / 2 - 4, -h / 6);
    ctx.moveTo(-w / 2 + 4, h / 6);
    ctx.lineTo(w / 2 - 4, h / 6);
    ctx.stroke();
    if (b.kind === 'crate') {
      ctx.strokeStyle = 'rgba(60,35,10,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, h / 2);
      ctx.moveTo(w / 2, -h / 2); ctx.lineTo(-w / 2, h / 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(60,35,10,0.6)';
      for (const [cx, cy] of [[-w / 2 + 7, -h / 2 + 7], [w / 2 - 7, -h / 2 + 7], [-w / 2 + 7, h / 2 - 7], [w / 2 - 7, h / 2 - 7]]) {
        ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawFuse(ctx, b, time) {
    const fx = b.x + Math.sin(time * 20) * 3;
    const fy = b.y - b.h / 2 - 6;
    ctx.save();
    ctx.strokeStyle = '#5a4300';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - b.h / 2);
    ctx.quadraticCurveTo(b.x + 8, b.y - b.h / 2 - 12, fx, fy);
    ctx.stroke();
    ctx.fillStyle = Math.random() < 0.5 ? '#ffd23f' : '#ff9f1c';
    ctx.beginPath(); ctx.arc(fx, fy, 4 + Math.random() * 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.translate(ghost.x, ghost.y);
    if (ghost.shape === 'circle') {
      ctx.fillStyle = ghost.color;
      ctx.beginPath(); ctx.arc(0, 0, ghost.r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.rotate(ghost.angle);
      ctx.fillStyle = ghost.color;
      ctx.fillRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ghost.x, ghost.y, (ghost.shape === 'circle' ? ghost.r : Math.max(ghost.w, ghost.h) / 2) + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  drawDrag(ctx, drag) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(drag.gx, drag.gy);
    ctx.lineTo(drag.mx, drag.my);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(drag.mx, drag.my, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7b61ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  drawSprings(ctx, yard) {
    ctx.save();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.5;
    for (const s of yard.springs) {
      if (!s.a || !s.b || s.a.dead || s.b.dead) continue;
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      const d = Math.hypot(dx, dy);
      if (d < 1) continue;
      const px = -dy / d, py = dx / d;
      const segs = 8;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const off = (i === 0 || i === segs) ? 0 : (i % 2 === 0 ? 6 : -6);
        const x = s.a.x + dx * t + px * off;
        const y = s.a.y + dy * t + py * off;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (yard.springPreview) {
      const p = yard.springPreview;
      ctx.strokeStyle = 'rgba(255,210,63,0.8)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(p.ax, p.ay);
      ctx.lineTo(p.mx, p.my);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lighten(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${Math.round(r + (255 - r) * amt)},${Math.round(g + (255 - g) * amt)},${Math.round(b + (255 - b) * amt)})`;
}

function darken(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${Math.round(r * (1 - amt))},${Math.round(g * (1 - amt))},${Math.round(b * (1 - amt))})`;
}
