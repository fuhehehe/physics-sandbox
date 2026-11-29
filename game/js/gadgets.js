// gadgets.js — the yard's add-on machines: blower fans and link springs.
// A fan is a static body that pushes everything inside a cone in front of
// it; a spring is a soft link between two bodies that only pulls when it
// is stretched, so it can never pump energy into a stack and shake it apart.

export const FAN_RANGE = 280; // px, how far a fan's cone reaches
export const FAN_POWER = 520; // px/s^2 at point blank, eased off by distance
export const FAN_HALF_ANGLE = 0.61; // ~35 degrees each side of the blow axis
export const SPRING_K = 5; // pull strength per px of stretch
export const SPRING_DAMP = 4; // radial damping, keeps links from oscillating

// Push every dynamic body inside each fan's cone along the fan's aim.
// Also puffs a few drifting air motes so the blow reads on screen.
export function applyFanForces(yard, dt) {
  for (const fan of yard.fans) {
    const b = fan.body;
    if (!b || b.dead) continue;
    const dx = Math.cos(b.angle);
    const dy = Math.sin(b.angle);
    const cosHalf = Math.cos(FAN_HALF_ANGLE);
    for (const o of yard.world.bodies) {
      if (o.static || o === b) continue;
      const rx = o.x - b.x;
      const ry = o.y - b.y;
      const d = Math.hypot(rx, ry);
      if (d > fan.range || d < 1) continue;
      if ((rx * dx + ry * dy) / d < cosHalf) continue;
      const fall = 1 - d / fan.range;
      const acc = fan.power * (0.35 + 0.65 * fall);
      o.wake();
      o.vx += dx * acc * dt;
      o.vy += dy * acc * dt;
    }
    fan.puff += dt;
    if (fan.puff > 0.05) {
      fan.puff = 0;
      for (let i = 0; i < 2; i++) {
        const a = b.angle + (Math.random() - 0.5) * 0.5;
        yard.particles.spawn({
          x: b.x + Math.cos(a) * 32, y: b.y + Math.sin(a) * 32,
          vx: Math.cos(a) * 260, vy: Math.sin(a) * 260,
          life: 0.3, size: 3, color: 'rgba(255,255,255,0.75)',
          kind: 'air', gravity: 0,
        });
      }
    }
  }
}

// A spring only pulls when it is stretched past its rest length, and always
// damps the radial velocity, so two linked bodies settle instead of
// bouncing on the link forever.
export function applySprings(yard, dt) {
  for (const s of yard.springs) {
    const { a, b } = s;
    if (!a || !b || a.dead || b.dead) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) continue;
    const nx = dx / d;
    const ny = dy / d;
    const radVel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    let f = s.damp * radVel;
    if (d > s.rest) f += s.k * (d - s.rest);
    const j = f * dt;
    if (Math.abs(j) < 0.02) continue;
    // a sleeping body skips integration, so a force on it would be lost:
    // wake both ends whenever the link actually pulls
    a.wake();
    b.wake();
    a.vx += nx * j * a.invMass;
    a.vy += ny * j * a.invMass;
    b.vx -= nx * j * b.invMass;
    b.vy -= ny * j * b.invMass;
  }
}
