// main.js — Crashyard entry point: game loop, HUD, toolbar wiring,
// sliders, presets and the ?shot= screenshot mode.

import { SoundBank } from './audio.js';
import { InputController } from './input.js';
import { Particles } from './particles.js';
import { makeCircle } from './physics.js';
import { Renderer } from './render.js';
import { setupShot } from './scenes.js';
import { FLOOR_Y, TOOLS, Yard } from './world.js';

const canvas = document.getElementById('game');
const $ = (id) => document.getElementById(id);

const sound = new SoundBank();
const particles = new Particles();
const yard = new Yard(sound, particles);
const renderer = new Renderer(canvas);

let tool = 'hand';
let paused = false;
let slowMo = false;
let muted = false;
let gravityPct = 100;
let windVal = 0;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
let shot = null;
let sceneTime = 0;

const input = new InputController(canvas, yard, sound, {
  getTool: () => tool,
  setTool: (id) => selectTool(id),
  onToolUsed: () => {},
  togglePause: () => setPaused(!paused),
  clearYard: () => { yard.clearDynamic(); },
  detonate: () => yard.detonateAll(),
  flipGravity: () => flipGravity(),
  toggleMute: () => setMuted(!muted),
  toggleSlowMo: () => setSlowMo(!slowMo),
});

// --- UI wiring ---------------------------------------------------------------

const toolBar = $('tools');
const ICONS = {
  hand: '<svg viewBox="0 0 24 24"><path d="M7 11V5a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v6V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7s-5-2-6.5-5.5L4 11.5c-.6-1.3.5-2.6 1.8-2.3.8.2 1.2 1 1.2 1.8z" fill="currentColor"/></svg>',
  ball: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/></svg>',
  crate: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="1" fill="currentColor"/><path d="M4 4l16 16M20 4L4 20" stroke="#fff" stroke-width="1.6"/></svg>',
  plank: '<svg viewBox="0 0 24 24"><rect x="2" y="9" width="20" height="6" rx="1" fill="currentColor"/></svg>',
  wheel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3.4"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
  boulder: '<svg viewBox="0 0 24 24"><path d="M12 3l7 5v8l-7 5-7-5V8z" fill="currentColor"/></svg>',
  tnt: '<svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="12" rx="1" fill="currentColor"/><path d="M12 8c0-3 2-4 4-5" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="currentColor"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  eraser: '<svg viewBox="0 0 24 24"><path d="M5 19h14M7 15l7-7 3 3-4 4H9l-2-2z" fill="currentColor"/></svg>',
  fan: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 12V5M12 12l6 3.5M12 12l-6 3.5" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>',
  spring: '<svg viewBox="0 0 24 24"><path d="M4 12h3l2-5 2 10 2-10 2 10 2-5h3" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  ice: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.85"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="1.6"/></svg>',
  glass: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="1" fill="currentColor" opacity="0.8"/><path d="M6 15l12-6" stroke="#fff" stroke-width="1.4"/></svg>',
};

for (const t of TOOLS) {
  const b = document.createElement('button');
  b.className = 'tool' + (t.isNew ? ' new' : '');
  b.dataset.tool = t.id;
  b.title = `${t.name} — ${t.hint}`;
  const idx = TOOLS.indexOf(t);
  const key = idx < 9 ? String(idx + 1) : (idx === 9 ? '0' : '');
  b.innerHTML = `${ICONS[t.id] || ''}<span>${t.name}</span><kbd>${key}</kbd>`;
  b.addEventListener('click', () => { sound.ensure(); selectTool(t.id); });
  toolBar.appendChild(b);
}

function selectTool(id) {
  tool = id;
  document.querySelectorAll('.tool').forEach((el) => el.classList.toggle('active', el.dataset.tool === id));
  const t = TOOLS.find((x) => x.id === id);
  $('hint').textContent = t ? t.hint : '';
  canvas.style.cursor = id === 'hand' ? 'grab' : 'crosshair';
  sound.click();
}

function setPaused(p) {
  paused = p;
  $('pauseBtn').textContent = paused ? '▶ Resume' : '⏸ Pause';
}

function setSlowMo(s) {
  slowMo = s;
  $('slowBtn').classList.toggle('on', slowMo);
}

function setMuted(m) {
  muted = m;
  sound.setMuted(m);
  $('muteBtn').textContent = muted ? '🔇 Muted' : '🔊 Sound';
}

function flipGravity() {
  yard.world.gravity.y = -yard.world.gravity.y;
  $('gravBtn').textContent = yard.world.gravity.y < 0 ? '⬆ Gravity up!' : '⬇ Gravity down';
  yard.log(yard.world.gravity.y < 0 ? 'Gravity flipped — everything floats up!' : 'Gravity back to normal');
}

$('pauseBtn').addEventListener('click', () => { sound.ensure(); setPaused(!paused); });
$('slowBtn').addEventListener('click', () => { sound.ensure(); setSlowMo(!slowMo); });
$('muteBtn').addEventListener('click', () => { sound.ensure(); setMuted(!muted); });
$('clearBtn').addEventListener('click', () => { sound.ensure(); yard.clearDynamic(); });
$('boomBtn').addEventListener('click', () => { sound.ensure(); yard.detonateAll(); });
$('gravBtn').addEventListener('click', () => { sound.ensure(); flipGravity(); });
$('resetBtn').addEventListener('click', () => { sound.ensure(); yard.resetChallenges(); yard.presetTower(); });
$('gravRange').addEventListener('input', (e) => {
  gravityPct = Number(e.target.value);
  const sign = yard.world.gravity.y < 0 ? -1 : 1;
  yard.world.gravity.y = sign * 9 * gravityPct;
  $('gravVal').textContent = `${gravityPct}%`;
});
$('windRange').addEventListener('input', (e) => {
  windVal = Number(e.target.value);
  yard.world.wind = windVal * 2.4;
  $('windVal').textContent = windVal === 0 ? 'calm' : (windVal > 0 ? `→ ${windVal}` : `← ${-windVal}`);
});
for (const [id, fn] of [['presetTower', () => yard.presetTower()], ['presetDominoes', () => yard.presetDominoes()], ['presetPyramid', () => yard.presetPyramid()], ['presetBridge', () => yard.presetBridgeKit()], ['presetCatapult', () => yard.presetCatapult()], ['presetMarble', () => yard.presetMarbleRun()]]) {
  $(id).addEventListener('click', () => { sound.ensure(); fn(); });
}

// --- HUD ---------------------------------------------------------------------

let lastScore = 0;

function updateHud() {
  $('score').textContent = yard.score;
  $('bodies').textContent = yard.dynamicCount();
  for (const key of Object.keys(yard.challenges)) {
    const c = yard.challenges[key];
    const el = $(`ch-${key}`);
    el.classList.toggle('done', c.done);
    el.querySelector('.tick').textContent = c.done ? '✓' : '○';
  }
  const master = $('ch-master');
  if (master) {
    master.classList.toggle('done', yard.bonusPaid);
    master.querySelector('.tick').textContent = yard.bonusPaid ? '✓' : '○';
  }
  const bh = $('bestHeight');
  if (bh) bh.textContent = yard.bestHeight === null ? '—' : String(Math.round(FLOOR_Y - yard.bestHeight));
  if (yard.score !== lastScore) {
    lastScore = yard.score;
    const toast = $('toast');
    if (toast) {
      toast.textContent = yard.events[0] || '';
      toast.classList.remove('show');
      void toast.offsetWidth;
      toast.classList.add('show');
    }
  }
  const feed = $('feed');
  feed.innerHTML = yard.events.map((e) => `<div>${e}</div>`).join('');
}

// --- canvas sizing: keep the 1280x720 yard, letterboxed -----------------------

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  renderer.ctx.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// --- start scene -------------------------------------------------------------

if (shotName) {
  shot = setupShot(yard, shotName);
  document.body.classList.add('shot-mode');
} else {
  yard.presetTower();
  // a couple of balls already in the air so the yard feels alive
  const b1 = makeCircle(700, 240, 20, { kind: 'ball', color: '#ff5d5d', restitution: 0.72, friction: 0.35, density: 0.9 });
  b1.vx = -140; b1.vy = -180;
  yard.world.add(b1);
  const b2 = makeCircle(820, 300, 20, { kind: 'ball', color: '#4ecdc4', restitution: 0.72, friction: 0.35, density: 0.9 });
  b2.vx = -200; b2.vy = -120;
  yard.world.add(b2);
}
selectTool('hand');

// --- main loop ---------------------------------------------------------------

let last = performance.now();
let acc = 0;
const STEP = 1 / 120;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (paused) dt = 0;
  const scaled = dt * (slowMo ? 0.35 : 1);
  acc += scaled;
  let guard = 0;
  while (acc >= STEP && guard < 12) {
    input.updateGrab(STEP);
    yard.applyGadgets(STEP);
    yard.world.step(STEP);
    yard.update(STEP);
    particles.update(STEP);
    acc -= STEP;
    guard++;
    if (shot) sceneTime += STEP;
  }
  renderer.draw(yard, particles, input.ghostFor(tool), input.drag, now / 1000);
  updateHud();
  if (shot && !window.__shotReady && sceneTime >= shot.readyAfter) {
    window.__shotReady = true;
  }
}
requestAnimationFrame(frame);

// debug handle for the screenshot helper
window.__crashyard = { yard, get score() { return yard.score; } };
