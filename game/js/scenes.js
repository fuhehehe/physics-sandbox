// scenes.js — deterministic setups for the screenshots (?shot=...).
// Each builds a lively moment, then says after how many simulated seconds
// the shot is ready, so the capture catches parts mid-motion.

import { makeBox, makeCircle } from './physics.js';
import { FLOOR_Y, GAP_X0, GAP_X1, PAD } from './world.js';

function tossBalls(yard, specs) {
  for (const s of specs) {
    const b = makeCircle(s.x, s.y, s.r, {
      kind: 'ball', color: s.color, restitution: 0.72, friction: 0.35, density: 0.9,
    });
    b.vx = s.vx || 0;
    b.vy = s.vy || 0;
    yard.world.add(b);
  }
}

export function setupShot(yard, name) {
  switch (name) {
    case 'cover': {
      // Tower + crown, balls flying in, boulder rolling across the floor
      yard.presetTower();
      tossBalls(yard, [
        { x: 620, y: 260, r: 20, color: '#ff5d5d', vx: -160, vy: -260 },
        { x: 720, y: 180, r: 20, color: '#4ecdc4', vx: -220, vy: -120 },
        { x: 520, y: 330, r: 20, color: '#ffd23f', vx: -80, vy: -320 },
        { x: 830, y: 300, r: 20, color: '#7b61ff', vx: -260, vy: -200 },
      ]);
      const rock = makeCircle(1050, FLOOR_Y - 42, 42, {
        kind: 'boulder', color: '#8d929c', restitution: 0.12, friction: 0.85, density: 2.6,
      });
      rock.vx = -260;
      yard.world.add(rock);
      // a fan blowing left across the floor, and two ice balls sliding
      yard.spawn('fan', 980, FLOOR_Y - 26, Math.PI);
      const ice1 = yard.spawn('ice', 850, 300, 0);
      if (ice1) { ice1.vx = -220; ice1.vy = -60; }
      const ice2 = yard.spawn('ice', 760, 220, 0);
      if (ice2) { ice2.vx = -180; ice2.vy = -140; }
      return { readyAfter: 0.85, label: 'cover' };
    }
    case 'catapult': {
      // The boulder slams the lever, the ball flies right and lands on
      // the glass just as it shatters
      yard.presetCatapult();
      return { readyAfter: 1.85, label: 'catapult' };
    }
    case 'marble': {
      // Marbles rolling down the chutes toward the green pad
      yard.presetMarbleRun();
      return { readyAfter: 1.6, label: 'marble' };
    }
    case 'collapse': {
      // Tower with TNT at its foot, fuse already burning
      yard.presetTower();
      const t1 = makeBox(150, FLOOR_Y - 22, 44, 44, {
        kind: 'tnt', color: '#d92626', restitution: 0.1, friction: 0.6, fuse: 0.55,
      });
      const t2 = makeBox(275, FLOOR_Y - 22, 44, 44, {
        kind: 'tnt', color: '#d92626', angle: 0.2, restitution: 0.1, friction: 0.6, fuse: 0.62,
      });
      yard.world.add(t1);
      yard.world.add(t2);
      // two glass panes flat on the floor — the blast will shatter them
      for (const gx of [360, 440]) {
        yard.world.add(makeBox(gx, FLOOR_Y - 5, 64, 10, {
          kind: 'glass', color: '#bfe8ff', fragile: true, breakAt: 420,
          restitution: 0.15, friction: 0.4,
        }));
      }
      tossBalls(yard, [
        { x: 700, y: 240, r: 20, color: '#ff9f1c', vx: -200, vy: -160 },
        { x: 800, y: 320, r: 20, color: '#6ee66e', vx: -240, vy: -100 },
      ]);
      return { readyAfter: 0.8, label: 'collapse' };
    }
    case 'bridge': {
      // One long plank bridging the gap, a wheel rolling over it, a ball
      // already home on the green pad
      yard.clearDynamic();
      yard.world.add(makeBox((GAP_X0 + GAP_X1) / 2, FLOOR_Y - 8, 260, 16, {
        kind: 'plank', color: '#b07a3e', angle: 0, restitution: 0.1, friction: 0.6,
      }));
      yard.world.add(makeBox(420, FLOOR_Y - 8, 132, 16, {
        kind: 'plank', color: '#b07a3e', angle: 0, restitution: 0.1, friction: 0.6,
      }));
      const wheel = makeCircle(470, FLOOR_Y - 30, 30, {
        kind: 'wheel', color: '#3a3f4a', restitution: 0.35, friction: 0.25, density: 1.1,
      });
      wheel.vx = 190;
      yard.world.add(wheel);
      const home = makeCircle(940, FLOOR_Y - 20, 20, {
        kind: 'ball', color: '#4ecdc4', restitution: 0.72, friction: 0.35, density: 0.9,
      });
      yard.world.add(home);
      yard.log('Bridge kit ready — roll a ball onto the green pad!');
      return { readyAfter: 1.15, label: 'bridge' };
    }
    case 'stack': {
      // A tall two-wide crate-and-plank tower reaching past the star line.
      // Two crates per layer make a stable base; `top` tracks the surface
      // so nothing spawns overlapping.
      yard.clearDynamic();
      let top = FLOOR_Y;
      for (let layer = 0; layer < 8; layer++) {
        for (const dx of [-27, 27]) {
          yard.world.add(makeBox(300 + dx, top - 26, 52, 52, {
            kind: 'crate', color: layer % 2 ? '#c98f4e' : '#a86f35', restitution: 0.08, friction: 0.7,
          }));
        }
        top -= 52;
        yard.world.add(makeBox(300, top - 6, 130, 12, {
          kind: 'plank', color: '#b07a3e', restitution: 0.1, friction: 0.6,
        }));
        top -= 12;
      }
      // a ball perched on top, above the star line
      const topBall = makeCircle(300, top - 20, 20, {
        kind: 'ball', color: '#ff5d5d', restitution: 0.72, friction: 0.35, density: 0.9,
      });
      yard.world.add(topBall);
      // two balls resting on the left floor for life — nowhere near the pad
      tossBalls(yard, [
        { x: 120, y: FLOOR_Y - 20, r: 20, color: '#4ecdc4', vx: 0, vy: -20 },
        { x: 180, y: FLOOR_Y - 20, r: 20, color: '#ffd23f', vx: 0, vy: -40 },
      ]);
      return { readyAfter: 1.7, label: 'stack' };
    }
    default:
      return null;
  }
}
