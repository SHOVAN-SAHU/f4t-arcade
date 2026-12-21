import { createF4TBridge } from './f4t-bridge.js';
import { createAudioManager } from './audio.js';
import {
  MAX_ACTIVE_PLAYERS,
  ALLOWED_EMOJIS,
  MAP_OPTIONS,
  VISION_RADIUS,
  CHECK_RANGE,
  SEEKER_STUN_MS,
  CHECK_COOLDOWN_MS,
  TAUNT_COOLDOWN_MS,
  TAUNT_POINTS,
  CATCH_POINTS,
  SURVIVAL_POINTS,
  SEEKER_WIN_BONUS,
  AUTO_SQUEAK_INTERVAL_MS,
  AUTO_SQUEAK_SAFE_RADIUS,
  HIDER_SPEED,
  SEEKER_SPEED,
  PLAYER_RADIUS,
  state,
  game,
  getPenaltySeconds,
  clampSlotCounts,
  normalizeRole,
  extractRole,
  sameId,
  getParticipantById,
  getOwnerParticipant,
  isOwner,
  otherParticipantIds,
} from './state.js';
import {
  getMapDef,
  getRoomAt,
  moveWithCollision,
  hasLineOfSight,
  getNextNavPoint,
} from './maps.js';
import {
  getPropSpec,
  getRoomProps,
  nextRoomPropId,
} from './props.js';
import { createPropHuntEngine, VIEW_SIZE } from './engine.js';

const bridge = createF4TBridge();
const audio = createAudioManager();
const canvasEl = document.getElementById('gameCanvas');
const engine = createPropHuntEngine(canvasEl);

const $ = (id) => document.getElementById(id);
const els = {
  seasonBadge: $('seasonBadge'),
  roleBadge: $('roleBadge'),
  rosterToggleBtn: $('rosterToggleBtn'),
  rosterCountPill: $('rosterCountPill'),
  reactToggleBtn: $('reactToggleBtn'),
  muteBtn: $('muteBtn'),

  hudStrip: $('hudStrip'),
  hudTeamPill: $('hudTeamPill'),
  hudPhaseLabel: $('hudPhaseLabel'),
  hudTimer: $('hudTimer'),
  hudAlive: $('hudAlive'),
  hudScore: $('hudScore'),
  noticeBanner: $('noticeBanner'),
  phaseBanner: $('phaseBanner'),
  nameplatesLayer: $('nameplatesLayer'),
  mapCloseBtn: $('mapCloseBtn'),

  ghostCamBar: $('ghostCamBar'),
  camPrevBtn: $('camPrevBtn'),
  camLabel: $('camLabel'),
  camNextBtn: $('camNextBtn'),
  reactionLayer: $('reactionLayer'),
  reactBar: $('reactBar'),

  joystickZone: $('joystickZone'),
  joystickBase: $('joystickBase'),
  joystickKnob: $('joystickKnob'),
  actionPad: $('actionPad'),
  disguiseBtn: $('disguiseBtn'),
  disguiseLabel: $('disguiseLabel'),
  lockBtn: $('lockBtn'),
  lockSvgUnlocked: $('lockSvgUnlocked'),
  lockSvgLocked: $('lockSvgLocked'),
  lockLabel: $('lockLabel'),
  tauntBtn: $('tauntBtn'),
  tauntLabel: $('tauntLabel'),
  checkBtn: $('checkBtn'),
  checkLabel: $('checkLabel'),

  overlay: $('overlay'),
  lobbyPanel: $('lobbyPanel'),
  howToPlayBtn: $('howToPlayBtn'),
  guideModal: $('guideModal'),
  closeGuideBtn: $('closeGuideBtn'),
  lobbyInfoBox: $('lobbyInfoBox'),
  lobbyInfoTitle: $('lobbyInfoTitle'),
  lobbyInfoText: $('lobbyInfoText'),
  lobbyInfoCloseBtn: $('lobbyInfoCloseBtn'),
  lobbySubtitle: $('lobbySubtitle'),
  ownerHint: $('ownerHint'),
  soloBanner: $('soloBanner'),
  mapSelect: $('mapSelect'),
  seedBadge: $('seedBadge'),
  hideBadge: $('hideBadge'),
  rerollSeedBtn: $('rerollSeedBtn'),
  timerSelect: $('timerSelect'),
  seekerSlotsSelect: $('seekerSlotsSelect'),
  hiderSlotsSelect: $('hiderSlotsSelect'),
  infectionToggle: $('infectionToggle'),
  slotsCapChip: $('slotsCapChip'),
  seekerSlotCount: $('seekerSlotCount'),
  hiderSlotCount: $('hiderSlotCount'),
  seekerSlotsList: $('seekerSlotsList'),
  hiderSlotsList: $('hiderSlotsList'),
  unclaimedWrap: $('unclaimedWrap'),
  waitingCount: $('waitingCount'),
  unclaimedList: $('unclaimedList'),
  autoFillBtn: $('autoFillBtn'),
  startRoundBtn: $('startRoundBtn'),
  guestLobbyWait: $('guestLobbyWait'),

  roundEndPanel: $('roundEndPanel'),
  roundWinnerEyebrow: $('roundWinnerEyebrow'),
  roundWinnerTitle: $('roundWinnerTitle'),
  roundEndReason: $('roundEndReason'),
  roundResultsList: $('roundResultsList'),
  playAgainBtn: $('playAgainBtn'),
  rotateSeekersBtn: $('rotateSeekersBtn'),
  backLobbyBtn: $('backLobbyBtn'),
  viewSeasonBtn: $('viewSeasonBtn'),
  guestRoundWait: $('guestRoundWait'),

  seasonPanel: $('seasonPanel'),
  seasonEyebrow: $('seasonEyebrow'),
  podiumList: $('podiumList'),
  seasonPlayBtn: $('seasonPlayBtn'),
  seasonRotateBtn: $('seasonRotateBtn'),
  newSeasonBtn: $('newSeasonBtn'),
  seasonLobbyBtn: $('seasonLobbyBtn'),
  guestSeasonWait: $('guestSeasonWait'),

  drawer: $('drawer'),
  drawerNewSeasonBtn: $('drawerNewSeasonBtn'),
  drawerCloseBtn: $('drawerCloseBtn'),
  drawerAliveCount: $('drawerAliveCount'),
  drawerRosterList: $('drawerRosterList'),
  drawerSeasonList: $('drawerSeasonList'),

  miniTeamLabel: $('miniTeamLabel'),
  miniTimer: $('miniTimer'),
  miniStatus: $('miniStatus'),
};

// Local input & networking state
const keysHeld = new Set();
let joyVecX = 0;
let joyVecY = 0;
let joyPointerId = null;

let lastFrameTs = performance.now();
let lastUdpSendTs = 0;
let wasMovingLastFrame = false;
let lastLocalCheckTs = 0;
let lastLocalTauntTs = 0;
let lastReactTs = 0;
let reactionsEnabled = true;
let lastCountdownStepBeep = -1;

// Phase timing anchors (relative durations synced by OWNER; anchored locally per browser)
let clientPhaseEndPerf = 0;
let ownerSeekStartPerf = 0;
let noticeTimer = null;

let wasOwner = false;
let hasSyncedFromOwner = false;
let lastHelloOwnerId = null;

// Authoritative OWNER-only runtime state for bots & squeaks & cooldowns
const botMemory = new Map();
const ownerPlayerMeta = new Map(); // id -> { nextCheckAt, nextTauntAt, nextSqueakAt }
let lastBotUdpTs = 0;
let lastRotationAnchorId = null;

// Cached profile DOM elements keyed by namespace:id to prevent iframe flicker
const profileCache = new Map();

function getProfileWidget(cacheKey, id, compact = false) {
  let cached = profileCache.get(cacheKey);
  if (cached && sameId(cached.id, id) && cached.compact === compact) {
    return cached.el;
  }
  const wrap = document.createElement('div');
  wrap.style.display = 'inline-flex';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '4px';
  wrap.style.minWidth = '0';

  const avatar = bridge.createProfileFrame('avatar', id, {
    width: '20px',
    height: '20px',
  });
  avatar.className = 'profile-avatar';

  const name = bridge.createProfileFrame('name', id, {
    fontSize: '11px',
    fontWeight: '700',
    color: '#eef2fa',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  });
  name.className = compact ? 'profile-name compact' : 'profile-name';

  wrap.append(avatar, name);
  profileCache.set(cacheKey, { id, compact, el: wrap });
  return wrap;
}

function makeActorBadgeEl(cachePrefix, actorId, actorObj, compact = false) {
  if (actorObj?.isBot) {
    const wrap = document.createElement('span');
    wrap.style.display = 'inline-flex';
    wrap.style.alignItems = 'center';
    wrap.style.fontWeight = '700';
    wrap.style.fontSize = '11px';
    wrap.style.color = '#cbd5e1';
    const tag = document.createElement('span');
    tag.className = 'bot-badge';
    tag.textContent = 'BOT';
    const name = document.createTextNode(actorObj.botName || actorId);
    wrap.append(tag, name);
    return wrap;
  }
  return getProfileWidget(`${cachePrefix}:${actorId}`, actorId, compact);
}

// --- Hardened F4T Role & Roster Reconciliation ---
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
    out.push({ ...p, role: extractRole(p) });
  }
  return out;
}

function getOnlineRosterIds() {
  const seen = new Set();
  const ids = [];
  for (const p of state.participants) {
    if (p.id == null || p.id === '') continue;
    const key = String(p.id);
    if (!seen.has(key)) {
      seen.add(key);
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

function isOnlineId(id) {
  if (id == null || id === '') return false;
  return Boolean(getParticipantById(id)) || sameId(id, state.me?.id);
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

function showNotice(text, ms = 3600) {
  if (!text) return;
  els.noticeBanner.textContent = text;
  els.noticeBanner.hidden = false;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    els.noticeBanner.hidden = true;
  }, ms);
}

function showReaction(emoji) {
  if (!reactionsEnabled) return;
  const el = document.createElement('div');
  el.className = 'reaction-bubble';
  el.textContent = emoji;

  const onLeft = Math.random() < 0.5;
  const offset = 10 + Math.random() * 24;
  if (onLeft) el.style.left = `${offset}px`;
  else el.style.right = `${offset}px`;

  els.reactionLayer.appendChild(el);
  while (els.reactionLayer.children.length > 14) {
    els.reactionLayer.firstElementChild.remove();
  }
  const cleanup = () => el.remove();
  el.addEventListener('animationend', cleanup, { once: true });
  setTimeout(cleanup, 1950);
}

function formatTimeSec(totalSec) {
  const s = Math.max(0, Math.ceil(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function ensureSeasonEntry(id, isBot = false) {
  if (isBot) return null;
  if (!game.seasonStats[id]) {
    game.seasonStats[id] = {
      points: 0,
      wins: 0,
      catches: 0,
      survivals: 0,
      taunts: 0,
      fastestCatchSec: null,
      rounds: 0,
    };
  }
  return game.seasonStats[id];
}

// --- OWNER Snapshot & Broadcasting ---
function currentRemainingMs() {
  if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
    return Math.max(0, Math.round(clientPhaseEndPerf - performance.now()));
  }
  return 0;
}

function setActorStun(actor, ms, now = performance.now()) {
  if (!actor) return;
  const clamped = Math.max(0, Math.round(Number(ms) || 0));
  actor.stunMs = clamped;
  actor._stunEndPerf = clamped > 0 ? now + clamped : 0;
}

function sanitizeActorsForSnapshot(actorsObj) {
  const out = {};
  for (const [id, a] of Object.entries(actorsObj)) {
    out[id] = {
      id: a.id,
      isBot: a.isBot,
      botName: a.botName,
      team: a.team,
      initialTeam: a.initialTeam,
      alive: a.alive,
      x: a.x,
      y: a.y,
      facing: a.facing,
      propId: a.propId,
      locked: a.locked,
      moving: a.moving,
      ghostVisible: Boolean(a.ghostVisible),
      stunMs: a.stunMs,
      catches: a.catches,
      taunts: a.taunts,
      roundPoints: a.roundPoints,
    };
  }
  return out;
}

function publicSnapshot() {
  return {
    phase: game.phase,
    mapId: game.mapId,
    seed: game.seed,
    seekSeconds: game.seekSeconds,
    hideSeconds: game.hideSeconds,
    seekerSlots: game.seekerSlots,
    hiderSlots: game.hiderSlots,
    infectionMode: game.infectionMode,
    season: game.season,
    round: game.round,
    roundToken: game.roundToken,
    remainingMs: currentRemainingMs(),
    seekElapsedMs: game.phase === 'SEEKING' ? Math.max(0, Math.round(performance.now() - ownerSeekStartPerf)) : game.seekElapsedMs,
    seekerAssignments: [...game.seekerAssignments],
    hiderAssignments: [...game.hiderAssignments],
    actors: sanitizeActorsForSnapshot(game.actors),
    seasonStats: game.seasonStats,
    roundSummary: game.roundSummary,
    notice: game.notice,
  };
}

function broadcastTcp(data) {
  if (!isOwner()) return;
  const targets = otherParticipantIds();
  if (!targets.length) return;
  bridge.sendTcp(targets, data);
}

function takeSnapshotAndClearNotice() {
  const snap = publicSnapshot();
  game.notice = '';
  return snap;
}

function broadcastState(applyLocally = false) {
  if (!isOwner()) return;
  const snap = takeSnapshotAndClearNotice();
  broadcastTcp({ type: 'STATE', state: snap });
  if (applyLocally) applySnapshot(snap, true);
}

// --- Lobby Slot Management ---
function syncSlotsWithRoster() {
  const online = getOnlineRosterIds();
  const onlineSet = new Set(online.map(String));
  const seenAssigned = new Set();

  const normalizeSlotArray = (arr, targetLen) => {
    const out = new Array(targetLen).fill(null);
    for (let i = 0; i < targetLen; i++) {
      const id = arr[i];
      if (id == null || !onlineSet.has(String(id)) || seenAssigned.has(String(id))) continue;
      seenAssigned.add(String(id));
      out[i] = id;
    }
    return out;
  };

  game.seekerAssignments = normalizeSlotArray(game.seekerAssignments || [], game.seekerSlots);
  game.hiderAssignments = normalizeSlotArray(game.hiderAssignments || [], game.hiderSlots);

  for (const id of online) {
    ensureSeasonEntry(id, false);
  }
}

function handleClaimSlot(playerId, team, slotIndex) {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  if (!isOnlineId(playerId)) return;

  // Remove player from any existing slot
  for (let i = 0; i < game.seekerAssignments.length; i++) {
    if (sameId(game.seekerAssignments[i], playerId)) game.seekerAssignments[i] = null;
  }
  for (let i = 0; i < game.hiderAssignments.length; i++) {
    if (sameId(game.hiderAssignments[i], playerId)) game.hiderAssignments[i] = null;
  }

  if (team === 'SEEKER' && slotIndex >= 0 && slotIndex < game.seekerSlots) {
    if (game.seekerAssignments[slotIndex] == null) {
      game.seekerAssignments[slotIndex] = playerId;
    }
  } else if (team === 'HIDER' && slotIndex >= 0 && slotIndex < game.hiderSlots) {
    if (game.hiderAssignments[slotIndex] == null) {
      game.hiderAssignments[slotIndex] = playerId;
    }
  }

  syncSlotsWithRoster();
  broadcastState();
  renderAll();
}

function autoFillLobby(forceShuffle = false) {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  syncSlotsWithRoster();
  const online = getOnlineRosterIds();
  if (!online.length) return;

  if (online.length === 1) {
    const soloId = online[0];
    const inSeeker = game.seekerAssignments.some((id) => sameId(id, soloId));
    const inHider = game.hiderAssignments.some((id) => sameId(id, soloId));
    if (forceShuffle || (!inSeeker && !inHider)) {
      game.seekerAssignments.fill(null);
      game.hiderAssignments.fill(null);
      if (inHider && forceShuffle) {
        game.seekerAssignments[0] = soloId;
      } else {
        game.hiderAssignments[0] = soloId;
      }
    }
    broadcastState();
    renderAll();
    return;
  }

  // Gather unclaimed (or everyone if forceShuffle)
  let pool;
  if (forceShuffle) {
    game.seekerAssignments.fill(null);
    game.hiderAssignments.fill(null);
    pool = [...online];
  } else {
    const assignedSet = new Set([
      ...game.seekerAssignments.filter((x) => x != null).map(String),
      ...game.hiderAssignments.filter((x) => x != null).map(String),
    ]);
    pool = online.filter((id) => !assignedSet.has(String(id)));
    if (!pool.length) {
      // No unclaimed players -> shuffle all claimed humans cleanly
      game.seekerAssignments.fill(null);
      game.hiderAssignments.fill(null);
      pool = [...online];
    }
  }

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Ensure at least 1 Seeker and 1 Hider when >= 2 humans
  const hasSeeker = game.seekerAssignments.some((x) => x != null);
  const hasHider = game.hiderAssignments.some((x) => x != null);

  if (!hasSeeker && pool.length) {
    const idx = game.seekerAssignments.indexOf(null);
    if (idx >= 0) game.seekerAssignments[idx] = pool.shift();
  }
  if (!hasHider && pool.length) {
    const idx = game.hiderAssignments.indexOf(null);
    if (idx >= 0) game.hiderAssignments[idx] = pool.shift();
  }

  // Fill remaining hiders and seekers proportionally
  for (const pid of pool) {
    const openH = game.hiderAssignments.indexOf(null);
    const openS = game.seekerAssignments.indexOf(null);
    if (openH >= 0 && (openS < 0 || Math.random() < 0.72)) {
      game.hiderAssignments[openH] = pid;
    } else if (openS >= 0) {
      game.seekerAssignments[openS] = pid;
    } else if (openH >= 0) {
      game.hiderAssignments[openH] = pid;
    }
  }

  broadcastState();
  renderAll();
}

// --- OWNER Round Lifecycle ---
function buildRoundActorsAndStart() {
  if (!isOwner()) return;
  syncSlotsWithRoster();
  const online = getOnlineRosterIds();
  if (!online.length) return;

  const mapDef = getMapDef(game.mapId);
  engine.loadMap(game.mapId, game.seed);
  engine.resetEffects();
  botMemory.clear();
  ownerPlayerMeta.clear();

  let seekers = game.seekerAssignments.filter((x) => x != null);
  let hiders = game.hiderAssignments.filter((x) => x != null);

  const isSoloHuman = online.length === 1;

  if (isSoloHuman) {
    const soloId = online[0];
    if (!seekers.length && !hiders.length) {
      game.hiderAssignments[0] = soloId;
      hiders = [soloId];
    }
  } else {
    // Auto-place any unclaimed humans first
    const claimed = new Set([...seekers, ...hiders].map(String));
    const unclaimed = online.filter((id) => !claimed.has(String(id)));
    for (const pid of unclaimed) {
      if (!seekers.length && seekers.length < game.seekerSlots) {
        const idx = game.seekerAssignments.indexOf(null);
        if (idx >= 0) {
          game.seekerAssignments[idx] = pid;
          seekers.push(pid);
          continue;
        }
      }
      if (hiders.length < game.hiderSlots) {
        const idx = game.hiderAssignments.indexOf(null);
        if (idx >= 0) {
          game.hiderAssignments[idx] = pid;
          hiders.push(pid);
          continue;
        }
      }
      if (seekers.length < game.seekerSlots) {
        const idx = game.seekerAssignments.indexOf(null);
        if (idx >= 0) {
          game.seekerAssignments[idx] = pid;
          seekers.push(pid);
        }
      }
    }

    // Ensure both sides have >= 1 human in multiplayer
    if (!seekers.length && hiders.length >= 2) {
      const moved = hiders.pop();
      const idx = game.hiderAssignments.findIndex((x) => sameId(x, moved));
      if (idx >= 0) game.hiderAssignments[idx] = null;
      game.seekerAssignments[0] = moved;
      seekers.push(moved);
      game.notice = 'Auto-assigned 1 Seeker so the hunt can begin!';
    } else if (!hiders.length && seekers.length >= 2) {
      const moved = seekers.pop();
      const idx = game.seekerAssignments.findIndex((x) => sameId(x, moved));
      if (idx >= 0) game.seekerAssignments[idx] = null;
      game.hiderAssignments[0] = moved;
      hiders.push(moved);
      game.notice = 'Auto-assigned 1 Hider so the hunt can begin!';
    } else {
      game.notice = '';
    }
  }

  game.actors = {};
  const usedIds = new Set();

  // Spawn human Seekers
  seekers.forEach((pid, idx) => {
    usedIds.add(String(pid));
    const sp = mapDef.seekerSpawns[idx % mapDef.seekerSpawns.length];
    game.actors[pid] = {
      id: pid,
      isBot: false,
      botName: '',
      team: 'SEEKER',
      initialTeam: 'SEEKER',
      alive: true,
      x: sp.x,
      y: sp.y,
      facing: 0,
      propId: 'chair',
      locked: false,
      moving: false,
      ghostVisible: false,
      stunMs: 0,
      catches: 0,
      taunts: 0,
      roundPoints: 0,
    };
    ownerPlayerMeta.set(String(pid), { nextCheckAt: 0, nextTauntAt: 0, nextSqueakAt: 0 });
    const sc = ensureSeasonEntry(pid, false);
    if (sc) sc.rounds++;
  });

  // Spawn human Hiders
  hiders.forEach((pid, idx) => {
    usedIds.add(String(pid));
    const sp = mapDef.hiderSpawns[idx % mapDef.hiderSpawns.length];
    const room = getRoomAt(mapDef, sp.x, sp.y);
    const propsList = getRoomProps(room);
    game.actors[pid] = {
      id: pid,
      isBot: false,
      botName: '',
      team: 'HIDER',
      initialTeam: 'HIDER',
      alive: true,
      x: sp.x,
      y: sp.y,
      facing: 0,
      propId: propsList[idx % propsList.length],
      locked: false,
      moving: false,
      ghostVisible: false,
      stunMs: 0,
      catches: 0,
      taunts: 0,
      roundPoints: 0,
    };
    ownerPlayerMeta.set(String(pid), { nextCheckAt: 0, nextTauntAt: 0, nextSqueakAt: 0 });
    const sc = ensureSeasonEntry(pid, false);
    if (sc) sc.rounds++;
  });

  // Excess humans beyond total slot caps enter as Ghost Spectators
  for (const pid of online) {
    if (usedIds.has(String(pid))) continue;
    game.actors[pid] = {
      id: pid,
      isBot: false,
      botName: '',
      team: 'GHOST',
      initialTeam: 'GHOST',
      alive: false,
      x: mapDef.width / 2,
      y: mapDef.height / 2,
      facing: 0,
      propId: 'chair',
      locked: false,
      moving: false,
      ghostVisible: false,
      stunMs: 0,
      catches: 0,
      taunts: 0,
      roundPoints: 0,
    };
  }

  // Solo Practice Mode: fill opposite side with AI bots
  if (isSoloHuman) {
    if (!seekers.length) {
      for (let i = 0; i < game.seekerSlots; i++) {
        const botId = `bot-s${i + 1}`;
        const sp = mapDef.seekerSpawns[i % mapDef.seekerSpawns.length];
        game.actors[botId] = {
          id: botId,
          isBot: true,
          botName: `Bot Seeker ${i + 1}`,
          team: 'SEEKER',
          initialTeam: 'SEEKER',
          alive: true,
          x: sp.x,
          y: sp.y,
          facing: 0,
          propId: 'chair',
          locked: false,
          moving: false,
          stunMs: 0,
          catches: 0,
          taunts: 0,
          roundPoints: 0,
        };
        initBotMemory(botId, 'SEEKER', mapDef);
      }
      game.notice = `Solo Practice vs ${game.seekerSlots} Seeker Bot(s)!`;
    } else if (!hiders.length) {
      for (let i = 0; i < game.hiderSlots; i++) {
        const botId = `bot-h${i + 1}`;
        const sp = mapDef.hiderSpawns[i % mapDef.hiderSpawns.length];
        const room = getRoomAt(mapDef, sp.x, sp.y);
        const propsList = getRoomProps(room);
        game.actors[botId] = {
          id: botId,
          isBot: true,
          botName: `Bot Prop ${i + 1}`,
          team: 'HIDER',
          initialTeam: 'HIDER',
          alive: true,
          x: sp.x,
          y: sp.y,
          facing: 0,
          propId: propsList[i % propsList.length],
          locked: false,
          moving: false,
          stunMs: 0,
          catches: 0,
          taunts: 0,
          roundPoints: 0,
        };
        initBotMemory(botId, 'HIDER', mapDef);
      }
      game.notice = `Solo Practice vs ${game.hiderSlots} Hider Bot(s)!`;
    }
  }

  game.round++;
  game.roundToken++;
  game.hideSeconds = mapDef.hideSeconds;
  game.phase = 'HIDING';
  game.remainingMs = game.hideSeconds * 1000;
  game.seekElapsedMs = 0;
  game.roundSummary = null;
  lastCountdownStepBeep = -1;

  clientPhaseEndPerf = performance.now() + game.remainingMs;
  engine.syncActorsFromGame(game.actors, state.me?.id);

  const snap = takeSnapshotAndClearNotice();
  broadcastTcp({ type: 'START_ROUND', state: snap });
  applySnapshot(snap, true);
  audio.playCountdown(3);
}

function initBotMemory(botId, team, mapDef) {
  const nonBaseRooms = mapDef.rooms.filter((r) => !r.isSeekerBase);
  const startTargetRoom = nonBaseRooms[Math.floor(Math.random() * nonBaseRooms.length)] || mapDef.rooms[0];
  botMemory.set(botId, {
    team,
    targetX: startTargetRoom.x + startTargetRoom.w * (0.25 + Math.random() * 0.5),
    targetY: startTargetRoom.y + startTargetRoom.h * (0.25 + Math.random() * 0.5),
    nextRetargetAt: performance.now() + 1800 + Math.random() * 2200,
    nextCheckAt: performance.now() + 1500,
    nextTauntAt: performance.now() + 18000 + Math.random() * 14000,
    nextSqueakAt: performance.now() + 13000 + Math.random() * 7000,
    fleeUntil: 0,
    rippleTarget: null,
  });
}

function transitionToSeeking() {
  if (!isOwner() || game.phase !== 'HIDING') return;
  game.phase = 'SEEKING';
  game.remainingMs = game.seekSeconds * 1000;
  game.seekElapsedMs = 0;
  clientPhaseEndPerf = performance.now() + game.remainingMs;
  ownerSeekStartPerf = performance.now();

  const now = performance.now();
  for (const [id, actor] of Object.entries(game.actors)) {
    if (actor.team === 'HIDER' && actor.alive) {
      const meta = ownerPlayerMeta.get(id) || { nextCheckAt: 0, nextTauntAt: 0, nextSqueakAt: 0 };
      meta.nextSqueakAt = now + 13000 + Math.random() * 7000;
      ownerPlayerMeta.set(id, meta);
      const bmem = botMemory.get(id);
      if (bmem) bmem.nextSqueakAt = now + 13000 + Math.random() * 7000;
    }
  }

  game.notice = 'Seekers released! Find the hidden props!';
  const snap = takeSnapshotAndClearNotice();
  broadcastTcp({ type: 'PHASE_SEEK', state: snap });
  applySnapshot(snap, true);
  audio.playCountdown(0);
}

function endRound(winner, reason) {
  if (!isOwner()) return;
  if (game.phase !== 'HIDING' && game.phase !== 'SEEKING') return;

  const durationSec = Math.max(
    1,
    Math.round((performance.now() - ownerSeekStartPerf) / 1000)
  );

  // Award round end bonuses & update season stats
  for (const actor of Object.values(game.actors)) {
    if (actor.team === 'GHOST' && actor.initialTeam === 'GHOST') continue;

    if (winner === 'HIDERS' && actor.team === 'HIDER' && actor.alive) {
      actor.roundPoints += SURVIVAL_POINTS;
      if (!actor.isBot) {
        const sc = ensureSeasonEntry(actor.id, false);
        sc.points += SURVIVAL_POINTS;
        sc.survivals += 1;
        sc.wins += 1;
      }
    } else if (winner === 'SEEKERS' && actor.initialTeam === 'SEEKER') {
      actor.roundPoints += SEEKER_WIN_BONUS;
      if (!actor.isBot) {
        const sc = ensureSeasonEntry(actor.id, false);
        sc.points += SEEKER_WIN_BONUS;
        sc.wins += 1;
      }
    }
  }

  const rows = Object.values(game.actors)
    .filter((a) => a.initialTeam === 'SEEKER' || a.initialTeam === 'HIDER')
    .map((a) => ({
      id: a.id,
      isBot: a.isBot,
      botName: a.botName,
      initialTeam: a.initialTeam,
      finalTeam: a.team,
      alive: a.alive,
      catches: a.catches,
      taunts: a.taunts,
      roundPoints: a.roundPoints,
    }))
    .sort((a, b) => b.roundPoints - a.roundPoints || b.catches - a.catches);

  game.roundSummary = {
    winner,
    reason,
    durationSec,
    rows,
  };
  game.phase = 'ROUND_END';
  game.remainingMs = 0;
  game.notice = '';

  const snap = takeSnapshotAndClearNotice();
  broadcastTcp({ type: 'ROUND_END', state: snap });
  applySnapshot(snap, true);
}

function rotateSeekersAndStart() {
  if (!isOwner()) return;
  syncSlotsWithRoster();
  const online = getOnlineRosterIds();
  if (!online.length) return;

  if (online.length === 1) {
    const soloId = online[0];
    const wasSeeker = game.seekerAssignments.some((id) => sameId(id, soloId));
    game.seekerAssignments.fill(null);
    game.hiderAssignments.fill(null);
    if (wasSeeker) {
      game.hiderAssignments[0] = soloId;
    } else {
      game.seekerAssignments[0] = soloId;
    }
  } else {
    const targetSeekers = Math.min(game.seekerSlots, Math.max(1, online.length - 1));
    let startIdx = 0;
    const prevFirst = game.seekerAssignments.find((x) => x != null) || lastRotationAnchorId;
    if (prevFirst != null) {
      const idx = online.findIndex((id) => sameId(id, prevFirst));
      if (idx >= 0) startIdx = (idx + 1) % online.length;
    }

    game.seekerAssignments.fill(null);
    game.hiderAssignments.fill(null);

    const chosenSeekers = new Set();
    for (let s = 0; s < targetSeekers; s++) {
      const pid = online[(startIdx + s) % online.length];
      game.seekerAssignments[s] = pid;
      chosenSeekers.add(String(pid));
    }
    lastRotationAnchorId = game.seekerAssignments[0];

    let hIdx = 0;
    for (let offset = 0; offset < online.length && hIdx < game.hiderSlots; offset++) {
      const pid = online[(startIdx + targetSeekers + offset) % online.length];
      if (!chosenSeekers.has(String(pid))) {
        game.hiderAssignments[hIdx++] = pid;
      }
    }
  }

  game.seed = Math.floor(Math.random() * 89999) + 10000;
  buildRoundActorsAndStart();
}

// --- Authoritative Combat / Taunt / Squeak Actions (OWNER) ---
function handleCheckPropAsOwner(seekerId, roundToken, clientX, clientY) {
  if (!isOwner() || game.phase !== 'SEEKING') return;
  if (Number(roundToken) !== game.roundToken) return;

  const seeker = game.actors[seekerId];
  if (!seeker || seeker.team !== 'SEEKER' || !seeker.alive) return;
  if (seeker.stunMs > 0) return;

  const now = performance.now();
  const meta = ownerPlayerMeta.get(String(seekerId)) || { nextCheckAt: 0, nextTauntAt: 0, nextSqueakAt: 0 };
  if (now < meta.nextCheckAt) return;
  meta.nextCheckAt = now + CHECK_COOLDOWN_MS;
  ownerPlayerMeta.set(String(seekerId), meta);

  // Use client coordinates clamped near last known position for responsive check
  const mapDef = engine.getMap();
  if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
    const distDiff = Math.hypot(clientX - seeker.x, clientY - seeker.y);
    if (distDiff <= 150) {
      const clamped = moveWithCollision(mapDef, seeker.x, seeker.y, clientX - seeker.x, clientY - seeker.y, PLAYER_RADIUS, false);
      seeker.x = clamped.x;
      seeker.y = clamped.y;
    }
  }

  // Check alive Hiders within CHECK_RANGE + clear LoS
  let caughtVictim = null;
  let bestDist = CHECK_RANGE + 5;

  for (const actor of Object.values(game.actors)) {
    if (actor.team !== 'HIDER' || !actor.alive) continue;
    const d = Math.hypot(actor.x - seeker.x, actor.y - seeker.y);
    if (d <= bestDist && hasLineOfSight(mapDef, seeker.x, seeker.y, actor.x, actor.y, false)) {
      bestDist = d;
      caughtVictim = actor;
    }
  }

  if (caughtVictim) {
    const catchSec = Math.max(1, Math.round((now - ownerSeekStartPerf) / 1000));
    seeker.catches++;
    seeker.roundPoints += CATCH_POINTS;

    if (!seeker.isBot) {
      const sc = ensureSeasonEntry(seeker.id, false);
      sc.points += CATCH_POINTS;
      sc.catches += 1;
      if (sc.fastestCatchSec == null || catchSec < sc.fastestCatchSec) {
        sc.fastestCatchSec = catchSec;
      }
    }

    const catchX = caughtVictim.x;
    const catchY = caughtVictim.y;

    const remainingHidersBefore = Object.values(game.actors).filter(
      (a) => a.team === 'HIDER' && a.alive && !sameId(a.id, caughtVictim.id)
    ).length;

    const useInfection = game.infectionMode && remainingHidersBefore > 0;
    if (useInfection) {
      const sp = mapDef.seekerSpawns[Math.floor(Math.random() * mapDef.seekerSpawns.length)];
      caughtVictim.team = 'SEEKER';
      caughtVictim.alive = true;
      caughtVictim.locked = false;
      caughtVictim.moving = false;
      caughtVictim.x = sp.x;
      caughtVictim.y = sp.y;
      caughtVictim._teleportedAt = now;
      setActorStun(caughtVictim, 0, now);
      const victimMeta = ownerPlayerMeta.get(String(caughtVictim.id)) || { nextCheckAt: 0, nextTauntAt: 0, nextSqueakAt: 0 };
      victimMeta.nextCheckAt = now + 700;
      ownerPlayerMeta.set(String(caughtVictim.id), victimMeta);
      if (caughtVictim.isBot) {
        initBotMemory(caughtVictim.id, 'SEEKER', mapDef);
      }
    } else {
      caughtVictim.team = 'GHOST';
      caughtVictim.alive = false;
      caughtVictim.locked = false;
      caughtVictim.moving = false;
      caughtVictim.ghostVisible = false;
      setActorStun(caughtVictim, 0, now);
    }

    const eventPayload = {
      type: 'CATCH_EVENT',
      roundToken: game.roundToken,
      seekerId: seeker.id,
      victimId: caughtVictim.id,
      victimPropId: caughtVictim.propId,
      x: catchX,
      y: catchY,
      infected: useInfection,
      catchSec,
    };

    broadcastTcp(eventPayload);
    applyCatchEvent(eventPayload);

    if (remainingHidersBefore === 0) {
      endRound('SEEKERS', `All hiders caught in ${formatTimeSec(catchSec)}!`);
    } else {
      engine.syncActorsFromGame(game.actors, state.me?.id);
      broadcastState();
      renderAll();
    }
    return;
  }

  // Check if a real static prop is nearby -> apply scaled time penalty & personal stun
  const nearbyReal = engine.getNearbyRealProp(seeker.x, seeker.y, CHECK_RANGE, false);
  if (nearbyReal) {
    const penaltySec = getPenaltySeconds(game.seekSeconds);
    const penaltyMs = penaltySec * 1000;
    const remMs = Math.max(0, Math.round(clientPhaseEndPerf - now - penaltyMs));
    clientPhaseEndPerf = now + remMs;
    game.remainingMs = remMs;
    setActorStun(seeker, SEEKER_STUN_MS, now);

    const penPayload = {
      type: 'PENALTY_EVENT',
      roundToken: game.roundToken,
      seekerId: seeker.id,
      x: nearbyReal.x,
      y: nearbyReal.y,
      penaltySec,
      stunMs: SEEKER_STUN_MS,
      remainingMs: remMs,
    };

    broadcastTcp(penPayload);
    applyPenaltyEvent(penPayload);

    if (remMs <= 0) {
      endRound('HIDERS', 'Seekers ran out of time after wrong checks!');
    } else {
      broadcastState();
      renderAll();
    }
    return;
  }

  // Harmless whiff pulse in open space
  const whiffPayload = {
    type: 'CHECK_WHIFF',
    roundToken: game.roundToken,
    seekerId: seeker.id,
    x: seeker.x,
    y: seeker.y,
  };
  broadcastTcp(whiffPayload);
  applyWhiffEvent(whiffPayload);
}

function handleTauntAsOwner(hiderId, roundToken) {
  if (!isOwner() || game.phase !== 'SEEKING') return;
  if (Number(roundToken) !== game.roundToken) return;

  const hider = game.actors[hiderId];
  if (!hider || hider.team !== 'HIDER' || !hider.alive) return;

  const now = performance.now();
  const meta = ownerPlayerMeta.get(String(hiderId)) || { nextCheckAt: 0, nextTauntAt: 0, nextSqueakAt: 0 };
  if (now < meta.nextTauntAt) return;
  meta.nextTauntAt = now + TAUNT_COOLDOWN_MS;
  meta.nextSqueakAt = now + AUTO_SQUEAK_INTERVAL_MS;
  ownerPlayerMeta.set(String(hiderId), meta);

  const bmem = botMemory.get(hiderId);
  if (bmem) bmem.nextSqueakAt = now + AUTO_SQUEAK_INTERVAL_MS;

  hider.taunts++;
  hider.roundPoints += TAUNT_POINTS;
  if (!hider.isBot) {
    const sc = ensureSeasonEntry(hider.id, false);
    sc.points += TAUNT_POINTS;
    sc.taunts += 1;
  }

  const payload = {
    type: 'TAUNT_EVENT',
    roundToken: game.roundToken,
    playerId: hider.id,
    x: hider.x,
    y: hider.y,
    points: TAUNT_POINTS,
  };
  broadcastTcp(payload);
  applyTauntEvent(payload);
  broadcastState();
  renderAll();
}

// --- Client Event Visual/Audio Reactions ---
function getAudioDistanceGain(x, y) {
  const self = state.me?.id != null ? game.actors[state.me.id] : null;
  if (!self || self.team === 'GHOST' || !self.alive) return 0.7;
  const dist = Math.hypot(x - self.x, y - self.y);
  return Math.max(0.18, 1 - dist / 850);
}

function applyCatchEvent(ev) {
  if (Number(ev.roundToken) !== game.roundToken) return;
  engine.addBurst(ev.x, ev.y, '#facc15', 18, 125);
  engine.addRipple(ev.x, ev.y, '#ef4444', 95, 0.9, ev.infected ? 'INFECTED!' : 'CAUGHT!');
  engine.addFloatText(ev.x, ev.y - 12, `+${CATCH_POINTS}`, '#facc15');
  audio.playCatchChime();

  const propLabel = getPropSpec(ev.victimPropId).label;
  const victimIsMe = sameId(ev.victimId, state.me?.id);
  if (victimIsMe) {
    showNotice(ev.infected ? 'You were caught! Hunt as a Seeker!' : 'You were caught! Spectating as Ghost.');
  } else {
    showNotice(`Caught a disguised ${propLabel}!`);
  }
}

function applyPenaltyEvent(ev) {
  if (Number(ev.roundToken) !== game.roundToken) return;
  if (!isOwner() && Number.isFinite(ev.remainingMs)) {
    clientPhaseEndPerf = performance.now() + ev.remainingMs;
    game.remainingMs = ev.remainingMs;
  }
  const seeker = game.actors[ev.seekerId];
  const nextStun = ev.stunMs || SEEKER_STUN_MS;
  setActorStun(seeker, nextStun);
  engine.applyRemoteTelemetry(ev.seekerId, { stunMs: nextStun });

  engine.addBurst(ev.x, ev.y, '#ef4444', 10, 75);
  engine.addRipple(ev.x, ev.y, '#ef4444', 65, 0.7);
  engine.addFloatText(ev.x, ev.y - 10, `-${ev.penaltySec}s`, '#f87171');

  if (sameId(ev.seekerId, state.me?.id)) {
    audio.playWrongPropStun();
    showNotice(`Wrong prop! -${ev.penaltySec}s penalty & stunned!`, 2400);
  }
}

function applyWhiffEvent(ev) {
  if (Number(ev.roundToken) !== game.roundToken) return;
  engine.addRipple(ev.x, ev.y, 'rgba(226, 232, 240, 0.55)', CHECK_RANGE, 0.45);
}

function applyTauntEvent(ev) {
  if (Number(ev.roundToken) !== game.roundToken) return;
  engine.addRipple(ev.x, ev.y, '#facc15', 110, 1.05, 'Taunt!');
  if (sameId(ev.playerId, state.me?.id)) {
    engine.addFloatText(ev.x, ev.y - 14, `+${ev.points}`, '#facc15');
  }
  const g = getAudioDistanceGain(ev.x, ev.y);
  if (g > 0) audio.playTaunt(g);
}

function applySqueakEvent(ev) {
  if (Number(ev.roundToken) !== game.roundToken) return;
  engine.addRipple(ev.x, ev.y, '#38bdf8', 95, 1.0, 'Signal!');
  const g = getAudioDistanceGain(ev.x, ev.y);
  if (g > 0) audio.playSqueak(g);
}

// --- OWNER AI Bots & Auto-Squeaks Loop ---
function stepOwnerSimulation(dt, now) {
  if (!isOwner()) return;
  const mapDef = engine.getMap();
  const phase = game.phase;
  if (phase !== 'HIDING' && phase !== 'SEEKING') return;

  // Check phase timer expiration
  const remMs = clientPhaseEndPerf - now;
  if (phase === 'HIDING') {
    const secLeft = Math.ceil(remMs / 1000);
    if (secLeft >= 1 && secLeft <= 3 && secLeft !== lastCountdownStepBeep) {
      lastCountdownStepBeep = secLeft;
      audio.playCountdown(secLeft);
    }
    if (remMs <= 0) {
      transitionToSeeking();
      return;
    }
  } else if (phase === 'SEEKING') {
    game.seekElapsedMs = now - ownerSeekStartPerf;
    if (remMs <= 0) {
      endRound('HIDERS', 'Timer reached 0:00 — Hiders survived!');
      return;
    }
  }

  // Automatic ~18s squeak ripple for alive Hiders during SEEKING (silent when any Seeker is nearby)
  if (phase === 'SEEKING') {
    const aliveSeekers = Object.values(game.actors).filter(
      (a) => a.team === 'SEEKER' && a.alive
    );
    for (const [id, actor] of Object.entries(game.actors)) {
      if (actor.team !== 'HIDER' || !actor.alive) continue;
      const meta = ownerPlayerMeta.get(id);
      const bmem = botMemory.get(id);
      const tracker = actor.isBot ? bmem : meta;
      if (tracker && tracker.nextSqueakAt > 0 && now >= tracker.nextSqueakAt) {
        let minSeekerDist = Infinity;
        for (const s of aliveSeekers) {
          const d = Math.hypot(s.x - actor.x, s.y - actor.y);
          if (d < minSeekerDist) minSeekerDist = d;
        }
        if (minSeekerDist <= AUTO_SQUEAK_SAFE_RADIUS) {
          // Do not betray Hider when a Seeker is already nearby; recheck after Seeker moves away
          tracker.nextSqueakAt = now + 3500;
          continue;
        }
        tracker.nextSqueakAt = now + AUTO_SQUEAK_INTERVAL_MS + Math.random() * 1500;
        const sq = {
          type: 'SQUEAK_EVENT',
          roundToken: game.roundToken,
          playerId: actor.id,
          x: actor.x,
          y: actor.y,
        };
        broadcastTcp(sq);
        applySqueakEvent(sq);
      }
    }
  }

  // Update wall-clock stun timers for all remote human & bot actors on OWNER
  for (const [id, actor] of Object.entries(game.actors)) {
    if (sameId(id, state.me?.id)) continue;
    if (actor._stunEndPerf > 0) {
      actor.stunMs = Math.max(0, Math.round(actor._stunEndPerf - now));
      if (actor.stunMs === 0) actor._stunEndPerf = 0;
    } else if (actor.stunMs > 0) {
      actor._stunEndPerf = now + actor.stunMs;
    }
  }

  // Step AI Bots
  const sendBotTelemetry = otherParticipantIds().length > 0 && now - lastBotUdpTs >= 95;
  if (sendBotTelemetry) lastBotUdpTs = now;

  for (const [botId, bmem] of botMemory) {
    const bot = game.actors[botId];
    if (!bot || !bot.alive) continue;

    if (bot.team === 'HIDER') {
      stepHiderBot(bot, bmem, mapDef, phase, dt, now);
    } else if (bot.team === 'SEEKER') {
      stepSeekerBot(bot, bmem, mapDef, phase, dt, now);
    }

    if (sendBotTelemetry && bot.moving) {
      bridge.sendUdp(otherParticipantIds(), {
        type: 'MOVE',
        id: bot.id,
        round: game.roundToken,
        x: Math.round(bot.x * 10) / 10,
        y: Math.round(bot.y * 10) / 10,
        facing: Math.round(bot.facing * 100) / 100,
        propId: bot.propId,
        moving: true,
        locked: bot.locked,
      });
    }
  }
}

function stepHiderBot(bot, bmem, mapDef, phase, dt, now) {
  let threat = null;
  if (phase === 'SEEKING') {
    for (const actor of Object.values(game.actors)) {
      if (actor.team !== 'SEEKER' || !actor.alive) continue;
      const d = Math.hypot(actor.x - bot.x, actor.y - bot.y);
      if (d < 140 && hasLineOfSight(mapDef, bot.x, bot.y, actor.x, actor.y, false)) {
        threat = actor;
        break;
      }
    }
  }

  if (threat) {
    bot.locked = false;
    if (now > bmem.fleeUntil) {
      bmem.fleeUntil = now + 3400;
      const candidates = mapDef.rooms.filter((r) => !r.isSeekerBase);
      let farthest = candidates[0];
      let farDist = -1;
      for (const r of candidates) {
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        const d = Math.hypot(cx - threat.x, cy - threat.y);
        if (d > farDist) {
          farDist = d;
          farthest = r;
        }
      }
      if (farthest) {
        bmem.targetX = farthest.x + 55 + Math.random() * Math.max(20, farthest.w - 110);
        bmem.targetY = farthest.y + 55 + Math.random() * Math.max(20, farthest.h - 110);
      }
    }
  }

  if (bot.locked) {
    bot.moving = false;
    if (phase === 'SEEKING' && now >= bmem.nextTauntAt) {
      bmem.nextTauntAt = now + 20000 + Math.random() * 16000;
      handleTauntAsOwner(bot.id, game.roundToken);
    }
    return;
  }

  const distToTarget = Math.hypot(bmem.targetX - bot.x, bmem.targetY - bot.y);
  if (distToTarget < 24 && now >= bmem.fleeUntil) {
    const room = getRoomAt(mapDef, bot.x, bot.y);
    const propsList = getRoomProps(room);
    bot.propId = propsList[Math.floor(Math.random() * propsList.length)];
    bot.facing = Math.floor(Math.random() * 4) * (Math.PI / 2);
    bot.locked = true;
    bot.moving = false;
    if (otherParticipantIds().length > 0) {
      bridge.sendTcp(otherParticipantIds(), {
        type: 'MOVE_STOP',
        id: bot.id,
        round: game.roundToken,
        x: bot.x,
        y: bot.y,
        facing: bot.facing,
        propId: bot.propId,
        moving: false,
        locked: true,
      });
    }
    return;
  }

  const nav = getNextNavPoint(mapDef, bot.x, bot.y, bmem.targetX, bmem.targetY, true);
  const dx = nav.x - bot.x;
  const dy = nav.y - bot.y;
  const len = Math.hypot(dx, dy) || 1;
  const next = moveWithCollision(
    mapDef,
    bot.x,
    bot.y,
    (dx / len) * HIDER_SPEED * dt,
    (dy / len) * HIDER_SPEED * dt,
    PLAYER_RADIUS,
    true
  );
  bot.x = next.x;
  bot.y = next.y;
  bot.facing = Math.atan2(dy, dx);
  bot.moving = true;
}

function stepSeekerBot(bot, bmem, mapDef, phase, dt, now) {
  if (bot.stunMs > 0) {
    bot.moving = false;
    return;
  }

  if (phase === 'HIDING') {
    const baseRoom = mapDef.rooms.find((r) => r.isSeekerBase) || mapDef.rooms[0];
    if (now >= bmem.nextRetargetAt || Math.hypot(bmem.targetX - bot.x, bmem.targetY - bot.y) < 22) {
      bmem.targetX = baseRoom.x + 50 + Math.random() * Math.max(20, baseRoom.w - 100);
      bmem.targetY = baseRoom.y + 50 + Math.random() * Math.max(20, baseRoom.h - 100);
      bmem.nextRetargetAt = now + 1800 + Math.random() * 1400;
    }
    const dx = bmem.targetX - bot.x;
    const dy = bmem.targetY - bot.y;
    const len = Math.hypot(dx, dy) || 1;
    const next = moveWithCollision(
      mapDef,
      bot.x,
      bot.y,
      (dx / len) * SEEKER_SPEED * 0.65 * dt,
      (dy / len) * SEEKER_SPEED * 0.65 * dt,
      PLAYER_RADIUS,
      true
    );
    bot.x = next.x;
    bot.y = next.y;
    bot.facing = Math.atan2(dy, dx);
    bot.moving = true;
    return;
  }

  // SEEKING: look for visible moving Hider first
  let visibleMovingHider = null;
  let visibleLockedHider = null;
  for (const actor of Object.values(game.actors)) {
    if (actor.team !== 'HIDER' || !actor.alive) continue;
    const d = Math.hypot(actor.x - bot.x, actor.y - bot.y);
    if (d <= VISION_RADIUS && hasLineOfSight(mapDef, bot.x, bot.y, actor.x, actor.y, false)) {
      if (actor.moving && !actor.locked) {
        visibleMovingHider = actor;
        break;
      } else if (!visibleLockedHider) {
        visibleLockedHider = actor;
      }
    }
  }

  if (visibleMovingHider) {
    bmem.targetX = visibleMovingHider.x;
    bmem.targetY = visibleMovingHider.y;
    const dist = Math.hypot(visibleMovingHider.x - bot.x, visibleMovingHider.y - bot.y);
    if (dist <= CHECK_RANGE - 6 && now >= bmem.nextCheckAt) {
      bmem.nextCheckAt = now + 900;
      handleCheckPropAsOwner(bot.id, game.roundToken, bot.x, bot.y);
    }
  } else {
    // Periodic suspicious prop / disguised hider check when patrolling close
    if (now >= bmem.nextCheckAt) {
      if (visibleLockedHider && Math.hypot(visibleLockedHider.x - bot.x, visibleLockedHider.y - bot.y) <= CHECK_RANGE - 6) {
        bmem.nextCheckAt = now + 2600;
        if (Math.random() < 0.65) {
          handleCheckPropAsOwner(bot.id, game.roundToken, bot.x, bot.y);
        }
      } else {
        const nearProp = engine.getNearbyRealProp(bot.x, bot.y, CHECK_RANGE - 10, false);
        if (nearProp && Math.random() < 0.16) {
          bmem.nextCheckAt = now + 3200;
          handleCheckPropAsOwner(bot.id, game.roundToken, bot.x, bot.y);
        } else {
          bmem.nextCheckAt = now + 1100;
        }
      }
    }

    if (now >= bmem.nextRetargetAt || Math.hypot(bmem.targetX - bot.x, bmem.targetY - bot.y) < 26) {
      const patrolRooms = mapDef.rooms.filter((r) => !r.isSeekerBase);
      const r = patrolRooms[Math.floor(Math.random() * patrolRooms.length)] || mapDef.rooms[0];
      bmem.targetX = r.x + 55 + Math.random() * Math.max(20, r.w - 110);
      bmem.targetY = r.y + 55 + Math.random() * Math.max(20, r.h - 110);
      bmem.nextRetargetAt = now + 3800 + Math.random() * 2500;
    }
  }

  const nav = getNextNavPoint(mapDef, bot.x, bot.y, bmem.targetX, bmem.targetY, false);
  const dx = nav.x - bot.x;
  const dy = nav.y - bot.y;
  const len = Math.hypot(dx, dy) || 1;
  const next = moveWithCollision(
    mapDef,
    bot.x,
    bot.y,
    (dx / len) * SEEKER_SPEED * dt,
    (dy / len) * SEEKER_SPEED * dt,
    PLAYER_RADIUS,
    false
  );
  bot.x = next.x;
  bot.y = next.y;
  bot.facing = Math.atan2(dy, dx);
  bot.moving = true;
}

// --- Client Snapshot Application & UI Rendering ---
function applySnapshot(snap, fromSelfOwner = false) {
  const prevPhase = game.phase;
  const prevToken = game.roundToken;

  const prevSelf =
    !fromSelfOwner && state.me?.id != null && prevToken === snap.roundToken
      ? game.actors?.[state.me.id]
      : null;

  const snapNotice = snap.notice || '';
  Object.assign(game, snap);
  game.notice = '';
  engine.loadMap(game.mapId, game.seed);

  const now = performance.now();
  for (const actor of Object.values(game.actors)) {
    setActorStun(actor, actor.stunMs || 0, now);
  }

  if (prevSelf && game.actors?.[state.me.id]) {
    const nextSelf = game.actors[state.me.id];
    const sameRoleAndLife = prevSelf.team === nextSelf.team && prevSelf.alive === nextSelf.alive;
    const closeEnough = Math.hypot((prevSelf.x || 0) - (nextSelf.x || 0), (prevSelf.y || 0) - (nextSelf.y || 0)) < 140;
    if ((game.phase === 'HIDING' || game.phase === 'SEEKING') && sameRoleAndLife && closeEnough) {
      nextSelf.x = prevSelf.x;
      nextSelf.y = prevSelf.y;
      nextSelf.facing = prevSelf.facing;
      nextSelf.propId = prevSelf.propId;
      nextSelf.locked = prevSelf.locked;
      nextSelf.moving = prevSelf.moving;
      if ((prevSelf.stunMs || 0) > (nextSelf.stunMs || 0)) {
        nextSelf.stunMs = prevSelf.stunMs;
        nextSelf._stunEndPerf = prevSelf._stunEndPerf || (prevSelf.stunMs > 0 ? now + prevSelf.stunMs : 0);
      }
    }
  }

  if (!fromSelfOwner) {
    if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
      clientPhaseEndPerf = performance.now() + (Number(game.remainingMs) || 0);
    }
  }

  if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
    if (prevPhase !== game.phase || prevToken !== game.roundToken) {
      if (prevToken !== game.roundToken) {
        engine.resetEffects();
        engine.setGhostCameraMode('FOLLOW', null);
        engine.setHiderMapOpen(false);
        clearNameplates();
        lastLocalCheckTs = 0;
        lastLocalTauntTs = 0;
        lastCountdownStepBeep = -1;
      }
      if (game.phase === 'SEEKING' && prevPhase === 'HIDING') {
        audio.playCountdown(0);
      }
    }
    engine.syncActorsFromGame(game.actors, state.me?.id);
    ensureValidGhostTarget();
  } else {
    releaseAllInputs();
    engine.setHiderMapOpen(false);
    clearNameplates();
    if (game.phase === 'ROUND_END' && prevPhase !== 'ROUND_END') {
      const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
      const didWin =
        (game.roundSummary?.winner === 'HIDERS' && myActor?.initialTeam === 'HIDER') ||
        (game.roundSummary?.winner === 'SEEKERS' && myActor?.initialTeam === 'SEEKER');
      audio.playRoundEnd(Boolean(didWin));
    }
  }

  if (snapNotice) {
    showNotice(snapNotice, 3500);
  }

  renderAll();
}

function getAliveSpectatableActors() {
  return Object.values(game.actors).filter((a) => a.alive && (a.team === 'HIDER' || a.team === 'SEEKER'));
}

function ensureValidGhostTarget() {
  const aliveList = getAliveSpectatableActors();
  if (!aliveList.length) return;
  const cam = engine.getGhostCameraState();
  if (!cam.followId || !aliveList.some((a) => sameId(a.id, cam.followId))) {
    engine.setGhostCameraMode(cam.mode, aliveList[0].id);
  }
}

function cycleGhostTarget(dir) {
  const aliveList = getAliveSpectatableActors();
  if (!aliveList.length) return;
  const cam = engine.getGhostCameraState();
  let idx = aliveList.findIndex((a) => sameId(a.id, cam.followId));
  if (idx < 0) idx = 0;
  else idx = (idx + dir + aliveList.length) % aliveList.length;
  engine.setGhostCameraMode('FOLLOW', aliveList[idx].id);
  renderGhostBar();
}

function renderAll() {
  const owner = isOwner();
  const roleLabel = owner ? 'OWNER' : (state.me?.role || '—');
  els.roleBadge.textContent = roleLabel;
  els.roleBadge.classList.toggle('owner', owner);
  els.seasonBadge.textContent = `G${game.season}`;

  const onlineCount = getOnlineRosterIds().length;
  els.rosterCountPill.textContent = String(onlineCount);

  const p = game.phase;
  const showHud = p === 'HIDING' || p === 'SEEKING' || p === 'ROUND_END';
  els.hudStrip.hidden = !showHud;

  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  const isPlayingActive = (p === 'HIDING' || p === 'SEEKING') && myActor && myActor.alive && (myActor.team === 'HIDER' || myActor.team === 'SEEKER');
  const isGhost = (p === 'HIDING' || p === 'SEEKING') && (!myActor || myActor.team === 'GHOST' || !myActor.alive);

  // Overlays
  els.overlay.hidden = p === 'HIDING' || p === 'SEEKING';
  if (p === 'HIDING' || p === 'SEEKING') {
    els.guideModal.hidden = true;
  }
  els.lobbyPanel.hidden = p !== 'LOBBY';
  els.roundEndPanel.hidden = p !== 'ROUND_END';
  els.seasonPanel.hidden = p !== 'SEASON_SUMMARY';

  // Touch & Action Controls
  const cam = engine.getGhostCameraState();
  const hiderBigMap = Boolean(isPlayingActive && myActor.team === 'HIDER' && engine.isHiderMapOpen());
  const bigMapOpen = hiderBigMap || (isGhost && cam.mode === 'ALL');

  els.joystickZone.hidden = !((isPlayingActive && !hiderBigMap) || (isGhost && cam.mode !== 'ALL'));
  els.actionPad.hidden = !isPlayingActive || hiderBigMap;

  if (isPlayingActive) {
    const isHider = myActor.team === 'HIDER';
    els.disguiseBtn.hidden = !isHider;
    els.lockBtn.hidden = !isHider;
    els.tauntBtn.hidden = !isHider;
    els.checkBtn.hidden = isHider;

    if (isHider) {
      els.disguiseLabel.textContent = getPropSpec(myActor.propId).label;
      els.lockSvgUnlocked.hidden = Boolean(myActor.locked);
      els.lockSvgLocked.hidden = !myActor.locked;
      els.lockLabel.textContent = myActor.locked ? 'Locked' : 'Lock';
      els.lockBtn.classList.toggle('locked', Boolean(myActor.locked));
      els.tauntBtn.disabled = p !== 'SEEKING';
    } else {
      if (engine.isHiderMapOpen()) engine.setHiderMapOpen(false);
      els.checkBtn.disabled = p !== 'SEEKING' || myActor.stunMs > 0;
    }
  } else if (engine.isHiderMapOpen()) {
    engine.setHiderMapOpen(false);
  }

  els.mapCloseBtn.hidden = !( (p === 'HIDING' || p === 'SEEKING') && bigMapOpen );

  // Ghost camera & reactions (hide camera switcher while Big Map overview is open)
  els.ghostCamBar.hidden = !isGhost || cam.mode === 'ALL';
  els.reactBar.hidden = !isGhost;
  if (isGhost && cam.mode !== 'ALL') renderGhostBar();

  if (p === 'LOBBY') renderLobby();
  else if (p === 'ROUND_END') renderRoundEnd();
  else if (p === 'SEASON_SUMMARY') renderSeasonPanel();

  renderDrawer();
  renderMiniView();
}

function renderGhostBar() {
  const cam = engine.getGhostCameraState();
  if (cam.mode === 'FREE') {
    els.camLabel.textContent = 'Ghost Free Roam';
  } else {
    const target = cam.followId != null ? game.actors[cam.followId] : null;
    els.camLabel.innerHTML = '';
    if (target) {
      els.camLabel.appendChild(makeActorBadgeEl('cam', target.id, target, true));
    } else {
      els.camLabel.textContent = 'Spectating';
    }
  }
}

function renderLobby() {
  const owner = isOwner();
  const online = getOnlineRosterIds();
  const mapMeta = MAP_OPTIONS[game.mapId] || MAP_OPTIONS.MEDIUM;

  els.ownerHint.hidden = !owner;
  els.soloBanner.hidden = online.length !== 1;
  els.mapSelect.value = game.mapId;
  els.timerSelect.value = String(game.seekSeconds);
  els.seekerSlotsSelect.value = String(game.seekerSlots);
  els.hiderSlotsSelect.value = String(game.hiderSlots);
  els.infectionToggle.checked = Boolean(game.infectionMode);

  els.mapSelect.disabled = !owner;
  els.timerSelect.disabled = !owner;
  els.seekerSlotsSelect.disabled = !owner;
  els.hiderSlotsSelect.disabled = !owner;
  els.infectionToggle.disabled = !owner;
  els.rerollSeedBtn.hidden = !owner;
  els.autoFillBtn.hidden = !owner;
  els.startRoundBtn.hidden = !owner;
  els.guestLobbyWait.hidden = owner;

  els.seedBadge.textContent = `Seed #${game.seed}`;
  els.hideBadge.textContent = `${mapMeta.hideSeconds}s Hide`;
  els.slotsCapChip.textContent = `${game.seekerSlots + game.hiderSlots}/${MAX_ACTIVE_PLAYERS}`;

  const seekerFilled = game.seekerAssignments.filter((x) => x != null).length;
  const hiderFilled = game.hiderAssignments.filter((x) => x != null).length;
  els.seekerSlotCount.textContent = `${seekerFilled}/${game.seekerSlots}`;
  els.hiderSlotCount.textContent = `${hiderFilled}/${game.hiderSlots}`;

  // Seeker slots (rebuild only when slot signature changes so profile iframes never flicker)
  const seekerSig = JSON.stringify({
    slots: game.seekerSlots,
    arr: game.seekerAssignments,
    me: state.me?.id ?? null,
    ready: state.ready,
  });
  if (els.seekerSlotsList.dataset.sig !== seekerSig) {
    els.seekerSlotsList.dataset.sig = seekerSig;
    els.seekerSlotsList.innerHTML = '';
    for (let i = 0; i < game.seekerSlots; i++) {
      const occupant = game.seekerAssignments[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-btn';
      const isMine = occupant != null && sameId(occupant, state.me?.id);
      if (occupant != null) {
        btn.classList.add('claimed');
        if (isMine) btn.classList.add('mine');
        btn.appendChild(getProfileWidget(`slotS:${i}:${occupant}`, occupant, true));
        if (isMine) {
          const x = document.createElement('span');
          x.style.marginLeft = 'auto';
          x.style.color = '#93c5fd';
          x.textContent = '×';
          btn.appendChild(x);
        }
        btn.disabled = !isMine;
      } else {
        btn.textContent = '+ Join Seeker';
        btn.disabled = !state.ready;
      }
      btn.addEventListener('click', () => requestClaimSlot(isMine ? null : 'SEEKER', i));
      els.seekerSlotsList.appendChild(btn);
    }
  }

  // Hider slots
  const hiderSig = JSON.stringify({
    slots: game.hiderSlots,
    arr: game.hiderAssignments,
    me: state.me?.id ?? null,
    ready: state.ready,
  });
  if (els.hiderSlotsList.dataset.sig !== hiderSig) {
    els.hiderSlotsList.dataset.sig = hiderSig;
    els.hiderSlotsList.innerHTML = '';
    for (let i = 0; i < game.hiderSlots; i++) {
      const occupant = game.hiderAssignments[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-btn';
      const isMine = occupant != null && sameId(occupant, state.me?.id);
      if (occupant != null) {
        btn.classList.add('claimed');
        if (isMine) btn.classList.add('mine');
        btn.appendChild(getProfileWidget(`slotH:${i}:${occupant}`, occupant, true));
        if (isMine) {
          const x = document.createElement('span');
          x.style.marginLeft = 'auto';
          x.style.color = '#93c5fd';
          x.textContent = '×';
          btn.appendChild(x);
        }
        btn.disabled = !isMine;
      } else {
        btn.textContent = '+ Join Hider';
        btn.disabled = !state.ready;
      }
      btn.addEventListener('click', () => requestClaimSlot(isMine ? null : 'HIDER', i));
      els.hiderSlotsList.appendChild(btn);
    }
  }

  // Waiting to join humans
  const claimedSet = new Set([
    ...game.seekerAssignments.filter((x) => x != null).map(String),
    ...game.hiderAssignments.filter((x) => x != null).map(String),
  ]);
  const unclaimed = online.filter((id) => !claimedSet.has(String(id)));
  els.unclaimedWrap.hidden = unclaimed.length === 0;
  els.waitingCount.textContent = String(unclaimed.length);
  const unclaimedSig = unclaimed.join('|');
  if (els.unclaimedList.dataset.sig !== unclaimedSig) {
    els.unclaimedList.dataset.sig = unclaimedSig;
    els.unclaimedList.innerHTML = '';
    for (const id of unclaimed) {
      const row = document.createElement('div');
      row.className = 'waiting-row';
      row.appendChild(getProfileWidget(`unclaimed:${id}`, id, false));
      els.unclaimedList.appendChild(row);
    }
  }
}

function renderRoundEnd() {
  const owner = isOwner();
  const s = game.roundSummary;
  if (!s) return;

  els.roundWinnerEyebrow.textContent = `Game ${game.season} · Round ${game.round}`;
  els.roundWinnerTitle.textContent = s.winner === 'SEEKERS' ? 'Seekers Win!' : 'Hiders Win!';
  els.roundEndReason.textContent = s.reason || '';

  els.roundResultsList.innerHTML = '';
  s.rows.forEach((row, idx) => {
    const el = document.createElement('div');
    el.className = 'board-row';
    el.innerHTML = `<span class="rank-num">${idx + 1}</span>`;
    const nameWrap = document.createElement('div');
    nameWrap.className = 'board-name';
    nameWrap.appendChild(makeActorBadgeEl('res', row.id, row, true));

    const chip = document.createElement('span');
    chip.className = `role-chip ${row.initialTeam === 'SEEKER' ? 'seeker' : 'hider'}`;
    chip.textContent = row.initialTeam === 'SEEKER'
      ? `Seek · ${row.catches}c`
      : (row.alive ? 'Survived' : 'Caught');

    const pts = document.createElement('span');
    pts.className = 'board-score';
    pts.textContent = `+${row.roundPoints}`;

    el.append(nameWrap, chip, pts);
    els.roundResultsList.appendChild(el);
  });

  els.playAgainBtn.hidden = !owner;
  els.rotateSeekersBtn.hidden = !owner;
  els.backLobbyBtn.hidden = !owner;
  els.viewSeasonBtn.hidden = !owner;
  els.guestRoundWait.hidden = owner;
}

function sortedSeasonRows() {
  return Object.entries(game.seasonStats)
    .map(([id, st]) => ({
      id,
      ...st,
      online: isOnlineId(id),
    }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || b.catches - a.catches);
}

function renderSeasonPanel() {
  const owner = isOwner();
  els.seasonEyebrow.textContent = `Game ${game.season} · ${game.round} Round(s)`;
  els.podiumList.innerHTML = '';
  const rows = sortedSeasonRows();
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'panel-sub';
    empty.textContent = 'Play a round to score points!';
    els.podiumList.appendChild(empty);
  } else {
    rows.forEach((r, idx) => {
      const el = document.createElement('div');
      el.className = 'board-row';
      if (!r.online) el.classList.add('offline');
      const rank = document.createElement('span');
      rank.className = `rank-num${idx < 3 ? ` top-${idx + 1}` : ''}`;
      rank.textContent = `#${idx + 1}`;
      el.appendChild(rank);
      const nameWrap = document.createElement('div');
      nameWrap.className = 'board-name';
      nameWrap.appendChild(getProfileWidget(`pod:${r.id}`, r.id, true));

      const meta = document.createElement('span');
      meta.style.fontSize = '10px';
      meta.style.color = '#93a1be';
      meta.textContent = `${r.wins}W · ${r.catches}C`;

      const pts = document.createElement('span');
      pts.className = 'board-score';
      pts.textContent = `${r.points}`;

      el.append(nameWrap, meta, pts);
      els.podiumList.appendChild(el);
    });
  }

  els.seasonPlayBtn.hidden = !owner;
  els.seasonRotateBtn.hidden = !owner;
  els.newSeasonBtn.hidden = !owner;
  els.seasonLobbyBtn.hidden = !owner;
  els.guestSeasonWait.hidden = owner;
}

function renderDrawer() {
  els.drawerNewSeasonBtn.hidden = !isOwner();

  const actorsList = Object.values(game.actors);
  const aliveHiders = actorsList.filter((a) => a.team === 'HIDER' && a.alive).length;
  els.drawerAliveCount.textContent = game.phase === 'LOBBY'
    ? String(getOnlineRosterIds().length)
    : `${aliveHiders} hiding`;

  const rosterItems = game.phase === 'LOBBY'
    ? getOnlineRosterIds().map((id) => {
        const isS = game.seekerAssignments.some((x) => sameId(x, id));
        const isH = game.hiderAssignments.some((x) => sameId(x, id));
        return {
          id,
          isBot: false,
          botName: '',
          chipClass: isS ? 'seeker' : isH ? 'hider' : 'ghost',
          chipText: isS ? 'Seeker' : isH ? 'Hider' : 'Wait',
          scoreText: '',
        };
      })
    : actorsList.map((a) => ({
        id: a.id,
        isBot: a.isBot,
        botName: a.botName,
        chipClass: a.team === 'SEEKER' ? 'seeker' : a.team === 'HIDER' ? 'hider' : 'ghost',
        chipText: a.team === 'SEEKER' ? 'Seek' : a.team === 'HIDER' ? 'Hide' : 'Ghost',
        scoreText: String(a.roundPoints || 0),
      }));

  const rosterKeysSig = rosterItems.map((r) => `${r.id}:${r.isBot ? 1 : 0}`).join('|');
  if (els.drawerRosterList.dataset.sig !== rosterKeysSig) {
    els.drawerRosterList.dataset.sig = rosterKeysSig;
    els.drawerRosterList.innerHTML = '';
    for (const item of rosterItems) {
      const row = document.createElement('div');
      row.className = 'board-row';
      row.dataset.id = String(item.id);
      const nameWrap = document.createElement('div');
      nameWrap.className = 'board-name';
      nameWrap.appendChild(makeActorBadgeEl('drAct', item.id, item, true));
      const chip = document.createElement('span');
      chip.className = `role-chip ${item.chipClass}`;
      chip.textContent = item.chipText;
      const pts = document.createElement('span');
      pts.className = 'board-score';
      pts.textContent = item.scoreText;
      row.append(nameWrap, chip, pts);
      els.drawerRosterList.appendChild(row);
    }
  } else {
    Array.from(els.drawerRosterList.children).forEach((row, idx) => {
      const item = rosterItems[idx];
      if (!item) return;
      const chip = row.querySelector('.role-chip');
      const pts = row.querySelector('.board-score');
      if (chip) {
        chip.className = `role-chip ${item.chipClass}`;
        chip.textContent = item.chipText;
      }
      if (pts) pts.textContent = item.scoreText;
    });
  }

  const seasonRows = sortedSeasonRows();
  if (!seasonRows.length) {
    els.drawerSeasonList.dataset.sig = '';
    els.drawerSeasonList.innerHTML = '';
    const empty = document.createElement('p');
    empty.className = 'panel-sub';
    empty.textContent = 'No scores yet.';
    els.drawerSeasonList.appendChild(empty);
  } else {
    const seasonSig = seasonRows.map((r) => String(r.id)).join('|');
    if (els.drawerSeasonList.dataset.sig !== seasonSig) {
      els.drawerSeasonList.dataset.sig = seasonSig;
      els.drawerSeasonList.innerHTML = '';
      seasonRows.forEach((r, idx) => {
        const row = document.createElement('div');
        row.className = 'board-row';
        if (!r.online) row.classList.add('offline');
        const rank = document.createElement('span');
        rank.className = `rank-num${idx < 3 ? ` top-${idx + 1}` : ''}`;
        rank.textContent = String(idx + 1);
        const nameWrap = document.createElement('div');
        nameWrap.className = 'board-name';
        nameWrap.appendChild(getProfileWidget(`drSea:${r.id}`, r.id, true));
        const detail = document.createElement('span');
        detail.className = 'season-detail';
        detail.style.fontSize = '10px';
        detail.style.color = '#93a1be';
        detail.textContent = r.fastestCatchSec != null ? `Best ${r.fastestCatchSec}s` : `${r.wins}W`;
        const pts = document.createElement('span');
        pts.className = 'board-score';
        pts.textContent = String(r.points);
        row.append(rank, nameWrap, detail, pts);
        els.drawerSeasonList.appendChild(row);
      });
    } else {
      Array.from(els.drawerSeasonList.children).forEach((row, idx) => {
        const r = seasonRows[idx];
        if (!r) return;
        row.classList.toggle('offline', !r.online);
        const detail = row.querySelector('.season-detail');
        const pts = row.querySelector('.board-score');
        if (detail) detail.textContent = r.fastestCatchSec != null ? `Best ${r.fastestCatchSec}s` : `${r.wins}W`;
        if (pts) pts.textContent = String(r.points);
      });
    }
  }
}

function renderMiniView() {
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
    els.miniTeamLabel.textContent = myActor?.team || 'SPECTATE';
    els.miniStatus.textContent = game.phase === 'HIDING' ? 'Hiding phase…' : 'Hunt in progress';
  } else {
    els.miniTeamLabel.textContent = `Game ${game.season}`;
    els.miniTimer.textContent = `R${game.round}`;
    els.miniStatus.textContent = game.phase === 'LOBBY' ? 'In lobby' : 'Round ended';
  }
}

// --- Local Player Actions ---
function requestClaimSlot(team, slotIndex) {
  if (isOwner()) {
    handleClaimSlot(state.me?.id, team, slotIndex);
  } else {
    const owner = getOwnerParticipant();
    if (owner) bridge.sendTcp(owner.id, { type: 'CLAIM_SLOT', team, slotIndex });
  }
}

function triggerDisguiseCycle() {
  if (game.phase !== 'HIDING' && game.phase !== 'SEEKING') return;
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (!myActor || myActor.team !== 'HIDER' || !myActor.alive) return;

  const mapDef = engine.getMap();
  const room = getRoomAt(mapDef, myActor.x, myActor.y);
  const nextProp = nextRoomPropId(room, myActor.propId);
  myActor.propId = nextProp;

  engine.addBurst(myActor.x, myActor.y, '#38bdf8', 10, 70);
  audio.playDisguisePoof();
  els.disguiseLabel.textContent = getPropSpec(nextProp).label;
  engine.applyRemoteTelemetry(myActor.id, myActor, !myActor.moving);

  sendTcpStopOrState(myActor);
}

function triggerLockToggle() {
  if (game.phase !== 'HIDING' && game.phase !== 'SEEKING') return;
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (!myActor || myActor.team !== 'HIDER' || !myActor.alive) return;

  myActor.locked = !myActor.locked;
  if (myActor.locked) {
    myActor.facing = Math.round(myActor.facing / (Math.PI / 2)) * (Math.PI / 2);
    myActor.moving = false;
  }

  audio.playLockToggle(myActor.locked);
  els.lockSvgUnlocked.hidden = Boolean(myActor.locked);
  els.lockSvgLocked.hidden = !myActor.locked;
  els.lockLabel.textContent = myActor.locked ? 'Locked' : 'Lock';
  els.lockBtn.classList.toggle('locked', myActor.locked);
  engine.applyRemoteTelemetry(myActor.id, myActor, !myActor.moving);

  sendTcpStopOrState(myActor);
}

function triggerTaunt() {
  if (game.phase !== 'SEEKING') return;
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (!myActor || myActor.team !== 'HIDER' || !myActor.alive) return;

  const now = performance.now();
  if (now - lastLocalTauntTs < TAUNT_COOLDOWN_MS) return;
  lastLocalTauntTs = now;

  if (isOwner()) {
    handleTauntAsOwner(myActor.id, game.roundToken);
  } else {
    const owner = getOwnerParticipant();
    if (owner) bridge.sendTcp(owner.id, { type: 'TAUNT', roundToken: game.roundToken });
  }
}

function triggerCheck() {
  if (game.phase !== 'SEEKING') return;
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (!myActor || myActor.team !== 'SEEKER' || !myActor.alive || myActor.stunMs > 0) return;

  const now = performance.now();
  if (now - lastLocalCheckTs < CHECK_COOLDOWN_MS) return;
  lastLocalCheckTs = now;

  audio.playCheckPulse();
  if (isOwner()) {
    handleCheckPropAsOwner(myActor.id, game.roundToken, myActor.x, myActor.y);
  } else {
    const owner = getOwnerParticipant();
    if (owner) {
      bridge.sendTcp(owner.id, {
        type: 'CHECK_PROP',
        roundToken: game.roundToken,
        x: Math.round(myActor.x * 10) / 10,
        y: Math.round(myActor.y * 10) / 10,
      });
    }
  }
}

function sendTcpStopOrState(actor) {
  const targets = otherParticipantIds();
  if (!targets.length) return;
  bridge.sendTcp(targets, {
    type: 'MOVE_STOP',
    id: actor.id,
    round: game.roundToken,
    x: Math.round(actor.x * 10) / 10,
    y: Math.round(actor.y * 10) / 10,
    facing: Math.round(actor.facing * 100) / 100,
    propId: actor.propId,
    moving: Boolean(actor.moving),
    locked: actor.locked,
    ghostVisible: Boolean(actor.ghostVisible),
  });
}

// Privacy-safe cached DOM nameplates (Free4Talk profile iframes for other Hiders & active Ghosts)
const nameplateEls = new Map();

function clearNameplates() {
  for (const entry of nameplateEls.values()) {
    entry.el.remove();
  }
  nameplateEls.clear();
}

function syncNameplates() {
  const list = engine.getVisibleNameplates();
  if (!list.length || (game.phase !== 'HIDING' && game.phase !== 'SEEKING')) {
    for (const entry of nameplateEls.values()) {
      entry.el.hidden = true;
    }
    return;
  }

  const wrapRect = els.nameplatesLayer.getBoundingClientRect();
  const cRect = canvasEl.getBoundingClientRect();
  if (!cRect.width || !cRect.height) return;

  const offX = cRect.left - wrapRect.left;
  const offY = cRect.top - wrapRect.top;
  const visibleKeys = new Set();

  for (const np of list) {
    const key = np.isSelf ? '__self__' : String(np.id);
    visibleKeys.add(key);
    let entry = nameplateEls.get(key);
    if (!entry) {
      const tag = document.createElement('div');
      tag.className = 'nameplate-tag';
      if (np.isSelf) {
        tag.classList.add('self-tag');
        const span = document.createElement('span');
        span.className = 'self-name-pill';
        span.textContent = 'You';
        tag.appendChild(span);
      } else if (np.isBot) {
        const span = document.createElement('span');
        span.style.fontSize = '10px';
        span.style.fontWeight = '800';
        span.style.color = '#cbd5e1';
        span.textContent = `BOT ${np.botName || key}`;
        tag.appendChild(span);
      } else {
        const nameFrame = bridge.createProfileFrame('name', np.id, {
          fontSize: '10px',
          fontWeight: '700',
          color: '#eef2fa',
          textAlign: 'center',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        });
        nameFrame.className = 'profile-name';
        tag.appendChild(nameFrame);
      }
      els.nameplatesLayer.appendChild(tag);
      entry = { el: tag };
      nameplateEls.set(key, entry);
    }

    entry.el.classList.toggle('self-tag', Boolean(np.isSelf));
    entry.el.classList.toggle('ghost-tag', np.team === 'GHOST');
    entry.el.classList.toggle('seeker-tag', np.team === 'SEEKER');
    entry.el.hidden = false;
    entry.el.style.left = `${offX + (np.sx / VIEW_SIZE) * cRect.width}px`;
    entry.el.style.top = `${offY + (np.sy / VIEW_SIZE) * cRect.height}px`;
  }

  for (const [key, entry] of nameplateEls) {
    if (!visibleKeys.has(key)) entry.el.hidden = true;
  }

  // Place red X close button outside the top-right corner of the big map
  if (!els.mapCloseBtn.hidden) {
    const wrapRect2 = els.nameplatesLayer.getBoundingClientRect();
    const cRect2 = canvasEl.getBoundingClientRect();
    if (cRect2.width && cRect2.height) {
      const ov = engine.getOverviewRect();
      const ox2 = cRect2.left - wrapRect2.left;
      const oy2 = cRect2.top - wrapRect2.top;
      const rightEdge = ox2 + ((ov.offX + ov.mapW) / VIEW_SIZE) * cRect2.width;
      const topAbove = oy2 + ((ov.offY - 6) / VIEW_SIZE) * cRect2.height;
      els.mapCloseBtn.style.left = `${rightEdge}px`;
      els.mapCloseBtn.style.top = `${Math.max(28, topAbove)}px`;
    }
  }
}

// --- Frame Loop ---
function frame(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
  lastFrameTs = ts;

  // Combine keyboard and virtual joystick input
  let kx = (keysHeld.has('ArrowRight') || keysHeld.has('KeyD') ? 1 : 0) -
           (keysHeld.has('ArrowLeft') || keysHeld.has('KeyA') ? 1 : 0);
  let ky = (keysHeld.has('ArrowDown') || keysHeld.has('KeyS') ? 1 : 0) -
           (keysHeld.has('ArrowUp') || keysHeld.has('KeyW') ? 1 : 0);

  const vx = Math.abs(joyVecX) > 0.05 ? joyVecX : kx;
  const vy = Math.abs(joyVecY) > 0.05 ? joyVecY : ky;
  engine.setInputVector(vx, vy);

  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if ((game.phase === 'HIDING' || game.phase === 'SEEKING') && myActor) {
    const stepRes = engine.stepLocalPlayer(myActor, game.phase, dt, ts);

    // Send UDP ONLY while actively moving; send ONE reliable TCP stop when halting
    if (stepRes.moved) {
      wasMovingLastFrame = true;
      if (ts - lastUdpSendTs >= 88 && otherParticipantIds().length > 0) {
        lastUdpSendTs = ts;
        bridge.sendUdp(otherParticipantIds(), {
          type: 'MOVE',
          id: myActor.id,
          round: game.roundToken,
          x: Math.round(myActor.x * 10) / 10,
          y: Math.round(myActor.y * 10) / 10,
          facing: Math.round(myActor.facing * 100) / 100,
          propId: myActor.propId,
          moving: true,
          locked: myActor.locked,
          ghostVisible: Boolean(myActor.ghostVisible),
        });
      }
    } else if (wasMovingLastFrame) {
      wasMovingLastFrame = false;
      sendTcpStopOrState(myActor);
    }

    // Update live HUD values cleanly
    const remSec = Math.max(0, (clientPhaseEndPerf - ts) / 1000);
    const timeStr = formatTimeSec(remSec);
    els.hudPhaseLabel.textContent = game.phase === 'HIDING' ? 'HIDE' : 'SEEK';
    els.hudTimer.textContent = timeStr;
    els.miniTimer.textContent = timeStr;

    const allActors = Object.values(game.actors);
    const totalHiders = allActors.filter((a) => a.initialTeam === 'HIDER').length;
    const aliveHiders = allActors.filter((a) => a.team === 'HIDER' && a.alive).length;
    els.hudAlive.textContent = `${aliveHiders}/${totalHiders}`;
    els.hudScore.textContent = String(myActor.roundPoints || 0);

    els.hudTeamPill.textContent = myActor.team;
    els.hudTeamPill.className = `hud-pill ${myActor.team === 'SEEKER' ? 'seeker' : myActor.team === 'HIDER' ? 'hider' : 'ghost'}`;

    // Phase / Stun / Taunt Cooldown labels
    if (myActor.stunMs > 0) {
      els.phaseBanner.hidden = false;
      els.phaseBanner.className = 'phase-banner danger';
      els.phaseBanner.textContent = `Stunned ${(myActor.stunMs / 1000).toFixed(1)}s`;
      els.checkBtn.disabled = true;
    } else if (game.phase === 'HIDING') {
      els.phaseBanner.hidden = false;
      els.phaseBanner.className = 'phase-banner';
      els.phaseBanner.textContent = myActor.team === 'SEEKER'
        ? `Base locked · Release in ${Math.ceil(remSec)}s`
        : `Hide before Seekers release (${Math.ceil(remSec)}s)`;
    } else if (myActor.locked && myActor.team === 'HIDER') {
      els.phaseBanner.hidden = false;
      els.phaseBanner.className = 'phase-banner';
      els.phaseBanner.textContent = 'Locked in place (L to move)';
    } else {
      els.phaseBanner.hidden = true;
    }

    if (myActor.team === 'SEEKER') {
      els.checkBtn.disabled = game.phase !== 'SEEKING' || myActor.stunMs > 0;
    } else if (myActor.team === 'HIDER') {
      const tauntLeft = Math.ceil((TAUNT_COOLDOWN_MS - (ts - lastLocalTauntTs)) / 1000);
      if (game.phase === 'SEEKING' && tauntLeft > 0) {
        els.tauntBtn.disabled = true;
        els.tauntLabel.textContent = `${tauntLeft}s`;
      } else {
        els.tauntBtn.disabled = game.phase !== 'SEEKING';
        els.tauntLabel.textContent = 'Taunt';
      }
    }
  } else {
    els.phaseBanner.hidden = true;
  }

  if (isOwner()) {
    stepOwnerSimulation(dt, ts);
    if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
      // Keep OWNER's visual actor targets synchronized for bots
      for (const [id, actor] of Object.entries(game.actors)) {
        if (actor.isBot) {
          engine.applyRemoteTelemetry(id, actor, !actor.moving);
        }
      }
    }
  }

  engine.stepVisuals(dt, state.me?.id, ts);
  engine.render(game, state.me?.id);
  syncNameplates();
  requestAnimationFrame(frame);
}

// --- Disconnect & Host Transfer Recovery ---
function handleParticipantsChanged() {
  const { nowOwner, promoted } = reconcileRole();

  if (!nowOwner) {
    maybeSendHello();
    renderAll();
    return;
  }

  if (promoted) {
    // Promoted mid-match: anchor remaining time from our local client timer
    if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
      const rem = Math.max(1500, Math.round(clientPhaseEndPerf - performance.now()));
      clientPhaseEndPerf = performance.now() + rem;
      game.remainingMs = rem;
      if (game.phase === 'SEEKING') {
        ownerSeekStartPerf = performance.now() - (game.seekElapsedMs || 0);
      }
      // Rebuild OWNER metadata for remaining actors
      ownerPlayerMeta.clear();
      botMemory.clear();
      const mapDef = engine.getMap();
      for (const [id, actor] of Object.entries(game.actors)) {
        if (actor.isBot) {
          initBotMemory(id, actor.team, mapDef);
        } else {
          ownerPlayerMeta.set(id, {
            nextCheckAt: 0,
            nextTauntAt: 0,
            nextSqueakAt: performance.now() + 9000 + Math.random() * 8000,
          });
        }
      }
    }
    game.notice = 'New host took over!';
  }

  if (game.phase === 'LOBBY') {
    syncSlotsWithRoster();
    const ownerNotice = game.notice;
    if (state.ready || promoted) broadcastState();
    else game.notice = '';
    if (ownerNotice) showNotice(ownerNotice, 3500);
    renderAll();
    return;
  }

  if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
    // Cleanly handle departed players mid-round
    let changed = false;
    for (const [id, actor] of Object.entries(game.actors)) {
      if (actor.isBot) continue;
      if (!isOnlineId(id)) {
        delete game.actors[id];
        ownerPlayerMeta.delete(id);
        changed = true;
      }
    }

    const actorsList = Object.values(game.actors);
    const activeSeekers = actorsList.filter((a) => a.team === 'SEEKER' && a.alive).length;
    const activeHiders = actorsList.filter((a) => a.team === 'HIDER' && a.alive).length;

    if (activeSeekers === 0 || activeHiders === 0) {
      if (promoted) {
        game.phase = 'LOBBY';
        game.actors = {};
        syncSlotsWithRoster();
        game.notice = 'Previous host left — returned to lobby cleanly.';
        broadcastState(true);
        return;
      }
      if (activeHiders === 0) {
        endRound('SEEKERS', 'Remaining Hiders left the room!');
        return;
      }
      if (activeSeekers === 0) {
        endRound('HIDERS', 'All Seekers left the room!');
        return;
      }
    }

    if (changed || promoted) {
      const ownerNotice = game.notice;
      engine.syncActorsFromGame(game.actors, state.me?.id);
      broadcastState();
      if (ownerNotice) showNotice(ownerNotice, 3500);
    }
  } else if (promoted) {
    const ownerNotice = game.notice;
    broadcastState();
    if (ownerNotice) showNotice(ownerNotice, 3500);
  }

  renderAll();
}

// --- Free4Talk Bridge Wiring ---
bridge.on('me', (evt) => {
  const nextMe = normalizeMe(evt?.data);
  if (!nextMe) return;
  state.me = nextMe;
  handleParticipantsChanged();
});

bridge.on('participants', (evt) => {
  state.participants = normalizeParticipants(evt?.data);
  handleParticipantsChanged();
});

bridge.on('displayMode', (evt) => {
  state.displayMode = evt?.data === 'MINIMIZED' ? 'MINIMIZED' : 'NORMAL';
  const minimized = state.displayMode === 'MINIMIZED';
  document.body.classList.toggle('is-minimized', minimized);
  audio.setHostMuted(minimized);
  if (minimized) releaseAllInputs();
});

bridge.on('ready', () => {
  state.ready = true;
  const { nowOwner } = reconcileRole();
  if (nowOwner) {
    syncSlotsWithRoster();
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

  // Late-joiner / host-transfer catch-up
  if (data.type === 'HELLO' && isOwner()) {
    if (game.phase === 'LOBBY') syncSlotsWithRoster();
    else if ((game.phase === 'HIDING' || game.phase === 'SEEKING') && !game.actors[from]) {
      // Mid-match late joiner enters as Ghost Spectator
      const mapDef = engine.getMap();
      game.actors[from] = {
        id: from,
        isBot: false,
        botName: '',
        team: 'GHOST',
        initialTeam: 'GHOST',
        alive: false,
        x: mapDef.width / 2,
        y: mapDef.height / 2,
        facing: 0,
        propId: 'chair',
        locked: false,
        moving: false,
        ghostVisible: false,
        stunMs: 0,
        catches: 0,
        taunts: 0,
        roundPoints: 0,
      };
      ensureSeasonEntry(from, false);
    }
    bridge.sendTcp(from, { type: 'SYNC', state: publicSnapshot() });
    broadcastState();
    renderAll();
    return;
  }

  if (
    (data.type === 'SYNC' || data.type === 'STATE' || data.type === 'START_ROUND' || data.type === 'PHASE_SEEK' || data.type === 'ROUND_END') &&
    fromOwner &&
    data.state
  ) {
    hasSyncedFromOwner = true;
    lastHelloOwnerId = from;
    applySnapshot(data.state, false);
    return;
  }

  if (data.type === 'CLAIM_SLOT' && isOwner()) {
    handleClaimSlot(from, data.team, Number(data.slotIndex));
    return;
  }

  if (data.type === 'CHECK_PROP' && isOwner()) {
    handleCheckPropAsOwner(from, data.roundToken, data.x, data.y);
    return;
  }

  if (data.type === 'TAUNT' && isOwner()) {
    handleTauntAsOwner(from, data.roundToken);
    return;
  }

  // Movement telemetry (UDP MOVE or TCP MOVE_STOP)
  if ((data.type === 'MOVE' || data.type === 'MOVE_STOP') && Number(data.round) === game.roundToken) {
    const isBotPacket = fromOwner && typeof data.id === 'string' && data.id.startsWith('bot-');
    const actorId = isBotPacket ? data.id : from;
    const actor = game.actors[actorId];
    if (actor) {
      const prevProp = actor.propId;
      const recentlyTeleported = actor._teleportedAt && performance.now() - actor._teleportedAt < 400;
      if (Number.isFinite(data.x) && Number.isFinite(data.y)) {
        const jumpDist = Math.hypot(data.x - actor.x, data.y - actor.y);
        if (!recentlyTeleported || jumpDist < 160) {
          actor.x = data.x;
          actor.y = data.y;
        }
      }
      if (Number.isFinite(data.facing)) actor.facing = data.facing;
      if (data.propId) {
        actor.propId = data.propId;
        if (prevProp && data.propId !== prevProp && actor.team === 'HIDER' && actor.alive) {
          engine.addBurst(actor.x, actor.y, '#38bdf8', 10, 65);
        }
      }
      actor.moving = Boolean(data.moving);
      actor.locked = Boolean(data.locked);
      if (data.ghostVisible != null) actor.ghostVisible = Boolean(data.ghostVisible);
      engine.applyRemoteTelemetry(actorId, actor, data.type === 'MOVE_STOP' && !actor.moving);
    }
    return;
  }

  if (data.type === 'CATCH_EVENT' && fromOwner) {
    applyCatchEvent(data);
    return;
  }
  if (data.type === 'PENALTY_EVENT' && fromOwner) {
    applyPenaltyEvent(data);
    return;
  }
  if (data.type === 'CHECK_WHIFF' && fromOwner) {
    applyWhiffEvent(data);
    return;
  }
  if (data.type === 'TAUNT_EVENT' && fromOwner) {
    applyTauntEvent(data);
    return;
  }
  if (data.type === 'SQUEAK_EVENT' && fromOwner) {
    applySqueakEvent(data);
    return;
  }

  if (data.type === 'REACT' && typeof data.emoji === 'string') {
    if ((game.phase === 'HIDING' || game.phase === 'SEEKING' || game.phase === 'ROUND_END') && ALLOWED_EMOJIS.includes(data.emoji)) {
      if (reactionsEnabled) {
        showReaction(data.emoji);
        audio.playReact();
      }
    }
  }
});

// --- UI & Input Wiring ---
els.mapSelect.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  game.mapId = MAP_OPTIONS[els.mapSelect.value] ? els.mapSelect.value : 'MEDIUM';
  game.hideSeconds = MAP_OPTIONS[game.mapId].hideSeconds;
  engine.loadMap(game.mapId, game.seed);
  broadcastState();
  renderAll();
});

els.rerollSeedBtn.addEventListener('click', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  game.seed = Math.floor(Math.random() * 89999) + 10000;
  engine.loadMap(game.mapId, game.seed);
  broadcastState();
  renderAll();
});

els.timerSelect.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  game.seekSeconds = Number(els.timerSelect.value) || 180;
  broadcastState();
  renderAll();
});

els.seekerSlotsSelect.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  const next = clampSlotCounts(els.seekerSlotsSelect.value, game.hiderSlots, 'SEEKER');
  game.seekerSlots = next.seekerSlots;
  game.hiderSlots = next.hiderSlots;
  syncSlotsWithRoster();
  broadcastState();
  renderAll();
});

els.hiderSlotsSelect.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  const next = clampSlotCounts(game.seekerSlots, els.hiderSlotsSelect.value, 'HIDER');
  game.seekerSlots = next.seekerSlots;
  game.hiderSlots = next.hiderSlots;
  syncSlotsWithRoster();
  broadcastState();
  renderAll();
});

els.infectionToggle.addEventListener('change', () => {
  if (!isOwner() || game.phase !== 'LOBBY') return;
  game.infectionMode = Boolean(els.infectionToggle.checked);
  broadcastState();
  renderAll();
});

els.autoFillBtn.addEventListener('click', () => autoFillLobby(false));
els.startRoundBtn.addEventListener('click', buildRoundActorsAndStart);

els.playAgainBtn.addEventListener('click', () => {
  if (!isOwner()) return;
  game.seed = Math.floor(Math.random() * 89999) + 10000;
  buildRoundActorsAndStart();
});
els.seasonPlayBtn.addEventListener('click', () => {
  if (!isOwner()) return;
  game.seed = Math.floor(Math.random() * 89999) + 10000;
  buildRoundActorsAndStart();
});

els.rotateSeekersBtn.addEventListener('click', rotateSeekersAndStart);
els.seasonRotateBtn.addEventListener('click', rotateSeekersAndStart);

function returnToLobby() {
  if (!isOwner()) return;
  game.phase = 'LOBBY';
  game.actors = {};
  game.roundSummary = null;
  game.notice = '';
  syncSlotsWithRoster();
  broadcastState(true);
}

function startNewSeason() {
  if (!isOwner()) return;
  game.season++;
  game.round = 0;
  game.seasonStats = {};
  game.actors = {};
  game.roundSummary = null;
  game.phase = 'LOBBY';
  game.notice = `Started Game ${game.season}!`;
  syncSlotsWithRoster();
  broadcastState(true);
}

els.backLobbyBtn.addEventListener('click', returnToLobby);
els.seasonLobbyBtn.addEventListener('click', returnToLobby);
els.viewSeasonBtn.addEventListener('click', () => {
  if (!isOwner()) return;
  game.phase = 'SEASON_SUMMARY';
  broadcastState(true);
});
els.newSeasonBtn.addEventListener('click', startNewSeason);
els.drawerNewSeasonBtn.addEventListener('click', startNewSeason);

// Ghost Camera Buttons
els.camPrevBtn.addEventListener('click', () => {
  cycleGhostTarget(-1);
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (myActor && (myActor.team === 'GHOST' || !myActor.alive)) {
    myActor.ghostVisible = false;
    engine.applyRemoteTelemetry(myActor.id, myActor, true);
    sendTcpStopOrState(myActor);
  }
});
els.camNextBtn.addEventListener('click', () => {
  cycleGhostTarget(1);
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (myActor && (myActor.team === 'GHOST' || !myActor.alive)) {
    myActor.ghostVisible = false;
    engine.applyRemoteTelemetry(myActor.id, myActor, true);
    sendTcpStopOrState(myActor);
  }
});

// Spectator Reactions
els.reactBar.querySelectorAll('.react-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const now = performance.now();
    if (now - lastReactTs < 260) return;
    lastReactTs = now;
    const emoji = btn.dataset.emoji;
    if (!ALLOWED_EMOJIS.includes(emoji)) return;
    btn.classList.add('pop');
    setTimeout(() => btn.classList.remove('pop'), 140);
    showReaction(emoji);
    audio.playReact();
    bridge.sendTcp(otherParticipantIds(), { type: 'REACT', emoji });
  });
});

// Action Pad Buttons (Pointer events with preventDefault for crisp mobile taps)
function bindTapButton(btn, fn) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!btn.disabled) fn();
  });
}
bindTapButton(els.disguiseBtn, triggerDisguiseCycle);
bindTapButton(els.lockBtn, triggerLockToggle);
bindTapButton(els.tauntBtn, triggerTaunt);
bindTapButton(els.checkBtn, triggerCheck);

// Virtual Joystick (touch-action: none, pointer capture)
const JOY_MAX_R = 30;
function updateJoystickFromEvent(e) {
  const rect = els.joystickBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > JOY_MAX_R) {
    dx = (dx / dist) * JOY_MAX_R;
    dy = (dy / dist) * JOY_MAX_R;
  }
  joyVecX = dx / JOY_MAX_R;
  joyVecY = dy / JOY_MAX_R;
  els.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function resetJoystick() {
  joyPointerId = null;
  joyVecX = 0;
  joyVecY = 0;
  els.joystickKnob.style.transform = 'translate(0px, 0px)';
}

els.joystickZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joyPointerId = e.pointerId;
  els.joystickZone.setPointerCapture?.(e.pointerId);
  updateJoystickFromEvent(e);
});

els.joystickZone.addEventListener('pointermove', (e) => {
  if (joyPointerId !== e.pointerId) return;
  e.preventDefault();
  updateJoystickFromEvent(e);
});

els.joystickZone.addEventListener('pointerup', (e) => {
  if (joyPointerId === e.pointerId) {
    els.joystickZone.releasePointerCapture?.(e.pointerId);
    resetJoystick();
  }
});

els.joystickZone.addEventListener('pointercancel', (e) => {
  if (joyPointerId === e.pointerId) resetJoystick();
});

function toggleBigMap(forceState = null) {
  if (game.phase !== 'HIDING' && game.phase !== 'SEEKING') return;
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (!myActor) return;

  if (myActor.team === 'HIDER' && myActor.alive) {
    const next = forceState != null ? Boolean(forceState) : !engine.isHiderMapOpen();
    engine.setHiderMapOpen(next);
    if (next) releaseAllInputs();
    renderAll();
    return;
  }

  if (myActor.team === 'GHOST' || !myActor.alive) {
    const cam = engine.getGhostCameraState();
    const open = cam.mode === 'ALL';
    const nextOpen = forceState != null ? Boolean(forceState) : !open;
    if (nextOpen) {
      engine.setGhostCameraMode('ALL');
      releaseAllInputs();
    } else {
      engine.setGhostCameraMode('FOLLOW', cam.followId);
      ensureValidGhostTarget();
    }
    myActor.ghostVisible = false;
    engine.applyRemoteTelemetry(myActor.id, myActor, true);
    sendTcpStopOrState(myActor);
    renderAll();
  }
}

els.mapCloseBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  toggleBigMap(false);
});

// Clicking/tapping directly on the corner minimap opens the big map for both Hiders and Ghosts
canvasEl.addEventListener('pointerdown', (e) => {
  if (game.phase !== 'HIDING' && game.phase !== 'SEEKING') return;
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  if (!myActor) return;
  const isHider = myActor.team === 'HIDER' && myActor.alive;
  const isGhost = myActor.team === 'GHOST' || !myActor.alive;
  if (!isHider && !isGhost) return;

  // When big map is already open, use the attached Close button (or M) rather than minimap bounds
  if (isHider && engine.isHiderMapOpen()) return;
  if (isGhost && engine.getGhostCameraState().mode === 'ALL') return;

  const rect = canvasEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const cx = ((e.clientX - rect.left) / rect.width) * VIEW_SIZE;
  const cy = ((e.clientY - rect.top) / rect.height) * VIEW_SIZE;
  const mm = engine.getMinimapRect();
  if (cx >= mm.ox - 6 && cx <= mm.ox + mm.mmW + 6 && cy >= mm.oy - 6 && cy <= mm.oy + mm.mmH + 6) {
    e.preventDefault();
    toggleBigMap(true);
  }
});

// Show pointer cursor when hovering the clickable minimap for Hiders & Ghosts
canvasEl.addEventListener('pointermove', (e) => {
  if (game.phase !== 'HIDING' && game.phase !== 'SEEKING') {
    canvasEl.style.cursor = 'default';
    return;
  }
  const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
  const canOpen =
    myActor &&
    ((myActor.team === 'HIDER' && myActor.alive && !engine.isHiderMapOpen()) ||
     ((myActor.team === 'GHOST' || !myActor.alive) && engine.getGhostCameraState().mode !== 'ALL'));
  if (!canOpen) {
    canvasEl.style.cursor = 'default';
    return;
  }
  const rect = canvasEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const cx = ((e.clientX - rect.left) / rect.width) * VIEW_SIZE;
  const cy = ((e.clientY - rect.top) / rect.height) * VIEW_SIZE;
  const mm = engine.getMinimapRect();
  const over = cx >= mm.ox - 6 && cx <= mm.ox + mm.mmW + 6 && cy >= mm.oy - 6 && cy <= mm.oy + mm.mmH + 6;
  canvasEl.style.cursor = over ? 'pointer' : 'default';
});

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
    if (game.phase === 'HIDING' || game.phase === 'SEEKING') e.preventDefault();
    keysHeld.add(e.code);
  } else if (e.code === 'KeyE' || e.code === 'Space') {
    if (game.phase === 'HIDING' || game.phase === 'SEEKING') {
      e.preventDefault();
      const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
      if (myActor?.team === 'SEEKER') triggerCheck();
      else if (myActor?.team === 'HIDER' && !engine.isHiderMapOpen()) triggerDisguiseCycle();
    }
  } else if (e.code === 'KeyL') {
    const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
    if (myActor?.team === 'HIDER' && !engine.isHiderMapOpen()) triggerLockToggle();
  } else if (e.code === 'KeyT') {
    const myActor = state.me?.id != null ? game.actors[state.me.id] : null;
    if (myActor?.team === 'HIDER' && !engine.isHiderMapOpen()) triggerTaunt();
  } else if (e.code === 'KeyM') {
    toggleBigMap();
  }
});

window.addEventListener('keyup', (e) => {
  keysHeld.delete(e.code);
});

function releaseAllInputs() {
  keysHeld.clear();
  resetJoystick();
  engine.setInputVector(0, 0);
}

window.addEventListener('blur', releaseAllInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAllInputs();
});

// Lobby Setting Info (! buttons) & How to Play Modal
const LOBBY_SETTING_INFO = {
  map: {
    title: 'Map Layout & Hiding Time',
    text: 'Small (Studio Flat, 3 rooms, 15s hide) is great for 1v1–4 players. Medium (Cozy Cafe, 4 rooms, 15s hide) fits 4–6 players. Large (Office Mansion, 6 rooms, 20s hide) is built for 5–10 players.',
  },
  seed: {
    title: 'Map Seed & Re-roll',
    text: 'This shared number deterministically places and shuffles all static room props across every player’s screen without extra network lag. Same seed = exact same room layout; click Re-roll for a fresh prop layout.',
  },
  timer: {
    title: 'Seek Time & Wrong-Prop Penalty',
    text: 'Sets how long Seekers have to find all Hiders (1m, 3m, 5m, or 10m). Checking a real static prop subtracts time (-3s on 1m, -8s on 3m, -12s on 5m, -20s on 10m) and stuns only that Seeker for 1.8s.',
  },
  seekers: {
    title: 'Open Seeker Slots (1–5)',
    text: 'How many players can join the Seeker team (up to 5, sharing the 10-player cap). In Solo Practice (1 human), AI Seeker bots fill these slots if you play as Hider.',
  },
  hiders: {
    title: 'Open Hider Slots (1–9)',
    text: 'How many players can join the Hider team (up to 9, sharing the 10-player cap). In Solo Practice (1 human), AI Hider bots fill these slots if you play as Seeker.',
  },
  infection: {
    title: 'Infection Mode',
    text: 'When ON, caught Hiders respawn at the Seeker Base as Seekers to help hunt the remaining Hiders (great for longer 5m/10m games). When OFF, caught Hiders become Ghost Spectators.',
  },
};

let pinnedInfoKey = null;
let hoverInfoKey = null;
let hoverHideTimer = null;

function positionFloatingInfo(anchorBtn) {
  const container = els.lobbyInfoBox.parentElement;
  if (!container || !anchorBtn) return;
  const cRect = container.getBoundingClientRect();
  const pRect = els.lobbyPanel.getBoundingClientRect();
  const bRect = anchorBtn.getBoundingClientRect();
  const boxH = els.lobbyInfoBox.offsetHeight || 68;
  const spaceBelow = pRect.bottom - bRect.bottom;

  if (spaceBelow >= boxH + 8 || bRect.top - pRect.top < boxH + 10) {
    els.lobbyInfoBox.style.top = `${Math.max(0, bRect.bottom - cRect.top + 6)}px`;
  } else {
    els.lobbyInfoBox.style.top = `${bRect.top - cRect.top - boxH - 6}px`;
  }
}

function renderLobbyInfoBox(anchorBtn = null) {
  const key = pinnedInfoKey || hoverInfoKey;
  if (!key) {
    els.lobbyInfoBox.hidden = true;
    els.lobbyPanel.querySelectorAll('.info-btn').forEach((b) => b.classList.remove('active'));
    return;
  }
  const info = LOBBY_SETTING_INFO[key];
  if (!info) return;
  els.lobbyInfoTitle.textContent = info.title;
  els.lobbyInfoText.textContent = info.text;
  els.lobbyInfoBox.hidden = false;
  const targetBtn =
    anchorBtn || els.lobbyPanel.querySelector(`.info-btn[data-info="${key}"]`);
  positionFloatingInfo(targetBtn);
  els.lobbyPanel.querySelectorAll('.info-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.info === key);
  });
}

els.lobbyPanel.querySelectorAll('.info-btn').forEach((btn) => {
  btn.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || pinnedInfoKey) return;
    if (hoverHideTimer) {
      clearTimeout(hoverHideTimer);
      hoverHideTimer = null;
    }
    hoverInfoKey = btn.dataset.info;
    renderLobbyInfoBox(btn);
  });
  btn.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse' || pinnedInfoKey) return;
    hoverHideTimer = setTimeout(() => {
      hoverInfoKey = null;
      renderLobbyInfoBox();
    }, 110);
  });
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const key = btn.dataset.info;
    pinnedInfoKey = pinnedInfoKey === key ? null : key;
    hoverInfoKey = null;
    renderLobbyInfoBox(btn);
  });
});

els.lobbyInfoBox.addEventListener('pointerenter', () => {
  if (hoverHideTimer) {
    clearTimeout(hoverHideTimer);
    hoverHideTimer = null;
  }
});
els.lobbyInfoBox.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'mouse' || pinnedInfoKey) return;
  hoverInfoKey = null;
  renderLobbyInfoBox();
});

document.addEventListener('click', (e) => {
  if (!pinnedInfoKey) return;
  if (els.lobbyInfoBox.contains(e.target) || e.target.closest?.('.info-btn')) return;
  pinnedInfoKey = null;
  hoverInfoKey = null;
  renderLobbyInfoBox();
});

els.lobbyInfoCloseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  pinnedInfoKey = null;
  hoverInfoKey = null;
  renderLobbyInfoBox();
});

els.howToPlayBtn.addEventListener('click', () => {
  els.guideModal.hidden = false;
});
els.closeGuideBtn.addEventListener('click', () => {
  els.guideModal.hidden = true;
});
els.guideModal.addEventListener('click', (e) => {
  if (e.target === els.guideModal) els.guideModal.hidden = true;
});

// Drawer, Reaction Visibility & Mute UI
els.rosterToggleBtn.addEventListener('click', () => els.drawer.classList.toggle('open'));
els.drawerCloseBtn.addEventListener('click', () => els.drawer.classList.remove('open'));
els.reactToggleBtn.addEventListener('click', () => {
  reactionsEnabled = !reactionsEnabled;
  els.reactToggleBtn.textContent = reactionsEnabled ? 'React: On' : 'React: Off';
  els.reactToggleBtn.classList.toggle('is-off', !reactionsEnabled);
  els.reactToggleBtn.setAttribute('aria-pressed', String(reactionsEnabled));
  els.reactionLayer.hidden = !reactionsEnabled;
  if (!reactionsEnabled) {
    els.reactionLayer.innerHTML = '';
  }
});
els.muteBtn.addEventListener('click', () => {
  const muted = audio.toggleUserMute();
  els.muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
});

// Init map preview & start loop
engine.loadMap(game.mapId, game.seed);
renderAll();
bridge.ready();
requestAnimationFrame(frame);
