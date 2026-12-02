// Coral Reef Grand Prix — the race director. Owns the clock, the states
// (title, countdown, racing, paused, finished), the camera and the input,
// and stages the fixed scenes the screenshot modes ask for.

import { VIEW_W, VIEW_H, RACE_LAPS, COUNTDOWN_SECONDS } from './config.js';
import { Track } from './track.js';
import { Car, buildField, driveCar, aiInput, resolveCollisions, rankCars } from './cars.js';
import { SoundBank } from './audio.js';
import {
  renderWorld, applyFullView, applyChaseView,
  drawRaceHud, drawCountdown, drawTitleScreen, drawResultsScreen, drawPausedVeil,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const track = new Track();
const sound = new SoundBank();

const keys = new Set();
let mouseClicked = false;

addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  sound.unlock();
  handleKeyPress(e.key.toLowerCase());
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => { sound.unlock(); mouseClicked = true; });

function playerInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    handbrake: keys.has(' '),
  };
}

class Race {
  constructor() { this.reset(); }

  reset() {
    this.cars = buildField(track);
    this.player = this.cars[0];
    this.state = 'title';
    this.time = 0;
    this.countdown = COUNTDOWN_SECONDS;
    this.lastCountdownMark = 4;
    this.banner = '';
    this.bannerUntil = 0;
    this.wrongWay = false;
    this.wrongWayTime = 0;
    this.particles = [];
    this.skidMarks = [];
    this.camera = { x: this.player.x, y: this.player.y, zoom: 1 };
    this.shake = 0;
    rankCars(this.cars);
  }

  startRace() {
    this.reset();
    this.state = 'countdown';
    this.countdown = COUNTDOWN_SECONDS;
  }

  addEffects(car, lateralBefore) {
    // Drift smoke from the rear tyres, sand dust when off the tarmac.
    const rearX = car.x - Math.cos(car.heading) * 14;
    const rearY = car.y - Math.sin(car.heading) * 14;
    this.particles.push({
      x: rearX, y: rearY,
      vx: -car.vx * 0.08 + (Math.random() - 0.5) * 22,
      vy: -car.vy * 0.08 + (Math.random() - 0.5) * 22,
      life: 0.55, maxLife: 0.55,
      size: 5 + Math.random() * 7,
      colour: car.offTrack ? '#d9a45f' : '#e8e4de',
    });
    if (car.sliding > 0.42 && !car.offTrack) {
      for (const side of [-1, 1]) {
        const px = rearX - Math.sin(car.heading) * 13 * side;
        const py = rearY + Math.cos(car.heading) * 13 * side;
        const last = car.lastSkid?.[side + 1];
        if (last) {
          this.skidMarks.push({ x1: last[0], y1: last[1], x2: px, y2: py, width: 5, alpha: 0.34 });
          if (this.skidMarks.length > 1100) this.skidMarks.splice(0, this.skidMarks.length - 1100);
        }
        (car.lastSkid ??= {})[side + 1] = [px, py];
      }
    } else if (car.lastSkid) {
      car.lastSkid = null;
    }
    void lateralBefore;
  }

  update(dt) {
    // Particles and skid marks age in every state.
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.size += 14 * dt; }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.state === 'countdown') {
      this.countdown -= dt;
      const mark = Math.ceil(this.countdown);
      if (mark < this.lastCountdownMark && mark >= 0) { this.lastCountdownMark = mark; sound.beep(mark === 0); }
      if (this.countdown <= -0.55) { this.state = 'racing'; this.banner = 'GO!'; this.bannerUntil = this.time + 0.9; }
      return;
    }
    if (this.state !== 'racing') return;

    this.time += dt;
    const input = playerInput();
    for (const car of this.cars) {
      if (car.finished) {
        driveCar(car, { throttle: 0.35, steer: 0, handbrake: false }, dt, null);
        continue;
      }
      if (car.isPlayer) {
        driveCar(car, input, dt, (c, l) => this.addEffects(c, l));
      } else {
        const ai = aiInput(car, this.cars, dt);
        // Rubber-band boost trims or stretches the AI top speed a touch.
        const saved = car.entrant.topSpeed;
        car.entrant.topSpeed = saved + (ai.boost || 0);
        driveCar(car, ai, dt, (c, l) => this.addEffects(c, l));
        car.entrant.topSpeed = saved;
      }
      car.updateProgress(this.time);
    }
    resolveCollisions(this.cars, () => { this.shake = Math.min(7, this.shake + 3); sound.thud(); });
    rankCars(this.cars);

    // Race-director messages: final lap, finish, wrong way.
    const p = this.player;
    if (p.lap === RACE_LAPS && this.banner !== 'FINAL LAP') { this.banner = 'FINAL LAP'; this.bannerUntil = this.time + 2.2; }
    if (this.banner && this.time > this.bannerUntil && this.banner !== 'FINAL LAP') this.banner = '';
    if (p.finished && this.state === 'racing') {
      this.state = 'finished';
      this.banner = '';
      sound.beep(true);
    }
    const goingBackwards = p.speed < -8;
    this.wrongWayTime = goingBackwards ? this.wrongWayTime + dt : 0;
    this.wrongWay = this.wrongWayTime > 0.7;

    sound.setEngine(Math.abs(p.speed) / 445, p.sliding > 0.35);
  }

  updateCamera(dt) {
    const p = this.player;
    const lookAhead = 120 + Math.abs(p.speed) * 0.34;
    const tx = p.x + Math.cos(p.heading) * lookAhead * 0.55;
    const ty = p.y + Math.sin(p.heading) * lookAhead * 0.55;
    const ease = Math.min(1, dt * 4.2);
    this.camera.x += (tx - this.camera.x) * ease;
    this.camera.y += (ty - this.camera.y) * ease;
    const targetZoom = 1.22 - Math.min(0.34, Math.abs(p.speed) / 445 * 0.34);
    this.camera.zoom += (targetZoom - this.camera.zoom) * Math.min(1, dt * 2.4);
    this.shake = Math.max(0, this.shake - dt * 16);
  }

  draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    const world = { cars: this.cars, player: this.player, particles: this.particles, skidMarks: this.skidMarks };
    if (this.state === 'title' || this.state === 'finished') {
      ctx.save();
      applyFullView(ctx);
      renderWorld(ctx, track, world);
      ctx.restore();
    } else {
      ctx.save();
      if (this.shake > 0.2) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      applyChaseView(ctx, this.camera);
      renderWorld(ctx, track, world);
      ctx.restore();
    }
    if (this.state === 'title') { drawTitleScreen(ctx, this); return; }
    if (this.state === 'finished') { drawResultsScreen(ctx, this); return; }
    drawRaceHud(ctx, track, this, this.player);
    if (this.state === 'countdown') drawCountdown(ctx, this.countdown);
    if (this.state === 'paused') drawPausedVeil(ctx);
  }
}

const race = new Race();

function handleKeyPress(key) {
  if (race.state === 'title' && (key === 'enter' || mouseClicked)) race.startRace();
  else if (race.state === 'title' && key !== 'p' && key !== 'r') { /* stay on title */ }
  if (key === 'r') race.startRace();
  if (key === 'p') {
    if (race.state === 'racing') race.state = 'paused';
    else if (race.state === 'paused') race.state = 'racing';
  }
  if (key === 'm') sound.toggleMute();
}

// --- screenshot scenes ------------------------------------------------------
// The shots are real renders of this same game: each mode parks the field in
// a genuine race situation (grid, mid-race duel, hairpin drift, results) with
// fixed clocks, so the pictures are identical on every machine.

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

function placeCarAt(car, distAlong, lateral, speed, headingExtra = 0, lap = 1, progress = null) {
  const spot = track.pointAt(track.startDist + distAlong, lateral);
  car.x = spot.x; car.y = spot.y;
  car.heading = spot.ang + headingExtra;
  car.vx = Math.cos(car.heading) * speed;
  car.vy = Math.sin(car.heading) * speed;
  car.speed = speed;
  car.sampleHint = track.nearestIndex(car.x, car.y, null);
  car.progress = progress ?? distAlong;
  car.lap = lap;
}

function stageShotScene(mode) {
  race.reset();
  const L = track.length;
  if (mode === 'grid') {
    race.state = 'title';
  } else if (mode === 'race') {
    race.state = 'racing';
    race.time = 97.4;
    // Lap 2, north-shore straight: the player hunts the leader.
    placeCarAt(race.cars[1], L + 3050, -12, 402, 0, 2, L + 3050); // Okafor, ahead
    placeCarAt(race.player, L + 2960, 14, 428, 0, 2, L + 2960);
    placeCarAt(race.cars[2], L + 2870, -22, 398, 0, 2, L + 2870); // Marsh, behind
    placeCarAt(race.cars[3], L + 2620, 8, 390, 0, 2, L + 2620);
    placeCarAt(race.cars[4], L + 3310, 18, 388, 0, 2, L + 3310);
    placeCarAt(race.cars[5], L + 2380, -6, 381, 0, 2, L + 2380);
    race.player.lapStartTime = 97.4 - 41.2;
    race.player.bestLapTime = 78.6;
    race.player.lastLapTime = 79.8;
    race.camera.x = race.player.x + 40; race.camera.y = race.player.y + 30;
    race.camera.zoom = 0.94;
    race.banner = '';
  } else if (mode === 'drift') {
    race.state = 'racing';
    race.time = 132.8;
    // Lap 2, west hairpin: full lock, tail out, smoke up.
    const hairpinDist = L + 1080;
    placeCarAt(race.player, hairpinDist, -8, 238, 0.62, 2, hairpinDist);
    race.player.sliding = 0.85;
    race.player.steerVis = -0.5;
    placeCarAt(race.cars[4], hairpinDist - 150, 16, 262, 0.1, 2, hairpinDist - 150); // Petrova pressing
    placeCarAt(race.cars[1], hairpinDist + 330, 4, 301, 0, 2, hairpinDist + 330);
    placeCarAt(race.cars[2], hairpinDist - 420, -14, 288, 0, 2, hairpinDist - 420);
    placeCarAt(race.cars[3], hairpinDist + 640, -10, 296, 0, 2, hairpinDist + 640);
    placeCarAt(race.cars[5], hairpinDist - 700, 10, 277, 0, 2, hairpinDist - 700);
    race.player.lapStartTime = 132.8 - 54.6;
    race.player.bestLapTime = 78.6;
    // A short trail of skid marks and smoke, laid by hand for the still.
    for (let k = 0; k < 16; k++) {
      const back = track.pointAt(track.startDist + hairpinDist - 26 - k * 13, -8 - k * 1.1);
      race.skidMarks.push({ x1: back.x - 11, y1: back.y, x2: back.x + 11, y2: back.y + 4, width: 5, alpha: 0.3 });
    }
    for (let k = 0; k < 9; k++) {
      race.particles.push({
        x: race.player.x - 20 - k * 7, y: race.player.y + 8 - k * 3,
        vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 8 + k * 1.7, colour: '#e8e4de',
      });
    }
    race.camera.x = race.player.x - 30; race.camera.y = race.player.y + 66;
    race.camera.zoom = 1.12;
  } else if (mode === 'finish') {
    race.state = 'finished';
    race.time = 243.9;
    const finals = [
      [race.player, 243.9, 76.9], [race.cars[1], 245.2, 77.8], [race.cars[4], 247.6, 78.1],
      [race.cars[2], 249.8, 78.9], [race.cars[3], 252.4, 79.6], [race.cars[5], 255.1, 80.4],
    ];
    finals.forEach(([car, time, best], i) => {
      placeCarAt(car, RACE_LAPS * L + 130 - i * 64, (i % 2 === 0 ? -16 : 17), 120, 0, 3, RACE_LAPS * L + 60);
      car.finished = true;
      car.finishTime = time;
      car.bestLapTime = best;
    });
    race.player.finishTime = 243.9;
  }
  rankCars(race.cars);
  race.draw();
  requestAnimationFrame(() => { race.draw(); window.__shotReady = true; });
}

if (shotMode) {
  stageShotScene(shotMode);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (mouseClicked && race.state === 'title') { race.startRace(); mouseClicked = false; }
    if (race.state !== 'paused') race.update(dt);
    race.updateCamera(dt);
    race.draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
