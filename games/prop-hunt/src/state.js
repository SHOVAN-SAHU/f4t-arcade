export const MAX_ACTIVE_PLAYERS = 10;
export const MAX_SEEKER_SLOTS = 5;
export const MAX_HIDER_SLOTS = 9;

export const ALLOWED_EMOJIS = ['HAHA', 'LOL', 'NICE', 'OMG'];

export const SEEK_TIMER_OPTIONS = [
  { seconds: 60, label: '1 min', penaltySec: 3 },
  { seconds: 180, label: '3 min', penaltySec: 8 },
  { seconds: 300, label: '5 min', penaltySec: 12 },
  { seconds: 600, label: '10 min', penaltySec: 20 },
];

export const MAP_OPTIONS = {
  SMALL: {
    id: 'SMALL',
    label: 'Studio Flat',
    roomsLabel: '3 rooms',
    recLabel: '1v1 · 2–4p',
    hideSeconds: 15,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Cozy Cafe',
    roomsLabel: '4 rooms',
    recLabel: '4–6p',
    hideSeconds: 15,
  },
  LARGE: {
    id: 'LARGE',
    label: 'Office Mansion',
    roomsLabel: '6 rooms',
    recLabel: '5–10p',
    hideSeconds: 20,
  },
};

export const VISION_RADIUS = 225;
export const CHECK_RANGE = 60;
export const SEEKER_STUN_MS = 1800;
export const CHECK_COOLDOWN_MS = 550;
export const TAUNT_COOLDOWN_MS = 8000;
export const TAUNT_POINTS = 25;
export const CATCH_POINTS = 150;
export const SURVIVAL_POINTS = 180;
export const SEEKER_WIN_BONUS = 60;
export const AUTO_SQUEAK_INTERVAL_MS = 18000;
export const AUTO_SQUEAK_SAFE_RADIUS = 260;

export const HIDER_SPEED = 168;
export const SEEKER_SPEED = 198; // ~1.18x base speed
export const GHOST_SPEED = 235;
export const PLAYER_RADIUS = 15;

// Free4Talk session state
export const state = {
  me: null,               // { id, role: 'OWNER' | 'GUEST' }
  participants: [],       // [{ id, role }]
  displayMode: 'NORMAL',  // 'NORMAL' | 'MINIMIZED'
  ready: false,
};

// Authoritative shared game state (synced by OWNER)
export const game = {
  phase: 'LOBBY',         // 'LOBBY' | 'HIDING' | 'SEEKING' | 'ROUND_END' | 'SEASON_SUMMARY'
  mapId: 'MEDIUM',
  seed: 4219,
  seekSeconds: 180,
  hideSeconds: 15,
  seekerSlots: 1,
  hiderSlots: 3,
  infectionMode: false,

  season: 1,
  round: 0,
  roundToken: 0,
  remainingMs: 0,
  seekElapsedMs: 0,

  seekerAssignments: [null],             // length seekerSlots (ID or null)
  hiderAssignments: [null, null, null],  // length hiderSlots (ID or null)

  // Active actors in current/last round keyed by ID (includes bots like 'bot-s1' / 'bot-h1')
  // { id, isBot, botName, team: 'SEEKER'|'HIDER'|'GHOST', initialTeam, alive, x, y, facing, propId, locked, moving, stunMs, catches, taunts }
  actors: {},

  // Room-scoped season stats keyed by ID
  // { [id]: { points, wins, catches, survivals, taunts, fastestCatchSec, rounds } }
  seasonStats: {},

  roundSummary: null,
  notice: '',
};

export function getPenaltySeconds(seekSeconds) {
  const found = SEEK_TIMER_OPTIONS.find((opt) => opt.seconds === Number(seekSeconds));
  if (found) return found.penaltySec;
  return Math.max(2, Math.round((Number(seekSeconds) || 180) * 0.045));
}

export function clampSlotCounts(nextSeekers, nextHiders, changedField = 'SEEKER') {
  let s = Math.max(1, Math.min(MAX_SEEKER_SLOTS, Math.floor(Number(nextSeekers) || 1)));
  let h = Math.max(1, Math.min(MAX_HIDER_SLOTS, Math.floor(Number(nextHiders) || 1)));
  if (s + h > MAX_ACTIVE_PLAYERS) {
    if (changedField === 'SEEKER') {
      h = Math.max(1, MAX_ACTIVE_PLAYERS - s);
    } else {
      s = Math.max(1, MAX_ACTIVE_PLAYERS - h);
    }
  }
  return { seekerSlots: s, hiderSlots: h };
}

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
