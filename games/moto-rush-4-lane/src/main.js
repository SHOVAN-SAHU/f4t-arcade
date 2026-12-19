import { createF4TBridge } from './f4t-bridge.js';
import { createAudioManager } from './audio.js';
import {
  DIFFICULTIES,
  LOCAL_BEST_KEY,
  state,
  game,
  normalizeRole,
  extractRole,
  sameId,
  isOwner,
  otherParticipantIds,
  getParticipantById,
  getOwnerParticipant,
  readStorage,
  writeStorage,
} from './state.js';
import { createMotoEngine } from './engine.js';

const bridge = createF4TBridge();
const audio = createAudioManager();
const engine = createMotoEngine(document.getElementById('gameCanvas'));

const ALLOWED_EMOJIS = ['🔥', '😱', '👏', '😂'];

const $ = (id) => document.getElementById(id);
const els = {
  seasonBadge: $('seasonBadge'),
  roleBadge: $('roleBadge'),
  boardToggleBtn: $('boardToggleBtn'),
  boardCloseBtn: $('boardCloseBtn'),
  muteBtn: $('muteBtn'),
  sidebar: $('sidebar'),
  hudScore: $('hudScore'),
  hudSpeed: $('hudSpeed'),
  hudTime: $('hudTime'),
  hudComboWrap: $('hudComboWrap'),
  hudCombo: $('hudCombo'),
  nitroBarWrap: $('nitroBarWrap'),
  nitroFill: $('nitroFill'),
  driverBanner: $('driverBanner'),
  driverRoleText: $('driverRoleText'),
  driverProfileSlot: $('driverProfileSlot'),
  reactionLayer: $('reactionLayer'),
  reactBar: $('reactBar'),
  overlay: $('overlay'),
  lobbyPanel: $('lobbyPanel'),
  lobbySubtitle: $('lobbySubtitle'),
  ownerHint: $('ownerHint'),
  diffSelect: $('diffSelect'),
  capSelect: $('capSelect'),
  startRoundBtn: $('startRoundBtn'),
  readyPanel: $('readyPanel'),
  readyProfileSlot: $('readyProfileSlot'),
  readyMeta: $('readyMeta'),
  goMyTurnBtn: $('goMyTurnBtn'),
  skipTurnBtn: $('skipTurnBtn'),
  countdownPanel: $('countdownPanel'),
  countdownNum: $('countdownNum'),
  resultPanel: $('resultPanel'),
  resultReason: $('resultReason'),
  resultProfileSlot: $('resultProfileSlot'),
  resultScore: $('resultScore'),
  resultBadges: $('resultBadges'),
  resultSpeed: $('resultSpeed'),
  resultMisses: $('resultMisses'),
  resultBest: $('resultBest'),
  nextTurnBtn: $('nextTurnBtn'),
  summaryPanel: $('summaryPanel'),
  summaryEyebrow: $('summaryEyebrow'),
  podiumList: $('podiumList'),
  playAgainBtn: $('playAgainBtn'),
  backLobbyBtn: $('backLobbyBtn'),
  leftBtn: $('leftBtn'),
  rightBtn: $('rightBtn'),
  nitroBtn: $('nitroBtn'),
  newSeasonBtn: $('newSeasonBtn'),
  pbValue: $('pbValue'),
  ladderList: $('ladderList'),
  riderCount: $('riderCount'),
  queueList: $('queueList'),
  miniScoreLabel: $('miniScoreLabel'),
  miniScore: $('miniScore'),
  miniStatus: $('miniStatus'),
};

// Local UI / control state
let personalBest = Number(readStorage(LOCAL_BEST_KEY, 0)) || 0;
let leftHeld = false;
let rightHeld = false;
let nitroHeld = false;
let lastFrameTs = performance.now();
let lastUdpSendTs = 0;
let lastReactTs = 0;
let countdownTimer = null;
let ownerAutoTimer = null;
let lastDriverPacketTs = 0;
let activeLocalTurn = false;
let wasOwner = false;
let hasSyncedFromOwner = false;
let lastHelloOwnerId = null;

function normalizeMe(raw) {
  if (!raw || raw.id == null || raw.id === '') return null;
  const role = extractRole(raw);
  const next = { ...raw, role };
  // Preserve previously known role if a sparse update omits it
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
    // Leave role as null when omitted so we never clobber a known OWNER with 'GUEST'
    out.push({ ...p, role: extractRole(p) });
  }
  return out;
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
  if (promoted) {
    // Prevent immediate 12s AFK timeout if promoted mid-turn
    lastDriverPacketTs = performance.now();
  }
  wasOwner = nowOwner;
  return { nowOwner, promoted };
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

function showReaction(emoji) {
  const el = document.createElement('div');
  el.className = 'reaction-bubble';
  el.textContent = emoji;

  // Alternate left/right edge outside the road so reactions never block traffic
  const onLeft = Math.random() < 0.5;
  const offset = 8 + Math.random() * 24;
  if (onLeft) el.style.left = `${offset}px`;
  else el.style.right = `${offset}px`;

  els.reactionLayer.appendChild(el);
  while (els.reactionLayer.children.length > 14) {
    els.reactionLayer.firstElementChild.remove();
  }

  const cleanup = () => el.remove();
  el.addEventListener('animationend', cleanup, { once: true });
  setTimeout(cleanup, 2100);
}

function makeProfileNode(id, { size = 'sm', wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '6px';
  wrap.style.minWidth = '0';

  const avatar = bridge.createProfileFrame('avatar', id, {
    width: size === 'lg' ? '34px' : '24px',
    height: size === 'lg' ? '34px' : '24px',
  });
  avatar.className = size === 'lg' ? 'profile-avatar lg' : 'profile-avatar';

  const name = bridge.createProfileFrame('name', id, {
    fontSize: size === 'lg' ? '14px' : '12px',
    fontWeight: '700',
    color: '#eef1f8',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  });
  name.className = wide ? 'profile-name wide' : 'profile-name';

  wrap.append(avatar, name);
  return wrap;
}

function publicSnapshot() {
  return {
    phase: game.phase,
    difficulty: game.difficulty,
    maxSeconds: game.maxSeconds,
    season: game.season,
    round: game.round,
    turnToken: game.turnToken,
    seed: game.seed,
    queue: [...game.queue],
    queueIndex: game.queueIndex,
    driverId: game.driverId,
    leaderboard: game.leaderboard,
    lastResult: game.lastResult,
  };
}

function broadcastTcp(data) {
  if (!isOwner()) return;
  const targets = otherParticipantIds();
  if (!targets.length) return;
  bridge.sendTcp(targets, data);
}

function broadcastState() {
  broadcastTcp({ type: 'STATE', state: publicSnapshot() });
}

function ensureLeaderboardEntry(id) {
  if (!game.leaderboard[id]) {
    game.leaderboard[id] = { best: 0, last: 0, runs: 0, nearMisses: 0, maxSpeedKmh: 0 };
  }
}

// Keep existing turn order intact; always append newly joined players at the end
function syncQueueWithParticipants() {
  const onlineKeys = new Set(state.participants.map((p) => String(p.id)));
  if (state.me?.id != null) onlineKeys.add(String(state.me.id));

  const currentDriver = game.driverId;

  game.queue = game.queue.filter((id) => onlineKeys.has(String(id)));
  for (const p of state.participants) {
    ensureLeaderboardEntry(p.id);
    if (!game.queue.some((id) => sameId(id, p.id))) {
      game.queue.push(p.id);
    }
  }
  // Guarantee the host/local user is queued even if participants omits self on startup
  if (state.me?.id != null && !game.queue.some((id) => sameId(id, state.me.id))) {
    ensureLeaderboardEntry(state.me.id);
    game.queue.push(state.me.id);
  }

  if (currentDriver != null) {
    const idx = game.queue.findIndex((id) => sameId(id, currentDriver));
    if (idx >= 0) game.queueIndex = idx;
  } else if (game.queueIndex >= game.queue.length) {
    game.queueIndex = Math.max(0, game.queue.length - 1);
  }
}

function clearOwnerTimers() {
  if (ownerAutoTimer) {
    clearTimeout(ownerAutoTimer);
    ownerAutoTimer = null;
  }
}

function clearCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function releaseControls() {
  leftHeld = false;
  rightHeld = false;
  nitroHeld = false;
  els.leftBtn.classList.remove('active');
  els.rightBtn.classList.remove('active');
  els.nitroBtn.classList.remove('active');
  engine.setControls(0, false);
}

// --- OWNER Flow Transitions (strictly One by One) ---
function startRound() {
  if (!isOwner()) return;
  syncQueueWithParticipants();
  if (!game.queue.length) return;

  clearOwnerTimers();
  game.round++;
  game.lastResult = null;
  cueTurn(0);
}

function cueTurn(index) {
  if (!isOwner()) return;
  clearOwnerTimers();
  syncQueueWithParticipants();

  if (index >= game.queue.length) {
    game.phase = 'SEASON_SUMMARY';
    game.driverId = null;
    broadcastState();
    applySnapshot(publicSnapshot());
    return;
  }

  game.queueIndex = index;
  game.driverId = game.queue[index];
  game.turnToken++;
  game.seed = Math.floor(Math.random() * 9999999) + 1;
  game.phase = 'READY_WAIT';
  lastDriverPacketTs = performance.now();

  broadcastState();
  applySnapshot(publicSnapshot());

  // Auto-skip if next rider is AFK for 20s
  ownerAutoTimer = setTimeout(() => {
    if (isOwner() && game.phase === 'READY_WAIT') {
      cueTurn(game.queueIndex + 1);
    }
  }, 20000);
}

function launchActiveTurn() {
  if (!isOwner() || game.phase !== 'READY_WAIT') return;
  clearOwnerTimers();
  game.phase = 'COUNTDOWN';
  lastDriverPacketTs = performance.now();
  const snap = publicSnapshot();
  broadcastTcp({ type: 'GO', state: snap });
  applySnapshot(snap);
  beginCountdown();
}

function finalizeTurn(driverId, payload, reason) {
  if (!isOwner()) return;
  clearOwnerTimers();
  ensureLeaderboardEntry(driverId);

  const rawScore = Number(payload?.score) || 0;
  const maxSafe = game.maxSeconds > 0 ? game.maxSeconds * 1600 + 4000 : 999999;
  const score = Math.max(0, Math.min(Math.floor(rawScore), maxSafe));
  const maxSpeedKmh = Math.max(0, Math.min(Number(payload?.maxSpeedKmh) || 0, 500));
  const nearMisses = Math.max(0, Math.min(Number(payload?.nearMisses) || 0, 500));

  const prevHigh = Object.values(game.leaderboard).reduce((m, e) => Math.max(m, e.best), 0);
  const entry = game.leaderboard[driverId];
  const isNewBest = score > entry.best;
  entry.last = score;
  entry.runs++;
  if (score > entry.best) entry.best = score;
  if (nearMisses > entry.nearMisses) entry.nearMisses = nearMisses;
  if (maxSpeedKmh > entry.maxSpeedKmh) entry.maxSpeedKmh = maxSpeedKmh;

  const isNewSeasonHigh = score > 0 && score > prevHigh;

  game.lastResult = {
    driverId,
    score,
    maxSpeedKmh,
    nearMisses,
    reason,
    best: entry.best,
    isNewBest,
    isNewSeasonHigh,
  };
  game.phase = 'TURN_RESULT';
  broadcastState();
  applySnapshot(publicSnapshot());

  ownerAutoTimer = setTimeout(() => {
    if (isOwner() && game.phase === 'TURN_RESULT') {
      cueTurn(game.queueIndex + 1);
    }
  }, 5500);
}

function resetSeason() {
  if (!isOwner()) return;
  clearOwnerTimers();
  game.season++;
  game.round = 0;
  game.leaderboard = {};
  game.lastResult = null;
  game.phase = 'LOBBY';
  game.driverId = null;
  syncQueueWithParticipants();
  broadcastState();
  applySnapshot(publicSnapshot());
}

// --- Client Execution & Rendering ---
function beginCountdown() {
  clearCountdown();
  activeLocalTurn = false;

  const amDriver = sameId(game.driverId, state.me?.id);
  if (amDriver) audio.playTurnStart();

  let step = 3;
  els.countdownNum.textContent = String(step);
  audio.playCountdown(step);
  renderPanels();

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
      return;
    }
    clearCountdown();
    game.phase = 'RUNNING';
    if (amDriver) {
      activeLocalTurn = true;
      engine.resetRun(game.seed, game.difficulty, game.maxSeconds, 'PLAY');
    } else {
      engine.resetRun(game.seed, game.difficulty, game.maxSeconds, 'SPECTATE');
    }
    lastDriverPacketTs = performance.now();
    renderAll();
  }, 650);
}

function applySnapshot(snap) {
  const prevPhase = game.phase;
  const prevToken = game.turnToken;
  Object.assign(game, snap);

  if (game.phase !== 'COUNTDOWN') {
    clearCountdown();
  }

  if (game.phase !== 'RUNNING' && game.phase !== 'COUNTDOWN') {
    activeLocalTurn = false;
    releaseControls();
    audio.stopEngine();
    if (game.phase === 'LOBBY' || game.phase === 'READY_WAIT' || game.phase === 'SEASON_SUMMARY') {
      engine.setIdle();
    }
  }

  // Late joiner catching up mid-run immediately spectates the current rider
  if (
    game.phase === 'RUNNING' &&
    (prevPhase !== 'RUNNING' || prevToken !== game.turnToken) &&
    !sameId(game.driverId, state.me?.id)
  ) {
    engine.resetRun(game.seed, game.difficulty, game.maxSeconds, 'SPECTATE');
  }

  renderAll();
}

function renderAll() {
  const role = isOwner() ? 'OWNER' : (state.me?.role || '—');
  els.roleBadge.textContent = role;
  els.roleBadge.classList.toggle('owner', role === 'OWNER');
  els.seasonBadge.textContent = `S${game.season}`;
  els.pbValue.textContent = String(personalBest);

  els.ownerHint.hidden = !isOwner();
  els.newSeasonBtn.hidden = !isOwner();
  els.diffSelect.disabled = !isOwner();
  els.capSelect.disabled = !isOwner();
  els.startRoundBtn.hidden = !isOwner();

  els.diffSelect.value = game.difficulty;
  els.capSelect.value = String(game.maxSeconds);

  const diffCfg = DIFFICULTIES[game.difficulty] || DIFFICULTIES.NORMAL;
  const showNitro = diffCfg.nitroMode === 'MANUAL' && game.phase === 'RUNNING' && activeLocalTurn;
  els.nitroBtn.hidden = !showNitro;
  els.nitroBarWrap.hidden = diffCfg.nitroMode !== 'MANUAL' || game.phase !== 'RUNNING';

  renderPanels();
  renderSidebar();
}

function renderPanels() {
  const p = game.phase;
  els.overlay.hidden = p === 'RUNNING';

  els.lobbyPanel.hidden = p !== 'LOBBY';
  els.readyPanel.hidden = p !== 'READY_WAIT';
  els.countdownPanel.hidden = p !== 'COUNTDOWN';
  els.resultPanel.hidden = p !== 'TURN_RESULT';
  els.summaryPanel.hidden = p !== 'SEASON_SUMMARY';

  const showDriver = game.driverId != null && (p === 'RUNNING' || p === 'COUNTDOWN');
  els.driverBanner.hidden = !showDriver;
  if (showDriver) {
    els.driverRoleText.textContent = sameId(game.driverId, state.me?.id) ? 'YOU' : 'WATCHING';
    els.driverProfileSlot.innerHTML = '';
    els.driverProfileSlot.appendChild(makeProfileNode(game.driverId));
  }

  // Only spectators watching someone else's turn see the emoji react buttons
  const canReact =
    (p === 'COUNTDOWN' || p === 'RUNNING' || p === 'TURN_RESULT') &&
    game.driverId != null &&
    !sameId(game.driverId, state.me?.id);
  els.reactBar.hidden = !canReact;

  if (p === 'READY_WAIT' && game.driverId != null) {
    els.readyProfileSlot.innerHTML = '';
    els.readyProfileSlot.appendChild(makeProfileNode(game.driverId, { size: 'lg', wide: true }));
    const isMyTurn = sameId(game.driverId, state.me?.id);
    els.readyMeta.textContent = isMyTurn
      ? `${DIFFICULTIES[game.difficulty].label} · ${game.maxSeconds > 0 ? game.maxSeconds + 's cap' : 'Endless'}`
      : 'Waiting for rider to start…';
    els.goMyTurnBtn.hidden = !isMyTurn;
    els.skipTurnBtn.hidden = !(isMyTurn || isOwner());
  }

  if (p === 'TURN_RESULT' && game.lastResult) {
    const r = game.lastResult;
    els.resultReason.textContent =
      r.reason === 'TIME_UP' ? 'Time Up!' :
      r.reason === 'LEFT' ? 'Rider Left' :
      r.reason === 'TIMEOUT' ? 'Timed Out' : 'Crashed!';
    els.resultProfileSlot.innerHTML = '';
    els.resultProfileSlot.appendChild(makeProfileNode(r.driverId, { size: 'lg', wide: true }));
    els.resultScore.textContent = String(r.score);
    els.resultSpeed.textContent = `${r.maxSpeedKmh} km/h`;
    els.resultMisses.textContent = String(r.nearMisses);
    els.resultBest.textContent = String(r.best);

    els.resultBadges.innerHTML = '';
    if (r.isNewSeasonHigh) {
      const b = document.createElement('span');
      b.className = 'pill';
      b.textContent = 'SEASON HIGH';
      els.resultBadges.appendChild(b);
    } else if (r.isNewBest) {
      const b = document.createElement('span');
      b.className = 'pill owner';
      b.textContent = 'NEW BEST';
      els.resultBadges.appendChild(b);
    }

    els.nextTurnBtn.hidden = !(isOwner() || sameId(r.driverId, state.me?.id));
  }

  if (p === 'SEASON_SUMMARY') {
    els.summaryEyebrow.textContent = `Season ${game.season} · Round ${game.round}`;
    renderPodium();
    els.playAgainBtn.hidden = !isOwner();
    els.backLobbyBtn.hidden = !isOwner();
  }

  els.lobbySubtitle.textContent = isOwner()
    ? 'Take turns riding one by one while others watch live.'
    : 'Waiting for host to start the next round…';

  if (p === 'RUNNING') {
    els.miniStatus.textContent =
      sameId(game.driverId, state.me?.id) ? 'Riding now!' : 'Watching live turn';
  } else {
    els.miniStatus.textContent =
      p === 'LOBBY' ? `Lobby · S${game.season}` :
      p === 'READY_WAIT' ? 'Next rider up' :
      p === 'TURN_RESULT' ? 'Turn complete' : 'Season standings';
  }
}

function sortedLadder() {
  return Object.entries(game.leaderboard)
    .map(([id, data]) => ({
      id,
      ...data,
      online: Boolean(getParticipantById(id)) || sameId(id, state.me?.id),
    }))
    .sort((a, b) => b.best - a.best || b.maxSpeedKmh - a.maxSpeedKmh);
}

function renderPodium() {
  els.podiumList.innerHTML = '';
  const rows = sortedLadder();
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'panel-sub';
    empty.textContent = 'No scores recorded yet.';
    els.podiumList.appendChild(empty);
    return;
  }
  rows.forEach((row, idx) => {
    const el = document.createElement('div');
    el.className = 'board-row';
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`;
    el.innerHTML = `<span class="rank-num">${medal}</span>`;
    const nameWrap = document.createElement('div');
    nameWrap.className = 'board-name';
    nameWrap.appendChild(makeProfileNode(row.id));
    const sc = document.createElement('span');
    sc.className = 'board-score';
    sc.textContent = String(row.best);
    el.append(nameWrap, sc);
    els.podiumList.appendChild(el);
  });
}

function renderSidebar() {
  els.ladderList.innerHTML = '';
  const ladder = sortedLadder();
  if (!ladder.length) {
    const empty = document.createElement('p');
    empty.className = 'panel-sub';
    empty.textContent = 'Start a round to climb the ladder.';
    els.ladderList.appendChild(empty);
  } else {
    ladder.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = 'board-row';
      if (sameId(entry.id, game.driverId) && game.phase === 'RUNNING') row.classList.add('active-driver');
      if (!entry.online) row.classList.add('offline');
      row.innerHTML = `<span class="rank-num">${idx + 1}</span>`;
      const nameWrap = document.createElement('div');
      nameWrap.className = 'board-name';
      nameWrap.appendChild(makeProfileNode(entry.id));
      const sc = document.createElement('span');
      sc.className = 'board-score';
      sc.textContent = String(entry.best);
      row.append(nameWrap, sc);
      els.ladderList.appendChild(row);
    });
  }

  els.riderCount.textContent = String(game.queue.length);
  els.queueList.innerHTML = '';
  game.queue.forEach((id, idx) => {
    const row = document.createElement('div');
    row.className = 'board-row';
    if (idx === game.queueIndex && game.phase !== 'LOBBY') {
      row.classList.add('active-driver');
    }
    row.innerHTML = `<span class="rank-num">${idx + 1}</span>`;
    const nameWrap = document.createElement('div');
    nameWrap.className = 'board-name';
    nameWrap.appendChild(makeProfileNode(id));
    const tag = document.createElement('span');
    tag.className = 'pill muted';
    tag.textContent = sameId(id, state.me?.id) ? 'You' : (sameId(id, game.driverId) ? 'Ride' : 'Wait');
    row.append(nameWrap, tag);
    els.queueList.appendChild(row);
  });
}

// --- Frame Loop ---
function frame(ts) {
  const dt = Math.max(0.001, (ts - lastFrameTs) / 1000);
  lastFrameTs = ts;

  const steer = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
  engine.setControls(steer, nitroHeld);

  const event = engine.step(dt);
  engine.render();

  const snap = engine.getSnapshot();
  els.hudScore.textContent = String(snap.score);
  els.hudSpeed.innerHTML = `${snap.kmh} <small>km/h</small>`;
  els.hudTime.textContent =
    game.phase === 'RUNNING'
      ? (snap.remaining != null ? `${Math.ceil(snap.remaining)}s` : `${Math.floor(snap.t)}s`)
      : (game.maxSeconds > 0 ? `${game.maxSeconds}s` : '∞');

  const showCombo = game.phase === 'RUNNING' && snap.combo >= 2;
  els.hudComboWrap.hidden = !showCombo;
  if (showCombo) els.hudCombo.textContent = `x${snap.combo}`;

  els.nitroFill.style.width = `${Math.round(snap.nitro * 100)}%`;

  if (game.phase === 'RUNNING') {
    els.miniScoreLabel.textContent = 'Score';
    els.miniScore.textContent = String(snap.score);
  } else {
    const top = sortedLadder()[0];
    els.miniScoreLabel.textContent = top ? 'Season #1' : 'Best';
    els.miniScore.textContent = String(top ? top.best : personalBest);
  }

  if (game.phase === 'RUNNING' && activeLocalTurn) {
    audio.updateEngine(snap.speedNorm, snap.boosting);
  }

  if (event) {
    if (event.type === 'NEAR_MISS') {
      audio.playNearMiss(event.combo);
    } else if (event.type === 'CRASH' || event.type === 'TIME_UP') {
      activeLocalTurn = false;
      releaseControls();
      audio.stopEngine();
      if (event.type === 'CRASH') audio.playCrash();

      const fs = event.snapshot;
      if (fs.score > personalBest) {
        personalBest = fs.score;
        writeStorage(LOCAL_BEST_KEY, personalBest);
        els.pbValue.textContent = String(personalBest);
        audio.playNewBest();
      }

      const endPayload = {
        type: 'RUN_END',
        turnToken: game.turnToken,
        score: fs.score,
        maxSpeedKmh: fs.maxSpeedKmh,
        nearMisses: fs.nearMisses,
        reason: event.type,
      };

      if (isOwner()) {
        finalizeTurn(state.me.id, endPayload, event.type);
      } else {
        const owner = getOwnerParticipant();
        if (owner) bridge.sendTcp(owner.id, endPayload);
      }
    }
  }

  // Live telemetry over UDP (~15 Hz) while riding
  if (game.phase === 'RUNNING' && activeLocalTurn && ts - lastUdpSendTs >= 65) {
    lastUdpSendTs = ts;
    bridge.sendUdp(otherParticipantIds(), {
      type: 'DRIVE',
      turnToken: game.turnToken,
      t: snap.t,
      dist: snap.dist,
      x: snap.x,
      speed: snap.speed,
      kmh: snap.kmh,
      nitro: snap.nitro,
      score: snap.score,
      combo: snap.combo,
      boosting: snap.boosting,
    });
  }

  // AFK / disconnect safety net for active guest rider
  if (
    isOwner() &&
    game.phase === 'RUNNING' &&
    !sameId(game.driverId, state.me?.id) &&
    ts - lastDriverPacketTs > 12000
  ) {
    finalizeTurn(game.driverId, { score: snap.score, maxSpeedKmh: snap.kmh }, 'TIMEOUT');
  }

  requestAnimationFrame(frame);
}

// --- Free4Talk Bridge Wiring ---
bridge.on('me', (evt) => {
  const nextMe = normalizeMe(evt?.data);
  if (!nextMe) return;
  state.me = nextMe;

  const { nowOwner, promoted } = reconcileRole();
  if (nowOwner) {
    syncQueueWithParticipants();
    if (state.ready || promoted) broadcastState();
  } else {
    maybeSendHello();
  }
  renderAll();
});

bridge.on('participants', (evt) => {
  state.participants = normalizeParticipants(evt?.data);
  const { nowOwner, promoted } = reconcileRole();

  if (nowOwner) {
    const prevDriver = game.driverId;
    const prevIdx = prevDriver != null ? game.queue.findIndex((id) => sameId(id, prevDriver)) : -1;
    syncQueueWithParticipants();

    const driverOnline =
      prevDriver != null &&
      (Boolean(getParticipantById(prevDriver)) || sameId(prevDriver, state.me?.id));

    if (
      prevDriver != null &&
      !driverOnline &&
      (game.phase === 'READY_WAIT' || game.phase === 'COUNTDOWN' || game.phase === 'RUNNING')
    ) {
      // Shift index back by 1 so cueTurn(queueIndex + 1) lands on the exact next player
      game.queueIndex = Math.max(-1, prevIdx - 1);
      finalizeTurn(prevDriver, { score: engine.getSnapshot().score }, 'LEFT');
      return;
    }

    if (state.ready || promoted) broadcastState();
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
  if (min) releaseControls();
});

bridge.on('ready', () => {
  state.ready = true;
  const { nowOwner } = reconcileRole();
  if (nowOwner) {
    syncQueueWithParticipants();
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
    syncQueueWithParticipants();
    bridge.sendTcp(from, { type: 'SYNC', state: publicSnapshot() });
    broadcastState();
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

  if (data.type === 'DRIVE' && data.turnToken === game.turnToken && sameId(from, game.driverId)) {
    lastDriverPacketTs = performance.now();
    engine.applySpectatePacket(data);
    return;
  }

  if (data.type === 'RUN_END' && isOwner() && data.turnToken === game.turnToken) {
    if (sameId(from, game.driverId) && game.phase === 'RUNNING') {
      finalizeTurn(game.driverId, data, data.reason === 'TIME_UP' ? 'TIME_UP' : 'CRASH');
    }
    return;
  }

  if (
    data.type === 'START_MY_TURN' &&
    isOwner() &&
    sameId(from, game.driverId) &&
    game.phase === 'READY_WAIT'
  ) {
    launchActiveTurn();
    return;
  }

  if (data.type === 'SKIP_TURN' && isOwner() && sameId(from, game.driverId)) {
    if (game.phase === 'READY_WAIT' || game.phase === 'TURN_RESULT') {
      cueTurn(game.queueIndex + 1);
    }
    return;
  }

  // Reliable TCP spectator reaction broadcast — visible to rider and all spectators
  if (data.type === 'REACT' && typeof data.emoji === 'string') {
    const validPhase =
      game.phase === 'COUNTDOWN' || game.phase === 'RUNNING' || game.phase === 'TURN_RESULT';
    if (validPhase && ALLOWED_EMOJIS.includes(data.emoji)) {
      showReaction(data.emoji);
    }
  }
});

// --- UI Events ---
els.diffSelect.addEventListener('change', () => {
  if (!isOwner()) return;
  game.difficulty = DIFFICULTIES[els.diffSelect.value] ? els.diffSelect.value : 'NORMAL';
  broadcastState();
  renderAll();
});

els.capSelect.addEventListener('change', () => {
  if (!isOwner()) return;
  game.maxSeconds = Number(els.capSelect.value) || 0;
  broadcastState();
  renderAll();
});

els.startRoundBtn.addEventListener('click', startRound);
els.playAgainBtn.addEventListener('click', startRound);
els.backLobbyBtn.addEventListener('click', () => {
  if (!isOwner()) return;
  clearOwnerTimers();
  game.phase = 'LOBBY';
  game.driverId = null;
  broadcastState();
  applySnapshot(publicSnapshot());
});
els.newSeasonBtn.addEventListener('click', resetSeason);

els.goMyTurnBtn.addEventListener('click', () => {
  if (isOwner()) launchActiveTurn();
  else {
    const owner = getOwnerParticipant();
    if (owner) bridge.sendTcp(owner.id, { type: 'START_MY_TURN' });
  }
});

els.skipTurnBtn.addEventListener('click', () => {
  if (isOwner()) cueTurn(game.queueIndex + 1);
  else {
    const owner = getOwnerParticipant();
    if (owner) bridge.sendTcp(owner.id, { type: 'SKIP_TURN' });
  }
});

els.nextTurnBtn.addEventListener('click', () => {
  if (isOwner()) cueTurn(game.queueIndex + 1);
  else {
    const owner = getOwnerParticipant();
    if (owner) bridge.sendTcp(owner.id, { type: 'SKIP_TURN' });
  }
});

els.muteBtn.addEventListener('click', () => {
  const muted = audio.toggleUserMute();
  els.muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
});

els.boardToggleBtn.addEventListener('click', () => els.sidebar.classList.toggle('open'));
els.boardCloseBtn.addEventListener('click', () => els.sidebar.classList.remove('open'));

// Spectator Reactions over reliable TCP
els.reactBar.querySelectorAll('.react-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const now = performance.now();
    if (now - lastReactTs < 280) return;
    lastReactTs = now;
    const emoji = btn.dataset.emoji;
    if (!ALLOWED_EMOJIS.includes(emoji)) return;

    btn.classList.add('pop');
    setTimeout(() => btn.classList.remove('pop'), 140);

    showReaction(emoji);
    bridge.sendTcp(otherParticipantIds(), { type: 'REACT', emoji });
  });
});

// Pointer-capture hold controls
function bindHoldButton(btn, onChange) {
  const release = (e) => {
    if (e?.pointerId != null && btn.hasPointerCapture?.(e.pointerId)) {
      btn.releasePointerCapture(e.pointerId);
    }
    btn.classList.remove('active');
    onChange(false);
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btn.setPointerCapture?.(e.pointerId);
    btn.classList.add('active');
    onChange(true);
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('pointerleave', release);
}

bindHoldButton(els.leftBtn, (v) => { leftHeld = v; });
bindHoldButton(els.rightBtn, (v) => { rightHeld = v; });
bindHoldButton(els.nitroBtn, (v) => { nitroHeld = v; });

// Keyboard support
window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    leftHeld = true;
    els.leftBtn.classList.add('active');
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    rightHeld = true;
    els.rightBtn.classList.add('active');
  } else if (e.code === 'Space' && !els.nitroBtn.hidden) {
    e.preventDefault();
    nitroHeld = true;
    els.nitroBtn.classList.add('active');
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    leftHeld = false;
    els.leftBtn.classList.remove('active');
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    rightHeld = false;
    els.rightBtn.classList.remove('active');
  } else if (e.code === 'Space') {
    nitroHeld = false;
    els.nitroBtn.classList.remove('active');
  }
});

window.addEventListener('blur', releaseControls);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseControls();
});

bridge.ready();
requestAnimationFrame(frame);
