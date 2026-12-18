import { DIFFICULTIES } from './state.js';

export const VIRTUAL_W = 420;
export const VIRTUAL_H = 660;
const ROAD_LEFT = 54;
const ROAD_RIGHT = 366;
const ROAD_W = ROAD_RIGHT - ROAD_LEFT; // 312
const LANE_COUNT = 4;
const LANE_W = ROAD_W / LANE_COUNT; // 78 (divider line sits 39px from each lane center)
const BIKE_Y = 535;
const BIKE_HW = 14; // BIKE_HW + min car.hw (28) = 42 > 39 -> NO squeezing down white lines!
const BIKE_HH = 32;
const TRAFFIC_REL_SPEED = 0.88; // Uniform so waves keep fixed spacing and never bunch up

const VEHICLE_SPECS = {
  sedan: { w: 62, h: 122, hw: 29, hh: 56, src: './assets/car-blue.png', color: '#2563eb' },
  coupe: { w: 60, h: 120, hw: 28, hh: 55, src: './assets/car-yellow.png', color: '#f59e0b' },
  truck: { w: 68, h: 148, hw: 32, hh: 68, src: './assets/truck-teal.png', color: '#0d9488' },
};
const VEHICLE_KEYS = ['sedan', 'coupe', 'sedan', 'truck'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function laneCenterX(lane) {
  return ROAD_LEFT + LANE_W * lane + LANE_W / 2;
}

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(lerp(ca[0], cb[0], t));
  const g = Math.round(lerp(ca[1], cb[1], t));
  const bl = Math.round(lerp(ca[2], cb[2], t));
  return `rgb(${r},${g},${bl})`;
}

// Day -> Sunset -> Night palette progression based on score
function getPalette(score) {
  const cycle = (score % 3600) / 3600;
  if (cycle < 0.35) {
    const t = cycle / 0.35;
    return {
      shoulder: mixHex('#1e5d3c', '#5c3c2e', t * 0.45),
      road: mixHex('#2b303a', '#2c2733', t),
      line: '#e2e8f0',
      curbA: '#dc2626',
      curbB: '#f1f5f9',
      nightAmount: 0,
    };
  }
  if (cycle < 0.65) {
    const t = (cycle - 0.35) / 0.3;
    return {
      shoulder: mixHex('#3b4c35', '#151c2e', t),
      road: mixHex('#2c2733', '#1a1f2c', t),
      line: mixHex('#e2e8f0', '#cbd5e1', t),
      curbA: mixHex('#dc2626', '#991b1b', t),
      curbB: mixHex('#f1f5f9', '#64748b', t),
      nightAmount: t,
    };
  }
  const t = (cycle - 0.65) / 0.35;
  return {
    shoulder: mixHex('#151c2e', '#1e5d3c', t),
    road: mixHex('#1a1f2c', '#2b303a', t),
    line: mixHex('#cbd5e1', '#e2e8f0', t),
    curbA: mixHex('#991b1b', '#dc2626', t),
    curbB: mixHex('#64748b', '#f1f5f9', t),
    nightAmount: 1 - t,
  };
}

export function createMotoEngine(canvas) {
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIRTUAL_W * dpr;
    canvas.height = VIRTUAL_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  // Load sprites with graceful vector fallback
  const sprites = {};
  function loadSprite(key, src) {
    const img = new Image();
    img.src = src;
    sprites[key] = { img, loaded: false };
    img.addEventListener('load', () => { sprites[key].loaded = true; });
  }
  loadSprite('bike', './assets/bike.png');
  for (const [key, spec] of Object.entries(VEHICLE_SPECS)) {
    loadSprite(key, spec.src);
  }

  // Deterministic wave generator (fixed generous spacing, never overlapping)
  let rng = mulberry32(1);
  let nextWaveDist = 780;
  let waveIndex = 0;
  let lastSafeLane = 1;
  let prevBlockedCount = 0;
  let diff = DIFFICULTIES.NORMAL;
  let cars = [];
  let passedIds = new Set();

  // Live run state
  let mode = 'IDLE'; // 'IDLE' | 'PLAY' | 'SPECTATE' | 'CRASHED'
  let runTime = 0;
  let roadDist = 0;
  let x = 0;         // Normalized -1..+1
  let vx = 0;
  let speed = diff.baseSpeed;
  let maxSpeedKmh = 0;
  let nitro = 1.0;
  let boosting = false;
  let score = 0;
  let rawScore = 0;
  let combo = 0;
  let comboTimer = 0;
  let nearMisses = 0;
  let maxSeconds = 60;
  let shake = 0;

  // Spectator interpolation targets
  let specTarget = null;

  // VFX particles & floating score text
  let particles = [];
  let floaters = [];
  let steerInput = 0;
  let nitroHeld = false;
  let idleDist = 0;

  function resetRun(seed, difficultyKey, capSeconds, runMode) {
    diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.NORMAL;
    rng = mulberry32(Number(seed) || 1);
    nextWaveDist = 780;
    waveIndex = 0;
    lastSafeLane = 1 + (rng() > 0.5 ? 1 : 0);
    prevBlockedCount = 0;
    cars = [];
    passedIds = new Set();

    mode = runMode; // 'PLAY' | 'SPECTATE'
    runTime = 0;
    roadDist = 0;
    x = 0;
    vx = 0;
    speed = diff.baseSpeed;
    maxSpeedKmh = Math.round(speed * 0.28);
    nitro = 1.0;
    boosting = diff.nitroMode === 'AUTO';
    score = 0;
    rawScore = 0;
    combo = 0;
    comboTimer = 0;
    nearMisses = 0;
    maxSeconds = Number(capSeconds) || 0;
    shake = 0;
    specTarget = null;
    particles = [];
    floaters = [];

    spawnWavesUpTo(roadDist + 1300);
  }

  function spawnWavesUpTo(limitDist) {
    while (nextWaveDist <= limitDist) {
      const k = waveIndex++;
      const spawnDist = nextWaveDist;
      const gap = diff.waveGapMin + rng() * (diff.waveGapMax - diff.waveGapMin);

      // Safe lane shifts at most 1 lane per wave so the gap stays reachable at high speed
      const step = rng() < 0.34 ? 0 : rng() < 0.67 ? -1 : 1;
      const safeLane = clamp(lastSafeLane + step, 0, LANE_COUNT - 1);
      lastSafeLane = safeLane;

      const candidates = [];
      for (let i = 0; i < LANE_COUNT; i++) {
        if (i !== safeLane) candidates.push(i);
      }
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }

      const roll = rng();
      let count = 1;
      if (diff.id === 'EASY') {
        count = k >= 2 && roll < 0.45 ? 2 : 1;
      } else if (diff.id === 'NORMAL') {
        if (k >= 7 && prevBlockedCount < 3 && roll < 0.26) count = 3;
        else if (roll < 0.62) count = 2;
      } else {
        // HARD
        if (k >= 3 && prevBlockedCount < 3 && roll < 0.36) count = 3;
        else if (roll < 0.78) count = 2;
      }
      prevBlockedCount = count;

      for (let c = 0; c < count; c++) {
        const lane = candidates[c];
        const type = VEHICLE_KEYS[Math.floor(rng() * VEHICLE_KEYS.length)];
        const spec = VEHICLE_SPECS[type];
        cars.push({
          id: k * 10 + lane,
          spawnDist,
          lane,
          type,
          w: spec.w,
          h: spec.h,
          hw: spec.hw,
          hh: spec.hh,
          y: -180,
          color: spec.color,
        });
      }

      nextWaveDist += gap;
    }
  }

  function spawnSparks(px, py, color = '#facc15', count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      particles.push({
        x: px,
        y: py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 40,
        life: 0.3 + Math.random() * 0.25,
        maxLife: 0.55,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function addFloater(px, py, text, color = '#facc15') {
    floaters.push({ x: px, y: py, text, color, life: 0.85, maxLife: 0.85 });
  }

  function setControls(nextSteer, nextNitro) {
    steerInput = clamp(nextSteer, -1, 1);
    nitroHeld = Boolean(nextNitro);
  }

  function applySpectatePacket(pkt) {
    if (mode !== 'SPECTATE' || !pkt) return;
    specTarget = pkt;
    if (specTarget.dist - roadDist > 260) {
      roadDist = specTarget.dist;
      x = specTarget.x;
      spawnWavesUpTo(roadDist + 1300);
    }
  }

  function triggerCrashVisual(px, py) {
    mode = 'CRASHED';
    shake = 14;
    spawnSparks(px, py, '#f97316', 24);
    spawnSparks(px, py, '#facc15', 16);
    spawnSparks(px, py, '#ef4444', 14);
  }

  function bikeScreenX() {
    const pad = 24;
    const minX = ROAD_LEFT + pad;
    const maxX = ROAD_RIGHT - pad;
    return (minX + maxX) / 2 + x * ((maxX - minX) / 2);
  }

  function getSnapshot() {
    const kmh = Math.round(speed * 0.28);
    return {
      t: Number(runTime.toFixed(2)),
      dist: Math.round(roadDist),
      x: Number(x.toFixed(3)),
      speed: Math.round(speed),
      kmh,
      nitro: Number(nitro.toFixed(2)),
      score,
      combo,
      boosting,
      nearMisses,
      maxSpeedKmh,
      remaining: maxSeconds > 0 ? Math.max(0, maxSeconds - runTime) : null,
      speedNorm: clamp((speed - diff.baseSpeed) / (diff.maxSpeed - diff.baseSpeed), 0, 1),
    };
  }

  function step(dt) {
    const cDt = Math.min(dt, 0.05);
    let event = null;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= cDt;
      p.x += p.vx * cDt;
      p.y += p.vy * cDt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= cDt;
      f.y -= 52 * cDt;
      if (f.life <= 0) floaters.splice(i, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - cDt * 34);

    if (mode === 'IDLE') {
      idleDist += 200 * cDt;
      return null;
    }

    if (mode === 'CRASHED') {
      return null;
    }

    if (mode === 'SPECTATE') {
      runTime += cDt;
      if (specTarget) {
        const pull = 1 - Math.exp(-15 * cDt);
        x = lerp(x, specTarget.x, pull);
        vx = (specTarget.x - x) * 14;
        speed = lerp(speed, specTarget.speed || diff.baseSpeed, 1 - Math.exp(-8 * cDt));
        roadDist += speed * cDt;
        const distErr = specTarget.dist - roadDist;
        roadDist += distErr * (1 - Math.exp(-10 * cDt));
        nitro = specTarget.nitro ?? nitro;
        boosting = Boolean(specTarget.boosting);
        score = specTarget.score ?? score;
        combo = specTarget.combo ?? combo;
        runTime = Math.max(runTime, specTarget.t || runTime);
      } else {
        roadDist += diff.baseSpeed * 0.55 * cDt;
      }
      spawnWavesUpTo(roadDist + 1300);
      cars = cars.filter((car) => {
        car.y = -150 + (roadDist - car.spawnDist) * TRAFFIC_REL_SPEED;
        return car.y < VIRTUAL_H + 220;
      });
      return null;
    }

    // Active local PLAY mode
    runTime += cDt;

    if (diff.nitroMode === 'AUTO') {
      boosting = true;
      nitro = 1;
    } else if (diff.nitroMode === 'MANUAL') {
      if (nitroHeld && nitro > 0.04) {
        boosting = true;
        nitro = Math.max(0, nitro - cDt * 0.34);
      } else {
        boosting = false;
        nitro = Math.min(1, nitro + cDt * 0.09);
      }
    } else {
      boosting = false;
      nitro = 0;
    }

    const targetCruise = Math.min(diff.maxSpeed, diff.baseSpeed + rawScore * diff.rampPerScore);
    const targetSpeed = boosting && diff.nitroMode === 'MANUAL'
      ? targetCruise * diff.nitroMult
      : targetCruise;
    speed = lerp(speed, targetSpeed, 1 - Math.exp(-4.5 * cDt));
    const kmh = Math.round(speed * 0.28);
    if (kmh > maxSpeedKmh) maxSpeedKmh = kmh;

    roadDist += speed * cDt;

    const targetVx = steerInput * diff.steerSpeed;
    vx = lerp(vx, targetVx, 1 - Math.exp(-18 * cDt));
    x = clamp(x + vx * cDt, -0.94, 0.94);

    // Distance score
    const mult = diff.scoreMult * (boosting && diff.nitroMode === 'MANUAL' ? 2.0 : 1.0);
    rawScore += (speed * 0.045) * mult * cDt;
    score = Math.floor(rawScore);

    if (comboTimer > 0) {
      comboTimer -= cDt;
      if (comboTimer <= 0) combo = 0;
    }

    spawnWavesUpTo(roadDist + 1300);

    const bx = bikeScreenX();

    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      car.y = -150 + (roadDist - car.spawnDist) * TRAFFIC_REL_SPEED;
      if (car.y > VIRTUAL_H + 220) {
        cars.splice(i, 1);
        continue;
      }

      const cx = laneCenterX(car.lane);
      const dx = Math.abs(bx - cx);
      const dy = Math.abs(BIKE_Y - car.y);

      if (dx < BIKE_HW + car.hw && dy < BIKE_HH + car.hh) {
        triggerCrashVisual(bx, BIKE_Y);
        event = { type: 'CRASH', snapshot: getSnapshot() };
        break;
      }

      // Near-miss bonus once per car when cleanly passing in the adjacent lane
      if (
        !passedIds.has(car.id) &&
        car.y > BIKE_Y + 14 &&
        car.y < BIKE_Y + 140 &&
        dx <= BIKE_HW + car.hw + 38
      ) {
        passedIds.add(car.id);
        nearMisses++;
        combo = Math.min(5, combo + 1);
        comboTimer = 4.0;
        const bonus = 25 * combo;
        rawScore += bonus;
        score = Math.floor(rawScore);
        if (diff.nitroMode === 'MANUAL') {
          nitro = Math.min(1, nitro + 0.16);
        }
        shake = Math.max(shake, 3.5);
        spawnSparks((bx + cx) / 2, BIKE_Y - 6, '#38bdf8', 9);
        addFloater(bx, BIKE_Y - 46, `+${bonus} x${combo}`, '#38bdf8');
        event = { type: 'NEAR_MISS', combo, bonus };
      }
    }

    if (!event && maxSeconds > 0 && runTime >= maxSeconds) {
      mode = 'IDLE';
      event = { type: 'TIME_UP', snapshot: getSnapshot() };
    }

    return event;
  }

  function drawVehicleFallback(cx, cy, w, h, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-w * 0.36, -h * 0.24, w * 0.72, h * 0.24, 5);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-w * 0.38, h / 2 - 7, w * 0.24, 5);
    ctx.fillRect(w * 0.14, h / 2 - 7, w * 0.24, 5);
    ctx.restore();
  }

  function drawBike(bx, by, nightAmount) {
    const tilt = clamp(vx * 0.13, -0.25, 0.25);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(tilt);

    if (nightAmount > 0.08) {
      const grad = ctx.createLinearGradient(0, -30, 0, -240);
      grad.addColorStop(0, `rgba(254, 249, 195, ${0.32 * nightAmount})`);
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-10, -26);
      ctx.lineTo(-76, -240);
      ctx.lineTo(76, -240);
      ctx.lineTo(10, -26);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 17, 41, 0, 0, Math.PI * 2);
    ctx.fill();

    if (boosting && mode !== 'IDLE' && mode !== 'CRASHED') {
      const flicker = 24 + Math.sin(runTime * 60) * 10;
      const flameGrad = ctx.createLinearGradient(0, 36, 0, 36 + flicker);
      flameGrad.addColorStop(0, '#fef08a');
      flameGrad.addColorStop(0.45, '#38bdf8');
      flameGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-7, 34);
      ctx.lineTo(7, 34);
      ctx.lineTo(0, 34 + flicker);
      ctx.closePath();
      ctx.fill();
    }

    const bikeSprite = sprites.bike;
    if (bikeSprite?.loaded) {
      ctx.drawImage(bikeSprite.img, -28, -46, 56, 92);
    } else {
      // Front & rear tires
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-5.5, 22, 11, 20, 4);
      ctx.roundRect(-4.5, -42, 9, 18, 4);
      ctx.fill();

      // Side exhaust pipe
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(7, 14, 5, 19, 2.5);
      ctx.fill();
      ctx.stroke();

      // Handlebars & grips
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, -18);
      ctx.lineTo(16, -18);
      ctx.stroke();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-18, -17);
      ctx.lineTo(-12, -18.5);
      ctx.moveTo(18, -17);
      ctx.lineTo(12, -18.5);
      ctx.stroke();

      // Crimson fairing & tail
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.quadraticCurveTo(13, -27, 11, -10);
      ctx.lineTo(9, 18);
      ctx.quadraticCurveTo(7, 30, 0, 32);
      ctx.quadraticCurveTo(-7, 30, -9, 18);
      ctx.lineTo(-11, -10);
      ctx.quadraticCurveTo(-13, -27, 0, -34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Racing stripe & taillight
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-1.8, -16, 3.6, 20);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(-4, 27, 8, 3);

      // Tinted windshield
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-6, -17);
      ctx.quadraticCurveTo(0, -29, 6, -17);
      ctx.quadraticCurveTo(0, -14, -6, -17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rider arms reaching to grips
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-14, -10);
      ctx.lineTo(-14, -18);
      ctx.moveTo(10, -2);
      ctx.lineTo(14, -10);
      ctx.lineTo(14, -18);
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-14, -10);
      ctx.moveTo(10, -2);
      ctx.lineTo(14, -10);
      ctx.stroke();

      // Rider jacket & helmet with visor
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-9.5, -5, 19, 20, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -6, 8.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -7.5, 6.2, Math.PI * 1.18, Math.PI * 1.82);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function render() {
    const pal = getPalette(score);
    const activeDist = mode === 'IDLE' ? idleDist : roadDist;

    ctx.save();
    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    ctx.fillStyle = pal.shoulder;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    ctx.fillStyle = pal.road;
    ctx.fillRect(ROAD_LEFT, 0, ROAD_W, VIRTUAL_H);

    const curbStep = 36;
    const curbOffset = activeDist % (curbStep * 2);
    for (let y = -curbStep * 2; y < VIRTUAL_H + curbStep; y += curbStep) {
      const idx = Math.floor((y - curbOffset) / curbStep);
      ctx.fillStyle = idx % 2 === 0 ? pal.curbA : pal.curbB;
      ctx.fillRect(ROAD_LEFT - 10, y + (curbOffset % curbStep) - curbStep, 10, curbStep);
      ctx.fillRect(ROAD_RIGHT, y + (curbOffset % curbStep) - curbStep, 10, curbStep);
    }

    const postStep = 140;
    const postOffset = activeDist % postStep;
    ctx.fillStyle = pal.nightAmount > 0.3 ? 'rgba(250, 204, 21, 0.7)' : 'rgba(255, 255, 255, 0.35)';
    for (let y = -postStep; y < VIRTUAL_H + postStep; y += postStep) {
      ctx.fillRect(26, y + postOffset, 8, 22);
      ctx.fillRect(VIRTUAL_W - 34, y + postOffset, 8, 22);
    }

    ctx.fillStyle = pal.line;
    const dashPeriod = 76;
    const dashOffset = activeDist % dashPeriod;
    for (let lane = 1; lane < LANE_COUNT; lane++) {
      const lx = ROAD_LEFT + lane * LANE_W - 2;
      ctx.globalAlpha = lane === 2 ? 0.85 : 0.48;
      for (let y = -dashPeriod; y < VIRTUAL_H + dashPeriod; y += dashPeriod) {
        ctx.fillRect(lx, y + dashOffset, 4, 38);
      }
    }
    ctx.globalAlpha = 1;

    for (const car of cars) {
      const cx = laneCenterX(car.lane);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.roundRect(cx - car.w / 2 + 4, car.y - car.h / 2 + 7, car.w, car.h, 12);
      ctx.fill();

      if (pal.nightAmount > 0.12) {
        ctx.fillStyle = `rgba(239, 68, 68, ${0.42 * pal.nightAmount})`;
        ctx.beginPath();
        ctx.ellipse(cx - car.w * 0.28, car.y + car.h / 2 + 6, 12, 18, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + car.w * 0.28, car.y + car.h / 2 + 6, 12, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const sp = sprites[car.type];
      if (sp?.loaded) {
        ctx.drawImage(sp.img, cx - car.w / 2, car.y - car.h / 2, car.w, car.h);
      } else {
        drawVehicleFallback(cx, car.y, car.w, car.h, car.color);
      }
    }

    if (mode !== 'IDLE') {
      drawBike(bikeScreenX(), BIKE_Y, pal.nightAmount);
    }

    if (mode !== 'IDLE' && (speed > 470 || boosting)) {
      const intensity = boosting ? 0.65 : clamp((speed - 470) / 360, 0, 0.45);
      ctx.strokeStyle = boosting ? `rgba(56, 189, 248, ${intensity})` : `rgba(255, 255, 255, ${intensity})`;
      ctx.lineWidth = boosting ? 2.5 : 1.5;
      for (let i = 0; i < 8; i++) {
        const lx = i % 2 === 0 ? 12 + (i * 11) % 34 : ROAD_RIGHT + 14 + (i * 9) % 30;
        const ly = ((activeDist * 2.1 + i * 197) % (VIRTUAL_H + 120)) - 60;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly + (boosting ? 62 : 38));
        ctx.stroke();
      }
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.font = '800 15px system-ui, sans-serif';
    for (const f of floaters) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  return {
    resetRun,
    setControls,
    applySpectatePacket,
    triggerCrashVisual,
    getSnapshot,
    step,
    render,
    getMode: () => mode,
    setIdle: () => { mode = 'IDLE'; },
    destroy: () => window.removeEventListener('resize', fitCanvas),
  };
}
