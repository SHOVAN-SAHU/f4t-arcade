// Top-down map layouts, room metadata, doorway navigation, sliding collision, and line-of-sight visibility.

export const MAP_DEFS = {
  SMALL: {
    id: 'SMALL',
    name: 'Studio Flat',
    width: 960,
    height: 660,
    hideSeconds: 15,
    propTargetPerRoom: 10,
    palette: {
      bg: '#090d16',
      wallFill: '#1e273a',
      wallStroke: '#384663',
      wallTop: '#2c3852',
    },
    rooms: [
      {
        id: 'foyer',
        name: 'Foyer (Base)',
        isSeekerBase: true,
        x: 20, y: 20, w: 300, h: 280,
        floorColor: '#1f2536',
        tileAccent: '#252d42',
        floorStyle: 'tile',
        themeProps: ['plant', 'caution', 'stool', 'box'],
        rug: { x: 95, y: 95, w: 150, h: 120, color: '#3b4a6b' },
      },
      {
        id: 'kitchen',
        name: 'Kitchenette',
        isSeekerBase: false,
        x: 20, y: 320, w: 300, h: 320,
        floorColor: '#252b34',
        tileAccent: '#2d3540',
        floorStyle: 'checker',
        themeProps: ['stool', 'mug', 'crate', 'box', 'trashbin', 'plant'],
      },
      {
        id: 'lounge',
        name: 'Living Lounge',
        isSeekerBase: false,
        x: 340, y: 20, w: 600, h: 620,
        floorColor: '#2c2520',
        tileAccent: '#362d26',
        floorStyle: 'wood',
        themeProps: ['chair', 'plant', 'lamp', 'cushion', 'bookstack', 'mug', 'globe'],
        rug: { x: 395, y: 365, w: 185, h: 145, color: '#5b3138' },
      },
    ],
    walls: [
      // Outer boundary
      { x: 0, y: 0, w: 960, h: 20 },
      { x: 0, y: 640, w: 960, h: 20 },
      { x: 0, y: 20, w: 20, h: 620 },
      { x: 940, y: 20, w: 20, h: 620 },
      // Foyer <-> Lounge (doorway y: 120..210)
      { x: 320, y: 20, w: 20, h: 100 },
      { x: 320, y: 210, w: 20, h: 90 },
      // Foyer <-> Kitchenette (doorway x: 120..210)
      { x: 20, y: 300, w: 100, h: 20 },
      { x: 210, y: 300, w: 130, h: 20 },
      // Kitchenette <-> Lounge (doorway y: 440..530)
      { x: 320, y: 320, w: 20, h: 120 },
      { x: 320, y: 530, w: 20, h: 110 },
      // Lounge Nook partial divider (doorway y: 200..295 + open bottom y: 370..640)
      { x: 630, y: 20, w: 20, h: 180 },
      { x: 630, y: 295, w: 20, h: 75 },
    ],
    gates: [
      { x: 320, y: 120, w: 20, h: 90 },
      { x: 120, y: 300, w: 90, h: 20 },
    ],
    doorways: [
      { x: 330, y: 165, roomA: 'foyer', roomB: 'lounge' },
      { x: 165, y: 310, roomA: 'foyer', roomB: 'kitchen' },
      { x: 330, y: 485, roomA: 'kitchen', roomB: 'lounge' },
    ],
    doorClearZones: [
      { x: 255, y: 100, w: 150, h: 130 },
      { x: 100, y: 235, w: 130, h: 150 },
      { x: 255, y: 420, w: 150, h: 130 },
      { x: 580, y: 180, w: 120, h: 135 },
    ],
    fixtures: [
      { x: 20, y: 425, w: 56, h: 170, kind: 'counter', color: '#475569', top: '#64748b' },
      { x: 160, y: 460, w: 86, h: 52, kind: 'table', color: '#78553a', top: '#9a6f4d' },
      { x: 420, y: 65, w: 130, h: 48, kind: 'sofa', color: '#7f1d1d', top: '#991b1b' },
      { x: 440, y: 160, w: 90, h: 42, kind: 'table', color: '#5c4033', top: '#7c5846' },
      { x: 430, y: 585, w: 145, h: 45, kind: 'console', color: '#334155', top: '#475569' },
      { x: 750, y: 65, w: 145, h: 82, kind: 'bed', color: '#312e81', top: '#4338ca' },
    ],
    seekerSpawns: [
      { x: 95, y: 95 },
      { x: 235, y: 95 },
      { x: 95, y: 225 },
      { x: 235, y: 225 },
      { x: 165, y: 160 },
    ],
    hiderSpawns: [
      { x: 255, y: 385 },
      { x: 115, y: 585 },
      { x: 495, y: 295 },
      { x: 565, y: 465 },
      { x: 765, y: 255 },
      { x: 845, y: 525 },
      { x: 715, y: 550 },
      { x: 410, y: 525 },
      { x: 865, y: 345 },
    ],
  },

  MEDIUM: {
    id: 'MEDIUM',
    name: 'Cozy Cafe',
    width: 1200,
    height: 840,
    hideSeconds: 15,
    propTargetPerRoom: 11,
    palette: {
      bg: '#090d16',
      wallFill: '#242029',
      wallStroke: '#463f52',
      wallTop: '#332e3d',
    },
    rooms: [
      {
        id: 'staff',
        name: 'Staff Office (Base)',
        isSeekerBase: true,
        x: 20, y: 20, w: 340, h: 380,
        floorColor: '#202636',
        tileAccent: '#283044',
        floorStyle: 'tile',
        themeProps: ['box', 'caution', 'stool', 'trashbin'],
        rug: { x: 105, y: 120, w: 170, h: 140, color: '#334155' },
      },
      {
        id: 'counter',
        name: 'Espresso Bar',
        isSeekerBase: false,
        x: 380, y: 20, w: 800, h: 380,
        floorColor: '#30251f',
        tileAccent: '#3b2e26',
        floorStyle: 'wood',
        themeProps: ['mug', 'stool', 'plant', 'chair', 'trashbin', 'lamp'],
      },
      {
        id: 'pantry',
        name: 'Pantry & Prep',
        isSeekerBase: false,
        x: 20, y: 420, w: 420, h: 400,
        floorColor: '#222a2e',
        tileAccent: '#2a3439',
        floorStyle: 'checker',
        themeProps: ['crate', 'box', 'stool', 'caution', 'trashbin', 'mug'],
      },
      {
        id: 'patio',
        name: 'Dining Patio',
        isSeekerBase: false,
        x: 460, y: 420, w: 720, h: 400,
        floorColor: '#232e26',
        tileAccent: '#2b3a30',
        floorStyle: 'tile',
        themeProps: ['chair', 'plant', 'lamp', 'mug', 'cushion', 'bookstack'],
        rug: { x: 560, y: 500, w: 460, h: 200, color: '#4c342f' },
      },
    ],
    walls: [
      // Outer boundary
      { x: 0, y: 0, w: 1200, h: 20 },
      { x: 0, y: 820, w: 1200, h: 20 },
      { x: 0, y: 20, w: 20, h: 800 },
      { x: 1180, y: 20, w: 20, h: 800 },
      // Staff <-> Espresso Bar (doorway y: 155..255)
      { x: 360, y: 20, w: 20, h: 135 },
      { x: 360, y: 255, w: 20, h: 145 },
      // Mid horizontal wall y: 400..420
      // Staff <-> Pantry (doorway x: 150..250)
      { x: 20, y: 400, w: 130, h: 20 },
      { x: 250, y: 400, w: 310, h: 20 },
      // Counter <-> Patio (doorways x: 560..660 and x: 940..1040)
      { x: 660, y: 400, w: 280, h: 20 },
      { x: 1040, y: 400, w: 140, h: 20 },
      // Pantry <-> Patio (doorway y: 570..670)
      { x: 440, y: 420, w: 20, h: 150 },
      { x: 440, y: 670, w: 20, h: 150 },
    ],
    gates: [
      { x: 360, y: 155, w: 20, h: 100 },
      { x: 150, y: 400, w: 100, h: 20 },
    ],
    doorways: [
      { x: 370, y: 205, roomA: 'staff', roomB: 'counter' },
      { x: 200, y: 410, roomA: 'staff', roomB: 'pantry' },
      { x: 610, y: 410, roomA: 'counter', roomB: 'patio' },
      { x: 990, y: 410, roomA: 'counter', roomB: 'patio' },
      { x: 450, y: 620, roomA: 'pantry', roomB: 'patio' },
    ],
    doorClearZones: [
      { x: 295, y: 135, w: 150, h: 140 },
      { x: 130, y: 335, w: 140, h: 150 },
      { x: 540, y: 335, w: 140, h: 150 },
      { x: 920, y: 335, w: 140, h: 150 },
      { x: 375, y: 550, w: 150, h: 140 },
    ],
    fixtures: [
      { x: 515, y: 120, w: 280, h: 52, kind: 'counter', color: '#5c4033', top: '#78553a' },
      { x: 920, y: 125, w: 130, h: 50, kind: 'counter', color: '#475569', top: '#64748b' },
      { x: 140, y: 555, w: 125, h: 58, kind: 'table', color: '#4b5563', top: '#6b7280' },
      { x: 20, y: 740, w: 165, h: 48, kind: 'counter', color: '#334155', top: '#475569' },
      { x: 605, y: 560, w: 82, h: 82, kind: 'table', color: '#6b4c35', top: '#8c6648' },
      { x: 895, y: 560, w: 82, h: 82, kind: 'table', color: '#6b4c35', top: '#8c6648' },
      { x: 1065, y: 720, w: 115, h: 55, kind: 'sofa', color: '#7c2d12', top: '#9a3412' },
    ],
    seekerSpawns: [
      { x: 105, y: 115 },
      { x: 265, y: 115 },
      { x: 105, y: 265 },
      { x: 265, y: 265 },
      { x: 185, y: 190 },
    ],
    hiderSpawns: [
      { x: 465, y: 80 },
      { x: 750, y: 270 },
      { x: 1095, y: 265 },
      { x: 80, y: 515 },
      { x: 350, y: 730 },
      { x: 545, y: 730 },
      { x: 790, y: 605 },
      { x: 1095, y: 525 },
      { x: 880, y: 750 },
    ],
  },

  LARGE: {
    id: 'LARGE',
    name: 'Office Mansion',
    width: 1520,
    height: 1040,
    hideSeconds: 20,
    propTargetPerRoom: 12,
    palette: {
      bg: '#080b13',
      wallFill: '#1e2536',
      wallStroke: '#3c4866',
      wallTop: '#2c3650',
    },
    rooms: [
      {
        id: 'security',
        name: 'Security Hub (Base)',
        isSeekerBase: true,
        x: 20, y: 20, w: 400, h: 460,
        floorColor: '#1d2333',
        tileAccent: '#252d42',
        floorStyle: 'tile',
        themeProps: ['caution', 'box', 'stool', 'trashbin'],
        rug: { x: 125, y: 155, w: 190, h: 160, color: '#334155' },
      },
      {
        id: 'reception',
        name: 'Grand Reception',
        isSeekerBase: false,
        x: 440, y: 20, w: 560, h: 460,
        floorColor: '#29242c',
        tileAccent: '#332d38',
        floorStyle: 'tile',
        themeProps: ['plant', 'chair', 'lamp', 'cushion', 'trashbin', 'mug'],
        rug: { x: 590, y: 230, w: 260, h: 170, color: '#582f3b' },
      },
      {
        id: 'study',
        name: 'Executive Study',
        isSeekerBase: false,
        x: 1020, y: 20, w: 480, h: 460,
        floorColor: '#2c221c',
        tileAccent: '#382b23',
        floorStyle: 'wood',
        themeProps: ['globe', 'bookstack', 'lamp', 'chair', 'plant', 'mug'],
        rug: { x: 1150, y: 245, w: 210, h: 150, color: '#453459' },
      },
      {
        id: 'archive',
        name: 'Archive Storage',
        isSeekerBase: false,
        x: 20, y: 500, w: 400, h: 520,
        floorColor: '#1f282c',
        tileAccent: '#273238',
        floorStyle: 'checker',
        themeProps: ['crate', 'box', 'caution', 'stool', 'trashbin', 'bookstack'],
      },
      {
        id: 'breakroom',
        name: 'Break Lounge',
        isSeekerBase: false,
        x: 440, y: 500, w: 560, h: 520,
        floorColor: '#242c27',
        tileAccent: '#2c3730',
        floorStyle: 'wood',
        themeProps: ['mug', 'stool', 'chair', 'plant', 'cushion', 'lamp'],
        rug: { x: 560, y: 630, w: 320, h: 190, color: '#2b4c47' },
      },
      {
        id: 'conference',
        name: 'Conference Hall',
        isSeekerBase: false,
        x: 1020, y: 500, w: 480, h: 520,
        floorColor: '#222634',
        tileAccent: '#2a2f42',
        floorStyle: 'tile',
        themeProps: ['chair', 'mug', 'plant', 'bookstack', 'trashbin', 'lamp'],
        rug: { x: 1110, y: 620, w: 300, h: 240, color: '#2e3e5c' },
      },
    ],
    walls: [
      // Outer boundary
      { x: 0, y: 0, w: 1520, h: 20 },
      { x: 0, y: 1020, w: 1520, h: 20 },
      { x: 0, y: 20, w: 20, h: 1000 },
      { x: 1500, y: 20, w: 20, h: 1000 },
      // Vertical divider x: 420..440 (doors y: 200..300 and y: 710..810)
      { x: 420, y: 20, w: 20, h: 180 },
      { x: 420, y: 300, w: 20, h: 410 },
      { x: 420, y: 810, w: 20, h: 210 },
      // Vertical divider x: 1000..1020 (doors y: 200..300 and y: 710..810)
      { x: 1000, y: 20, w: 20, h: 180 },
      { x: 1000, y: 300, w: 20, h: 410 },
      { x: 1000, y: 810, w: 20, h: 210 },
      // Horizontal divider y: 480..500 (doors x: 170..270, x: 670..770, x: 1210..1310)
      { x: 20, y: 480, w: 150, h: 20 },
      { x: 270, y: 480, w: 400, h: 20 },
      { x: 770, y: 480, w: 440, h: 20 },
      { x: 1310, y: 480, w: 190, h: 20 },
    ],
    gates: [
      { x: 420, y: 200, w: 20, h: 100 },
      { x: 170, y: 480, w: 100, h: 20 },
    ],
    doorways: [
      { x: 430, y: 250, roomA: 'security', roomB: 'reception' },
      { x: 220, y: 490, roomA: 'security', roomB: 'archive' },
      { x: 1010, y: 250, roomA: 'reception', roomB: 'study' },
      { x: 720, y: 490, roomA: 'reception', roomB: 'breakroom' },
      { x: 1260, y: 490, roomA: 'study', roomB: 'conference' },
      { x: 430, y: 760, roomA: 'archive', roomB: 'breakroom' },
      { x: 1010, y: 760, roomA: 'breakroom', roomB: 'conference' },
    ],
    doorClearZones: [
      { x: 355, y: 180, w: 150, h: 140 },
      { x: 150, y: 415, w: 140, h: 150 },
      { x: 935, y: 180, w: 150, h: 140 },
      { x: 650, y: 415, w: 140, h: 150 },
      { x: 1190, y: 415, w: 140, h: 150 },
      { x: 355, y: 690, w: 150, h: 140 },
      { x: 935, y: 690, w: 150, h: 140 },
    ],
    fixtures: [
      { x: 640, y: 105, w: 160, h: 52, kind: 'counter', color: '#4c3a32', top: '#6e5448' },
      { x: 680, y: 280, w: 80, h: 56, kind: 'table', color: '#334155', top: '#475569' },
      { x: 1220, y: 125, w: 145, h: 62, kind: 'table', color: '#5c3a28', top: '#7c4f37' },
      { x: 1442, y: 235, w: 58, h: 145, kind: 'counter', color: '#4b3325', top: '#694835' },
      { x: 120, y: 635, w: 135, h: 48, kind: 'counter', color: '#374151', top: '#4b5563' },
      { x: 120, y: 825, w: 135, h: 48, kind: 'counter', color: '#374151', top: '#4b5563' },
      { x: 605, y: 970, w: 225, h: 50, kind: 'counter', color: '#475569', top: '#64748b' },
      { x: 660, y: 695, w: 120, h: 60, kind: 'table', color: '#6b4c35', top: '#8c6648' },
      { x: 1170, y: 685, w: 185, h: 90, kind: 'table', color: '#4f3a2f', top: '#6e5142' },
    ],
    seekerSpawns: [
      { x: 120, y: 130 },
      { x: 300, y: 130 },
      { x: 120, y: 340 },
      { x: 300, y: 340 },
      { x: 210, y: 235 },
    ],
    hiderSpawns: [
      { x: 520, y: 105 },
      { x: 895, y: 375 },
      { x: 1125, y: 130 },
      { x: 1385, y: 385 },
      { x: 95, y: 745 },
      { x: 325, y: 940 },
      { x: 550, y: 890 },
      { x: 880, y: 600 },
      { x: 1390, y: 895 },
    ],
  },
};

export function getMapDef(mapId) {
  return MAP_DEFS[mapId] || MAP_DEFS.MEDIUM;
}

export function getRoomAt(mapDef, x, y) {
  for (const room of mapDef.rooms) {
    if (x >= room.x && x <= room.x + room.w && y >= room.y && y <= room.y + room.h) {
      return room;
    }
  }
  // Fallback: closest room center (when standing inside a doorway gap)
  let best = mapDef.rooms[0];
  let bestDist = Infinity;
  for (const room of mapDef.rooms) {
    const cx = room.x + room.w / 2;
    const cy = room.y + room.h / 2;
    const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d < bestDist) {
      bestDist = d;
      best = room;
    }
  }
  return best;
}

export function getSolidRects(mapDef, includeGates) {
  if (includeGates) {
    return [...mapDef.walls, ...mapDef.gates, ...mapDef.fixtures];
  }
  return [...mapDef.walls, ...mapDef.fixtures];
}

export function getOpaqueWalls(mapDef, includeGates) {
  if (includeGates) {
    return [...mapDef.walls, ...mapDef.gates];
  }
  return mapDef.walls;
}

export function circleIntersectsRect(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function resolveCircleRect(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  let dx = cx - closestX;
  let dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) return { x: cx, y: cy };

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    return {
      x: cx + (dx / dist) * push,
      y: cy + (dy / dist) * push,
    };
  }

  // Center is inside rect — push out nearest edge
  const left = cx - rect.x;
  const right = rect.x + rect.w - cx;
  const top = cy - rect.y;
  const bottom = rect.y + rect.h - cy;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: rect.x - r, y: cy };
  if (m === right) return { x: rect.x + rect.w + r, y: cy };
  if (m === top) return { x: cx, y: rect.y - r };
  return { x: cx, y: rect.y + rect.h + r };
}

export function moveWithCollision(mapDef, x, y, dx, dy, radius, includeGates) {
  const solids = getSolidRects(mapDef, includeGates);
  let nx = x + dx;
  let ny = y + dy;

  for (let pass = 0; pass < 2; pass++) {
    for (const rect of solids) {
      const res = resolveCircleRect(nx, ny, radius, rect);
      nx = res.x;
      ny = res.y;
    }
  }

  nx = Math.max(20 + radius, Math.min(mapDef.width - 20 - radius, nx));
  ny = Math.max(20 + radius, Math.min(mapDef.height - 20 - radius, ny));
  return { x: nx, y: ny };
}

// Segment vs AABB intersection test
export function segmentIntersectsRect(x1, y1, x2, y2, rect) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;

  const checks = [
    [-dx, x1 - rect.x],
    [dx, rect.x + rect.w - x1],
    [-dy, y1 - rect.y],
    [dy, rect.y + rect.h - y1],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }

  return t0 <= t1;
}

export function hasLineOfSight(mapDef, x1, y1, x2, y2, includeGates = false) {
  const walls = getOpaqueWalls(mapDef, includeGates);
  for (const rect of walls) {
    if (segmentIntersectsRect(x1, y1, x2, y2, rect)) return false;
  }
  return true;
}

function raySegmentIntersectT(ox, oy, rdx, rdy, ax, ay, bx, by) {
  const sdx = bx - ax;
  const sdy = by - ay;
  const denom = rdx * sdy - rdy * sdx;
  if (Math.abs(denom) < 1e-8) return 1;

  const qpx = ax - ox;
  const qpy = ay - oy;
  const t = (qpx * sdy - qpy * sdx) / denom;
  const u = (qpx * rdy - qpy * rdx) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return t;
  }
  return 1;
}

// Fast 2D visibility polygon clipped to circular vision radius and wall segments
export function computeVisibilityPolygon(mapDef, ox, oy, radius, includeGates = false) {
  const walls = getOpaqueWalls(mapDef, includeGates);
  const minX = ox - radius - 8;
  const maxX = ox + radius + 8;
  const minY = oy - radius - 8;
  const maxY = oy + radius + 8;

  const segments = [];
  const angles = [];

  // Base circle rays for smooth outer edge
  const CIRCLE_RAYS = 40;
  for (let i = 0; i < CIRCLE_RAYS; i++) {
    angles.push(-Math.PI + (i / CIRCLE_RAYS) * Math.PI * 2);
  }

  const maxCornerDistSq = (radius * 1.18) * (radius * 1.18);

  for (const w of walls) {
    if (w.x + w.w < minX || w.x > maxX || w.y + w.h < minY || w.y > maxY) continue;
    const x1 = w.x;
    const y1 = w.y;
    const x2 = w.x + w.w;
    const y2 = w.y + w.h;

    segments.push([x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]);

    const corners = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
    for (const [cx, cy] of corners) {
      const dx = cx - ox;
      const dy = cy - oy;
      if (dx * dx + dy * dy > maxCornerDistSq) continue;
      const ang = Math.atan2(dy, dx);
      angles.push(ang - 0.0006, ang, ang + 0.0006);
    }
  }

  // Normalize angles to [-PI, PI) and sort
  for (let i = 0; i < angles.length; i++) {
    let a = angles[i];
    while (a >= Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    angles[i] = a;
  }
  angles.sort((a, b) => a - b);

  const poly = [];
  let prevAng = -999;
  for (const ang of angles) {
    if (ang - prevAng < 0.00015) continue;
    prevAng = ang;
    const rdx = Math.cos(ang) * radius;
    const rdy = Math.sin(ang) * radius;
    let bestT = 1;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const t = raySegmentIntersectT(ox, oy, rdx, rdy, s[0], s[1], s[2], s[3]);
      if (t < bestT) bestT = t;
    }
    poly.push({
      x: ox + rdx * bestT,
      y: oy + rdy * bestT,
    });
  }

  return poly;
}

// BFS room-to-room doorway pathfinder for AI bots
export function getNextNavPoint(mapDef, sx, sy, tx, ty, includeGates = false) {
  const startRoom = getRoomAt(mapDef, sx, sy);
  const targetRoom = getRoomAt(mapDef, tx, ty);

  if (startRoom.id === targetRoom.id) {
    return { x: tx, y: ty };
  }

  const queue = [[startRoom.id, null]];
  const visited = new Set([startRoom.id]);

  while (queue.length > 0) {
    const [currId, firstDoor] = queue.shift();
    for (const door of mapDef.doorways) {
      if (includeGates) {
        // Avoid walking through locked Seeker Base doorways during HIDING
        const roomAObj = mapDef.rooms.find((r) => r.id === door.roomA);
        const roomBObj = mapDef.rooms.find((r) => r.id === door.roomB);
        if (roomAObj?.isSeekerBase || roomBObj?.isSeekerBase) continue;
      }

      let nextId = null;
      if (door.roomA === currId) nextId = door.roomB;
      else if (door.roomB === currId) nextId = door.roomA;
      if (!nextId || visited.has(nextId)) continue;

      const stepDoor = firstDoor || door;
      if (nextId === targetRoom.id) {
        return { x: stepDoor.x, y: stepDoor.y };
      }
      visited.add(nextId);
      queue.push([nextId, stepDoor]);
    }
  }

  return { x: tx, y: ty };
}
