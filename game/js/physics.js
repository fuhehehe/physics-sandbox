// physics.js — Crashyard's own 2D rigid-body engine.
// Circles and convex polygons, gravity, SAT collision, impulse + friction
// solving with a few relaxation passes, and a simple sleep system so tall
// stacks settle instead of jittering forever. No library, no network.

export const TAU = Math.PI * 2;

let nextBodyId = 1;

export class Body {
  constructor(opts) {
    this.id = nextBodyId++;
    this.kind = opts.kind || 'ball'; // ball | crate | plank | wheel | boulder | tnt | pin | crown
    this.shape = opts.shape; // 'circle' | 'poly'
    this.x = opts.x;
    this.y = opts.y;
    this.vx = opts.vx || 0;
    this.vy = opts.vy || 0;
    this.angle = opts.angle || 0;
    this.angVel = opts.angVel || 0;
    this.restitution = opts.restitution ?? 0.2;
    this.friction = opts.friction ?? 0.5;
    this.static = !!opts.static;
    this.color = opts.color || '#888';
    this.radius = opts.radius || 0; // circles
    this.w = opts.w || 0; // polygons
    this.h = opts.h || 0;
    this.localVerts = opts.localVerts || null; // polygons, counter-clockwise
    this.worldVerts = [];
    this.sleeping = false;
    this.sleepTimer = 0;
    this.grabbed = false;
    this.fuse = opts.fuse ?? 0; // tnt countdown seconds, 0 = not lit
    this.fragile = !!opts.fragile; // glass: shatters on a hard hit
    this.breakAt = opts.breakAt ?? Infinity; // impact strength that breaks it
    this.dead = false;
    this.impact = 0; // strongest impact this step, for sound + dust
    this.bornAt = 0;

    const density = opts.density ?? 1;
    if (this.shape === 'circle') {
      this.mass = Math.PI * this.radius * this.radius * density / 1000;
      this.inertia = 0.5 * this.mass * this.radius * this.radius;
    } else {
      this.mass = this.w * this.h * density / 1000;
      this.inertia = this.mass * (this.w * this.w + this.h * this.h) / 12;
    }
    if (this.static) {
      this.mass = 0;
      this.inertia = 0;
    }
    this.invMass = this.mass > 0 ? 1 / this.mass : 0;
    this.invInertia = this.inertia > 0 ? 1 / this.inertia : 0;
    this.updateVerts();
  }

  updateVerts() {
    if (this.shape !== 'poly') return;
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    this.worldVerts = this.localVerts.map(([lx, ly]) => [
      this.x + lx * c - ly * s,
      this.y + lx * s + ly * c,
    ]);
  }

  aabb() {
    if (this.shape === 'circle') {
      return { minX: this.x - this.radius, maxX: this.x + this.radius, minY: this.y - this.radius, maxY: this.y + this.radius };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [vx, vy] of this.worldVerts) {
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;
    }
    return { minX, maxX, minY, maxY };
  }

  pointInside(px, py) {
    if (this.shape === 'circle') {
      const dx = px - this.x, dy = py - this.y;
      return dx * dx + dy * dy <= this.radius * this.radius;
    }
    // winding test on world verts
    let inside = false;
    const v = this.worldVerts;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      const [xi, yi] = v[i], [xj, yj] = v[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  wake() {
    this.sleeping = false;
    this.sleepTimer = 0;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }
}

export function makeCircle(x, y, r, opts = {}) {
  return new Body({ shape: 'circle', x, y, radius: r, ...opts });
}

export function makeBox(x, y, w, h, opts = {}) {
  const hw = w / 2, hh = h / 2;
  return new Body({
    shape: 'poly', x, y, w, h,
    localVerts: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]],
    ...opts,
  });
}

function cross2(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

// --- collision helpers -------------------------------------------------------

function projectPoly(verts, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const [vx, vy] of verts) {
    const d = vx * ax + vy * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function closestPointOnPoly(px, py, verts) {
  let best = null, bestD = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const [ax, ay] = verts[i];
    const [bx, by] = verts[(i + 1) % verts.length];
    const abx = bx - ax, aby = by - ay;
    const len2 = abx * abx + aby * aby;
    let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + abx * t, cy = ay + aby * t;
    const d = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (d < bestD) { bestD = d; best = [cx, cy]; }
  }
  return best;
}

// Returns { nx, ny, depth, points: [[x, y], ...] } or null.
// Normal points from A to B. Poly-poly face contacts get TWO points — the
// ends of the overlap segment — so a box resting on another is held at two
// corners and does not rock on a single point.
function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist2 = dx * dx + dy * dy;
  const rSum = a.radius + b.radius;
  if (dist2 >= rSum * rSum || dist2 === 0) return null;
  const dist = Math.sqrt(dist2);
  return { nx: dx / dist, ny: dy / dist, depth: rSum - dist, points: [[a.x + (dx / dist) * a.radius, a.y + (dy / dist) * a.radius]] };
}

function collideCirclePoly(circle, poly) {
  // axes: poly edge normals + axis from closest point to circle centre
  const axes = [];
  const v = poly.worldVerts;
  for (let i = 0; i < v.length; i++) {
    const [ax, ay] = v[i];
    const [bx, by] = v[(i + 1) % v.length];
    const ex = bx - ax, ey = by - ay;
    const len = Math.hypot(ex, ey) || 1;
    axes.push([-ey / len, ex / len]);
  }
  const closest = closestPointOnPoly(circle.x, circle.y, v);
  let cdx = circle.x - closest[0], cdy = circle.y - closest[1];
  const cd = Math.hypot(cdx, cdy);
  if (cd > 0.001) axes.push([cdx / cd, cdy / cd]);

  let minOverlap = Infinity, bestAxis = null;
  for (const [ax, ay] of axes) {
    const p = projectPoly(v, ax, ay);
    const c = circle.x * ax + circle.y * ay;
    const overlap = Math.min(p.max, c + circle.radius) - Math.max(p.min, c - circle.radius);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) { minOverlap = overlap; bestAxis = [ax, ay]; }
  }
  // normal must point from poly to circle
  let [nx, ny] = bestAxis;
  if ((circle.x - poly.x) * nx + (circle.y - poly.y) * ny < 0) { nx = -nx; ny = -ny; }
  return { nx, ny, depth: minOverlap, points: [[closest[0], closest[1]]] };
}

function collidePolyPoly(a, b) {
  let minOverlap = Infinity, bestAxis = null;
  for (const poly of [a, b]) {
    const v = poly.worldVerts;
    for (let i = 0; i < v.length; i++) {
      const [ax, ay] = v[i];
      const [bx, by] = v[(i + 1) % v.length];
      const ex = bx - ax, ey = by - ay;
      const len = Math.hypot(ex, ey) || 1;
      const nX = -ey / len, nY = ex / len;
      const pa = projectPoly(a.worldVerts, nX, nY);
      const pb = projectPoly(b.worldVerts, nX, nY);
      const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) { minOverlap = overlap; bestAxis = [nX, nY]; }
    }
  }
  let [nx, ny] = bestAxis;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: the ends of the overlap region along the tangent axis.
  // The intersection polygon of two face-touching boxes is a thin quad;
  // its extreme vertices are the two corners that hold the box level.
  // A corner touch yields one short segment, which collapses to one point.
  const overlap = intersectPolygon(a.worldVerts, b.worldVerts);
  let points;
  if (overlap.length > 0) {
    const tx = -ny, ty = nx;
    let minP = overlap[0], maxP = overlap[0];
    let minD = Infinity, maxD = -Infinity;
    for (const p of overlap) {
      const d = p[0] * tx + p[1] * ty;
      if (d < minD) { minD = d; minP = p; }
      if (d > maxD) { maxD = d; maxP = p; }
    }
    points = maxD - minD > 4 ? [minP, maxP] : [[(minP[0] + maxP[0]) / 2, (minP[1] + maxP[1]) / 2]];
  } else {
    const sa = supportPoint(a, nx, ny);
    const sb = supportPoint(b, -nx, -ny);
    points = [[(sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2]];
  }
  return { nx, ny, depth: minOverlap, points };
}

// Intersection polygon of two convex polygons (Sutherland–Hodgman): clip
// `subject` against every half-plane of `clip`. A point counts as inside a
// half-plane when it lies on the same side as the clip polygon's centroid
// (or on the edge), so a face resting exactly on another still yields the
// shared edge segment, whose midpoint is the contact.
function intersectPolygon(subject, clip) {
  const cx = clip.reduce((s, p) => s + p[0], 0) / clip.length;
  const cy = clip.reduce((s, p) => s + p[1], 0) / clip.length;
  let out = subject.map((p) => [p[0], p[1]]);
  for (let i = 0; i < clip.length; i++) {
    const [x1, y1] = clip[i];
    const [x2, y2] = clip[(i + 1) % clip.length];
    const ex = x2 - x1, ey = y2 - y1;
    const dist = (p) => ex * (p[1] - y1) - ey * (p[0] - x1);
    const cDist = ex * (cy - y1) - ey * (cx - x1);
    const inside = (p) => dist(p) * cDist >= -1e-6;
    const next = [];
    for (let j = 0; j < out.length; j++) {
      const cur = out[j];
      const prev = out[(j + out.length - 1) % out.length];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn) {
        if (!prevIn) {
          const t = dist(prev) / (dist(prev) - dist(cur));
          next.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
        }
        next.push(cur);
      } else if (prevIn) {
        const t = dist(prev) / (dist(prev) - dist(cur));
        next.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
      }
    }
    out = next;
    if (out.length === 0) break;
  }
  return out;
}

function supportPoint(body, nx, ny) {
  let best = null, bestD = -Infinity;
  for (const [vx, vy] of body.worldVerts) {
    const d = vx * nx + vy * ny;
    if (d > bestD) { bestD = d; best = [vx, vy]; }
  }
  return best;
}

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'poly') {
    const c = collideCirclePoly(a, b);
    return c ? { nx: -c.nx, ny: -c.ny, depth: c.depth, points: c.points } : null;
  }
  if (a.shape === 'poly' && b.shape === 'circle') return collideCirclePoly(b, a);
  return collidePolyPoly(a, b);
}

// --- the world ---------------------------------------------------------------

export class World {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.bodies = [];
    this.gravity = { x: 0, y: 900 };
    this.wind = 0; // px/s^2 sideways
    this.time = 0;
    this.contacts = [];
    this.onImpact = null; // (body, strength, x, y) => void
    this.onBodyLost = null;
  }

  add(body) {
    body.bornAt = this.time;
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
  }

  clearDynamic() {
    this.bodies = this.bodies.filter((b) => b.static);
  }

  bodyAt(px, py) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      if (!b.static && b.pointInside(px, py)) return b;
    }
    return null;
  }

  step(dt) {
    this.time += dt;
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this.substep(h);
    // drop anything that fell out of the yard
    for (const b of [...this.bodies]) {
      if (!b.static && (b.y > this.height + 400 || b.x < -500 || b.x > this.width + 500)) {
        this.remove(b);
        if (this.onBodyLost) this.onBodyLost(b);
      }
    }
  }

  substep(h) {
    // integrate forces
    for (const b of this.bodies) {
      if (b.static || b.sleeping) continue;
      b.vy += this.gravity.y * h;
      b.vx += (this.gravity.x + this.wind) * h;
      // light air drag so wild spins calm down
      b.vx *= 1 - 0.02 * h * 60 * 0.016;
      b.vy *= 1 - 0.005 * h * 60 * 0.016;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.angVel * h;
      b.angVel *= 1 - 0.02 * h * 60 * 0.016;
      if (b.shape === 'poly') b.updateVerts();
    }

    // broadphase + narrowphase
    const contacts = [];
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const aa = a.aabb();
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (a.static && b.static) continue;
        if (a.sleeping && b.sleeping) continue;
        const bb = b.aabb();
        if (aa.maxX < bb.minX || bb.maxX < aa.minX || aa.maxY < bb.minY || bb.maxY < aa.minY) continue;
        const c = collide(a, b);
        if (c) {
          // a sleeping body under a settling load must wake: while it sleeps
          // it cannot move out of penetration, so the overlap grows until
          // the eventual wake launches it
          if (c.depth > 2) { a.wake(); b.wake(); }
          for (const [px, py] of c.points) contacts.push({ a, b, nx: c.nx, ny: c.ny, depth: c.depth, px, py });
        }
      }
    }

    // solve: 30 relaxation passes — a tall stack needs the extra passes
    // for the velocity to converge through every layer
    for (let iter = 0; iter < 30; iter++) {
      for (const c of contacts) this.solveContact(c, iter === 0);
    }
    // positional correction once. The factor is halved because a face
    // contact carries two points that each correct the same depth.
    for (const c of contacts) {
      const totalInv = c.a.invMass + c.b.invMass;
      if (totalInv === 0) continue;
      const slop = 0.5;
      const corr = Math.max(c.depth - slop, 0) * 0.1 / totalInv;
      c.a.x -= c.nx * corr * c.a.invMass;
      c.a.y -= c.ny * corr * c.a.invMass;
      c.b.x += c.nx * corr * c.b.invMass;
      c.b.y += c.ny * corr * c.b.invMass;
      if (c.a.shape === 'poly') c.a.updateVerts();
      if (c.b.shape === 'poly') c.b.updateVerts();
    }

    // sleep bookkeeping: let near-still bodies fall asleep so stacks freeze
    // instead of creeping from solver jitter
    for (const b of this.bodies) {
      if (b.static || b.grabbed) continue;
      if (b.speed() < 30 && Math.abs(b.angVel) < 0.3) {
        b.sleepTimer++;
        if (b.sleepTimer > 45) b.sleeping = true;
      } else {
        b.sleepTimer = 0;
        b.sleeping = false;
      }
    }
    this.contacts = contacts;
  }

  solveContact(c, firstPass) {
    const { a, b, nx, ny, px, py } = c;
    const rax = px - a.x, ray = py - a.y;
    const rbx = px - b.x, rby = py - b.y;
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) return;

    const relVx = (b.vx + -b.angVel * rby) - (a.vx + -a.angVel * ray);
    const relVy = (b.vy + b.angVel * rbx) - (a.vy + a.angVel * rax);
    const vn = relVx * nx + relVy * ny;
    const raCn = cross2(rax, ray, nx, ny);
    const rbCn = cross2(rbx, rby, nx, ny);
    const kn = totalInv + raCn * raCn * a.invInertia + rbCn * rbCn * b.invInertia;

    let jn = 0;
    if (vn < 0) {
      // restitution only on the first pass and only for a real hit: a
      // resting stack re-bounces a little on every substep, and those
      // micro-bounces propagate up the stack and pump it apart
      const e = (firstPass && Math.abs(vn) > 60) ? Math.min(a.restitution, b.restitution) : 0;
      jn = (-(1 + e) * vn) / kn;
      if (a.sleeping && Math.abs(vn) > 30) a.wake();
      if (b.sleeping && Math.abs(vn) > 30) b.wake();
      const ix = jn * nx, iy = jn * ny;
      a.vx -= ix * a.invMass; a.vy -= iy * a.invMass;
      a.angVel -= a.invInertia * cross2(rax, ray, ix, iy);
      b.vx += ix * b.invMass; b.vy += iy * b.invMass;
      b.angVel += b.invInertia * cross2(rbx, rby, ix, iy);
      if (firstPass && this.onImpact) {
        const strength = Math.abs(vn);
        if (strength > 60) {
          if (strength > a.impact) a.impact = strength;
          if (strength > b.impact) b.impact = strength;
          // both bodies: the yard needs to see the pair, so a fragile
          // pane shatters whichever side of the contact it sits on
          this.onImpact(a, b, strength, px, py);
        }
      }
    }

    // friction, Coulomb-clamped by the normal impulse just applied. The
    // limit is scaled up: a resting contact's per-pass normal impulse is
    // only the gravity of one substep, far below the weight the contact
    // really carries, so an unscaled limit lets stacks creep apart.
    const tx = -ny, ty = nx;
    const rvTx = (b.vx + -b.angVel * rby) - (a.vx + -a.angVel * ray);
    const rvTy = (b.vy + b.angVel * rbx) - (a.vy + a.angVel * rax);
    const vt = rvTx * tx + rvTy * ty;
    const raCt = cross2(rax, ray, tx, ty);
    const rbCt = cross2(rbx, rby, tx, ty);
    const kt = totalInv + raCt * raCt * a.invInertia + rbCt * rbCt * b.invInertia;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kt;
    const maxFriction = mu * jn * 4;
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
    const jx = jt * tx, jy = jt * ty;
    a.vx -= jx * a.invMass; a.vy -= jy * a.invMass;
    a.angVel -= a.invInertia * cross2(rax, ray, jx, jy);
    b.vx += jx * b.invMass; b.vy += jy * b.invMass;
    b.angVel += b.invInertia * cross2(rbx, rby, jx, jy);
  }

  // radial blast: wakes everything in range and shoves it away
  explode(x, y, radius, power) {
    for (const b of this.bodies) {
      if (b.static) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + (b.shape === 'circle' ? b.radius : Math.max(b.w, b.h) / 2)) continue;
      const fall = 1 - Math.min(d / radius, 1);
      const dir = d > 1 ? [dx / d, dy / d] : [0, -1];
      const push = power * (0.35 + 0.65 * fall);
      b.wake();
      b.vx += dir[0] * push / Math.max(b.mass, 0.4);
      b.vy += (dir[1] * push - push * 0.45) / Math.max(b.mass, 0.4);
      b.angVel += (Math.random() - 0.5) * 9;
    }
  }
}
