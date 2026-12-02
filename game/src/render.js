// Everything the player sees: the desert-coast world, the cars, the weather
// of light at golden hour, and an interface that stays off the road.
// One job: drawing. Race state arrives finished; nothing here mutates it.

import { VIEW_W, VIEW_H, RACE_LAPS, TRACK_HALF_WIDTH, SPEED_TO_KMH } from './config.js';
import { mulberry32 } from './track.js';

const INK = '#1d1420';
const PAPER = '#fff7e8';

// Pre-baked sand speckle so the ground has grain without per-frame randomness.
const SPECKLES = (() => {
  const rng = mulberry32(777);
  const dots = [];
  for (let i = 0; i < 900; i++) dots.push({ x: rng() * 2600, y: rng() * 1700, r: 1 + rng() * 2.6, a: 0.05 + rng() * 0.1 });
  return dots;
})();

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function pathFromSamples(ctx, samples, close = true) {
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  if (close) ctx.closePath();
}

function strokeRibbon(ctx, track, width, style) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  pathFromSamples(ctx, track.samples);
  ctx.stroke();
}

// --- the world ------------------------------------------------------------

function drawGround(ctx, track) {
  const grad = ctx.createLinearGradient(0, 0, 2600, 1700);
  grad.addColorStop(0, '#f2c078');
  grad.addColorStop(0.55, '#eaa95e');
  grad.addColorStop(1, '#dd8f4c');
  ctx.fillStyle = grad;
  ctx.fillRect(-200, -200, 3000, 2100);
  ctx.fillStyle = '#8a5a2b';
  for (const d of SPECKLES) { ctx.globalAlpha = d.a; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // The lagoon the circuit is named for.
  ctx.save();
  ctx.translate(1620, 800);
  const water = ctx.createRadialGradient(-60, -40, 30, 0, 0, 330);
  water.addColorStop(0, '#7fe3d0');
  water.addColorStop(0.7, '#2fbfae');
  water.addColorStop(1, '#1899a8');
  ctx.fillStyle = water;
  ctx.beginPath(); ctx.ellipse(0, 0, 330, 215, 0.25, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,250,230,0.85)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.ellipse(0, 0, 338, 222, 0.25, 0, 7); ctx.stroke();
  ctx.restore();
  // Infield scrub patches.
  ctx.fillStyle = 'rgba(146,166,62,0.5)';
  for (const [x, y, r] of [[760, 830, 190], [1180, 1010, 150], [2020, 830, 130], [900, 620, 110]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0.4, 0, 7); ctx.fill();
  }
}

function drawSceneryItem(ctx, item) {
  const { x, y, scale } = item;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(item.flip ? -scale : scale, scale);
  if (item.kind === 'palm') {
    ctx.strokeStyle = '#7a4b21'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(3, -6, 7, -16); ctx.stroke();
    ctx.strokeStyle = '#2e8b47'; ctx.lineWidth = 4;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.4;
      ctx.beginPath(); ctx.moveTo(7, -16);
      ctx.quadraticCurveTo(7 + Math.cos(a) * 13, -16 + Math.sin(a) * 7 - 4, 7 + Math.cos(a) * 21, -16 + Math.sin(a) * 10 + 3);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,20,10,0.18)';
    ctx.beginPath(); ctx.ellipse(2, 12, 17, 5, 0, 0, 7); ctx.fill();
  } else if (item.kind === 'cactus') {
    ctx.fillStyle = '#2f9e5f';
    ctx.beginPath(); ctx.roundRect(-4, -20, 8, 32, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-13, -14, 6, 13, 3); ctx.fill();
    ctx.beginPath(); ctx.roundRect(7, -17, 6, 15, 3); ctx.fill();
    ctx.fillStyle = '#ff5d7a';
    ctx.beginPath(); ctx.arc(0, -22, 3.4, 0, 7); ctx.fill();
  } else if (item.kind === 'rock') {
    ctx.fillStyle = '#b08968';
    ctx.beginPath(); ctx.moveTo(-11, 7); ctx.lineTo(-5, -6); ctx.lineTo(4, -9); ctx.lineTo(12, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(4, -9); ctx.lineTo(7, 0); ctx.lineTo(-2, 0); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#fff3da';
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(0, -10); ctx.lineTo(14, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e2492f';
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(0, -10); ctx.lineTo(3, 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawLandmarks(ctx, track) {
  // Grandstand on the west climb, facing the start line.
  ctx.save();
  ctx.translate(196, 1010);
  ctx.fillStyle = 'rgba(30,20,10,0.2)';
  ctx.fillRect(-86, -108, 150, 226);
  ctx.fillStyle = '#5b3a8c';
  ctx.fillRect(-92, -118, 150, 12);
  ctx.fillStyle = '#fdf6e9';
  ctx.fillRect(-88, -106, 142, 212);
  const crowd = ['#e2492f', '#37b6ff', '#ffcf3f', '#2fbf71', '#f4f1e6', '#8a5cf6'];
  const rng = mulberry32(42);
  for (let r = 0; r < 12; r++) for (let c = 0; c < 11; c++) {
    ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
    ctx.fillRect(-80 + c * 12.4, -96 + r * 16.6, 8.6, 10.5);
  }
  ctx.fillStyle = INK;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.save(); ctx.rotate(-Math.PI / 2); ctx.fillText('CORAL REEF GRAND PRIX', 0, 66); ctx.restore();
  ctx.restore();

  // Pit building on the south return.
  ctx.save();
  ctx.translate(1010, 1606);
  ctx.fillStyle = '#fdf6e9'; ctx.fillRect(-170, -26, 340, 52);
  ctx.fillStyle = '#e2492f'; ctx.fillRect(-170, -26, 340, 13);
  ctx.fillStyle = '#33414f';
  for (let i = 0; i < 6; i++) ctx.fillRect(-152 + i * 56, 2, 40, 20);
  ctx.fillStyle = INK; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('PIT LANE · CREWS READY', 0, -33);
  ctx.restore();

  // Start gantry banner across the west climb.
  const s = track.sampleAt(track.startIndex);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.ang + Math.PI / 2);
  ctx.fillStyle = '#20303e';
  ctx.fillRect(-TRACK_HALF_WIDTH - 16, -7, 14, 14);
  ctx.fillRect(TRACK_HALF_WIDTH + 2, -7, 14, 14);
  ctx.restore();
}

function drawTrackSurface(ctx, track) {
  // Soft shadow, red-and-white kerbs on the bends, asphalt, centre dashes.
  ctx.save();
  ctx.translate(9, 13);
  strokeRibbon(ctx, track, TRACK_HALF_WIDTH * 2 + 16, 'rgba(90,45,20,0.35)');
  ctx.restore();
  strokeRibbon(ctx, track, TRACK_HALF_WIDTH * 2 + 13, '#f6efe2');
  // Kerb blocks where the road bends hardest.
  const n = track.count;
  for (let i = 0; i < n; i += 2) {
    const bend = Math.abs(track.bendAt(i, 10));
    if (bend < 0.16) continue;
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const nx = -Math.sin(s.ang), ny = Math.cos(s.ang);
      const x = s.x + nx * (TRACK_HALF_WIDTH + 4) * side, y = s.y + ny * (TRACK_HALF_WIDTH + 4) * side;
      ctx.fillStyle = (i >> 1) % 2 === 0 ? '#d8362a' : '#f8f3e6';
      ctx.save(); ctx.translate(x, y); ctx.rotate(s.ang);
      ctx.fillRect(-8, -5, 16, 10);
      ctx.restore();
    }
  }
  strokeRibbon(ctx, track, TRACK_HALF_WIDTH * 2, '#3d3a41');
  strokeRibbon(ctx, track, TRACK_HALF_WIDTH * 2 - 10, '#45424b');
  // Worn racing line: a darker polished band wandering across the road.
  ctx.strokeStyle = 'rgba(20,18,24,0.20)';
  ctx.lineWidth = 30;
  ctx.beginPath();
  for (let i = 0; i <= n; i += 3) {
    const s = track.sampleAt(i);
    const bend = track.bendAt(i, 16);
    const off = -Math.sign(bend) * Math.min(17, Math.abs(bend) * 20);
    const x = s.x - Math.sin(s.ang) * off, y = s.y + Math.cos(s.ang) * off;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(255,250,238,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= n; i += 2) {
      const s = track.sampleAt(i);
      const x = s.x - Math.sin(s.ang) * (TRACK_HALF_WIDTH - 5) * side;
      const y = s.y + Math.cos(s.ang) * (TRACK_HALF_WIDTH - 5) * side;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Start/finish: a chequered band the whole width of the road.
  const s = track.sampleAt(track.startIndex);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.ang);
  const cell = (TRACK_HALF_WIDTH * 2) / 8;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
    ctx.fillStyle = (r + c) % 2 === 0 ? '#14100f' : '#fdfbf4';
    ctx.fillRect(-9 + r * 6, -TRACK_HALF_WIDTH + c * cell, 6, cell);
  }
  ctx.restore();
}

// --- cars -----------------------------------------------------------------

export function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Ground shadow, offset by the low sun.
  ctx.fillStyle = 'rgba(40,20,5,0.28)';
  ctx.beginPath(); ctx.ellipse(5, 7, 24, 13, 0, 0, 7); ctx.fill();
  ctx.rotate(car.heading);
  const body = car.entrant.colour, trim = car.entrant.trim;
  // Wheels; the front pair turns with the steering.
  ctx.fillStyle = '#17151a';
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer); ctx.fillRect(-6, -3.4, 12, 6.8); ctx.restore();
  };
  wheel(12, -14.5, car.steerVis); wheel(12, 14.5, car.steerVis);
  wheel(-12, -14.5, 0); wheel(-12, 14.5, 0);
  // Body: a long nose, a cabin, a rear wing — a silhouette per livery.
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-21, -12.5, 42, 25, 8); ctx.fill();
  ctx.beginPath(); ctx.roundRect(2, -9.5, 17, 19, 7); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(-8, -8, 15, 16, 5); ctx.fill();
  ctx.fillStyle = 'rgba(190,235,255,0.9)';
  ctx.beginPath(); ctx.roundRect(1.5, -6.4, 5.5, 12.8, 2.6); ctx.fill();
  // Livery stripe and number roundel.
  ctx.fillStyle = trim;
  ctx.fillRect(-21, -2.6, 42, 5.2);
  ctx.fillStyle = '#fdfbf4';
  ctx.beginPath(); ctx.arc(-13.5, 0, 5.6, 0, 7); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '700 8.5px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(car.id + 1), -13.5, 0.4);
  // Rear wing and brake glow.
  ctx.fillStyle = trim;
  ctx.fillRect(-23.5, -13.5, 5, 27);
  if (car.brakeLight) {
    ctx.fillStyle = '#ff2d20';
    ctx.fillRect(-24.5, -10, 2.6, 6); ctx.fillRect(-24.5, 4, 2.6, 6);
  }
  ctx.restore();
  // Player marker: a bobbing chevron so your car is never lost in the pack.
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 34 - Math.sin(performance.now() / 280) * 3);
    ctx.fillStyle = '#ffcf3f';
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(-9, -5); ctx.lineTo(9, -5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

// --- whole-scene rendering -------------------------------------------------

export function renderWorld(ctx, track, world) {
  drawGround(ctx, track);
  for (const item of track.scenery) drawSceneryItem(ctx, item);
  drawLandmarks(ctx, track);
  drawTrackSurface(ctx, track);
  // Skid marks live under the cars.
  ctx.strokeStyle = 'rgba(22,20,26,0.5)';
  ctx.lineCap = 'round';
  for (const mark of world.skidMarks) {
    ctx.globalAlpha = mark.alpha;
    ctx.lineWidth = mark.width;
    ctx.beginPath(); ctx.moveTo(mark.x1, mark.y1); ctx.lineTo(mark.x2, mark.y2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Cars in race order, leader last so it sits on top.
  const ordered = [...world.cars].sort((a, b) => a.position - b.position).reverse();
  for (const car of ordered) drawCar(ctx, car, car === world.player);
  // Particles: drift smoke and sand dust.
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.5;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Fit the whole circuit into the view (title, results, cover shot).
export function applyFullView(ctx) {
  const scale = Math.min(VIEW_W / 2720, VIEW_H / 1820);
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-1300, -850);
}

// Chase camera: smooth follow, pulls back and widens as speed builds.
export function applyChaseView(ctx, camera) {
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
}

// --- interface --------------------------------------------------------------

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(24,16,26,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,247,232,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawMinimap(ctx, track, cars, player) {
  const x = 22, y = VIEW_H - 168, w = 218, h = 146;
  panel(ctx, x, y, w, h, 0.66);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(w / 2760, w / 2760);
  ctx.translate(-1300, -850);
  ctx.strokeStyle = 'rgba(255,247,232,0.9)'; ctx.lineWidth = 34;
  pathFromSamples(ctx, track.samples);
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.entrant.colour;
    ctx.beginPath(); ctx.arc(car.x, car.y, car === player ? 34 : 27, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke();
  }
  ctx.restore();
}

export function drawRaceHud(ctx, track, race, player) {
  ctx.textBaseline = 'alphabetic';
  // Lap and position, top left.
  panel(ctx, 22, 20, 196, 88);
  ctx.fillStyle = PAPER;
  ctx.font = '700 33px system-ui, sans-serif'; ctx.textAlign = 'left';
  const lapShown = Math.min(RACE_LAPS, Math.max(1, player.lap));
  ctx.fillText(`LAP ${lapShown}/${RACE_LAPS}`, 40, 62);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffcf3f';
  ctx.fillText(`POS ${player.position} / ${race.cars.length}`, 40, 92);
  // Timing tower, top right.
  panel(ctx, VIEW_W - 252, 20, 230, 108);
  ctx.fillStyle = PAPER;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('TIME', VIEW_W - 234, 48);
  ctx.fillText('LAP', VIEW_W - 234, 76);
  ctx.fillText('BEST', VIEW_W - 234, 104);
  ctx.textAlign = 'right';
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillText(formatTime(race.time), VIEW_W - 40, 48);
  ctx.fillText(formatTime(race.time - player.lapStartTime), VIEW_W - 40, 76);
  ctx.fillText(formatTime(player.bestLapTime), VIEW_W - 40, 104);
  ctx.textAlign = 'left';
  // Speed readout, bottom right: the big number the brief asks for.
  panel(ctx, VIEW_W - 232, VIEW_H - 128, 210, 106);
  const kmh = Math.round(Math.abs(player.speed) * SPEED_TO_KMH);
  ctx.fillStyle = PAPER;
  ctx.font = '700 54px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 78, VIEW_H - 62);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W - 40, VIEW_H - 62);
  // Throttle/brake bar under the number.
  const ratio = Math.min(1, Math.abs(player.speed) / 445);
  ctx.fillStyle = 'rgba(255,247,232,0.22)';
  ctx.fillRect(VIEW_W - 214, VIEW_H - 48, 168, 9);
  ctx.fillStyle = player.brakeLight ? '#ff5040' : '#37d67a';
  ctx.fillRect(VIEW_W - 214, VIEW_H - 48, 168 * ratio, 9);
  ctx.textAlign = 'left';
  drawMinimap(ctx, track, race.cars, player);
  // Live standings strip, top centre.
  const standings = [...race.cars].sort((a, b) => a.position - b.position);
  panel(ctx, VIEW_W / 2 - 218, 20, 436, 40, 0.62);
  ctx.font = '600 16.5px system-ui, sans-serif';
  standings.forEach((car, i) => {
    const sx = VIEW_W / 2 - 202 + i * 70;
    ctx.fillStyle = car.entrant.colour;
    ctx.beginPath(); ctx.arc(sx + 7, 40, 7, 0, 7); ctx.fill();
    ctx.fillStyle = car === player ? '#ffcf3f' : PAPER;
    ctx.fillText(`${car.position}`, sx + 19, 46);
  });
  // Centre messages.
  ctx.textAlign = 'center';
  if (race.banner) {
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(24,16,26,0.85)';
    ctx.strokeText(race.banner, VIEW_W / 2, 148);
    ctx.fillStyle = '#ffcf3f';
    ctx.fillText(race.banner, VIEW_W / 2, 148);
  }
  if (race.wrongWay) {
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillStyle = '#ff5040';
    ctx.fillText('WRONG WAY — TURN AROUND', VIEW_W / 2, 196);
  }
  ctx.textAlign = 'left';
}

export function drawCountdown(ctx, secondsLeft) {
  const n = Math.ceil(secondsLeft);
  ctx.save();
  ctx.translate(VIEW_W / 2, 250);
  // Three lamp circles that fill red, then green for GO.
  for (let i = 0; i < 3; i++) {
    const lit = secondsLeft <= 3 - i;
    ctx.fillStyle = secondsLeft <= 0 ? '#37d67a' : lit ? '#ff3b30' : 'rgba(30,20,30,0.75)';
    ctx.beginPath(); ctx.arc((i - 1) * 56, 0, 21, 0, 7); ctx.fill();
    ctx.strokeStyle = PAPER; ctx.lineWidth = 2.5; ctx.stroke();
  }
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(24,16,26,0.85)';
  const label = secondsLeft <= 0 ? 'GO!' : String(Math.max(1, n));
  ctx.strokeText(label, 0, 92);
  ctx.fillStyle = secondsLeft <= 0 ? '#37d67a' : PAPER;
  ctx.fillText(label, 0, 92);
  ctx.restore();
}

export function drawTitleScreen(ctx, race) {
  ctx.fillStyle = 'rgba(22,12,20,0.38)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 56, 52, 560, 300, 0.88);
  ctx.fillStyle = '#ffcf3f';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('MAKE.FUN GRAND PRIX SERIES', 88, 102);
  ctx.fillStyle = PAPER;
  ctx.font = '800 57px system-ui, sans-serif';
  ctx.fillText('CORAL REEF', 86, 162);
  ctx.fillText('GRAND PRIX', 86, 222);
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,232,0.92)';
  ctx.fillText('Three laps of a desert-coast circuit around a turquoise', 88, 262);
  ctx.fillText('lagoon. Six cars, one chequered flag, no brakes spared —', 88, 290);
  ctx.fillText('well, brake early for the hairpin. It rewards it.', 88, 318);
  panel(ctx, 56, VIEW_H - 118, 700, 66, 0.82);
  ctx.fillStyle = PAPER;
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('ENTER / CLICK  start      ↑ ↓ ← → or WASD  drive      SPACE  drift      P pause      R restart', 80, VIEW_H - 78);
  if (race && race.cars) {
    ctx.fillStyle = 'rgba(24,16,26,0.82)';
    ctx.beginPath(); ctx.roundRect(VIEW_W - 330, 52, 274, 196, 12); ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('THE FIELD', VIEW_W - 302, 84);
    ctx.font = '600 16.5px system-ui, sans-serif';
    race.cars.forEach((car, i) => {
      const y = 112 + i * 22;
      ctx.fillStyle = car.entrant.colour;
      ctx.fillRect(VIEW_W - 302, y - 11, 16, 12);
      ctx.fillStyle = PAPER;
      ctx.fillText(`${car.entrant.name} — ${car.entrant.car}`, VIEW_W - 278, y);
    });
  }
}

export function drawResultsScreen(ctx, race) {
  ctx.fillStyle = 'rgba(22,12,20,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 96, 660, 452, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('🏁  CHEQUERED FLAG  🏁', VIEW_W / 2, 148);
  ctx.fillStyle = PAPER;
  ctx.font = '800 40px system-ui, sans-serif';
  const player = race.player;
  ctx.fillText(player.position === 1 ? 'YOU WIN THE GRAND PRIX!' : `YOU FINISH ${ordinal(player.position)}`, VIEW_W / 2, 198);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,232,0.85)';
  ctx.fillText(`Race time ${formatTime(player.finishTime ?? race.time)} · Best lap ${formatTime(player.bestLapTime)}`, VIEW_W / 2, 230);
  const standings = [...race.cars].sort((a, b) => a.position - b.position);
  ctx.textAlign = 'left';
  standings.forEach((car, i) => {
    const y = 282 + i * 38;
    if (car === player) {
      ctx.fillStyle = 'rgba(255,207,63,0.2)';
      ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 296, y - 25, 592, 33, 8); ctx.fill();
    }
    ctx.fillStyle = car.entrant.colour;
    ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 282, y - 19, 20, 15, 4); ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillText(`${car.position}.  ${car.entrant.name}`, VIEW_W / 2 - 248, y);
    ctx.fillText(car.entrant.car, VIEW_W / 2 - 40, y);
    ctx.textAlign = 'right';
    ctx.font = '700 19px ui-monospace, monospace';
    ctx.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', VIEW_W / 2 + 282, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,247,232,0.85)';
  ctx.fillText('Press R or click to race again', VIEW_W / 2, 282 + standings.length * 38 + 22);
  ctx.textAlign = 'left';
}

export function drawPausedVeil(ctx) {
  ctx.fillStyle = 'rgba(22,12,20,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = PAPER;
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Press P to keep racing', VIEW_W / 2, VIEW_H / 2 + 36);
  ctx.textAlign = 'left';
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th'][n - 1] || `${n}th`;
}
