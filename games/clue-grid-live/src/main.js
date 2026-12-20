import { createF4TBridge } from './f4t-bridge.js';
import { createAudioManager } from './audio.js';
import { pickWord, buildStartingHints } from './words.js';
import {
  MAX_ATTEMPTS,
  ROUND_REVEAL_MS,
  COUNTDOWN_STEP_MS,
  ALLOWED_EMOJIS,
  DIFFICULTIES,
  ROUND_COUNT_OPTIONS,
  ROUND_TIMER_OPTIONS,
  state,
  game,
  calculateSolveScore,
  normalizeRole,
  extractRole,
  sameId,
  getParticipantById,
  getOwnerParticipant,
  isOwner,
  otherParticipantIds,
} from './state.js';

const bridge = createF4TBridge();
const audio = createAudioManager();

const $ = (id) => document.getElementById(id);
const els = {
  roundBadge: $('roundBadge'),
  roleBadge: $('roleBadge'),
  drawerToggleBtn: $('drawerToggleBtn'),
  drawerCount: $('drawerCount'),
  drawerCloseBtn: $('drawerCloseBtn'),
  endMatchBtn: $('endMatchBtn'),
  muteBtn: $('muteBtn'),
  sidebar: $('sidebar'),
  noticeBanner: $('noticeBanner'),

  // Lobby
  lobbyView: $('lobbyView'),
  ownerHint: $('ownerHint'),
  diffSelect: $('diffSelect'),
  roundsSelect: $('roundsSelect'),
  timerSelect: $('timerSelect'),
  lobbyPlayerCount: $('lobbyPlayerCount'),
  lobbyRoster: $('lobbyRoster'),
  startMatchBtn: $('startMatchBtn'),
  guestLobbyWait: $('guestLobbyWait'),

  // Countdown
  countdownView: $('countdownView'),
  countdownSpectatorPill: $('countdownSpectatorPill'),
  countdownRoundLabel: $('countdownRoundLabel'),
  countdownMeta: $('countdownMeta'),
  countdownNum: $('countdownNum'),
  countdownHintsPreview: $('countdownHintsPreview'),

  // Active Player
  playerPlayView: $('playerPlayView'),
  playHudRound: $('playHudRound'),
  playTimerChip: $('playTimerChip'),
  playHudTime: $('playHudTime'),
  playHudScore: $('playHudScore'),
  playHudTries: $('playHudTries'),
  playerHintStrip: $('playerHintStrip'),
  playClueBox: $('playClueBox'),
  playClueText: $('playClueText'),
  guessToast: $('guessToast'),
  guessGrid: $('guessGrid'),
  keyboard: $('keyboard'),

  // Waiting / Spectator
  watchView: $('watchView'),
  watchBadge: $('watchBadge'),
  watchSubNote: $('watchSubNote'),
  watchTimer: $('watchTimer'),
  watchClueBox: $('watchClueBox'),
  watchClueText: $('watchClueText'),
  spectatorHintBox: $('spectatorHintBox'),
  spectatorHintStrip: $('spectatorHintStrip'),
  finishedSelfCard: $('finishedSelfCard'),
  finishedSelfTitle: $('finishedSelfTitle'),
  finishedSelfPoints: $('finishedSelfPoints'),
  finishedSelfMiniGrid: $('finishedSelfMiniGrid'),
  tabAllBtn: $('tabAllBtn'),
  tabFocusBtn: $('tabFocusBtn'),
  tabBoardBtn: $('tabBoardBtn'),
  watchReactBar: $('watchReactBar'),
  watchAllPane: $('watchAllPane'),
  watchPlayersGrid: $('watchPlayersGrid'),
  watchFocusPane: $('watchFocusPane'),
  focusBackBtn: $('focusBackBtn'),
  focusPrevBtn: $('focusPrevBtn'),
  focusNextBtn: $('focusNextBtn'),
  focusProfileSlot: $('focusProfileSlot'),
  focusStatusPill: $('focusStatusPill'),
  focusPointsText: $('focusPointsText'),
  focusColorGrid: $('focusColorGrid'),
  watchBoardPane: $('watchBoardPane'),
  watchBoardList: $('watchBoardList'),

  // Round Reveal
  revealView: $('revealView'),
  revealEyebrow: $('revealEyebrow'),
  revealCountdown: $('revealCountdown'),
  revealReason: $('revealReason'),
  revealWordTiles: $('revealWordTiles'),
  revealClueText: $('revealClueText'),
  revealList: $('revealList'),
  revealReactBar: $('revealReactBar'),
  revealNextBtn: $('revealNextBtn'),

  // Summary
  summaryView: $('summaryView'),
  summaryEyebrow: $('summaryEyebrow'),
  podiumList: $('podiumList'),
  newGameBtn: $('newGameBtn'),
  backLobbyBtn: $('backLobbyBtn'),
  guestSummaryWait: $('guestSummaryWait'),

  // Sidebar & Floating & Mini
  reactionLayer: $('reactionLayer'),
  drawerBoardList: $('drawerBoardList'),
  drawerGridsList: $('drawerGridsList'),
  drawerSpectatorsBlock: $('drawerSpectatorsBlock'),
  drawerSpecCount: $('drawerSpecCount'),
  drawerSpectatorsList: $('drawerSpectatorsList'),
  miniMetricLabel: $('miniMetricLabel'),
  miniMetricValue: $('miniMetricValue'),
  miniStatus: $('miniStatus'),
};

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

// --- Authoritative OWNER-only secrets (never included in publicSnapshot during active play) ---
let ownerSecretWord = '';
let ownerSecretMatchId = 0;
let ownerSecretRound = 0;
let ownerSolveOrder = 0;
const ownerPrivateGuesses = new Map(); // String(id) -> Array<guessResultPayload>
const ownerPrivateHalfHints = new Map(); // String(id) -> HALF_HINT payload
let ownerRoundTimer = null;
let ownerHalfHintTimer = null;
let ownerRevealTimer = null;
let ownerCountdownTimer = null;
let ownerRoundEndPerf = 0;
let ownerRevealEndPerf = 0;

// --- Local client UI & round state ---
let localRoundKey = '';
let localBonusHint = null;
let lastNotifiedHalfHintKey = '';
let localTyped = '';
let localSubmittedRows = []; // [{ guess, pattern, solved, pointsEarned, finishOrder }]
let localConfirmedHints = [];
let localConfirmedAlpha = new Set();
let pendingSubmit = false;
let pendingSubmitTimer = null;

let clientRoundEndPerf = 0;
let clientRevealEndPerf = 0;
let countdownTimer = null;
let noticeTimer = null;
let toastTimer = null;
let lastReactTs = 0;

let wasOwner = false;
let hasSyncedFromOwner = false;
let lastHelloOwnerId = null;

let watchSubTab = 'ALL'; // 'ALL' | 'FOCUS' | 'BOARD'
let focusedPlayerId = null;

// --- Cached DOM Maps (prevent profile iframe flicker on frequent updates) ---
const domCaches = {
  lobbyRoster: new Map(),
  watchCards: new Map(),
  watchBoard: new Map(),
  drawerBoard: new Map(),
  drawerGrids: new Map(),
  drawerSpecs: new Map(),
  revealRows: new Map(),
  podiumRows: new Map(),
};
const keyboardButtons = new Map(); // letter -> button element

// --- Hardened F4T Role & Identity Reconciliation ---
function normalizeMe(raw) {
  if (!raw || raw.id == null || raw.id === '') return null;
  const role = extractRole(raw);
  const next = { ...raw, role };
  if (!next.role && state.me && sameId(state.me.id, next.id)) {
    next.role = state.me.role;
  }
  return next;
}

function normalizeParticipants(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const p of rawList) {
    if (!p || p.id == null || p.id === '') continue;
    const key = String(p.id);
    if (seen.has(key)) continue;
    seen.add(key);
    // Keep omitted roles as null so sparse updates never clobber a known OWNER
    out.push({ ...p, role: extractRole(p) });
  }
  return out;
}

function getOnlineRosterIds() {
  const seen = new Set();
  const ids = [];
  for (const p of state.participants) {
    if (p.id == null || p.id === '') continue;
    const k = String(p.id);
    if (!seen.has(k)) {
      seen.add(k);
      ids.push(p.id);
    }
  }
  if (state.me?.id != null && state.me.id !== '') {
    const selfKey = String(state.me.id);
    if (!seen.has(selfKey)) {
      seen.add(selfKey);
      ids.push(state.me.id);
    }
  }
  return ids;
}

function isPlayerOnline(id) {
  if (id == null || id === '') return false;
  return Boolean(getParticipantById(id)) || sameId(id, state.me?.id);
}

function isActivePlayer(id = state.me?.id) {
  if (id == null || id === '') return false;
  if (game.phase === 'LOBBY') return true;
  return game.activePlayerIds.some((pid) => sameId(pid, id));
}

function isSpectator() {
  return game.phase !== 'LOBBY' && !isActivePlayer(state.me?.id);
}

function reconcileRole() {
  if (state.me?.id != null) {
    const selfInList = getParticipantById(state.me.id);
    const listRole = normalizeRole(selfInList?.role);
    if (listRole) state.me.role = listRole;
  }
  const nowOwner = isOwner();
  if (state.me && !state.me.role) {
    state.me.role = nowOwner ? 'OWNER' : 'GUEST';
  }
  const promoted = !wasOwner && nowOwner;
  const demoted = wasOwner && !nowOwner;
  wasOwner = nowOwner;

  if (demoted) {
    clearOwnerTimers();
    ownerSecretWord = '';
    ownerSecretRound = 0;
    ownerPrivateGuesses.clear();
    ownerPrivateHalfHints.clear();
  }

  return { nowOwner, promoted, demoted };
}

function maybeSendHello() {
  if (!state.ready || isOwner()) return;
  const owner = getOwnerParticipant();
  if (!owner) return;
  if (!sameId(lastHelloOwnerId, owner.id)) {
    lastHelloOwnerId = owner.id;
    hasSyncedFromOwner = false;
  }
  if (!hasSyncedFromOwner) {
    bridge.sendTcp(owner.id, { type: 'HELLO' });
  }
}

function makeProfileNode(id, { wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '5px';
  wrap.style.minWidth = '0';

  const avatar = bridge.createProfileFrame('avatar', id, {
    width: '22px',
    height: '22px',
  });
  avatar.className = 'profile-avatar';

  const name = bridge.createProfileFrame('name', id, {
    fontSize: '12px',
    fontWeight: '700',
    color: '#eef2fa',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  });
  name.className = wide ? 'profile-name wide' : 'profile-name';

  wrap.append(avatar, name);
  return wrap;
}

function showNotice(text, ms = 4200) {
  if (!text) return;
  els.noticeBanner.textContent = text;
  els.noticeBanner.hidden = false;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    els.noticeBanner.hidden = true;
  }, ms);
}

function showToast(text, shakeRow = false, durationMs = 1500) {
  els.guessToast.textContent = text;
  els.guessToast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.guessToast.classList.remove('show');
  }, durationMs);

  if (shakeRow) {
    const rowIdx = localSubmittedRows.length;
    const rowEl = els.guessGrid.children[rowIdx];
    if (rowEl) {
      rowEl.classList.remove('shake');
      void rowEl.offsetWidth;
      rowEl.classList.add('shake');
    }
  }
}

function showReaction(emoji) {
  const el = document.createElement('div');
  el.className = 'reaction-bubble';
  el.textContent = emoji;

  const onLeft = Math.random() < 0.5;
  const offset = 10 + Math.random() * 28;
  if (onLeft) el.style.left = `${offset}px`;
  else el.style.right = `${offset}px`;

  els.reactionLayer.appendChild(el);
  while (els.reactionLayer.children.length > 14) {
    els.reactionLayer.firstElementChild.remove();
  }

  const cleanup = () => el.remove();
  el.addEventListener('animationend', cleanup, { once: true });
  setTimeout(cleanup, 2000);
}

// --- OWNER Authoritative Snapshot & Networking ---
function computeRemainingMsForSnapshot() {
  const now = performance.now();
  if (game.phase === 'PLAYING') return Math.max(0, Math.round(ownerRoundEndPerf - now));
  if (game.phase === 'ROUND_REVEAL') return Math.max(0, Math.round(ownerRevealEndPerf - now));
  if (game.phase === 'COUNTDOWN') return game.roundSeconds * 1000;
  return 0;
}

function publicSnapshot() {
  return {
    phase: game.phase,
    difficulty: game.difficulty,
    totalRounds: game.totalRounds,
    roundSeconds: game.roundSeconds,
    matchId: game.matchId,
    round: game.round,
    wordLength: game.wordLength,
    wordClue: game.wordClue,
    startingHints: [...game.startingHints],
    halfTimeTriggered: game.halfTimeTriggered,
    activePlayerIds: [...game.activePlayerIds],
    usedWords: [...game.usedWords],
    scores: game.scores,
    progressByPlayer: game.progressByPlayer,
    roundReveal: game.phase === 'ROUND_REVEAL' ? game.roundReveal : null,
    remainingMs: computeRemainingMsForSnapshot(),
    notice: game.notice,
  };
}

function broadcastTcp(data) {
  if (!isOwner()) return;
  const targets = otherParticipantIds();
  if (!targets.length) return;
  bridge.sendTcp(targets, data);
}

function broadcastState() {
  if (!isOwner()) return;
  broadcastTcp({ type: 'STATE', state: publicSnapshot() });
}

function clearOwnerTimers() {
  if (ownerRoundTimer) {
    clearTimeout(ownerRoundTimer);
    ownerRoundTimer = null;
  }
  if (ownerHalfHintTimer) {
    clearTimeout(ownerHalfHintTimer);
    ownerHalfHintTimer = null;
  }
  if (ownerRevealTimer) {
    clearTimeout(ownerRevealTimer);
    ownerRevealTimer = null;
  }
  if (ownerCountdownTimer) {
    clearTimeout(ownerCountdownTimer);
    ownerCountdownTimer = null;
  }
}

function clearCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function clearPendingSubmit() {
  pendingSubmit = false;
  if (pendingSubmitTimer) {
    clearTimeout(pendingSubmitTimer);
    pendingSubmitTimer = null;
  }
}

// --- OWNER Match & Round State Machine ---
function startMatch() {
  if (!isOwner()) return;
  clearOwnerTimers();
  clearCountdown();

  const roster = getOnlineRosterIds();
  if (!roster.length) return;

  game.matchId++;
  game.round = 0;
  game.usedWords = [];
  game.activePlayerIds = [...roster];
  game.scores = {};
  for (const pid of game.activePlayerIds) {
    game.scores[pid] = { total: 0, solved: 0, roundWins: 0, bestRound: 0 };
  }
  game.progressByPlayer = {};
  game.roundReveal = null;
  game.notice = '';

  startRound(1);
}

function startRound(targetRound) {
  if (!isOwner()) return;
  clearOwnerTimers();
  clearCountdown();

  const hasAnyOnlineActive = game.activePlayerIds.some((pid) => isPlayerOnline(pid));
  if (!hasAnyOnlineActive) {
    finishMatchToSummary();
    return;
  }

  const picked = pickWord(game.difficulty, game.usedWords);
  const word = picked.word;
  ownerSecretWord = word;
  ownerSecretMatchId = game.matchId;
  ownerSecretRound = targetRound;
  ownerSolveOrder = 0;
  ownerPrivateGuesses.clear();
  ownerPrivateHalfHints.clear();

  game.round = targetRound;
  game.wordLength = word.length;
  game.wordClue = picked.clue;
  game.startingHints = buildStartingHints(word, game.difficulty);
  game.halfTimeTriggered = false;
  game.roundReveal = null;
  game.progressByPlayer = {};

  for (const pid of game.activePlayerIds) {
    game.progressByPlayer[pid] = {
      rows: [],
      status: isPlayerOnline(pid) ? 'PLAYING' : 'LEFT',
      points: 0,
      finishOrder: 0,
    };
  }

  game.phase = 'COUNTDOWN';
  game.remainingMs = game.roundSeconds * 1000;

  const snap = publicSnapshot();
  broadcastTcp({ type: 'GO', state: snap });
  applySnapshot(snap);
  beginCountdown();

  // Authoritatively flip from COUNTDOWN to PLAYING right after GO! flashes
  ownerCountdownTimer = setTimeout(() => {
    if (!isOwner() || game.phase !== 'COUNTDOWN' || ownerSecretRound !== targetRound) return;
    game.phase = 'PLAYING';
    game.notice = '';
    const roundMs = game.roundSeconds * 1000;
    ownerRoundEndPerf = performance.now() + roundMs;
    game.remainingMs = roundMs;

    const playSnap = publicSnapshot();
    broadcastTcp({ type: 'STATE', state: playSnap });
    applySnapshot(playSnap);

    ownerRoundTimer = setTimeout(() => {
      if (isOwner() && game.phase === 'PLAYING' && ownerSecretRound === targetRound) {
        endRound('TIMEOUT');
      }
    }, roundMs);

    ownerHalfHintTimer = setTimeout(() => {
      revealHalfTimeHint(targetRound);
    }, Math.round(roundMs / 2));
  }, COUNTDOWN_STEP_MS * 3 + 350);
}

function revealHalfTimeHint(expectedRound) {
  if (!isOwner() || game.phase !== 'PLAYING' || ownerSecretRound !== expectedRound) return;
  if (!ownerSecretWord || game.halfTimeTriggered) return;

  game.halfTimeTriggered = true;

  for (const pid of game.activePlayerIds) {
    if (!isPlayerOnline(pid)) continue;
    const prog = game.progressByPlayer[pid];
    if (!prog || prog.status !== 'PLAYING') continue;

    const remaining = [];
    for (let i = 0; i < ownerSecretWord.length; i++) {
      if (game.startingHints[i]) continue;
      if (prog.rows.some((r) => r[i] === 'G')) continue;
      remaining.push(i);
    }

    let payload;
    if (remaining.length <= 1) {
      payload = {
        type: 'HALF_HINT',
        matchId: game.matchId,
        round: game.round,
        skipped: true,
      };
    } else {
      const chosen = remaining[Math.floor(Math.random() * remaining.length)];
      payload = {
        type: 'HALF_HINT',
        matchId: game.matchId,
        round: game.round,
        skipped: false,
        index: chosen,
        letter: ownerSecretWord[chosen],
      };
    }

    ownerPrivateHalfHints.set(String(pid), payload);
    if (sameId(pid, state.me?.id)) {
      applyPrivateHalfHint(payload);
    } else {
      bridge.sendTcp(pid, payload);
    }
  }

  const snap = publicSnapshot();
  broadcastTcp({ type: 'STATE', state: snap });
  applySnapshot(snap);
}

function isRoundCompleteByPlayers() {
  for (const pid of game.activePlayerIds) {
    if (!isPlayerOnline(pid)) continue;
    const prog = game.progressByPlayer[pid];
    if (prog && prog.status === 'PLAYING') return false;
  }
  return true;
}

function processGuessAsOwner(playerId, matchId, roundNum, rawGuess) {
  if (!isOwner() || game.phase !== 'PLAYING') return;
  if (Number(matchId) !== game.matchId || Number(roundNum) !== game.round) return;
  if (!ownerSecretWord || ownerSecretMatchId !== game.matchId || ownerSecretRound !== game.round) return;
  if (!game.activePlayerIds.some((id) => sameId(id, playerId))) return;
  if (performance.now() > ownerRoundEndPerf + 350) return;

  const guess = String(rawGuess || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (guess.length !== game.wordLength) return;

  const prog = game.progressByPlayer[playerId];
  if (!prog || prog.status !== 'PLAYING' || prog.rows.length >= MAX_ATTEMPTS) return;

  const pattern = [];
  for (let i = 0; i < ownerSecretWord.length; i++) {
    pattern.push(guess[i] === ownerSecretWord[i] ? 'G' : 'R');
  }
  const solved = pattern.every((c) => c === 'G');

  prog.rows.push(pattern);
  const rowIndex = prog.rows.length - 1;
  let pointsEarned = 0;
  let finishOrder = 0;

  if (solved) {
    ownerSolveOrder++;
    finishOrder = ownerSolveOrder;
    const remainingAttempts = MAX_ATTEMPTS - prog.rows.length;
    pointsEarned = calculateSolveScore(finishOrder, remainingAttempts);
    prog.status = 'SOLVED';
    prog.points = pointsEarned;
    prog.finishOrder = finishOrder;

    if (!game.scores[playerId]) {
      game.scores[playerId] = { total: 0, solved: 0, roundWins: 0, bestRound: 0 };
    }
    const sc = game.scores[playerId];
    sc.total += pointsEarned;
    sc.solved += 1;
    if (finishOrder === 1) sc.roundWins += 1;
    if (pointsEarned > sc.bestRound) sc.bestRound = pointsEarned;
  } else if (prog.rows.length >= MAX_ATTEMPTS) {
    prog.status = 'FAILED';
    prog.points = 0;
  }

  const resultPayload = {
    type: 'GUESS_RESULT',
    matchId: game.matchId,
    round: game.round,
    row: rowIndex,
    guess,
    pattern,
    solved,
    pointsEarned,
    finishOrder,
  };

  const key = String(playerId);
  if (!ownerPrivateGuesses.has(key)) ownerPrivateGuesses.set(key, []);
  ownerPrivateGuesses.get(key).push(resultPayload);

  if (sameId(playerId, state.me?.id)) {
    applyPrivateGuessResult(resultPayload);
  } else {
    bridge.sendTcp(playerId, resultPayload);
  }

  if (isRoundCompleteByPlayers()) {
    endRound('ALL_DONE');
  } else {
    const snap = publicSnapshot();
    broadcastTcp({ type: 'STATE', state: snap });
    applySnapshot(snap);
  }
}

function endRound(reason) {
  if (!isOwner() || game.phase !== 'PLAYING') return;
  clearOwnerTimers();

  const revealedWord = ownerSecretWord;
  if (revealedWord && !game.usedWords.includes(revealedWord)) {
    game.usedWords.push(revealedWord);
  }

  const results = game.activePlayerIds.map((pid) => {
    const prog = game.progressByPlayer[pid] || { rows: [], status: 'LEFT', points: 0, finishOrder: 0 };
    if (prog.status === 'PLAYING') {
      prog.status = isPlayerOnline(pid) ? 'TIMEOUT' : 'LEFT';
      prog.points = 0;
    }
    const sc = game.scores[pid] || { total: 0, solved: 0, roundWins: 0, bestRound: 0 };
    return {
      id: pid,
      status: prog.status,
      attempts: prog.rows.length,
      points: prog.points,
      finishOrder: prog.finishOrder,
      total: sc.total,
    };
  });

  results.sort((a, b) => b.points - a.points || b.total - a.total || a.attempts - b.attempts);

  game.roundReveal = {
    secretWord: revealedWord,
    reason,
    results,
  };
  game.phase = 'ROUND_REVEAL';
  game.remainingMs = ROUND_REVEAL_MS;

  ownerSecretWord = '';
  ownerSecretRound = 0;
  ownerRevealEndPerf = performance.now() + ROUND_REVEAL_MS;

  const snap = publicSnapshot();
  broadcastTcp({ type: 'STATE', state: snap });
  applySnapshot(snap);

  ownerRevealTimer = setTimeout(() => {
    advanceAfterReveal();
  }, ROUND_REVEAL_MS);
}

function advanceAfterReveal() {
  if (!isOwner() || game.phase !== 'ROUND_REVEAL') return;
  clearOwnerTimers();

  if (game.round >= game.totalRounds) {
    finishMatchToSummary();
  } else {
    startRound(game.round + 1);
  }
}

function finishMatchToSummary() {
  if (!isOwner()) return;
  clearOwnerTimers();
  clearCountdown();
  ownerSecretWord = '';
  ownerSecretRound = 0;
  ownerPrivateGuesses.clear();
  ownerPrivateHalfHints.clear();

  game.phase = 'MATCH_SUMMARY';
  game.wordClue = '';
  game.halfTimeTriggered = false;
  game.roundReveal = null;
  game.remainingMs = 0;
  game.notice = '';

  const snap = publicSnapshot();
  broadcastTcp({ type: 'STATE', state: snap });
  applySnapshot(snap);
}

function backToLobby() {
  if (!isOwner()) return;
  clearOwnerTimers();
  clearCountdown();
  ownerSecretWord = '';
  ownerSecretRound = 0;
  ownerPrivateGuesses.clear();
  ownerPrivateHalfHints.clear();

  game.phase = 'LOBBY';
  game.round = 0;
  game.wordClue = '';
  game.activePlayerIds = [];
  game.usedWords = [];
  game.scores = {};
  game.progressByPlayer = {};
  game.halfTimeTriggered = false;
  game.roundReveal = null;
  game.remainingMs = 0;
  game.notice = '';

  const snap = publicSnapshot();
  broadcastTcp({ type: 'STATE', state: snap });
  applySnapshot(snap);
}

function handleOwnerPromotionRecovery() {
  if (!isOwner()) return;

  if (game.phase === 'LOBBY' || game.phase === 'MATCH_SUMMARY') {
    broadcastState();
    return;
  }

  if (game.phase === 'ROUND_REVEAL') {
    clearOwnerTimers();
    const diff = clientRevealEndPerf - performance.now();
    const rem = Math.max(1200, Math.min(ROUND_REVEAL_MS, Number.isFinite(diff) && diff > 0 ? diff : ROUND_REVEAL_MS));
    ownerRevealEndPerf = performance.now() + rem;
    game.remainingMs = rem;
    broadcastState();
    ownerRevealTimer = setTimeout(() => {
      advanceAfterReveal();
    }, rem);
    return;
  }

  // COUNTDOWN or PLAYING: newly promoted OWNER has no secretWord in memory -> preserve scores & activePlayerIds, advance cleanly
  const hasSecret =
    Boolean(ownerSecretWord) &&
    ownerSecretMatchId === game.matchId &&
    ownerSecretRound === game.round;

  if (!hasSecret) {
    clearOwnerTimers();
    clearCountdown();
    game.notice = 'New host took over — starting fresh round!';
    const nextRound = game.round < game.totalRounds ? game.round + 1 : Math.max(1, game.round);
    startRound(nextRound);
  }
}

// --- Client Execution & Local State Sync ---
function resetLocalRoundInput() {
  localTyped = '';
  localSubmittedRows = [];
  localBonusHint = null;
  lastNotifiedHalfHintKey = '';
  localConfirmedAlpha.clear();
  clearPendingSubmit();
  recomputeConfirmedHints();
}

function recomputeConfirmedHints() {
  const hints = Array.isArray(game.startingHints) ? [...game.startingHints] : [];
  if (localBonusHint && localBonusHint.index >= 0 && localBonusHint.index < hints.length) {
    hints[localBonusHint.index] = localBonusHint.letter;
  }
  const alpha = new Set();
  for (let i = 0; i < hints.length; i++) {
    if (hints[i]) alpha.add(hints[i]);
  }
  for (const row of localSubmittedRows) {
    if (!row || !row.pattern || !row.guess) continue;
    for (let i = 0; i < row.pattern.length; i++) {
      if (row.pattern[i] === 'G' && row.guess[i]) {
        hints[i] = row.guess[i];
        alpha.add(row.guess[i]);
      }
    }
  }
  localConfirmedHints = hints;
  localConfirmedAlpha = alpha;
}

function applyPrivateHalfHint(data) {
  if (!data || data.matchId !== game.matchId || data.round !== game.round) return;
  if (game.phase !== 'PLAYING') return;

  const key = `${data.matchId}:${data.round}:${data.skipped ? 'skip' : data.index}`;
  const isNew = lastNotifiedHalfHintKey !== key;
  lastNotifiedHalfHintKey = key;

  if (data.skipped) {
    if (isNew) {
      audio.playBackspace();
      showToast('No hint — only 1 letter left!', false, 2400);
    }
    return;
  }

  const idx = Number(data.index);
  const letter = typeof data.letter === 'string' ? data.letter.toUpperCase() : '';
  if (Number.isNaN(idx) || idx < 0 || idx >= game.wordLength || !letter) return;

  localBonusHint = { index: idx, letter };
  recomputeConfirmedHints();
  if (isNew) {
    audio.playHintChime();
    showToast('Half-time hint unlocked!', false, 2000);
  }
  renderAll();
}

function applyPrivateGuessResult(res) {
  if (!res || res.matchId !== game.matchId || res.round !== game.round) return;
  clearPendingSubmit();

  const rowIdx = Number(res.row);
  if (Number.isNaN(rowIdx) || rowIdx < 0 || rowIdx >= MAX_ATTEMPTS) return;

  localSubmittedRows[rowIdx] = {
    guess: res.guess,
    pattern: res.pattern,
    solved: Boolean(res.solved),
    pointsEarned: Number(res.pointsEarned) || 0,
    finishOrder: Number(res.finishOrder) || 0,
  };
  localTyped = '';
  recomputeConfirmedHints();

  if (res.solved) {
    audio.playWinChime();
  } else {
    const greens = Array.isArray(res.pattern) ? res.pattern.filter((c) => c === 'G').length : 0;
    if (greens > 0) audio.playGreenMatch(greens);
    else audio.playWrongSubmit();
  }

  renderAll();
}

function applyRecoveredGuesses(entries) {
  if (!Array.isArray(entries)) return;
  clearPendingSubmit();
  for (const res of entries) {
    if (!res || res.matchId !== game.matchId || res.round !== game.round) continue;
    const rowIdx = Number(res.row);
    if (!Number.isNaN(rowIdx) && rowIdx >= 0 && rowIdx < MAX_ATTEMPTS) {
      localSubmittedRows[rowIdx] = {
        guess: res.guess,
        pattern: res.pattern,
        solved: Boolean(res.solved),
        pointsEarned: Number(res.pointsEarned) || 0,
        finishOrder: Number(res.finishOrder) || 0,
      };
    }
  }
  localTyped = '';
  recomputeConfirmedHints();
  renderAll();
}

function beginCountdown() {
  clearCountdown();
  let step = 3;
  els.countdownNum.textContent = String(step);
  audio.playCountdown(step);

  countdownTimer = setInterval(() => {
    step--;
    if (step > 0) {
      els.countdownNum.textContent = String(step);
      audio.playCountdown(step);
      return;
    }
    if (step === 0) {
      els.countdownNum.textContent = 'GO!';
      audio.playCountdown(0);
      clearCountdown();
    }
  }, COUNTDOWN_STEP_MS);
}

function applySnapshot(snap) {
  if (!snap || typeof snap !== 'object') return;
  const prevPhase = game.phase;

  Object.assign(game, snap);

  const nextRoundKey = `${game.matchId}:${game.round}`;
  if (nextRoundKey !== localRoundKey) {
    localRoundKey = nextRoundKey;
    resetLocalRoundInput();
  } else {
    recomputeConfirmedHints();
  }

  if (game.phase !== 'COUNTDOWN') {
    clearCountdown();
  }

  if (game.phase === 'PLAYING') {
    clientRoundEndPerf = performance.now() + Math.max(0, Number(game.remainingMs) || 0);
  } else if (game.phase === 'ROUND_REVEAL') {
    clientRevealEndPerf = performance.now() + Math.max(0, Number(game.remainingMs) || 0);
    clearPendingSubmit();
    if (prevPhase === 'PLAYING') {
      const myProg = state.me?.id != null ? game.progressByPlayer?.[state.me.id] : null;
      if (game.roundReveal?.reason === 'TIMEOUT' && isActivePlayer(state.me?.id) && myProg?.status !== 'SOLVED') {
        audio.playTimeoutBuzz();
      }
    }
  } else if (game.phase === 'MATCH_SUMMARY' && prevPhase !== 'MATCH_SUMMARY') {
    const ranked = sortedMatchBoard();
    if (ranked.length && sameId(ranked[0].id, state.me?.id) && ranked[0].total > 0) {
      audio.playWinChime();
    }
  }

  if (game.phase !== 'LOBBY') closeAllInfoPopovers();
  if (game.notice) {
    showNotice(game.notice, 4500);
  }

  renderAll();
}

// --- Input Actions (Active Player) ---
function canTypeNow() {
  if (state.displayMode === 'MINIMIZED') return false;
  if (game.phase !== 'PLAYING') return false;
  if (!isActivePlayer(state.me?.id)) return false;
  if (pendingSubmit) return false;
  const myProg = state.me?.id != null ? game.progressByPlayer?.[state.me.id] : null;
  if (myProg && myProg.status !== 'PLAYING') return false;
  return localSubmittedRows.length < MAX_ATTEMPTS;
}

function handleLetterInput(letter) {
  if (!canTypeNow()) return;
  if (localTyped.length >= game.wordLength) return;
  localTyped += letter;
  audio.playKeyTap();
  renderPlayGrid();
}

function handleBackspaceInput() {
  if (!canTypeNow()) return;
  if (!localTyped.length) return;
  localTyped = localTyped.slice(0, -1);
  audio.playBackspace();
  renderPlayGrid();
}

function handleEnterSubmit() {
  if (!canTypeNow()) return;
  if (localTyped.length !== game.wordLength) {
    audio.playWrongSubmit();
    showToast(`Enter ${game.wordLength} letters`, true);
    return;
  }

  pendingSubmit = true;
  if (pendingSubmitTimer) clearTimeout(pendingSubmitTimer);
  pendingSubmitTimer = setTimeout(() => {
    clearPendingSubmit();
  }, 2500);

  if (isOwner()) {
    processGuessAsOwner(state.me.id, game.matchId, game.round, localTyped);
  } else {
    const owner = getOwnerParticipant();
    if (!owner) {
      clearPendingSubmit();
      showToast('Waiting for host…');
      return;
    }
    bridge.sendTcp(owner.id, {
      type: 'SUBMIT_GUESS',
      matchId: game.matchId,
      round: game.round,
      guess: localTyped,
    });
  }
}

// --- Helpers for UI Data ---
function sortedMatchBoard() {
  const ids = game.phase === 'LOBBY' ? getOnlineRosterIds() : game.activePlayerIds;
  return ids
    .map((id) => {
      const sc = game.scores?.[id] || { total: 0, solved: 0, roundWins: 0, bestRound: 0 };
      const prog = game.progressByPlayer?.[id];
      return {
        id,
        total: sc.total || 0,
        solved: sc.solved || 0,
        roundWins: sc.roundWins || 0,
        bestRound: sc.bestRound || 0,
        prog,
        online: isPlayerOnline(id),
      };
    })
    .sort((a, b) => b.total - a.total || b.solved - a.solved || b.bestRound - a.bestRound);
}

function spectatorIds() {
  if (game.phase === 'LOBBY') return [];
  return getOnlineRosterIds().filter((id) => !isActivePlayer(id));
}

function formatStatusLabel(prog, online) {
  if (!prog) return online ? 'Ready' : 'Offline';
  if (prog.status === 'SOLVED') return `Solved ${prog.rows.length}/5`;
  if (prog.status === 'FAILED') return 'Missed 5/5';
  if (prog.status === 'TIMEOUT') return 'Timed out';
  if (prog.status === 'LEFT' || !online) return 'Left';
  return `${prog.rows.length}/5`;
}

// --- Rendering Helpers (Zero-flicker profile reuse) ---
function syncKeyedList(container, cacheMap, items, createFn, updateFn) {
  const activeKeys = new Set(items.map((item) => String(item.key)));

  for (const [k, entry] of cacheMap) {
    if (!activeKeys.has(k)) {
      entry.root.remove();
      cacheMap.delete(k);
    }
  }

  items.forEach((item, index) => {
    const k = String(item.key);
    let entry = cacheMap.get(k);
    if (!entry) {
      entry = createFn(item);
      cacheMap.set(k, entry);
    }
    updateFn(entry, item, index);
    if (container.children[index] !== entry.root) {
      container.insertBefore(entry.root, container.children[index] || null);
    }
  });
}

function renderHintStrip(container, hintsArray) {
  const len = Math.max(4, game.wordLength || hintsArray.length || 5);
  while (container.children.length > len) container.lastElementChild.remove();
  while (container.children.length < len) {
    const tile = document.createElement('div');
    tile.className = 'hint-tile';
    container.appendChild(tile);
  }
  for (let i = 0; i < len; i++) {
    const tile = container.children[i];
    const ch = hintsArray?.[i];
    const isBonus = Boolean(ch) && hintsArray === localConfirmedHints && localBonusHint?.index === i;
    tile.textContent = ch || '_';
    tile.classList.toggle('revealed', Boolean(ch));
    tile.classList.toggle('bonus', isBonus);
  }
}

function renderColorGrid(container, rowsPatterns, wordLen, cellClass, rowClass) {
  const cols = Math.max(4, wordLen || 5);
  while (container.children.length > MAX_ATTEMPTS) container.lastElementChild.remove();
  while (container.children.length < MAX_ATTEMPTS) {
    const rowEl = document.createElement('div');
    rowEl.className = rowClass;
    container.appendChild(rowEl);
  }

  for (let r = 0; r < MAX_ATTEMPTS; r++) {
    const rowEl = container.children[r];
    while (rowEl.children.length > cols) rowEl.lastElementChild.remove();
    while (rowEl.children.length < cols) {
      const cell = document.createElement('div');
      cell.className = cellClass;
      rowEl.appendChild(cell);
    }
    const pat = rowsPatterns?.[r] || null;
    for (let c = 0; c < cols; c++) {
      const cell = rowEl.children[c];
      const mark = pat?.[c] || '';
      cell.className = cellClass;
      if (mark === 'G') cell.classList.add('green');
      else if (mark === 'R') cell.classList.add('red');
    }
  }
}

function buildKeyboardOnce() {
  els.keyboard.innerHTML = '';
  for (const rowKeys of KEYBOARD_ROWS) {
    const row = document.createElement('div');
    row.className = 'kb-row';
    for (const k of rowKeys) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kb-key';
      if (k === 'ENTER') {
        btn.classList.add('wide', 'enter');
        btn.textContent = 'ENTER';
        btn.addEventListener('click', () => {
          btn.blur();
          handleEnterSubmit();
        });
      } else if (k === 'BACK') {
        btn.classList.add('wide');
        btn.textContent = '⌫';
        btn.setAttribute('aria-label', 'Backspace');
        btn.addEventListener('click', () => {
          btn.blur();
          handleBackspaceInput();
        });
      } else {
        btn.textContent = k;
        btn.addEventListener('click', () => {
          btn.blur();
          handleLetterInput(k);
        });
        keyboardButtons.set(k, btn);
      }
      row.appendChild(btn);
    }
    els.keyboard.appendChild(row);
  }
}

function renderPlayGrid() {
  const cols = Math.max(4, game.wordLength || 5);
  els.guessGrid.style.setProperty('--cols', String(cols));

  while (els.guessGrid.children.length > MAX_ATTEMPTS) {
    els.guessGrid.lastElementChild.remove();
  }
  while (els.guessGrid.children.length < MAX_ATTEMPTS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'guess-row';
    els.guessGrid.appendChild(rowEl);
  }

  const activeRow = localSubmittedRows.length;
  const cursorCol = Math.min(cols - 1, localTyped.length);

  for (let r = 0; r < MAX_ATTEMPTS; r++) {
    const rowEl = els.guessGrid.children[r];
    while (rowEl.children.length > cols) rowEl.lastElementChild.remove();
    while (rowEl.children.length < cols) {
      const cell = document.createElement('div');
      cell.className = 'guess-cell';
      rowEl.appendChild(cell);
    }

    const submitted = localSubmittedRows[r];
    for (let c = 0; c < cols; c++) {
      const cell = rowEl.children[c];
      let nextText = '';
      let nextClass = 'guess-cell';
      if (submitted) {
        nextText = submitted.guess[c] || '';
        nextClass = `guess-cell ${submitted.pattern[c] === 'G' ? 'green' : 'red'} reveal-anim`;
      } else if (r === activeRow) {
        const ch = localTyped[c] || '';
        nextText = ch;
        if (ch) {
          nextClass = 'guess-cell filled';
        } else if (c === localTyped.length || (localTyped.length === cols && c === cursorCol)) {
          nextClass = 'guess-cell active-cursor';
        }
      }
      const sig = `${nextClass}|${nextText}`;
      if (cell.dataset.sig !== sig) {
        cell.dataset.sig = sig;
        cell.className = nextClass;
        cell.textContent = nextText;
      }
    }
  }

  for (const [letter, btn] of keyboardButtons) {
    btn.classList.toggle('confirmed', localConfirmedAlpha.has(letter));
  }
  els.playHudTries.textContent = `${Math.min(MAX_ATTEMPTS, localSubmittedRows.length)}/${MAX_ATTEMPTS}`;
}

function renderAll() {
  const host = isOwner();
  const spectating = isSpectator();
  const myId = state.me?.id;

  // Topbar role & round badges
  const roleLabel = spectating ? 'SPECTATING' : (host ? 'OWNER' : (state.me?.role || '—'));
  els.roleBadge.textContent = roleLabel;
  els.roleBadge.className = 'pill';
  if (spectating) els.roleBadge.classList.add('spec');
  else if (host) els.roleBadge.classList.add('owner');
  else els.roleBadge.classList.add('muted');

  if (game.phase === 'LOBBY') {
    els.roundBadge.textContent = 'Lobby';
    els.roundBadge.className = 'pill muted';
  } else if (game.phase === 'MATCH_SUMMARY') {
    els.roundBadge.textContent = 'Final';
    els.roundBadge.className = 'pill';
  } else {
    els.roundBadge.textContent = `R${game.round}/${game.totalRounds}`;
    els.roundBadge.className = 'pill';
  }

  els.endMatchBtn.hidden = !(host && game.phase !== 'LOBBY' && game.phase !== 'MATCH_SUMMARY');
  els.drawerToggleBtn.hidden = false;

  // Determine main screen visibility
  const p = game.phase;
  const myProg = myId != null ? game.progressByPlayer?.[myId] : null;
  const finishedCurrentRound =
    Boolean(myProg && (myProg.status === 'SOLVED' || myProg.status === 'FAILED' || myProg.status === 'LEFT')) ||
    localSubmittedRows.length >= MAX_ATTEMPTS;

  const showPlayView = p === 'PLAYING' && !spectating && !finishedCurrentRound;
  const showWatchView = p === 'PLAYING' && (spectating || finishedCurrentRound);

  els.lobbyView.hidden = p !== 'LOBBY';
  els.countdownView.hidden = p !== 'COUNTDOWN';
  els.playerPlayView.hidden = !showPlayView;
  els.watchView.hidden = !showWatchView;
  els.revealView.hidden = p !== 'ROUND_REVEAL';
  els.summaryView.hidden = p !== 'MATCH_SUMMARY';

  if (p === 'LOBBY') renderLobby();
  if (p === 'COUNTDOWN') renderCountdown();
  if (showPlayView) renderPlayerPlay();
  if (showWatchView) renderWatchView(spectating, myProg);
  if (p === 'ROUND_REVEAL') renderRevealView();
  if (p === 'MATCH_SUMMARY') renderSummaryView();

  renderSidebar();
  updateDynamicTimers();
}

function renderLobby() {
  const host = isOwner();
  els.ownerHint.hidden = !host;
  els.startMatchBtn.hidden = !host;
  els.guestLobbyWait.hidden = host;

  els.diffSelect.disabled = !host;
  els.roundsSelect.disabled = !host;
  els.timerSelect.disabled = !host;

  els.diffSelect.value = DIFFICULTIES[game.difficulty] ? game.difficulty : 'NORMAL';
  els.roundsSelect.value = ROUND_COUNT_OPTIONS.includes(game.totalRounds) ? String(game.totalRounds) : '5';
  els.timerSelect.value = ROUND_TIMER_OPTIONS.includes(game.roundSeconds) ? String(game.roundSeconds) : '60';

  const roster = getOnlineRosterIds();
  els.lobbyPlayerCount.textContent = String(roster.length);
  els.startMatchBtn.disabled = roster.length === 0;

  syncKeyedList(
    els.lobbyRoster,
    domCaches.lobbyRoster,
    roster.map((id) => ({ key: id, id })),
    (item) => {
      const chip = document.createElement('div');
      chip.className = 'roster-chip';
      chip.appendChild(makeProfileNode(item.id));
      return { root: chip };
    },
    () => {}
  );
}

function renderCountdown() {
  els.countdownSpectatorPill.hidden = !isSpectator();
  els.countdownRoundLabel.textContent = `Round ${game.round} of ${game.totalRounds}`;
  const diffLabel = DIFFICULTIES[game.difficulty]?.label || game.difficulty;
  els.countdownMeta.textContent = `${diffLabel} · ${game.wordLength} Letters · ${game.roundSeconds}s`;
  renderHintStrip(els.countdownHintsPreview, game.startingHints);
}

function renderPlayerPlay() {
  els.playHudRound.textContent = `${game.round}/${game.totalRounds}`;
  const myScore = state.me?.id != null ? (game.scores?.[state.me.id]?.total || 0) : 0;
  els.playHudScore.textContent = String(myScore);
  els.playClueBox.hidden = !game.wordClue;
  els.playClueText.textContent = game.wordClue || '';
  renderHintStrip(els.playerHintStrip, localConfirmedHints);
  renderPlayGrid();
}

function renderWatchView(spectating, myProg) {
  els.watchClueBox.hidden = !game.wordClue;
  els.watchClueText.textContent = game.wordClue || '';
  if (spectating) {
    els.watchBadge.textContent = 'SPECTATING';
    els.watchBadge.className = 'pill spec';
    els.watchSubNote.textContent = 'Locked until next game';
    els.spectatorHintBox.hidden = false;
    els.finishedSelfCard.hidden = true;
    renderHintStrip(els.spectatorHintStrip, game.startingHints);
  } else {
    const solved = myProg?.status === 'SOLVED';
    els.watchBadge.textContent = solved ? 'SOLVED' : 'FINISHED';
    els.watchBadge.className = solved ? 'pill green' : 'pill red';
    els.watchSubNote.textContent = 'Waiting for remaining players…';
    els.spectatorHintBox.hidden = true;
    els.finishedSelfCard.hidden = false;

    const attempts = myProg?.rows?.length ?? localSubmittedRows.length;
    const pts = myProg?.points || 0;
    els.finishedSelfTitle.textContent = solved ? `Solved in ${attempts}/5!` : 'Out of tries';
    els.finishedSelfPoints.textContent = `+${pts} pts`;
    renderColorGrid(
      els.finishedSelfMiniGrid,
      myProg?.rows || localSubmittedRows.map((r) => r.pattern),
      game.wordLength,
      'mini-cell',
      'mini-color-row'
    );
  }

  // Tab selection
  els.tabAllBtn.classList.toggle('active', watchSubTab === 'ALL');
  els.tabFocusBtn.classList.toggle('active', watchSubTab === 'FOCUS');
  els.tabBoardBtn.classList.toggle('active', watchSubTab === 'BOARD');

  els.watchAllPane.hidden = watchSubTab !== 'ALL';
  els.watchFocusPane.hidden = watchSubTab !== 'FOCUS';
  els.watchBoardPane.hidden = watchSubTab !== 'BOARD';

  if (watchSubTab === 'ALL') {
    const cards = game.activePlayerIds.map((pid) => ({
      key: pid,
      id: pid,
      prog: game.progressByPlayer?.[pid],
      score: game.scores?.[pid]?.total || 0,
      online: isPlayerOnline(pid),
    }));

    syncKeyedList(
      els.watchPlayersGrid,
      domCaches.watchCards,
      cards,
      (item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'watch-card';

        const head = document.createElement('div');
        head.className = 'watch-card-head';
        const prof = makeProfileNode(item.id);
        const pill = document.createElement('span');
        pill.className = 'pill muted';
        head.append(prof, pill);

        const mini = document.createElement('div');
        mini.className = 'mini-color-grid';

        const foot = document.createElement('div');
        foot.className = 'watch-card-foot';
        const statusTxt = document.createElement('span');
        const ptsTxt = document.createElement('strong');
        foot.append(statusTxt, ptsTxt);

        btn.append(head, mini, foot);
        btn.addEventListener('click', () => {
          focusedPlayerId = item.id;
          watchSubTab = 'FOCUS';
          renderAll();
        });
        return { root: btn, pill, mini, statusTxt, ptsTxt };
      },
      (entry, item) => {
        const statusLabel = formatStatusLabel(item.prog, item.online);
        entry.root.classList.toggle('solved', item.prog?.status === 'SOLVED');
        entry.root.classList.toggle('offline', !item.online);
        entry.pill.textContent = item.prog?.status === 'SOLVED' ? `#${item.prog.finishOrder}` : statusLabel;
        entry.pill.className = 'pill';
        if (item.prog?.status === 'SOLVED') entry.pill.classList.add('green');
        else if (item.prog?.status === 'FAILED') entry.pill.classList.add('red');
        else entry.pill.classList.add('muted');

        renderColorGrid(entry.mini, item.prog?.rows || [], game.wordLength, 'mini-cell', 'mini-color-row');
        entry.statusTxt.textContent = item.prog?.status === 'SOLVED' ? `+${item.prog.points}` : 'Tap to focus';
        entry.ptsTxt.textContent = `${item.score} pts`;
      }
    );
  } else if (watchSubTab === 'FOCUS') {
    if (!game.activePlayerIds.length) return;
    if (!game.activePlayerIds.some((id) => sameId(id, focusedPlayerId))) {
      focusedPlayerId = game.activePlayerIds[0];
    }
    const idx = game.activePlayerIds.findIndex((id) => sameId(id, focusedPlayerId));
    const pid = game.activePlayerIds[idx];
    const prog = game.progressByPlayer?.[pid];
    const online = isPlayerOnline(pid);
    const sc = game.scores?.[pid]?.total || 0;

    if (els.focusProfileSlot.dataset.pid !== String(pid)) {
      els.focusProfileSlot.dataset.pid = String(pid);
      els.focusProfileSlot.innerHTML = '';
      els.focusProfileSlot.appendChild(makeProfileNode(pid, { wide: true }));
    }

    els.focusStatusPill.textContent = formatStatusLabel(prog, online);
    els.focusStatusPill.className = 'pill';
    if (prog?.status === 'SOLVED') els.focusStatusPill.classList.add('green');
    else if (prog?.status === 'FAILED') els.focusStatusPill.classList.add('red');
    else els.focusStatusPill.classList.add('muted');

    els.focusPointsText.textContent = prog?.status === 'SOLVED'
      ? `+${prog.points} round · ${sc} total`
      : `${sc} total pts`;

    els.focusPrevBtn.disabled = game.activePlayerIds.length <= 1;
    els.focusNextBtn.disabled = game.activePlayerIds.length <= 1;

    renderColorGrid(els.focusColorGrid, prog?.rows || [], game.wordLength, 'focus-cell', 'focus-color-row');
  } else if (watchSubTab === 'BOARD') {
    renderLeaderboardList(els.watchBoardList, domCaches.watchBoard, sortedMatchBoard());
  }
}

function renderRevealView() {
  const rev = game.roundReveal;
  if (!rev) return;

  els.revealEyebrow.textContent = `Round ${game.round} of ${game.totalRounds}`;
  els.revealReason.textContent =
    rev.reason === 'TIMEOUT' ? "Time's up! Here's the word:" : 'Round complete! Secret word:';
  els.revealNextBtn.hidden = !isOwner();

  const word = String(rev.secretWord || '');
  els.revealWordTiles.innerHTML = '';
  for (const ch of word) {
    const tile = document.createElement('div');
    tile.className = 'reveal-letter';
    tile.textContent = ch;
    els.revealWordTiles.appendChild(tile);
  }
  els.revealClueText.hidden = !game.wordClue;
  els.revealClueText.textContent = game.wordClue ? `“${game.wordClue}”` : '';

  const rows = (rev.results || []).map((r, idx) => ({ key: r.id, ...r, rank: idx + 1 }));
  syncKeyedList(
    els.revealList,
    domCaches.revealRows,
    rows,
    (item) => {
      const row = document.createElement('div');
      row.className = 'board-row';
      const rank = document.createElement('span');
      rank.className = 'rank-num';
      const nameWrap = document.createElement('div');
      nameWrap.className = 'board-name';
      nameWrap.appendChild(makeProfileNode(item.id));
      const meta = document.createElement('span');
      meta.className = 'board-meta';
      const sc = document.createElement('span');
      sc.className = 'board-score';
      row.append(rank, nameWrap, meta, sc);
      return { root: row, rank, meta, sc };
    },
    (entry, item, idx) => {
      entry.root.classList.toggle('me', sameId(item.id, state.me?.id));
      entry.rank.textContent = String(idx + 1);
      entry.meta.textContent =
        item.status === 'SOLVED' ? `${item.attempts}/5 (+${item.points})` :
        item.status === 'TIMEOUT' ? 'Time (+0)' :
        item.status === 'LEFT' ? 'Left (+0)' : 'Missed (+0)';
      entry.sc.textContent = `${item.total}`;
    }
  );
}

function renderSummaryView() {
  els.summaryEyebrow.textContent = `Match Complete · ${game.totalRounds} Round${game.totalRounds === 1 ? '' : 's'}`;
  els.newGameBtn.hidden = !isOwner();
  els.backLobbyBtn.hidden = !isOwner();
  els.guestSummaryWait.hidden = isOwner();

  const board = sortedMatchBoard().map((row, idx) => ({ key: row.id, ...row, idx }));
  syncKeyedList(
    els.podiumList,
    domCaches.podiumRows,
    board,
    (item) => {
      const row = document.createElement('div');
      row.className = 'board-row';
      const rank = document.createElement('span');
      rank.className = 'rank-num';
      const nameWrap = document.createElement('div');
      nameWrap.className = 'board-name';
      nameWrap.appendChild(makeProfileNode(item.id));
      const meta = document.createElement('span');
      meta.className = 'board-meta';
      const sc = document.createElement('span');
      sc.className = 'board-score';
      row.append(rank, nameWrap, meta, sc);
      return { root: row, rank, meta, sc };
    },
    (entry, item, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : String(idx + 1);
      entry.root.classList.toggle('me', sameId(item.id, state.me?.id));
      entry.root.classList.toggle('offline', !item.online);
      entry.rank.textContent = medal;
      entry.meta.textContent = `${item.solved} solved`;
      entry.sc.textContent = String(item.total);
    }
  );
}

function renderLeaderboardList(container, cacheMap, boardRows) {
  const items = boardRows.map((row) => ({ key: row.id, ...row }));
  syncKeyedList(
    container,
    cacheMap,
    items,
    (item) => {
      const row = document.createElement('div');
      row.className = 'board-row';
      const rank = document.createElement('span');
      rank.className = 'rank-num';
      const nameWrap = document.createElement('div');
      nameWrap.className = 'board-name';
      nameWrap.appendChild(makeProfileNode(item.id));
      const meta = document.createElement('span');
      meta.className = 'board-meta';
      const sc = document.createElement('span');
      sc.className = 'board-score';
      row.append(rank, nameWrap, meta, sc);
      return { root: row, rank, meta, sc };
    },
    (entry, item, idx) => {
      entry.root.classList.toggle('me', sameId(item.id, state.me?.id));
      entry.root.classList.toggle('offline', !item.online);
      entry.rank.textContent = String(idx + 1);
      entry.meta.textContent = `${item.solved}✓`;
      entry.sc.textContent = String(item.total);
    }
  );
}

function renderSidebar() {
  const board = sortedMatchBoard();
  renderLeaderboardList(els.drawerBoardList, domCaches.drawerBoard, board);

  const activeIds = game.phase === 'LOBBY' ? [] : game.activePlayerIds;
  const gridItems = activeIds.map((pid) => ({
    key: pid,
    id: pid,
    prog: game.progressByPlayer?.[pid],
    online: isPlayerOnline(pid),
  }));

  syncKeyedList(
    els.drawerGridsList,
    domCaches.drawerGrids,
    gridItems,
    (item) => {
      const card = document.createElement('div');
      card.className = 'drawer-grid-card';
      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.flexDirection = 'column';
      left.style.gap = '2px';
      left.style.minWidth = '0';
      const prof = makeProfileNode(item.id);
      const st = document.createElement('span');
      st.className = 'board-meta';
      left.append(prof, st);

      const mini = document.createElement('div');
      mini.className = 'mini-color-grid';
      card.append(left, mini);
      return { root: card, st, mini };
    },
    (entry, item) => {
      entry.root.classList.toggle('offline', !item.online);
      entry.st.textContent = formatStatusLabel(item.prog, item.online);
      renderColorGrid(entry.mini, item.prog?.rows || [], game.wordLength, 'mini-cell', 'mini-color-row');
    }
  );

  // Drawer button count badge (shows solved count in round, else player count)
  if (game.phase === 'PLAYING') {
    const solvedCount = activeIds.filter((id) => game.progressByPlayer?.[id]?.status === 'SOLVED').length;
    els.drawerCount.textContent = `${solvedCount}/${activeIds.length}`;
  } else {
    els.drawerCount.textContent = String(getOnlineRosterIds().length);
  }

  // Spectators block
  const specs = spectatorIds();
  els.drawerSpectatorsBlock.hidden = specs.length === 0;
  els.drawerSpecCount.textContent = String(specs.length);
  syncKeyedList(
    els.drawerSpectatorsList,
    domCaches.drawerSpecs,
    specs.map((id) => ({ key: id, id })),
    (item) => {
      const row = document.createElement('div');
      row.className = 'spec-row';
      const pill = document.createElement('span');
      pill.className = 'pill spec';
      pill.textContent = 'Watching';
      row.append(makeProfileNode(item.id), pill);
      return { root: row };
    },
    () => {}
  );
}

function updateDynamicTimers() {
  const now = performance.now();
  const p = game.phase;

  if (p === 'PLAYING') {
    const remSec = Math.max(0, Math.ceil((clientRoundEndPerf - now) / 1000));
    els.playHudTime.textContent = `${remSec}s`;
    els.watchTimer.textContent = `${remSec}s`;

    els.playTimerChip.classList.toggle('warn', remSec <= 15 && remSec > 7);
    els.playTimerChip.classList.toggle('urgent', remSec <= 7);

    els.miniMetricLabel.textContent = `R${game.round}/${game.totalRounds}`;
    els.miniMetricValue.textContent = `${remSec}s`;
    const myProg = state.me?.id != null ? game.progressByPlayer?.[state.me.id] : null;
    els.miniStatus.textContent = isSpectator()
      ? 'Spectating live round'
      : myProg?.status === 'SOLVED'
        ? `Solved! +${myProg.points} pts`
        : myProg?.status === 'FAILED'
          ? 'Out of tries'
          : `Guessing ${game.wordLength}-letter word`;
  } else if (p === 'ROUND_REVEAL') {
    const remSec = Math.max(0, Math.ceil((clientRevealEndPerf - now) / 1000));
    const prefix = game.round >= game.totalRounds ? 'Podium' : 'Next';
    els.revealCountdown.textContent = `${prefix} in ${remSec}s`;

    els.miniMetricLabel.textContent = 'Word';
    els.miniMetricValue.textContent = game.roundReveal?.secretWord || '—';
    els.miniStatus.textContent = `${prefix} in ${remSec}s`;
  } else if (p === 'COUNTDOWN') {
    els.miniMetricLabel.textContent = `Round ${game.round}`;
    els.miniMetricValue.textContent = `${game.wordLength}L`;
    els.miniStatus.textContent = isSpectator() ? 'Spectating round start' : 'Get ready!';
  } else if (p === 'MATCH_SUMMARY') {
    const myScore = state.me?.id != null ? (game.scores?.[state.me.id]?.total || 0) : 0;
    els.miniMetricLabel.textContent = 'Final';
    els.miniMetricValue.textContent = String(myScore);
    els.miniStatus.textContent = 'Match complete';
  } else {
    els.miniMetricLabel.textContent = 'Players';
    els.miniMetricValue.textContent = String(getOnlineRosterIds().length);
    const diffLabel = DIFFICULTIES[game.difficulty]?.label || game.difficulty;
    els.miniStatus.textContent = `Lobby · ${diffLabel} · ${game.totalRounds}R`;
  }
}

function tickLoop() {
  updateDynamicTimers();
  requestAnimationFrame(tickLoop);
}

// --- Free4Talk Bridge Wiring ---
bridge.on('me', (evt) => {
  const nextMe = normalizeMe(evt?.data);
  if (!nextMe) return;
  state.me = nextMe;

  const { nowOwner, promoted } = reconcileRole();
  if (nowOwner) {
    if (promoted) handleOwnerPromotionRecovery();
    else if (state.ready) broadcastState();
  } else {
    maybeSendHello();
  }
  renderAll();
});

bridge.on('participants', (evt) => {
  state.participants = normalizeParticipants(evt?.data);
  const { nowOwner, promoted } = reconcileRole();

  if (nowOwner) {
    if (promoted) {
      handleOwnerPromotionRecovery();
    } else {
      if (game.phase === 'PLAYING') {
        for (const pid of game.activePlayerIds) {
          if (!isPlayerOnline(pid) && game.progressByPlayer[pid]?.status === 'PLAYING') {
            game.progressByPlayer[pid].status = 'LEFT';
          }
        }
        if (isRoundCompleteByPlayers()) {
          endRound('ALL_DONE');
          return;
        }
      }
      if (state.ready) broadcastState();
    }
  } else {
    maybeSendHello();
  }
  renderAll();
});

bridge.on('displayMode', (evt) => {
  state.displayMode = evt?.data === 'MINIMIZED' ? 'MINIMIZED' : 'NORMAL';
  const min = state.displayMode === 'MINIMIZED';
  document.body.classList.toggle('is-minimized', min);
  audio.setHostMuted(min);
  if (min) els.sidebar.classList.remove('open');
});

bridge.on('ready', () => {
  state.ready = true;
  const { nowOwner } = reconcileRole();
  if (nowOwner) {
    broadcastState();
  } else {
    maybeSendHello();
  }
  renderAll();
});

bridge.on('message', ({ from, data }) => {
  if (!data || typeof data !== 'object') return;
  const sender = getParticipantById(from);
  const fromOwner = extractRole(sender) === 'OWNER';

  if (data.type === 'HELLO' && isOwner()) {
    bridge.sendTcp(from, { type: 'SYNC', state: publicSnapshot() });
    if (game.phase === 'PLAYING') {
      const saved = ownerPrivateGuesses.get(String(from));
      if (saved && saved.length) {
        bridge.sendTcp(from, {
          type: 'SYNC_MY_GUESSES',
          matchId: game.matchId,
          round: game.round,
          entries: saved,
        });
      }
      const savedHalf = ownerPrivateHalfHints.get(String(from));
      if (savedHalf) {
        bridge.sendTcp(from, savedHalf);
      }
    }
    return;
  }

  if ((data.type === 'STATE' || data.type === 'SYNC') && fromOwner && data.state) {
    hasSyncedFromOwner = true;
    lastHelloOwnerId = from;
    applySnapshot(data.state);
    return;
  }

  if (data.type === 'GO' && fromOwner && data.state) {
    hasSyncedFromOwner = true;
    lastHelloOwnerId = from;
    applySnapshot(data.state);
    beginCountdown();
    return;
  }

  if (data.type === 'SUBMIT_GUESS' && isOwner()) {
    processGuessAsOwner(from, data.matchId, data.round, data.guess);
    return;
  }

  if (data.type === 'GUESS_RESULT' && fromOwner) {
    applyPrivateGuessResult(data);
    return;
  }

  if (data.type === 'SYNC_MY_GUESSES' && fromOwner) {
    if (data.matchId === game.matchId && data.round === game.round) {
      applyRecoveredGuesses(data.entries);
    }
    return;
  }

  if (data.type === 'HALF_HINT' && fromOwner) {
    applyPrivateHalfHint(data);
    return;
  }

  if (data.type === 'REACT' && typeof data.emoji === 'string') {
    const validPhase =
      game.phase === 'COUNTDOWN' || game.phase === 'PLAYING' || game.phase === 'ROUND_REVEAL';
    if (validPhase && ALLOWED_EMOJIS.includes(data.emoji)) {
      showReaction(data.emoji);
    }
  }
});

// --- UI Event Bindings ---
els.diffSelect.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  game.difficulty = DIFFICULTIES[els.diffSelect.value] ? els.diffSelect.value : 'NORMAL';
  broadcastState();
  renderAll();
});

els.roundsSelect.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  const val = Number(els.roundsSelect.value);
  game.totalRounds = ROUND_COUNT_OPTIONS.includes(val) ? val : 5;
  broadcastState();
  renderAll();
});

els.timerSelect.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  const val = Number(els.timerSelect.value);
  game.roundSeconds = ROUND_TIMER_OPTIONS.includes(val) ? val : 60;
  broadcastState();
  renderAll();
});

els.startMatchBtn.addEventListener('click', startMatch);
els.newGameBtn.addEventListener('click', startMatch);

// Floating info popovers (click/tap toggle + outside click / Escape close)
function closeAllInfoPopovers(except = null) {
  for (const wrap of document.querySelectorAll('.info-wrap.open')) {
    if (wrap === except) continue;
    wrap.classList.remove('open');
    wrap.querySelector('.info-btn')?.setAttribute('aria-expanded', 'false');
  }
}

for (const wrap of document.querySelectorAll('.info-wrap')) {
  const btn = wrap.querySelector('.info-btn');
  if (!btn) continue;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !wrap.classList.contains('open');
    closeAllInfoPopovers(willOpen ? wrap : null);
    wrap.classList.toggle('open', willOpen);
    btn.setAttribute('aria-expanded', String(willOpen));
  });
}

document.addEventListener('click', (e) => {
  if (!e.target.closest?.('.info-wrap')) closeAllInfoPopovers();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAllInfoPopovers();
});
els.backLobbyBtn.addEventListener('click', backToLobby);
els.endMatchBtn.addEventListener('click', () => {
  if (!isOwner()) return;
  finishMatchToSummary();
});
els.revealNextBtn.addEventListener('click', () => {
  if (isOwner()) advanceAfterReveal();
});

els.muteBtn.addEventListener('click', () => {
  els.muteBtn.blur();
  const muted = audio.toggleUserMute();
  els.muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
});

els.drawerToggleBtn.addEventListener('click', () => {
  els.drawerToggleBtn.blur();
  els.sidebar.classList.toggle('open');
});
els.drawerCloseBtn.addEventListener('click', () => {
  els.sidebar.classList.remove('open');
});

// Watch tabs & Focus navigation
els.tabAllBtn.addEventListener('click', () => {
  watchSubTab = 'ALL';
  renderAll();
});
els.tabFocusBtn.addEventListener('click', () => {
  watchSubTab = 'FOCUS';
  renderAll();
});
els.tabBoardBtn.addEventListener('click', () => {
  watchSubTab = 'BOARD';
  renderAll();
});
els.focusBackBtn.addEventListener('click', () => {
  watchSubTab = 'ALL';
  renderAll();
});
els.focusPrevBtn.addEventListener('click', () => {
  if (!game.activePlayerIds.length) return;
  const idx = game.activePlayerIds.findIndex((id) => sameId(id, focusedPlayerId));
  const nextIdx = idx <= 0 ? game.activePlayerIds.length - 1 : idx - 1;
  focusedPlayerId = game.activePlayerIds[nextIdx];
  renderAll();
});
els.focusNextBtn.addEventListener('click', () => {
  if (!game.activePlayerIds.length) return;
  const idx = game.activePlayerIds.findIndex((id) => sameId(id, focusedPlayerId));
  const nextIdx = (idx + 1) % game.activePlayerIds.length;
  focusedPlayerId = game.activePlayerIds[nextIdx];
  renderAll();
});

// Emoji Reaction Buttons (watch & reveal)
function bindReactionBar(barEl) {
  barEl.querySelectorAll('.react-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.blur();
      const now = performance.now();
      if (now - lastReactTs < 280) return;
      lastReactTs = now;
      const emoji = btn.dataset.emoji;
      if (!ALLOWED_EMOJIS.includes(emoji)) return;

      btn.classList.add('pop');
      setTimeout(() => btn.classList.remove('pop'), 140);

      audio.playReact();
      showReaction(emoji);
      bridge.sendTcp(otherParticipantIds(), { type: 'REACT', emoji });
    });
  });
}

bindReactionBar(els.watchReactBar);
bindReactionBar(els.revealReactBar);

// Physical Keyboard Input
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!canTypeNow()) return;

  const tag = e.target?.tagName;
  if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (e.key === 'Enter') {
    e.preventDefault();
    handleEnterSubmit();
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    handleBackspaceInput();
  } else if (/^[a-zA-Z]$/.test(e.key)) {
    e.preventDefault();
    handleLetterInput(e.key.toUpperCase());
  }
});

buildKeyboardOnce();
renderAll();
bridge.ready();
requestAnimationFrame(tickLoop);
