// particles.js — dust, chips, sparks, smoke, fire and confetti.
// Pure canvas drawing, no images, no assets.

export class Particles {
  constructor() {
    this.list = [];
  }

  get count() {
    return this.list.length;
  }

  spawn(p) {
    if (this.list.length > 420) this.list.splice(0, this.list.length - 420);
    this.list.push({
      x: p.x, y: p.y,
      vx: p.vx || 0, vy: p.vy || 0,
      life: p.life || 0.6, maxLife: p.life || 0.6,
      size: p.size || 4,
      color: p.color || '#fff',
      kind: p.kind || 'dot', // dot | chip | smoke | spark | confetti | ring
      rot: p.rot || 0, vr: p.vr || 0,
      gravity: p.gravity ?? 300,
    });
  }

  dust(x, y, n, strength) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 20 + Math.random() * 60 * Math.min(strength / 300, 1.5);
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
        life: 0.4 + Math.random() * 0.5, size: 3 + Math.random() * 5,
        color: 'rgba(190,175,150,0.85)', kind: 'dot', gravity: 120,
      });
    }
  }

  chips(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 160;
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80,
        life: 0.5 + Math.random() * 0.6, size: 2 + Math.random() * 4,
        color: color || '#c98f4e', kind: 'chip',
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 14, gravity: 700,
      });
    }
  }

  explosion(x, y) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 420;
      const hot = ['#ffd23f', '#ff9f1c', '#ff5714', '#fff3b0'][i % 4];
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.25 + Math.random() * 0.45, size: 4 + Math.random() * 8,
        color: hot, kind: 'dot', gravity: 240,
      });
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 200 + Math.random() * 500;
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.3 + Math.random() * 0.4, size: 2, color: '#ffe66d',
        kind: 'spark', gravity: 500,
      });
    }
    for (let i = 0; i < 10; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 50,
        life: 0.9 + Math.random() * 0.8, size: 10 + Math.random() * 14,
        color: 'rgba(90,80,75,0.55)', kind: 'smoke', gravity: -60,
      });
    }
    this.spawn({ x, y, life: 0.35, size: 8, color: 'rgba(255,220,120,0.9)', kind: 'ring', gravity: 0 });
  }

  confetti(x, y, n) {
    const colors = ['#ff5d8f', '#ffd23f', '#4ecdc4', '#7b61ff', '#ff9f1c', '#6ee66e'];
    for (let i = 0; i < (n || 60); i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
      const s = 180 + Math.random() * 320;
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 1.2 + Math.random() * 1.1, size: 3 + Math.random() * 4,
        color: colors[i % colors.length], kind: 'confetti',
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 16, gravity: 420,
      });
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - 0.6 * dt;
      p.rot += p.vr * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(ctx) {
    for (const p of this.list) {
      const t = Math.max(p.life / p.maxLife, 0);
      ctx.save();
      ctx.globalAlpha = p.kind === 'smoke' ? t * 0.8 : t;
      if (p.kind === 'chip' || p.kind === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4 * t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + (1 - t) * 130, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1 + (1 - t) * 1.6 : t), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
