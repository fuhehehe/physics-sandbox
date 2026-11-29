// world.js — the yard itself: floor, gap, pads, spawn tools, presets,
// TNT fuses and the three challenges. Knows nothing about drawing or input.

import { Body, World, makeBox, makeCircle } from './physics.js';
import { FAN_POWER, FAN_RANGE, SPRING_DAMP, SPRING_K, applyFanForces, applySprings } from './gadgets.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const FLOOR_Y = 660;
export const GAP_X0 = 520;
export const GAP_X1 = 760;
export const STAR_Y = 170;
export const PAD = { x0: 880, x1: 1000, y: FLOOR_Y };
export const MAX_BODIES = 150;

export const TOOLS = [
  { id: 'hand', name: 'Hand', hint: 'Drag bodies around' },
  { id: 'ball', name: 'Ball', hint: 'Click to drop a bouncy ball' },
  { id: 'crate', name: 'Crate', hint: 'Click to drop a wooden crate' },
  { id: 'plank', name: 'Plank', hint: 'Click to drop a plank — drag to aim its angle' },
  { id: 'wheel', name: 'Wheel', hint: 'Click to drop a rolling wheel' },
  { id: 'boulder', name: 'Boulder', hint: 'Click to drop a heavy boulder' },
  { id: 'tnt', name: 'TNT', hint: 'Click to place TNT, then Detonate (or press E)' },
  { id: 'pin', name: 'Pin', hint: 'Click to hammer in a steel pin' },
  { id: 'eraser', name: 'Eraser', hint: 'Click a body to remove it' },
  { id: 'fan', name: 'Fan', hint: 'Place a blower — it pushes everything in front of it', isNew: true },
  { id: 'spring', name: 'Spring', hint: 'Click two bodies to link them with a spring', isNew: true },
  { id: 'ice', name: 'Ice Ball', hint: 'A slippery ice ball — it slides forever', isNew: true },
  { id: 'glass', name: 'Glass', hint: 'A fragile glass pane — shatters on hard hits', isNew: true },
];

const BALL_COLORS = ['#ff5d5d', '#4ecdc4', '#ffd23f', '#7b61ff', '#ff9f1c', '#6ee66e'];

export class Yard {
  constructor(sound, particles) {
    this.sound = sound;
    this.particles = particles;
    this.world = new World(WORLD_W, WORLD_H);
    this.score = 0;
    this.spawned = 0;
    this.shake = 0;
    this.crown = null;
    this.challenges = {
      crown: { name: 'Topple the Crown', done: false, detail: 'Knock the crown off its tower' },
      bridge: { name: 'Bridge Run', done: false, detail: 'Roll a ball onto the green pad across the gap' },
      stack: { name: 'Sky Stack', done: false, detail: 'Stack anything up past the star line' },
    };
    this.stackHold = 0;
    this.fans = []; // { body, range, power, puff }
    this.springs = []; // { a, b, rest, k, damp }
    this.springPending = null; // first anchor body of a spring being placed
    this.springPreview = null; // { ax, ay, mx, my } line while aiming a spring
    this.presetStatics = []; // static bodies a preset placed (cleared with it)
    this.bonusPaid = false;
    this.bestHeight = null; // smallest y any dynamic body has reached
    this.events = []; // recent feed lines for the HUD
    this.buildStatics();
    this.world.onImpact = (a, b, strength, x, y) => this.handleImpact(a, b, strength, x, y);
    this.world.onBodyLost = (body) => {
      if (body.kind === 'crown') this.log('The crown fell into the pit…');
    };
  }

  buildStatics() {
    const w = this.world;
    const floor = (x0, x1) =>
      w.add(makeBox((x0 + x1) / 2, FLOOR_Y + 30, x1 - x0, 60, {
        static: true, kind: 'floor', friction: 0.8, restitution: 0.1,
      }));
    floor(-40, GAP_X0);
    floor(GAP_X1, WORLD_W + 40);
    // pit floor deep under the gap so things that fall in rest out of sight
    w.add(makeBox((GAP_X0 + GAP_X1) / 2, 900, GAP_X1 - GAP_X0 + 80, 40, {
      static: true, kind: 'floor', friction: 0.8,
    }));
    // side walls (invisible, keep everything in the yard)
    w.add(makeBox(-30, WORLD_H / 2, 60, WORLD_H * 2, { static: true, kind: 'wall' }));
    w.add(makeBox(WORLD_W + 30, WORLD_H / 2, 60, WORLD_H * 2, { static: true, kind: 'wall' }));
  }

  log(line) {
    this.events.unshift(line);
    if (this.events.length > 4) this.events.pop();
  }

  dynamicCount() {
    return this.world.bodies.filter((b) => !b.static).length;
  }

  spawn(tool, x, y, angle = 0) {
    if (this.dynamicCount() >= MAX_BODIES) {
      this.log('Yard is full — erase something first');
      return null;
    }
    let body = null;
    const color = BALL_COLORS[this.spawned % BALL_COLORS.length];
    switch (tool) {
      case 'ball':
        body = makeCircle(x, y, 20, { kind: 'ball', color, restitution: 0.72, friction: 0.35, density: 0.9 });
        break;
      case 'crate':
        body = makeBox(x, y, 52, 52, { kind: 'crate', color: '#c98f4e', angle, restitution: 0.08, friction: 0.7 });
        break;
      case 'plank':
        body = makeBox(x, y, 132, 16, { kind: 'plank', color: '#b07a3e', angle, restitution: 0.1, friction: 0.6 });
        break;
      case 'wheel':
        body = makeCircle(x, y, 30, { kind: 'wheel', color: '#3a3f4a', restitution: 0.35, friction: 0.25, density: 1.1 });
        break;
      case 'boulder':
        body = makeCircle(x, y, 42, { kind: 'boulder', color: '#8d929c', restitution: 0.12, friction: 0.85, density: 2.6 });
        break;
      case 'tnt':
        body = makeBox(x, y, 44, 44, { kind: 'tnt', color: '#d92626', angle, restitution: 0.1, friction: 0.6, fuse: 0 });
        break;
      case 'pin':
        body = makeCircle(x, y, 12, { kind: 'pin', color: '#c7ccd6', static: true, restitution: 0.3, friction: 0.4 });
        break;
      case 'fan':
        body = makeCircle(x, y, 26, { kind: 'fan', color: '#3aa7ff', static: true, angle, restitution: 0.2, friction: 0.4 });
        break;
      case 'ice':
        body = makeCircle(x, y, 20, { kind: 'ice', color: '#bfe8ff', restitution: 0.55, friction: 0.03, density: 0.9 });
        break;
      case 'glass':
        body = makeBox(x, y, 64, 10, { kind: 'glass', color: '#bfe8ff', angle, fragile: true, breakAt: 420, restitution: 0.15, friction: 0.4 });
        break;
      default:
        return null;
    }
    this.world.add(body);
    if (tool === 'fan') this.fans.push({ body, range: FAN_RANGE, power: FAN_POWER, puff: 0 });
    this.spawned++;
    this.sound.pop();
    return body;
  }

  attachSpring(body) {
    if (!this.springPending) {
      this.springPending = body;
      this.springPreview = { ax: body.x, ay: body.y, mx: body.x, my: body.y };
      this.log('Spring anchored — click a second body');
      return;
    }
    if (this.springPending === body) {
      this.springPending = null;
      this.springPreview = null;
      return;
    }
    const rest = Math.hypot(body.x - this.springPending.x, body.y - this.springPending.y);
    this.springs.push({ a: this.springPending, b: body, rest, k: SPRING_K, damp: SPRING_DAMP });
    this.springPending = null;
    this.springPreview = null;
    this.sound.pop();
    this.log('Spring linked!');
  }

  cancelSpring() {
    this.springPending = null;
    this.springPreview = null;
  }

  applyGadgets(dt) {
    applyFanForces(this, dt);
    applySprings(this, dt);
  }

  eraseAt(x, y) {
    const b = this.world.bodyAt(x, y);
    if (b) {
      this.particles.chips(b.x, b.y, 8, b.color);
      this.world.remove(b);
      this.springs = this.springs.filter((s) => s.a !== b && s.b !== b);
      if (this.springPending === b) { this.springPending = null; this.springPreview = null; }
      this.sound.pop();
      return true;
    }
    // fans are static, so bodyAt never returns them — check them directly
    for (const f of this.fans) {
      if (f.body.pointInside(x, y)) {
        this.particles.chips(f.body.x, f.body.y, 8, '#3aa7ff');
        this.world.remove(f.body);
        this.fans.splice(this.fans.indexOf(f), 1);
        this.sound.pop();
        return true;
      }
    }
    return false;
  }

  handleImpact(a, b, strength, x, y) {
    this.sound.thud(strength);
    if (strength > 500) this.particles.dust(x, y, 6, strength);
    for (const body of [a, b]) {
      if (strength > 700 && body.kind === 'plank') this.particles.chips(x, y, 4, '#c98f4e');
      if (body.fragile && !body.dead && strength > body.breakAt) {
        body.dead = true;
        this.world.remove(body);
        this.particles.chips(body.x, body.y, 14, '#bfe8ff');
        this.sound.pop();
        this.log('Glass shattered!');
      }
      body.impact = 0;
    }
    if (strength > 750) this.shake = Math.min(this.shake + strength / 240, 9);
  }

  lightTnt(body) {
    if (!body || body.kind !== 'tnt' || body.fuse > 0) return;
    body.fuse = 1.2;
    this.log('Fuse lit!');
  }

  detonateAll() {
    const lit = this.world.bodies.filter((b) => b.kind === 'tnt' && !b.static);
    if (lit.length === 0) {
      this.log('No TNT in the yard');
      return;
    }
    for (const b of lit) if (b.fuse <= 0) b.fuse = 0.05;
  }

  update(dt) {
    // TNT fuses
    for (const b of [...this.world.bodies]) {
      if (b.kind === 'tnt' && b.fuse > 0) {
        b.fuse -= dt;
        if (Math.random() < 0.4) {
          this.particles.spawn({
            x: b.x + (Math.random() - 0.5) * 10, y: b.y - 26,
            vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 60,
            life: 0.25, size: 2.5, color: Math.random() < 0.5 ? '#ffd23f' : '#ff9f1c', kind: 'spark', gravity: 100,
          });
        }
        if (b.fuse <= 0) this.blowUp(b);
      }
    }
    this.checkChallenges(dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
  }

  blowUp(tnt) {
    const { x, y } = tnt;
    this.world.remove(tnt);
    this.world.explode(x, y, 230, 620);
    this.particles.explosion(x, y);
    this.sound.boom();
    this.shake = 14;
    this.log('BOOM!');
  }

  completeChallenge(key, points, atX, atY) {
    const c = this.challenges[key];
    if (c.done) return;
    c.done = true;
    this.score += points;
    this.particles.confetti(atX, atY, 70);
    this.sound.chime();
    this.log(`${c.name} complete! +${points}`);
  }

  checkChallenges(dt) {
    const ch = this.challenges;
    // 1. Crown: knocked off its tower and resting on the ground
    if (!ch.crown.done && this.crown) {
      const c = this.crown;
      if (!c.dead && c.y > FLOOR_Y - 40 && Math.abs(c.x - 210) > 90) {
        this.completeChallenge('crown', 500, c.x, c.y - 30);
      }
    }
    // 2. Bridge: any ball, wheel or ice ball resting on the green pad
    if (!ch.bridge.done) {
      for (const b of this.world.bodies) {
        if ((b.kind === 'ball' || b.kind === 'wheel' || b.kind === 'ice') && !b.static
          && b.x > PAD.x0 && b.x < PAD.x1 && b.y > PAD.y - 60 && b.y < PAD.y + 10 && b.speed() < 60) {
          this.completeChallenge('bridge', 500, (PAD.x0 + PAD.x1) / 2, PAD.y - 40);
          break;
        }
      }
    }
    // 3. Sky stack: any slow body resting above the star line, held a second
    if (!ch.stack.done) {
      const high = this.world.bodies.some((b) => !b.static && b.y < STAR_Y + 10 && b.speed() < 80);
      if (high) {
        this.stackHold += dt;
        if (this.stackHold > 1) {
          const top = this.world.bodies.filter((b) => !b.static).reduce((m, b) => (b.y < m.y ? b : m), { y: 9999, x: 640 });
          this.completeChallenge('stack', 500, top.x, STAR_Y);
        }
      } else {
        this.stackHold = 0;
      }
    }
    // best height: the highest any dynamic body has reached
    for (const b of this.world.bodies) {
      if (!b.static && (this.bestHeight === null || b.y < this.bestHeight)) this.bestHeight = b.y;
    }
    // Yard Master: all three challenges, one extra prize
    if (!this.bonusPaid && ch.crown.done && ch.bridge.done && ch.stack.done) {
      this.bonusPaid = true;
      this.score += 500;
      this.particles.confetti(640, 300, 90);
      this.sound.chime();
      this.log('Yard Master! +500');
    }
  }

  // --- presets ---------------------------------------------------------------

  clearDynamic() {
    for (const f of this.fans) this.world.remove(f.body);
    this.fans = [];
    for (const b of this.presetStatics) this.world.remove(b);
    this.presetStatics = [];
    this.springs = [];
    this.springPending = null;
    this.springPreview = null;
    this.world.clearDynamic();
    this.crown = null;
    this.stackHold = 0;
    this.log('Yard cleared');
  }

  // a preset's floating part: tracked so the next preset clears it too
  addStatic(body) {
    this.world.add(body);
    this.presetStatics.push(body);
    return body;
  }

  resetChallenges() {
    for (const k of Object.keys(this.challenges)) this.challenges[k].done = false;
    this.score = 0;
    this.stackHold = 0;
    this.bonusPaid = false;
    this.bestHeight = null;
  }

  presetTower() {
    this.clearDynamic();
    // a pyramid tower of crates and planks with the crown on top.
    // `top` tracks the current surface so nothing spawns overlapping.
    let top = FLOOR_Y;
    for (let row = 0; row < 4; row++) {
      const n = 4 - row;
      const crateY = top - 26;
      for (let i = 0; i < n; i++) {
        const x = 210 + (i - (n - 1) / 2) * 56;
        this.world.add(makeBox(x, crateY, 52, 52, { kind: 'crate', color: '#c98f4e', restitution: 0.08, friction: 0.7 }));
      }
      top -= 52;
      if (row < 3) {
        this.world.add(makeBox(210, top - 7, 220 - row * 44, 14, {
          kind: 'plank', color: '#b07a3e', restitution: 0.1, friction: 0.6,
        }));
        top -= 14;
      }
    }
    const crown = makeBox(210, top - 13, 44, 26, {
      kind: 'crown', color: '#ffd23f', restitution: 0.3, friction: 0.4, density: 0.7,
    });
    this.world.add(crown);
    this.crown = crown;
    this.log('Tower built — knock the crown off!');
  }

  presetDominoes() {
    this.clearDynamic();
    // two rows of standing dominoes, both on solid floor — never over the gap
    for (let i = 0; i < 7; i++) {
      this.world.add(makeBox(90 + i * 62, FLOOR_Y - 30, 18, 60, {
        kind: 'plank', color: i % 2 ? '#b07a3e' : '#4ecdc4', angle: 0, restitution: 0.1, friction: 0.8,
      }));
    }
    for (let i = 0; i < 7; i++) {
      this.world.add(makeBox(800 + i * 62, FLOOR_Y - 30, 18, 60, {
        kind: 'plank', color: i % 2 ? '#4ecdc4' : '#b07a3e', angle: 0, restitution: 0.1, friction: 0.8,
      }));
    }
    // a boulder at the end, ready to be shoved
    this.world.add(makeCircle(1240, FLOOR_Y - 42, 42, {
      kind: 'boulder', color: '#8d929c', restitution: 0.12, friction: 0.85, density: 2.6,
    }));
    this.log('Dominoes set — shove the first one!');
  }

  presetPyramid() {
    this.clearDynamic();
    // triangular ball stack, each upper ball already in the pocket of the two
    // below. Horizontal spacing 48 keeps the pocket shallow (about 35 deg),
    // so floor friction holds the bottom row instead of the stack spreading.
    for (let row = 0; row < 5; row++) {
      const n = 5 - row;
      for (let i = 0; i < n; i++) {
        const x = 1000 + (i - (n - 1) / 2) * 48;
        const y = FLOOR_Y - 21 - row * 34;
        this.world.add(makeCircle(x, y, 21, {
          kind: 'ball', color: BALL_COLORS[(row + i) % BALL_COLORS.length],
          restitution: 0.3, friction: 0.7, density: 0.9,
        }));
      }
    }
    this.log('Ball pyramid stacked — now wreck it!');
  }

  presetBridgeKit() {
    this.clearDynamic();
    // planks stacked on the left floor and one on the right, ready to drag
    // across the gap — none overlapping, none over the pit
    for (const [x, y] of [[420, FLOOR_Y - 8], [420, FLOOR_Y - 25], [860, FLOOR_Y - 8]]) {
      this.world.add(makeBox(x, y, 132, 16, {
        kind: 'plank', color: '#b07a3e', angle: 0, restitution: 0.1, friction: 0.6,
      }));
    }
    this.world.add(makeCircle(420, FLOOR_Y - 30, 30, {
      kind: 'wheel', color: '#3a3f4a', restitution: 0.35, friction: 0.25, density: 1.1,
    }));
    this.world.add(makeCircle(350, FLOOR_Y - 20, 20, {
      kind: 'ball', color: '#ff5d5d', restitution: 0.72, friction: 0.35, density: 0.9,
    }));
    this.log('Bridge kit ready — roll a ball onto the green pad!');
  }

  presetCatapult() {
    this.clearDynamic();
    // A lever balanced on a steel pin: a ball on the left end, a matching
    // ball on the right end to balance it, and a boulder dropped on the
    // right end. The boulder slams the right end down, the left end
    // whips up, and the ball is flung right onto the glass panes.
    this.addStatic(makeCircle(900, FLOOR_Y - 40, 12, {
      kind: 'pin', color: '#c7ccd6', static: true, restitution: 0.3, friction: 0.4,
    }));
    this.world.add(makeBox(900, FLOOR_Y - 59, 200, 14, {
      kind: 'plank', color: '#b07a3e', angle: 0, restitution: 0.1, friction: 0.6,
    }));
    this.world.add(makeCircle(830, FLOOR_Y - 86, 20, {
      kind: 'ball', color: '#ff5d5d', restitution: 0.72, friction: 0.35, density: 0.9,
    }));
    this.world.add(makeCircle(970, FLOOR_Y - 86, 20, {
      kind: 'ball', color: '#4ecdc4', restitution: 0.72, friction: 0.35, density: 0.9,
    }));
    // the hammer: a boulder high above the right end, already falling
    const rock = makeCircle(940, FLOOR_Y - 240, 42, {
      kind: 'boulder', color: '#8d929c', restitution: 0.12, friction: 0.85, density: 2.6,
    });
    rock.vy = 250;
    this.world.add(rock);
    // glass panes flat on the floor where the ball comes down
    for (const gx of [1140, 1190, 1240]) {
      this.world.add(makeBox(gx, FLOOR_Y - 5, 64, 10, {
        kind: 'glass', color: '#bfe8ff', fragile: true, breakAt: 420,
        restitution: 0.15, friction: 0.4,
      }));
    }
    this.log('Catapult armed — watch the ball fly!');
  }

  presetMarbleRun() {
    this.clearDynamic();
    // Four floating chutes, zig-zagging down to the right, ending above
    // the green pad. The chutes are static; smooth marble balls roll
    // down them and drop onto the pad.
    const chutes = [
      [280, 170, 260, 0.35],
      [560, 300, 300, -0.35],
      [320, 400, 260, 0.35],
      [620, 510, 420, 0.30],
    ];
    for (const [x, y, w, angle] of chutes) {
      this.addStatic(makeBox(x, y, w, 14, {
        kind: 'plank', color: '#b07a3e', angle, static: true, restitution: 0.1, friction: 0.6,
      }));
    }
    // marbles start resting on the first chute, spaced along its slope.
    // Low friction and a running start keep the run lively.
    const colors = ['#ff5d5d', '#4ecdc4', '#ffd23f'];
    for (let i = 0; i < 3; i++) {
      const m = makeCircle(170 + i * 45, 110 + i * 16, 20, {
        kind: 'ball', color: colors[i], restitution: 0.3, friction: 0.08, density: 0.9,
      });
      m.vx = 120 + i * 20;
      this.world.add(m);
    }
    this.log('Marble run ready — watch them roll to the pad!');
  }
}
