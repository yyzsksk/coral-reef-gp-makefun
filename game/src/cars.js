// Cars and racing: arcade physics with a real drift model, five AI drivers
// who brake for corners and fight for the racing line, and the race book —
// laps, positions, timing — that the HUD reads from.

import {
  ENTRANTS, RACE_LAPS, TRACK_HALF_WIDTH,
  ENGINE_ACCEL, BRAKE_ACCEL, REVERSE_ACCEL, MAX_REVERSE_SPEED, OFFTRACK_MAX_SPEED, STEER_RATE,
} from './config.js';

export function angleWrap(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

let nextCarId = 0;

export class Car {
  constructor(track, entrant, gridSlot) {
    this.id = nextCarId++;
    this.track = track;
    this.entrant = entrant;
    this.isPlayer = gridSlot === 0;
    // Grid: two columns behind the start line, player on the second row.
    const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
    const behind = 46 + row * 44;
    const lateral = col === 0 ? -27 : 27;
    const spot = track.pointAt(track.startDist - behind, lateral);
    this.x = spot.x; this.y = spot.y;
    this.heading = spot.ang;
    this.vx = 0; this.vy = 0;
    this.speed = 0; // signed speed along the nose
    this.steerVis = 0;
    this.sliding = 0; // 0 gripped, 1 fully sideways
    this.offTrack = false;
    this.brakeLight = false;
    // Race book.
    this.sampleHint = track.nearestIndex(this.x, this.y, null);
    this.progress = -behind; // arc distance travelled since the start line
    this.lap = 1;
    this.lapStartTime = 0;
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.finished = false;
    this.finishTime = null;
    this.position = gridSlot + 1;
    // AI temperament.
    this.lateralBias = (Math.sin(this.id * 12.9898) * 0.5) * 26;
    this.reaction = 0.9 + Math.abs(Math.sin(this.id * 78.233)) * 0.25;
  }

  get lapFraction() {
    const L = this.track.length;
    return ((this.progress % L) + L) % L / L;
  }

  // Advance the lap book from the centreline tracker. Called once a frame
  // after the car moves; raceTime is the shared race clock.
  updateProgress(raceTime) {
    const track = this.track;
    const near = track.distanceFromCentre(this.x, this.y, this.sampleHint);
    const prevDist = track.samples[this.sampleHint].dist;
    let delta = track.samples[near.index].dist - prevDist;
    const L = track.length;
    if (delta > L / 2) delta -= L;
    if (delta < -L / 2) delta += L;
    this.sampleHint = near.index;
    this.progress += delta;
    this.offTrack = near.distance > TRACK_HALF_WIDTH - 4;
    const lapNow = Math.floor(this.progress / L) + 1;
    if (lapNow > this.lap && this.progress > 0) {
      const lapTime = raceTime - this.lapStartTime;
      if (this.lap >= 1 && lapTime > 5) {
        this.lastLapTime = lapTime;
        if (this.bestLapTime === null || lapTime < this.bestLapTime) this.bestLapTime = lapTime;
      }
      this.lap = lapNow;
      this.lapStartTime = raceTime;
    }
    if (!this.finished && this.progress >= RACE_LAPS * L) {
      this.finished = true;
      this.finishTime = raceTime;
    }
  }
}

// Shared driving step. input: {throttle -1..1, steer -1..1, handbrake bool}.
export function driveCar(car, input, dt, effects) {
  const forwardX = Math.cos(car.heading), forwardY = Math.sin(car.heading);
  let fSpeed = car.vx * forwardX + car.vy * forwardY;
  const latX = -forwardY, latY = forwardX;
  let lSpeed = car.vx * latX + car.vy * latY;

  const topSpeed = car.isPlayer ? 445 : car.entrant.topSpeed;
  const cap = car.offTrack ? OFFTRACK_MAX_SPEED : topSpeed;

  if (input.throttle > 0) {
    fSpeed += ENGINE_ACCEL * input.throttle * dt * (fSpeed > cap * 0.72 ? 0.45 : 1);
  } else if (input.throttle < 0) {
    // The same pedal brakes from speed, then reverses from a standstill.
    if (fSpeed > 12) fSpeed -= BRAKE_ACCEL * dt;
    else fSpeed += REVERSE_ACCEL * input.throttle * dt;
  }
  car.brakeLight = input.throttle < 0 && fSpeed > 12;

  // Rolling drag and air drag; sand drags far harder than tarmac.
  const drag = car.offTrack ? 1.15 : 0.22;
  fSpeed -= fSpeed * drag * dt;
  fSpeed -= Math.sign(fSpeed) * Math.min(Math.abs(fSpeed), (car.offTrack ? 60 : 9) * dt);
  if (fSpeed > cap) fSpeed = Math.max(cap, fSpeed - 260 * dt);
  if (fSpeed < -MAX_REVERSE_SPEED) fSpeed = -MAX_REVERSE_SPEED;

  // Steering bites harder mid-speed, fades at a crawl and at top speed.
  const speedRatio = Math.min(1, Math.abs(fSpeed) / 300);
  const steerPower = STEER_RATE * (0.25 + 0.75 * speedRatio) * (input.handbrake ? 1.45 : 1);
  car.heading += input.steer * steerPower * dt * (fSpeed < 0 ? -1 : 1) * Math.min(1, Math.abs(fSpeed) / 120 + 0.15);
  car.steerVis += ((input.steer * 0.5) - car.steerVis) * Math.min(1, dt * 10);

  // Grip: the tyres kill sideways velocity, unless the handbrake lets go.
  const grip = input.handbrake ? 1.6 : 9.5;
  const before = lSpeed;
  lSpeed -= lSpeed * Math.min(1, grip * dt);
  car.sliding = Math.max(0, Math.min(1, (Math.abs(before) - 26) / 90));
  if (input.handbrake && Math.abs(fSpeed) > 130) car.sliding = Math.max(car.sliding, 0.55);

  const nfx = Math.cos(car.heading), nfy = Math.sin(car.heading);
  car.vx = nfx * fSpeed + (-nfy) * lSpeed;
  car.vy = nfy * fSpeed + nfx * lSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fSpeed;

  if (effects && (car.sliding > 0.3 || car.offTrack) && Math.abs(fSpeed) > 60) {
    effects(car, before);
  }
}

// One AI brain: aim at a point on the racing line ahead, brake early for
// bends, back off when a rival's tail fills the windscreen.
export function aiInput(car, cars, dt) {
  const track = car.track;
  const speed = Math.max(0, car.speed);
  const lookAhead = 70 + speed * 0.62;
  const bend = track.bendAt(car.sampleHint + Math.floor(lookAhead / 10) + 10, 16);
  const inside = -Math.sign(bend) * Math.min(20, Math.abs(bend) * 26);
  const weave = Math.sin(car.progress * 0.0016 + car.id * 2.4) * 9;
  const targetDist = car.progress + track.startDist + lookAhead;
  const target = track.pointAt(targetDist, car.lateralBias * 0.4 + inside + weave);
  const toTarget = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = Math.max(-1, Math.min(1, angleWrap(toTarget - car.heading) * 2.4));

  // Corner speed from the sharpest bend in the next stretch of road.
  let sharpest = 0;
  for (let k = 4; k <= 22; k += 6) sharpest = Math.max(sharpest, Math.abs(track.bendAt(car.sampleHint + k, 8)));
  const cornerSpeed = car.entrant.topSpeed * Math.max(0.34, 1 - sharpest * 1.05) * car.entrant.skill;
  let throttle = speed < cornerSpeed ? 1 : -0.85;
  const handbrake = sharpest > 0.62 && speed > cornerSpeed + 55;

  // Keep the field close and the paint unswapped: lift off behind a rival.
  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x, dy = other.y - car.y;
    const ahead = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
    const side = -dx * Math.sin(car.heading) + dy * Math.cos(car.heading);
    if (ahead > 0 && ahead < 74 && Math.abs(side) < 26) {
      if (speed > other.speed) throttle = Math.min(throttle, -0.4);
    }
  }
  // Gentle rubber-banding keeps the pack racing to the flag.
  const leader = Math.max(...cars.map((c) => c.progress));
  const gap = leader - car.progress;
  const boost = Math.max(-14, Math.min(22, gap * 0.012));
  return { throttle, steer, handbrake, boost };
}

// Soft bodywork: overlapping cars push apart and trade a little speed.
export function resolveCollisions(cars, onBump) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = 34;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const trade = 0.82;
      a.vx *= trade; a.vy *= trade; b.vx *= trade; b.vy *= trade;
      if (onBump && (a.isPlayer || b.isPlayer)) onBump();
    }
  }
}

// Order the field: finished first by time, then by race distance.
export function rankCars(cars) {
  const sorted = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((car, i) => { car.position = i + 1; });
  return sorted;
}

export function buildField(track) {
  nextCarId = 0;
  const order = [2, 0, 3, 1, 4, 5]; // grid slots: player starts third
  return ENTRANTS.map((entrant, i) => new Car(track, entrant, order[i]));
}
