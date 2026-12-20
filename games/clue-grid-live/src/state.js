export const MAX_ATTEMPTS = 5;
export const ROUND_REVEAL_MS = 5000;
export const COUNTDOWN_STEP_MS = 600;
export const ALLOWED_EMOJIS = ['🔥', '👏', '😱', '😂'];
export const ROUND_COUNT_OPTIONS = [1, 3, 5, 10];

export const DIFFICULTIES = {
  EASY: {
    id: 'EASY',
    label: 'Easy',
    desc: '4–5 letters · 1–2 hints',
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    desc: '5–6 letters · 1–2 hints',
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    desc: '6–7 letters · 1 hint',
  },
};

export const ROUND_TIMER_OPTIONS = [45, 60, 90, 120];

// Free4Talk session state
export const state = {
  me: null,               // { id, role: 'OWNER' | 'GUEST' }
  participants: [],       // [{ id, role }]
  displayMode: 'NORMAL',  // 'NORMAL' | 'MINIMIZED'
  ready: false,
};

// Shared authoritative game state (synced by OWNER; secretWord is NEVER included until ROUND_REVEAL)
export const game = {
  phase: 'LOBBY',         // 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ROUND_REVEAL' | 'MATCH_SUMMARY'
  difficulty: 'NORMAL',
  totalRounds: 5,
  roundSeconds: 60,
  matchId: 1,
  round: 0,
  wordLength: 5,
  wordClue: '',           // Short clue shown during PLAYING / ROUND_REVEAL
  startingHints: [],      // [string | null] length wordLength
  halfTimeTriggered: false,
  activePlayerIds: [],    // Frozen when OWNER starts the match; late joiners spectate until next match
  usedWords: [],          // Already-completed round words (populated only on ROUND_REVEAL)
  scores: {},             // { [id]: { total, solved, roundWins, bestRound } }
  progressByPlayer: {},   // { [id]: { rows: string[][], status: 'PLAYING'|'SOLVED'|'FAILED'|'LEFT', points, finishOrder } }
  roundReveal: null,      // { secretWord, reason, results: [...] } — ONLY set during ROUND_REVEAL
  remainingMs: 0,         // Remaining time for PLAYING or ROUND_REVEAL at snapshot send time
  notice: '',
};

export function calculateSolveScore(finishOrder, remainingAttempts) {
  const orderBonus =
    finishOrder === 1 ? 60 :
    finishOrder === 2 ? 40 :
    finishOrder === 3 ? 25 : 10;
  const attemptsBonus = Math.max(0, remainingAttempts) * 15;
  return 100 + orderBonus + attemptsBonus;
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
