import { circleIntersectsRect, getSolidRects } from './maps.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PROP_CATALOG = {
  chair: {
    id: 'chair',
    label: 'Chair',
    radius: 16,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.roundRect(-13, -11, 26, 26, 6);
      ctx.fill();
      // Cushion seat
      ctx.fillStyle = '#9a6b49';
      ctx.strokeStyle = '#3b2416';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-12, -10, 24, 22, 5);
      ctx.fill();
      ctx.stroke();
      // Inner seat pad
      ctx.fillStyle = '#c28d64';
      ctx.beginPath();
      ctx.roundRect(-9, -6, 18, 15, 3);
      ctx.fill();
      // Backrest bar
      ctx.fillStyle = '#6f472c';
      ctx.beginPath();
      ctx.roundRect(-13, -14, 26, 7, 3);
      ctx.fill();
      ctx.stroke();
    },
  },
  stool: {
    id: 'stool',
    label: 'Stool',
    radius: 14,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.arc(0, 3, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(-3, -3, 3, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  plant: {
    id: 'plant',
    label: 'Plant',
    radius: 16,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.arc(0, 3, 15, 0, Math.PI * 2);
      ctx.fill();

      // Terracotta rim
      ctx.fillStyle = '#b45309';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Soil
      ctx.fillStyle = '#3f2a1d';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Leaves
      const leafAngles = [0, 1.25, 2.5, 3.75, 5.0];
      for (let i = 0; i < leafAngles.length; i++) {
        ctx.save();
        ctx.rotate(leafAngles[i]);
        ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
        ctx.beginPath();
        ctx.ellipse(7, 0, 8, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  lamp: {
    id: 'lamp',
    label: 'Lamp',
    radius: 14,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      // Warm glow halo
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 26);
      grad.addColorStop(0, 'rgba(253, 224, 71, 0.32)');
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.arc(0, 3, 12.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  mug: {
    id: 'mug',
    label: 'Mug',
    radius: 13,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.arc(0, 3, 12, 0, Math.PI * 2);
      ctx.fill();

      // Handle
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(10, 0, 4.5, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();

      // Ceramic body
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Coffee
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();

      // Foam swirl
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(-2, -1, 2.6, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  crate: {
    id: 'crate',
    label: 'Crate',
    radius: 16,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.fillRect(-13, -10, 27, 27);

      ctx.fillStyle = '#a16207';
      ctx.strokeStyle = '#422006';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-13, -13, 26, 26, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(-9, -9, 18, 18);

      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-9, -9);
      ctx.lineTo(9, 9);
      ctx.moveTo(9, -9);
      ctx.lineTo(-9, 9);
      ctx.stroke();
    },
  },
  box: {
    id: 'box',
    label: 'Box',
    radius: 15,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(-12, -9, 25, 24);

      ctx.fillStyle = '#d4a373';
      ctx.strokeStyle = '#6c4928';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-12, -11, 24, 22, 2);
      ctx.fill();
      ctx.stroke();

      // Tape strip
      ctx.fillStyle = '#e9d8a6';
      ctx.fillRect(-12, -2.5, 24, 5);
      ctx.strokeStyle = 'rgba(108, 73, 40, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
    },
  },
  trashbin: {
    id: 'trashbin',
    label: 'Bin',
    radius: 13,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.arc(0, 3, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#334155';
      ctx.fillRect(-3, -6, 6, 3);
    },
  },
  bookstack: {
    id: 'bookstack',
    label: 'Books',
    radius: 14,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(-12, -9, 24, 21);

      // Bottom blue book
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-11, -9, 22, 16);
      ctx.strokeRect(-11, -9, 22, 16);

      // Top red book rotated slightly
      ctx.save();
      ctx.rotate(0.24);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#7f1d1d';
      ctx.fillRect(-9, -7, 18, 13);
      ctx.strokeRect(-9, -7, 18, 13);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-5, -3, 10, 4);
      ctx.restore();
    },
  },
  caution: {
    id: 'caution',
    label: 'Cone',
    radius: 13,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.arc(0, 3, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-11, -11, 22, 22, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  cushion: {
    id: 'cushion',
    label: 'Ottoman',
    radius: 15,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.arc(0, 3, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#7c3aed';
      ctx.strokeStyle = '#4c1d95';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.moveTo(0, -7);
      ctx.lineTo(0, 7);
      ctx.stroke();

      ctx.fillStyle = '#ddd6fe';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  globe: {
    id: 'globe',
    label: 'Globe',
    radius: 14,
    draw(ctx, scale = 1) {
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.arc(0, 3, 13, 0, Math.PI * 2);
      ctx.fill();

      // Brass meridian ring
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();

      // Ocean
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Continents
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(-3, -2, 4, 2.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(3, 3, 3.2, 2.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
    },
  },
};

export const ALL_PROP_IDS = Object.keys(PROP_CATALOG);

export function getPropSpec(propId) {
  return PROP_CATALOG[propId] || PROP_CATALOG.chair;
}

export function getRoomProps(room) {
  return Array.isArray(room?.themeProps) && room.themeProps.length
    ? room.themeProps
    : ['chair', 'plant', 'lamp', 'box'];
}

export function nextRoomPropId(room, currentPropId) {
  const list = getRoomProps(room);
  const idx = list.indexOf(currentPropId);
  if (idx < 0) return list[0];
  return list[(idx + 1) % list.length];
}

// Deterministically generate static real props across all rooms from shared numeric seed
export function generateMapProps(mapDef, seed) {
  const rng = mulberry32(Number(seed) || 1);
  const solids = getSolidRects(mapDef, false);
  const spawns = [...mapDef.seekerSpawns, ...mapDef.hiderSpawns];
  const props = [];

  for (const room of mapDef.rooms) {
    const targetCount = room.isSeekerBase
      ? 3
      : mapDef.propTargetPerRoom;
    const roomList = getRoomProps(room);
    const margin = 40;
    let placed = 0;
    let attempts = 0;

    while (placed < targetCount && attempts < targetCount * 24) {
      attempts++;
      const x = room.x + margin + rng() * Math.max(10, room.w - margin * 2);
      const y = room.y + margin + rng() * Math.max(10, room.h - margin * 2);

      // Keep doorways & clear zones unobstructed
      let blocked = false;
      for (const dz of mapDef.doorClearZones) {
        if (x >= dz.x && x <= dz.x + dz.w && y >= dz.y && y <= dz.y + dz.h) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Avoid spawn points
      for (const sp of spawns) {
        const dx = x - sp.x;
        const dy = y - sp.y;
        if (dx * dx + dy * dy < 44 * 44) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Avoid walls & fixed furniture
      for (const rect of solids) {
        if (circleIntersectsRect(x, y, 22, rect)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Avoid stacking props on top of each other
      for (const existing of props) {
        const dx = x - existing.x;
        const dy = y - existing.y;
        if (dx * dx + dy * dy < 54 * 54) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const propId = roomList[Math.floor(rng() * roomList.length)];
      const cardinal = Math.floor(rng() * 4) * (Math.PI / 2);
      const jitter = (rng() - 0.5) * 0.3;

      props.push({
        uid: props.length + 1,
        propId,
        roomId: room.id,
        x: Math.round(x),
        y: Math.round(y),
        angle: cardinal + jitter,
      });
      placed++;
    }
  }

  return props;
}

export function drawProp(ctx, propId, x, y, angle = 0, scale = 1) {
  const spec = getPropSpec(propId);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  spec.draw(ctx, scale);
  ctx.restore();
}

// Top-down Among Us-style Seeker character
export function drawSeeker(ctx, x, y, facing = 0, { walkPhase = 0, moving = false, stunned = false, isSelf = false } = {}) {
  ctx.save();
  ctx.translate(x, y);

  // Subtle shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 14, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  const bob = moving ? Math.sin(walkPhase * 14) * 1.4 : 0;
  ctx.rotate(facing);
  ctx.translate(0, bob);

  // Backpack
  ctx.fillStyle = '#991b1b';
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-15, -8, 7, 16, 3);
  ctx.fill();
  ctx.stroke();

  // Suit body
  ctx.fillStyle = isSelf ? '#ef4444' : '#dc2626';
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Visor facing +X
  ctx.fillStyle = '#bae6fd';
  ctx.strokeStyle = '#0c4a6e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(2, -7.5, 11, 15, 5);
  ctx.fill();
  ctx.stroke();

  // Visor sheen
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(8.5, -3.5, 2.6, 1.5, 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (stunned) {
    const t = performance.now() * 0.008;
    for (let i = 0; i < 3; i++) {
      const a = t + (i * Math.PI * 2) / 3;
      const sx = x + Math.cos(a) * 16;
      const sy = y - 12 + Math.sin(a) * 6.5;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 1.4 + i);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const rad = k % 2 === 0 ? 5.2 : 2.1;
        const sa = (k * Math.PI) / 4;
        if (k === 0) ctx.moveTo(Math.cos(sa) * rad, Math.sin(sa) * rad);
        else ctx.lineTo(Math.cos(sa) * rad, Math.sin(sa) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawGhost(ctx, x, y, facing = 0, bobPhase = 0) {
  ctx.save();
  ctx.translate(x, y + Math.sin(bobPhase * 4) * 3);
  ctx.globalAlpha = 0.62;

  ctx.fillStyle = '#c4b5fd';
  ctx.strokeStyle = '#6d28d9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, -2, 12, Math.PI, 0);
  ctx.lineTo(12, 10);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 11);
  ctx.lineTo(-6, 7);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const eyeOffX = Math.cos(facing) * 2.5;
  const eyeOffY = Math.sin(facing) * 2;
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.arc(-4 + eyeOffX, -2 + eyeOffY, 2, 0, Math.PI * 2);
  ctx.arc(4 + eyeOffX, -2 + eyeOffY, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
