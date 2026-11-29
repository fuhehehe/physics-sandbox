// input.js — mouse + keyboard: spawn tools, grab-and-throw with a spring,
// plank aiming by dragging, eraser, and the keyboard shortcuts.

export class InputController {
  constructor(canvas, yard, sound, hooks) {
    this.canvas = canvas;
    this.yard = yard;
    this.sound = sound;
    this.hooks = hooks; // { onToolUsed(), getTool(), setTool(id) }
    this.mouse = { x: 0, y: 0, down: false };
    this.grabbed = null;
    this.grabOffset = { x: 0, y: 0 };
    this.spawnStart = null; // { x, y } while aiming a spawn
    this.drag = null; // { gx, gy, mx, my } for the renderer
    this.attach();
  }

  toLogical(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * (1280 / rect.width),
      y: (clientY - rect.top) * (720 / rect.height),
    };
  }

  attach() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointerleave', () => this.onUp(null));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  onDown(e) {
    this.sound.ensure();
    const p = this.toLogical(e.clientX, e.clientY);
    this.mouse = { x: p.x, y: p.y, down: true };
    const tool = this.hooks.getTool();

    if (tool === 'eraser') {
      this.yard.eraseAt(p.x, p.y);
      return;
    }
    if (tool === 'tnt') {
      // click TNT to light it, click empty ground to place it
      const b = this.yard.world.bodyAt(p.x, p.y);
      if (b && b.kind === 'tnt') { this.yard.lightTnt(b); return; }
    }
    if (tool === 'spring') {
      // click a body to anchor, click a second one to link them
      const hit = this.yard.world.bodyAt(p.x, p.y);
      if (hit) this.yard.attachSpring(hit);
      else this.yard.cancelSpring();
      return;
    }
    // grabbing a body always wins over spawning
    const hit = this.yard.world.bodyAt(p.x, p.y);
    if (hit) {
      this.grabbed = hit;
      hit.wake();
      hit.grabbed = true;
      this.grabOffset = { x: hit.x - p.x, y: hit.y - p.y };
      this.drag = { gx: hit.x, gy: hit.y, mx: p.x, my: p.y };
      return;
    }
    if (tool !== 'hand') {
      this.spawnStart = { x: p.x, y: p.y };
    }
  }

  onMove(e) {
    const p = this.toLogical(e.clientX, e.clientY);
    this.mouse = { x: p.x, y: p.y, down: this.mouse.down };
    if (this.drag && this.grabbed) {
      this.drag.mx = p.x;
      this.drag.my = p.y;
    }
    if (this.yard.springPending) {
      this.yard.springPreview = {
        ax: this.yard.springPending.x, ay: this.yard.springPending.y,
        mx: p.x, my: p.y,
      };
    }
  }

  onUp(e) {
    if (e) {
      const p = this.toLogical(e.clientX, e.clientY);
      this.mouse = { x: p.x, y: p.y, down: false };
    } else {
      this.mouse.down = false;
    }
    if (this.grabbed) {
      this.grabbed.grabbed = false;
      this.grabbed = null;
      this.drag = null;
      return;
    }
    if (this.spawnStart) {
      const tool = this.hooks.getTool();
      const s = this.spawnStart;
      const p = e ? this.toLogical(e.clientX, e.clientY) : this.mouse;
      let angle = 0;
      if (tool === 'plank' || tool === 'fan') {
        const dx = p.x - s.x, dy = p.y - s.y;
        if (Math.hypot(dx, dy) > 12) angle = Math.atan2(dy, dx);
      }
      this.yard.spawn(tool, s.x, s.y, angle);
      this.hooks.onToolUsed();
      this.spawnStart = null;
    }
  }

  // called every frame from the main loop: pull the grabbed body to the mouse
  updateGrab(dt) {
    if (!this.grabbed) return;
    const b = this.grabbed;
    const tx = this.mouse.x + this.grabOffset.x;
    const ty = this.mouse.y + this.grabOffset.y;
    const k = 14;
    b.vx = (tx - b.x) * k;
    b.vy = (ty - b.y) * k;
    const cap = 1400;
    b.vx = Math.max(-cap, Math.min(cap, b.vx));
    b.vy = Math.max(-cap, Math.min(cap, b.vy));
    b.angVel *= 0.9;
    if (this.drag) { this.drag.gx = b.x; this.drag.gy = b.y; }
  }

  ghostFor(tool) {
    if (this.spawnStart || tool === 'hand' || tool === 'eraser') return null;
    const m = this.mouse;
    if (m.x < 0 || m.y < 0) return null;
    switch (tool) {
      case 'ball': return { shape: 'circle', x: m.x, y: m.y, r: 20, color: '#ff5d5d' };
      case 'crate': return { shape: 'poly', x: m.x, y: m.y, w: 52, h: 52, angle: 0, color: '#c98f4e' };
      case 'plank': return { shape: 'poly', x: m.x, y: m.y, w: 132, h: 16, angle: 0, color: '#b07a3e' };
      case 'wheel': return { shape: 'circle', x: m.x, y: m.y, r: 30, color: '#3a3f4a' };
      case 'boulder': return { shape: 'circle', x: m.x, y: m.y, r: 42, color: '#8d929c' };
      case 'tnt': return { shape: 'poly', x: m.x, y: m.y, w: 44, h: 44, angle: 0, color: '#d92626' };
      case 'pin': return { shape: 'circle', x: m.x, y: m.y, r: 12, color: '#c7ccd6' };
      case 'fan': return { shape: 'circle', x: m.x, y: m.y, r: 26, color: '#3aa7ff' };
      case 'ice': return { shape: 'circle', x: m.x, y: m.y, r: 20, color: '#bfe8ff' };
      case 'glass': return { shape: 'poly', x: m.x, y: m.y, w: 64, h: 10, angle: 0, color: '#bfe8ff' };
      case 'spring': return null; // the preview line stands in for it
      default: return null;
    }
  }

  onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const tools = ['hand', 'ball', 'crate', 'plank', 'wheel', 'boulder', 'tnt', 'pin', 'eraser', 'fan', 'spring', 'ice', 'glass'];
    if (e.key === '0') {
      this.hooks.setTool(tools[9]);
      return;
    }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9) {
      this.hooks.setTool(tools[n - 1]);
      return;
    }
    switch (e.key.toLowerCase()) {
      case ' ': e.preventDefault(); this.hooks.togglePause(); break;
      case 'c': this.hooks.clearYard(); break;
      case 'e': this.hooks.detonate(); break;
      case 'g': this.hooks.flipGravity(); break;
      case 'm': this.hooks.toggleMute(); break;
      case 's': this.hooks.toggleSlowMo(); break;
    }
  }
}
