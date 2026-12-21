import {
  VISION_RADIUS,
  CHECK_RANGE,
  HIDER_SPEED,
  SEEKER_SPEED,
  GHOST_SPEED,
  PLAYER_RADIUS,
} from './state.js';
import {
  getMapDef,
  getRoomAt,
  moveWithCollision,
  hasLineOfSight,
  computeVisibilityPolygon,
} from './maps.js';
import {
  generateMapProps,
  drawProp,
  drawSeeker,
  drawGhost,
  getPropSpec,
} from './props.js';

export const VIEW_SIZE = 520;
const HALF_VIEW = VIEW_SIZE / 2;

export function createPropHuntEngine(canvas) {
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIEW_SIZE * dpr;
    canvas.height = VIEW_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  let mapDef = getMapDef('MEDIUM');
  let staticProps = generateMapProps(mapDef, 4219);
  let currentSeed = 4219;

  // Render actors interpolated positions { [id]: { x, y, targetX, targetY, facing, targetFacing, propId, team, alive, moving, locked, stunMs, walkPhase, lastDustTs, isBot, botName } }
  const visualActors = new Map();

  // Effects
  const particles = [];
  const ripples = [];
  const floatTexts = [];

  // Local input vector (-1..1)
  let inputX = 0;
  let inputY = 0;

  // Ghost camera & Hider full-map controls
  let ghostMode = 'FOLLOW'; // 'FOLLOW' | 'ALL' | 'FREE'
  let ghostFollowId = null;
  let ghostFreeX = 480;
  let ghostFreeY = 360;
  let hiderMapOpen = false;
  let lastNameplates = [];

  function loadMap(mapId, seed) {
    const nextDef = getMapDef(mapId);
    if (nextDef.id !== mapDef.id || Number(seed) !== currentSeed) {
      mapDef = nextDef;
      currentSeed = Number(seed) || 1;
      staticProps = generateMapProps(mapDef, currentSeed);
    }
  }

  function resetEffects() {
    particles.length = 0;
    ripples.length = 0;
    floatTexts.length = 0;
    visualActors.clear();
  }

  function setGhostCameraMode(mode, followId = null) {
    ghostMode = mode;
    if (followId != null) ghostFollowId = followId;
  }

  function setHiderMapOpen(flag) {
    hiderMapOpen = Boolean(flag);
  }

  function isHiderMapOpen() {
    return hiderMapOpen;
  }

  function getMinimapRect() {
    const maxW = 86;
    const scale = maxW / mapDef.width;
    const mmW = mapDef.width * scale;
    const mmH = mapDef.height * scale;
    const ox = VIEW_SIZE - mmW - 10;
    const oy = 10;
    return { ox, oy, mmW, mmH, scale };
  }

  function getOverviewRect() {
    const pad = 14;
    const scale = Math.min((VIEW_SIZE - pad * 2) / mapDef.width, (VIEW_SIZE - pad * 2) / mapDef.height);
    const mapW = mapDef.width * scale;
    const mapH = mapDef.height * scale;
    const offX = (VIEW_SIZE - mapW) / 2;
    const offY = (VIEW_SIZE - mapH) / 2;
    return { offX, offY, mapW, mapH, scale };
  }

  function getGhostCameraState() {
    return { mode: ghostMode, followId: ghostFollowId };
  }

  function setInputVector(vx, vy) {
    const len = Math.hypot(vx, vy);
    if (len > 1) {
      inputX = vx / len;
      inputY = vy / len;
    } else {
      inputX = vx;
      inputY = vy;
    }
  }

  function addBurst(x, y, color = '#e2e8f0', count = 12, speed = 85) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.7);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        size: 2.5 + Math.random() * 3,
        color,
      });
    }
  }

  function addDustPuff(x, y) {
    particles.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + 6 + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 18,
      vy: -8 - Math.random() * 14,
      life: 0.38,
      maxLife: 0.38,
      size: 3.5 + Math.random() * 2.5,
      color: 'rgba(226, 232, 240, 0.55)',
    });
  }

  function addRipple(x, y, color = '#38bdf8', maxRadius = 90, duration = 0.9, label = '') {
    ripples.push({
      x,
      y,
      color,
      maxRadius,
      life: duration,
      maxLife: duration,
      label,
    });
  }

  function addFloatText(x, y, text, color = '#facc15') {
    floatTexts.push({
      x,
      y,
      text,
      color,
      life: 1.25,
      maxLife: 1.25,
    });
  }

  function syncActorsFromGame(actorsObj, selfId) {
    const activeKeys = new Set(Object.keys(actorsObj));
    for (const key of visualActors.keys()) {
      if (!activeKeys.has(key)) visualActors.delete(key);
    }

    const now = performance.now();
    for (const [id, data] of Object.entries(actorsObj)) {
      const stunMs = Math.max(0, Number(data.stunMs) || 0);
      let va = visualActors.get(id);
      if (!va) {
        va = {
          id,
          x: data.x,
          y: data.y,
          targetX: data.x,
          targetY: data.y,
          facing: data.facing || 0,
          targetFacing: data.facing || 0,
          propId: data.propId || 'chair',
          team: data.team,
          alive: data.alive,
          moving: Boolean(data.moving),
          locked: Boolean(data.locked),
          ghostVisible: Boolean(data.ghostVisible),
          stunMs,
          stunEndPerf: stunMs > 0 ? now + stunMs : 0,
          walkPhase: 0,
          lastDustTs: 0,
          isBot: Boolean(data.isBot),
          botName: data.botName || '',
        };
        visualActors.set(id, va);
      } else {
        const teamChanged = va.team !== data.team;
        va.team = data.team;
        va.alive = data.alive;
        va.propId = data.propId || va.propId;
        va.locked = Boolean(data.locked);
        if (data.ghostVisible != null) va.ghostVisible = Boolean(data.ghostVisible);
        va.stunMs = stunMs;
        va.stunEndPerf = stunMs > 0 ? now + stunMs : 0;
        va.isBot = Boolean(data.isBot);
        va.botName = data.botName || va.botName;

        // Do not snap local human player back to stale snapshot unless teleported (e.g. Infection respawn)
        const isSelf = selfId != null && String(id) === String(selfId);
        const distJump = Math.hypot((data.x || 0) - va.x, (data.y || 0) - va.y);
        if (!isSelf || distJump > 140 || teamChanged) {
          va.targetX = data.x;
          va.targetY = data.y;
          va.targetFacing = data.facing || 0;
          va.moving = Boolean(data.moving);
          if (distJump > 190 || teamChanged) {
            va.x = data.x;
            va.y = data.y;
            va.facing = data.facing || 0;
          }
        }
      }
    }
  }

  function applyRemoteTelemetry(id, payload, isStop = false) {
    const va = visualActors.get(String(id));
    if (!va) return;
    if (Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
      const dist = Math.hypot(payload.x - va.x, payload.y - va.y);
      if (dist > 200) {
        va.x = payload.x;
        va.y = payload.y;
      }
      va.targetX = payload.x;
      va.targetY = payload.y;
    }
    if (Number.isFinite(payload.facing)) va.targetFacing = payload.facing;
    if (payload.propId) va.propId = payload.propId;
    if (payload.team) va.team = payload.team;
    if (payload.alive != null) va.alive = Boolean(payload.alive);
    if (payload.ghostVisible != null) va.ghostVisible = Boolean(payload.ghostVisible);
    if (payload.stunMs != null) {
      const nextStun = Math.max(0, Number(payload.stunMs) || 0);
      va.stunMs = nextStun;
      va.stunEndPerf = nextStun > 0 ? performance.now() + nextStun : 0;
    }
    if (payload.moving != null) va.moving = isStop ? false : Boolean(payload.moving);
    if (payload.locked != null) va.locked = Boolean(payload.locked);
    if (isStop) {
      va.x = va.targetX;
      va.y = va.targetY;
      va.facing = va.targetFacing;
    }
  }

  function stepLocalPlayer(actor, phase, dt, nowTs) {
    if (!actor) return { moved: false, roomId: null };
    const va = visualActors.get(String(actor.id));
    const isSeeker = actor.team === 'SEEKER';
    const isGhost = actor.team === 'GHOST' || !actor.alive;

    if (actor._stunEndPerf > 0) {
      actor.stunMs = Math.max(0, Math.round(actor._stunEndPerf - nowTs));
      if (actor.stunMs === 0) actor._stunEndPerf = 0;
    } else if (actor.stunMs > 0) {
      actor._stunEndPerf = nowTs + actor.stunMs;
    }

    // Keep local visual actor synced immediately for prop disguise, lock state, team, and stun stars
    if (va) {
      va.team = actor.team;
      va.alive = actor.alive;
      va.propId = actor.propId || va.propId;
      va.locked = Boolean(actor.locked);
      va.stunMs = Number(actor.stunMs) || 0;
      va.stunEndPerf = actor._stunEndPerf || 0;
    }

    let vx = inputX;
    let vy = inputY;

    // Ghosts in FREE mode or moving manually update actor position & sync ghostVisible
    if (isGhost) {
      if ((Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05) && ghostMode !== 'ALL') {
        if (ghostMode === 'FOLLOW' && ghostFollowId != null) {
          const target = visualActors.get(String(ghostFollowId));
          if (target) {
            ghostFreeX = target.x;
            ghostFreeY = target.y;
          } else {
            ghostFreeX = actor.x || mapDef.width / 2;
            ghostFreeY = actor.y || mapDef.height / 2;
          }
        }
        ghostMode = 'FREE';
      }
      if (ghostMode === 'FREE') {
        const movingGhost = Math.abs(vx) > 0.06 || Math.abs(vy) > 0.06;
        if (movingGhost) {
          ghostFreeX = Math.max(40, Math.min(mapDef.width - 40, ghostFreeX + vx * GHOST_SPEED * dt));
          ghostFreeY = Math.max(40, Math.min(mapDef.height - 40, ghostFreeY + vy * GHOST_SPEED * dt));
          actor.facing = Math.atan2(vy, vx);
        }
        actor.x = ghostFreeX;
        actor.y = ghostFreeY;
        actor.moving = movingGhost;
        actor.ghostVisible = true;
        if (va) {
          va.x = actor.x;
          va.y = actor.y;
          va.targetX = actor.x;
          va.targetY = actor.y;
          va.facing = actor.facing;
          va.ghostVisible = true;
        }
        return { moved: movingGhost, roomId: getRoomAt(mapDef, ghostFreeX, ghostFreeY).id };
      }
      actor.moving = false;
      actor.ghostVisible = false;
      if (va) va.ghostVisible = false;
      return { moved: false, roomId: getRoomAt(mapDef, ghostFreeX, ghostFreeY).id };
    }

    const canMove =
      (phase === 'HIDING' || phase === 'SEEKING') &&
      actor.stunMs <= 0 &&
      !actor.locked &&
      !(actor.team === 'HIDER' && hiderMapOpen);

    const movingNow = canMove && (Math.abs(vx) > 0.06 || Math.abs(vy) > 0.06);
    if (movingNow) {
      const spd = isSeeker ? SEEKER_SPEED : HIDER_SPEED;
      const includeGates = isSeeker && phase === 'HIDING';
      const next = moveWithCollision(
        mapDef,
        actor.x,
        actor.y,
        vx * spd * dt,
        vy * spd * dt,
        PLAYER_RADIUS,
        includeGates
      );
      actor.x = next.x;
      actor.y = next.y;
      actor.facing = Math.atan2(vy, vx);
      actor.moving = true;

      if (va) {
        va.x = actor.x;
        va.y = actor.y;
        va.targetX = actor.x;
        va.targetY = actor.y;
        va.facing = actor.facing;
        va.targetFacing = actor.facing;
        va.moving = true;
        va.walkPhase += dt;
        if (!isSeeker && nowTs - va.lastDustTs > 170) {
          va.lastDustTs = nowTs;
          addDustPuff(actor.x, actor.y);
        }
      }
    } else {
      actor.moving = false;
      if (va) {
        va.x = actor.x;
        va.y = actor.y;
        va.targetX = actor.x;
        va.targetY = actor.y;
        va.facing = actor.facing;
        va.moving = false;
      }
    }

    const room = getRoomAt(mapDef, actor.x, actor.y);
    return { moved: movingNow, roomId: room.id };
  }

  function stepVisuals(dt, selfId, nowTs) {
    const blend = Math.min(1, dt * 15);
    for (const [id, va] of visualActors) {
      if (selfId != null && String(id) === String(selfId)) continue;
      if (va.stunEndPerf > 0) {
        va.stunMs = Math.max(0, Math.round(va.stunEndPerf - nowTs));
        if (va.stunMs === 0) va.stunEndPerf = 0;
      } else if (va.stunMs > 0) {
        va.stunEndPerf = nowTs + va.stunMs;
      }
      va.x += (va.targetX - va.x) * blend;
      va.y += (va.targetY - va.y) * blend;

      // Shortest-angle interpolation
      let diff = va.targetFacing - va.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      va.facing += diff * blend;

      const distMoved = Math.hypot(va.targetX - va.x, va.targetY - va.y);
      if (va.moving || distMoved > 2.2) {
        va.walkPhase += dt;
        if (va.team === 'HIDER' && va.alive && !va.locked && nowTs - va.lastDustTs > 200) {
          va.lastDustTs = nowTs;
          addDustPuff(va.x, va.y);
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.life -= dt;
      if (r.life <= 0) ripples.splice(i, 1);
    }

    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        floatTexts.splice(i, 1);
        continue;
      }
      ft.y -= 24 * dt;
    }
  }

  function getNearbyRealProp(x, y, maxRange = CHECK_RANGE, includeGates = false) {
    let best = null;
    let bestDist = maxRange;
    for (const p of staticProps) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= bestDist && hasLineOfSight(mapDef, x, y, p.x, p.y, includeGates)) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  // --- Rendering ---
  function drawFloorAndArchitecture(phase, dimFactor = 1) {
    // Rooms floors
    for (const room of mapDef.rooms) {
      ctx.fillStyle = room.floorColor;
      ctx.fillRect(room.x, room.y, room.w, room.h);

      // Subtle floor pattern
      ctx.save();
      ctx.beginPath();
      ctx.rect(room.x, room.y, room.w, room.h);
      ctx.clip();

      if (room.floorStyle === 'wood') {
        ctx.strokeStyle = room.tileAccent;
        ctx.lineWidth = 1;
        for (let py = room.y; py < room.y + room.h; py += 22) {
          ctx.beginPath();
          ctx.moveTo(room.x, py);
          ctx.lineTo(room.x + room.w, py);
          ctx.stroke();
        }
      } else if (room.floorStyle === 'checker') {
        ctx.fillStyle = room.tileAccent;
        const size = 34;
        for (let px = room.x; px < room.x + room.w; px += size) {
          for (let py = room.y; py < room.y + room.h; py += size) {
            if (((Math.floor(px / size) + Math.floor(py / size)) & 1) === 0) {
              ctx.fillRect(px, py, size, size);
            }
          }
        }
      } else {
        ctx.strokeStyle = room.tileAccent;
        ctx.lineWidth = 1;
        for (let px = room.x; px < room.x + room.w; px += 40) {
          ctx.beginPath();
          ctx.moveTo(px, room.y);
          ctx.lineTo(px, room.y + room.h);
          ctx.stroke();
        }
        for (let py = room.y; py < room.y + room.h; py += 40) {
          ctx.beginPath();
          ctx.moveTo(room.x, py);
          ctx.lineTo(room.x + room.w, py);
          ctx.stroke();
        }
      }

      if (room.rug) {
        ctx.fillStyle = room.rug.color;
        ctx.beginPath();
        ctx.roundRect(room.rug.x, room.rug.y, room.rug.w, room.rug.h, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 2;
        ctx.strokeRect(room.rug.x + 6, room.rug.y + 6, room.rug.w - 12, room.rug.h - 12);
      }

      // Dim seeker start room slightly during HIDING
      if (room.isSeekerBase && phase === 'HIDING') {
        ctx.fillStyle = 'rgba(10, 14, 24, 0.35)';
        ctx.fillRect(room.x, room.y, room.w, room.h);
      }

      ctx.restore();
    }

    // Fixed room fixtures
    for (const f of mapDef.fixtures) {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.roundRect(f.x + 3, f.y + 5, f.w, f.h, 5);
      ctx.fill();

      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.roundRect(f.x, f.y, f.w, f.h, 5);
      ctx.fill();

      ctx.fillStyle = f.top;
      ctx.beginPath();
      ctx.roundRect(f.x + 3, f.y + 3, f.w - 6, f.h - 8, 3);
      ctx.fill();
    }

    // Walls
    for (const w of mapDef.walls) {
      ctx.fillStyle = mapDef.palette.wallFill;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = mapDef.palette.wallTop;
      ctx.fillRect(w.x + 2, w.y + 2, Math.max(0, w.w - 4), Math.max(0, w.h - 6));
      ctx.strokeStyle = mapDef.palette.wallStroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    // Security gates during HIDING
    if (phase === 'HIDING') {
      const pulse = 0.55 + Math.sin(performance.now() * 0.009) * 0.35;
      for (const g of mapDef.gates) {
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse * 0.32})`;
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = `rgba(248, 113, 113, ${pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (g.w > g.h) {
          ctx.moveTo(g.x, g.y + g.h / 2);
          ctx.lineTo(g.x + g.w, g.y + g.h / 2);
        } else {
          ctx.moveTo(g.x + g.w / 2, g.y);
          ctx.lineTo(g.x + g.w / 2, g.y + g.h);
        }
        ctx.stroke();
      }
    }

    if (dimFactor < 1) {
      ctx.fillStyle = `rgba(6, 9, 16, ${1 - dimFactor})`;
      ctx.fillRect(0, 0, mapDef.width, mapDef.height);
    }
  }

  function drawWorldEntities(phase, selfId, selfTeam, isGhostView) {
    // Real static props
    for (const p of staticProps) {
      drawProp(ctx, p.propId, p.x, p.y, p.angle, 1);
    }

    // Dust & pop particles
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hiders first (blended among props)
    for (const [id, va] of visualActors) {
      if (va.team !== 'HIDER' || !va.alive) continue;
      const isSelf = selfId != null && String(id) === String(selfId);
      const wobble = va.moving && !va.locked ? Math.sin(va.walkPhase * 13) * 0.14 : 0;
      const scale = va.moving && !va.locked ? 1 + Math.abs(Math.sin(va.walkPhase * 13)) * 0.06 : 1;

      drawProp(ctx, va.propId, va.x, va.y, va.facing + wobble, scale);

      // Show subtle lock/identity ring ONLY to self or fellow Hiders/Ghosts (never to Seekers!)
      const showFriendlyMarker = isSelf || isGhostView || selfTeam === 'HIDER';
      if (showFriendlyMarker) {
        ctx.save();
        ctx.strokeStyle = isSelf
          ? (va.locked ? '#38bdf8' : '#22c55e')
          : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = isSelf ? 2 : 1.5;
        ctx.setLineDash(va.locked ? [] : [4, 3]);
        ctx.beginPath();
        ctx.arc(va.x, va.y, getPropSpec(va.propId).radius + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Seekers
    for (const [id, va] of visualActors) {
      if (va.team !== 'SEEKER' || !va.alive) continue;
      const isSelf = selfId != null && String(id) === String(selfId);
      drawSeeker(ctx, va.x, va.y, va.facing, {
        walkPhase: va.walkPhase,
        moving: va.moving,
        stunned: va.stunMs > 0,
        isSelf,
      });

      // Check range ring subtly shown around local Seeker during SEEKING
      if (isSelf && phase === 'SEEKING') {
        ctx.save();
        ctx.strokeStyle = va.stunMs > 0
          ? 'rgba(239, 68, 68, 0.35)'
          : 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(va.x, va.y, CHECK_RANGE, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Other Ghosts (visible ONLY to other Ghosts, never to Hiders or Seekers, never duplicate self)
    if (isGhostView) {
      const t = performance.now() * 0.001;
      for (const [id, va] of visualActors) {
        if (selfId != null && String(id) === String(selfId)) continue;
        if (va.team === 'GHOST') {
          drawGhost(ctx, va.x, va.y, va.facing, t);
        }
      }
    }

    // Floating world combat texts
    for (const ft of floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function drawAuditoryRipples(camX, camY, showAll = false) {
    for (const r of ripples) {
      const dx = r.x - camX;
      const dy = r.y - camY;
      const dist = Math.hypot(dx, dy);
      const progress = 1 - r.life / r.maxLife;
      const rad = 10 + progress * r.maxRadius;

      if (showAll || dist <= VISION_RADIUS + 20) {
        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        if (r.label) {
          ctx.font = '800 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = r.color;
          ctx.fillText(r.label, r.x, r.y - rad - 4);
        }
        ctx.restore();
      } else {
        // Off-screen / distant sound: pulsing directional edge radar wedge on vision circle
        const ang = Math.atan2(dy, dx);
        const edgeDist = VISION_RADIUS - 14;
        const px = camX + Math.cos(ang) * edgeDist;
        const py = camY + Math.sin(ang) * edgeDist;

        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.94;
        ctx.translate(px, py);

        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (r.label) {
          const lx = -Math.cos(ang) * 20;
          const ly = -Math.sin(ang) * 20;
          ctx.font = '800 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = 'rgba(0,0,0,0.88)';
          ctx.lineWidth = 3;
          ctx.strokeText(r.label, lx, ly);
          ctx.fillStyle = r.color;
          ctx.fillText(r.label, lx, ly);
        }
        ctx.restore();
      }
    }
  }

  function drawHudBadges(currentRoomName, isGhostOverview) {
    // Top-left Room Name Badge
    ctx.save();
    ctx.font = '700 11px system-ui, sans-serif';
    const text = isGhostOverview ? 'Overview · All Rooms' : currentRoomName;
    const textW = ctx.measureText(text).width;
    const boxW = Math.min(210, textW + 24);
    ctx.fillStyle = 'rgba(12, 16, 28, 0.82)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(10, 10, boxW, 24, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(21, 22, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#eef2fa';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 30, 22.5);
    ctx.restore();
  }

  function drawMinimap(selfX, selfY, showSelfDot, currentRoomId, selfId, selfTeam) {
    const { ox, oy, mmW, mmH, scale } = getMinimapRect();

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 24, 0.82)';
    ctx.strokeStyle = selfTeam === 'HIDER'
      ? 'rgba(56, 189, 248, 0.38)'
      : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(ox - 4, oy - 4, mmW + 8, mmH + 8, 7);
    ctx.fill();
    ctx.stroke();

    for (const room of mapDef.rooms) {
      ctx.fillStyle = room.id === currentRoomId
        ? 'rgba(56, 189, 248, 0.25)'
        : 'rgba(148, 163, 184, 0.12)';
      ctx.fillRect(ox + room.x * scale, oy + room.y * scale, room.w * scale, room.h * scale);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(ox + room.x * scale, oy + room.y * scale, room.w * scale, room.h * scale);
    }

    // Hiders (and Ghosts) see all alive Seekers individually as red dots on the minimap
    if (selfTeam === 'HIDER' || selfTeam === 'GHOST') {
      for (const [id, va] of visualActors) {
        if (selfId != null && String(id) === String(selfId)) continue;
        if (va.team === 'SEEKER' && va.alive) {
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#450a0a';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(ox + va.x * scale, oy + va.y * scale, 2.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (va.team === 'HIDER' && va.alive) {
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(ox + va.x * scale, oy + va.y * scale, 2.1, 0, Math.PI * 2);
          ctx.fill();
        } else if (va.team === 'GHOST' && selfTeam === 'GHOST') {
          ctx.fillStyle = '#c4b5fd';
          ctx.beginPath();
          ctx.arc(ox + va.x * scale, oy + va.y * scale, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Subtle expand corner glyph inside minimap for Hiders & Ghosts
    if (selfTeam === 'HIDER' || selfTeam === 'GHOST') {
      const gx = ox + mmW - 2;
      const gy = oy + 2;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(gx - 5, gy);
      ctx.lineTo(gx, gy);
      ctx.lineTo(gx, gy + 5);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 6, gy + 6);
      ctx.stroke();
    }

    // Own position dot (Seekers only see their own dot)
    if (showSelfDot) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(ox + selfX * scale, oy + selfY * scale, 2.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function computeVisibleNameplates(phase, selfId, selfActor, isOverview, scale, offX, offY) {
    const out = [];
    if (phase !== 'HIDING' && phase !== 'SEEKING') return out;

    const viewerIsSeeker = Boolean(selfActor && selfActor.team === 'SEEKER' && selfActor.alive);
    const viewerIsHider = Boolean(selfActor && selfActor.team === 'HIDER' && selfActor.alive);
    const includeGates = phase === 'HIDING';

    for (const [id, va] of visualActors) {
      const isSelf = selfId != null && String(id) === String(selfId);
      if (isSelf) {
        if ((va.team === 'SEEKER' || va.team === 'HIDER') && va.alive) {
          const sx = offX + va.x * scale;
          const sy = offY + (va.y - 20) * scale;
          if (sx >= 14 && sx <= VIEW_SIZE - 14 && sy >= 16 && sy <= VIEW_SIZE - 10) {
            out.push({
              id: va.id,
              isBot: false,
              isSelf: true,
              botName: '',
              team: va.team,
              sx,
              sy,
            });
          }
        } else if ((va.team === 'GHOST' || !va.alive) && ghostMode === 'FREE') {
          const sx = offX + ghostFreeX * scale;
          const sy = offY + (ghostFreeY - 20) * scale;
          if (sx >= 14 && sx <= VIEW_SIZE - 14 && sy >= 16 && sy <= VIEW_SIZE - 10) {
            out.push({
              id: va.id,
              isBot: false,
              isSelf: true,
              botName: '',
              team: 'GHOST',
              sx,
              sy,
            });
          }
        }
        continue;
      }

      const isSeeker = va.team === 'SEEKER' && va.alive;
      const isHider = va.team === 'HIDER' && va.alive;
      const isGhost = va.team === 'GHOST';
      if (!isSeeker && !isHider && !isGhost) continue;

      // Seekers only see other Seekers' names (never Hiders or Ghosts)
      if (viewerIsSeeker && !isSeeker) continue;

      // Hiders cannot see Ghosts at all (only Seekers and other Hiders)
      if (viewerIsHider && isGhost) continue;

      // Active players in zoomed view respect vision radius & wall LoS
      if (!isOverview && (viewerIsSeeker || viewerIsHider) && selfActor) {
        const d = Math.hypot(va.x - selfActor.x, va.y - selfActor.y);
        if (d > VISION_RADIUS) continue;
        if (!hasLineOfSight(mapDef, selfActor.x, selfActor.y, va.x, va.y, includeGates)) continue;
      }

      const sx = offX + va.x * scale;
      const sy = offY + (va.y - 20) * scale;
      if (sx < 14 || sx > VIEW_SIZE - 14 || sy < 16 || sy > VIEW_SIZE - 10) continue;

      out.push({
        id: va.id,
        isBot: va.isBot,
        isSelf: false,
        botName: va.botName,
        team: va.team,
        sx,
        sy,
      });
    }
    return out;
  }

  function render(gameState, selfId) {
    lastNameplates = [];
    ctx.clearRect(0, 0, VIEW_SIZE, VIEW_SIZE);
    ctx.fillStyle = mapDef.palette.bg;
    ctx.fillRect(0, 0, VIEW_SIZE, VIEW_SIZE);

    const phase = gameState.phase;
    if (phase === 'LOBBY' || phase === 'SEASON_SUMMARY') {
      // Subtle atmospheric preview of the selected map behind the overlay
      const scale = Math.min((VIEW_SIZE - 24) / mapDef.width, (VIEW_SIZE - 24) / mapDef.height);
      const offX = (VIEW_SIZE - mapDef.width * scale) / 2;
      const offY = (VIEW_SIZE - mapDef.height * scale) / 2;
      ctx.save();
      ctx.translate(offX, offY);
      ctx.scale(scale, scale);
      drawFloorAndArchitecture('SEEKING', 0.55);
      for (const p of staticProps) {
        drawProp(ctx, p.propId, p.x, p.y, p.angle, 1);
      }
      ctx.restore();
      return;
    }

    const selfActor = selfId != null ? visualActors.get(String(selfId)) : null;
    const isGhostView = !selfActor || selfActor.team === 'GHOST' || !selfActor.alive;

    // Ghost Overview mode ("ALL"): full map fitted cleanly with all players visible
    if (isGhostView && ghostMode === 'ALL') {
      const { offX, offY, scale } = getOverviewRect();

      ctx.save();
      ctx.translate(offX, offY);
      ctx.scale(scale, scale);
      drawFloorAndArchitecture(phase, 1);
      drawWorldEntities(phase, selfId, 'GHOST', true);
      drawAuditoryRipples(mapDef.width / 2, mapDef.height / 2, true);
      ctx.restore();

      lastNameplates = computeVisibleNameplates(phase, selfId, selfActor, true, scale, offX, offY);
      drawHudBadges('Overview · All Rooms', true);
      return;
    }

    // Determine camera center
    let camX = mapDef.width / 2;
    let camY = mapDef.height / 2;
    let currentRoom = mapDef.rooms[0];

    if (isGhostView) {
      if (ghostMode === 'FOLLOW' && ghostFollowId != null) {
        const target = visualActors.get(String(ghostFollowId));
        if (target && target.alive) {
          camX = target.x;
          camY = target.y;
        } else {
          ghostMode = 'FREE';
          camX = ghostFreeX;
          camY = ghostFreeY;
        }
      } else {
        camX = ghostFreeX;
        camY = ghostFreeY;
      }
      currentRoom = getRoomAt(mapDef, camX, camY);
    } else {
      camX = selfActor.x;
      camY = selfActor.y;
      currentRoom = getRoomAt(mapDef, camX, camY);
    }

    const tx = HALF_VIEW - camX;
    const ty = HALF_VIEW - camY;
    const includeGates = phase === 'HIDING';

    // Hider Expanded Full-Map Overview (mirrors Ghost All View for Hiders)
    if (!isGhostView && selfActor.team === 'HIDER' && hiderMapOpen) {
      const { offX, offY, scale } = getOverviewRect();
      const currentRoom = getRoomAt(mapDef, selfActor.x, selfActor.y);

      ctx.save();
      ctx.translate(offX, offY);
      ctx.scale(scale, scale);
      drawFloorAndArchitecture(phase, 1);
      drawWorldEntities(phase, selfId, 'HIDER', false);
      drawAuditoryRipples(mapDef.width / 2, mapDef.height / 2, true);
      ctx.restore();

      lastNameplates = computeVisibleNameplates(phase, selfId, selfActor, true, scale, offX, offY);
      drawHudBadges(`Full Map · ${currentRoom.name}`, false);
      return;
    }

    // Ghosts following or free-roaming get unobstructed view inside the viewport; active players get strict circular + wall LoS fog-of-war!
    if (isGhostView) {
      ctx.save();
      ctx.translate(tx, ty);
      drawFloorAndArchitecture(phase, 0.92);
      drawWorldEntities(phase, selfId, 'GHOST', true);
      drawAuditoryRipples(camX, camY, true);
      if (ghostMode === 'FREE') {
        const facing = selfActor?.facing || 0;
        drawGhost(ctx, ghostFreeX, ghostFreeY, facing, performance.now() * 0.001);
      }
      ctx.restore();

      lastNameplates = computeVisibleNameplates(phase, selfId, selfActor, true, 1, tx, ty);
      drawHudBadges(currentRoom.name, false);
      drawMinimap(camX, camY, true, currentRoom.id, selfId, 'GHOST');
      return;
    }

    // --- Active Player Fair Fog-of-War & Line-of-Sight Clipping ---
    // Layer 1: Very dim architectural blueprint outside LoS (no props, no players!)
    ctx.save();
    ctx.translate(tx, ty);
    drawFloorAndArchitecture(phase, 0.16);
    ctx.restore();

    // Layer 2: Visibility polygon clipped to walls & VISION_RADIUS
    const poly = computeVisibilityPolygon(mapDef, camX, camY, VISION_RADIUS, includeGates);
    if (poly.length >= 3) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) {
        ctx.lineTo(poly[i].x, poly[i].y);
      }
      ctx.closePath();
      ctx.clip();

      drawFloorAndArchitecture(phase, 1);
      drawWorldEntities(phase, selfId, selfActor.team, false);
      ctx.restore();
    }

    // Layer 3: Soft radial fog gradient around the edge of VISION_RADIUS
    ctx.save();
    const fogGrad = ctx.createRadialGradient(
      HALF_VIEW,
      HALF_VIEW,
      VISION_RADIUS * 0.68,
      HALF_VIEW,
      HALF_VIEW,
      VISION_RADIUS + 6
    );
    fogGrad.addColorStop(0, 'rgba(6, 9, 16, 0)');
    fogGrad.addColorStop(0.85, 'rgba(6, 9, 16, 0.68)');
    fogGrad.addColorStop(1, 'rgba(6, 9, 16, 0.96)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, VIEW_SIZE, VIEW_SIZE);
    ctx.restore();

    // Layer 4: Auditory ripples & directional edge cues (perceivable across walls / distance)
    ctx.save();
    ctx.translate(tx, ty);
    drawAuditoryRipples(camX, camY, false);
    ctx.restore();

    // Layer 5: Seeker waiting inside Start Room overlay hint
    if (phase === 'HIDING' && selfActor.team === 'SEEKER') {
      ctx.save();
      ctx.fillStyle = 'rgba(127, 29, 29, 0.16)';
      ctx.fillRect(0, 0, VIEW_SIZE, VIEW_SIZE);
      ctx.restore();
    }

    lastNameplates = computeVisibleNameplates(phase, selfId, selfActor, false, 1, tx, ty);
    drawHudBadges(currentRoom.name, false);
    drawMinimap(camX, camY, true, currentRoom.id, selfId, selfActor.team);
  }

  return {
    loadMap,
    resetEffects,
    setInputVector,
    setGhostCameraMode,
    getGhostCameraState,
    setHiderMapOpen,
    isHiderMapOpen,
    getMinimapRect,
    getOverviewRect,
    addBurst,
    addRipple,
    addFloatText,
    syncActorsFromGame,
    applyRemoteTelemetry,
    stepLocalPlayer,
    stepVisuals,
    getNearbyRealProp,
    getVisibleNameplates: () => lastNameplates,
    getMap: () => mapDef,
    getStaticProps: () => staticProps,
    render,
  };
}
