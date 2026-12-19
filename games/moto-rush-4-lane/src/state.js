export const LOCAL_BEST_KEY = 'moto-rush-4-lane:personal-best:v1';

// Fixed generous spatial distance between waves — rising speed creates the difficulty
export const DIFFICULTIES = {
  EASY: {
    id: 'EASY',
    label: 'Cruise',
    baseSpeed: 310,      // ~87 km/h
    maxSpeed: 660,       // ~185 km/h
    rampPerScore: 0.09,
    waveGapMin: 680,
    waveGapMax: 780,
    maxLanesBlocked: 2,
    steerSpeed: 2.2,
    nitroMode: 'NONE',   // No Nitro
    nitroMult: 1.0,
    scoreMult: 1.0,
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Highway',
    baseSpeed: 380,      // ~106 km/h
    maxSpeed: 860,       // ~241 km/h
    rampPerScore: 0.11,
    waveGapMin: 580,
    waveGapMax: 680,
    maxLanesBlocked: 3,  // 3-car waves appear only later and never back-to-back
    steerSpeed: 2.5,
    nitroMode: 'MANUAL', // Hold button or Space to boost
    nitroMult: 1.45,
    scoreMult: 1.25,
  },
  HARD: {
    id: 'HARD',
    label: 'Turbo',
    baseSpeed: 470,      // ~132 km/h
    maxSpeed: 1000,      // ~280 km/h
    rampPerScore: 0.13,
    waveGapMin: 500,
    waveGapMax: 580,
    maxLanesBlocked: 3,
    steerSpeed: 2.75,
    nitroMode: 'AUTO',   // Permanent overdrive flame
    nitroMult: 1.15,
    scoreMult: 1.8,
  },
};

// Free4Talk session state
export const state = {
  me: null,               // { id, role: 'OWNER' | 'GUEST' }
  participants: [],       // [{ id, role }]
  displayMode: 'NORMAL',  // 'NORMAL' | 'MINIMIZED'
  ready: false,
};

// Shared game state (public snapshot synced by OWNER — strictly One by One)
export const game = {
  phase: 'LOBBY', // 'LOBBY' | 'READY_WAIT' | 'COUNTDOWN' | 'RUNNING' | 'TURN_RESULT' | 'SEASON_SUMMARY'
  difficulty: 'NORMAL',
  maxSeconds: 60, // 0 = Endless
  season: 1,
  round: 0,
  turnToken: 0,
  seed: 1001,
  queue: [],       // Ordered turn list; new joiners are always appended at the end
  queueIndex: 0,
  driverId: null,  // Currently riding player ID
  leaderboard: {}, // { [id]: { best, last, runs, nearMisses, maxSpeedKmh } }
  lastResult: null,
};

export function normalizeRole(role) {
  if (typeof role !== 'string') return null;
  const upper = role.trim().toUpperCase();
  if (upper === 'OWNER' || upper === 'HOST') return 'OWNER';
  if (upper === 'GUEST' || upper === 'MEMBER' || upper === 'PARTICIPANT') return 'GUEST';
  return null;
}

export function extractRole(entity) {
  const normalized = normalizeRole(entity?.role);
  if (normalized) return normalized;
  if (entity?.isOwner === true || entity?.isHost === true) return 'OWNER';
  return null;
}

export function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

export function getParticipantById(id) {
  return state.participants.find((p) => sameId(p.id, id)) || null;
}

export function getOwnerParticipant() {
  return state.participants.find((p) => extractRole(p) === 'OWNER') || null;
}

export function isOwner() {
  // Prefer the role inside participants if explicitly present (handles host transfer/demotion)
  if (state.me?.id != null) {
    const selfInList = getParticipantById(state.me.id);
    const listRole = extractRole(selfInList);
    if (listRole) return listRole === 'OWNER';
  }
  return extractRole(state.me) === 'OWNER';
}

export function otherParticipantIds() {
  return state.participants
    .map((p) => p.id)
    .filter((id) => id != null && id !== '' && !sameId(id, state.me?.id));
}

export function readStorage(key, fallback = null) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage restrictions inside sandboxed iframes
  }
}
