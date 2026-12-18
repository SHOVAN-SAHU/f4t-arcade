import { createF4TBridge } from './f4t-bridge.js';
import { createAudioManager } from './audio.js';
import { state, isOwner, otherParticipantIds } from './state.js';

const bridge = createF4TBridge();
const audio = createAudioManager();

const roleTag = document.getElementById('roleTag');
const statusLine = document.getElementById('statusLine');
const ownerHint = document.getElementById('ownerHint');
const playersGrid = document.getElementById('playersGrid');
const pingBtn = document.getElementById('pingBtn');
const muteBtn = document.getElementById('muteBtn');

const cardMap = new Map();

function updateRoleUI() {
  const role = state.me?.role || '—';
  roleTag.textContent = role;
  roleTag.classList.toggle('owner', role === 'OWNER');
  ownerHint.hidden = !isOwner();
}

function syncPlayerCards() {
  const activeIds = new Set(state.participants.map((p) => p.id));

  for (const [id, entry] of cardMap) {
    if (!activeIds.has(id)) {
      entry.card.remove();
      cardMap.delete(id);
    }
  }

  for (const p of state.participants) {
    let entry = cardMap.get(p.id);
    if (!entry) {
      const card = document.createElement('article');
      card.className = 'player-card';

      const avatar = bridge.createProfileFrame('avatar', p.id, {
        width: '40px',
        height: '40px',
      });
      avatar.className = 'profile-avatar';

      const name = bridge.createProfileFrame('name', p.id, {
        fontSize: '13px',
        fontWeight: '600',
        color: '#eef0f6',
        textAlign: 'center',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      });
      name.className = 'profile-name';

      const badge = document.createElement('span');
      badge.className = 'tag';

      card.append(avatar, name, badge);
      playersGrid.appendChild(card);
      entry = { card, badge };
      cardMap.set(p.id, entry);
    }

    entry.badge.textContent = p.id === state.me?.id ? `${p.role} (You)` : p.role;
    entry.badge.classList.toggle('owner', p.role === 'OWNER');
  }

  if (state.ready) {
    statusLine.textContent = `${state.participants.length} player(s) in session`;
  }
}

function flashCard(id) {
  const entry = cardMap.get(id);
  if (!entry) return;
  entry.card.classList.add('pinged');
  setTimeout(() => entry.card.classList.remove('pinged'), 450);
}

// Register all listeners BEFORE calling bridge.ready()
bridge.on('me', ({ data }) => {
  state.me = data;
  updateRoleUI();
  syncPlayerCards();
});

bridge.on('participants', ({ data }) => {
  state.participants = Array.isArray(data) ? data : [];
  syncPlayerCards();
});

bridge.on('displayMode', ({ data }) => {
  state.displayMode = data === 'MINIMIZED' ? 'MINIMIZED' : 'NORMAL';
  const minimized = state.displayMode === 'MINIMIZED';
  document.body.classList.toggle('is-minimized', minimized);
  audio.setHostMuted(minimized);
});

bridge.on('ready', () => {
  state.ready = true;
  pingBtn.disabled = false;
  statusLine.textContent = `${state.participants.length} player(s) in session`;
});

bridge.on('message', ({ from, data }) => {
  if (!data || typeof data !== 'object') return;
  // Always trust `from` from Free4Talk, never an ID inside `data`
  if (data.type === 'PING') {
    flashCard(from);
    audio.playChime(740, 0.12);
    statusLine.textContent = `Ping received from ${from}`;
  }
});

pingBtn.addEventListener('click', () => {
  const targets = otherParticipantIds();
  bridge.sendTcp(targets, { type: 'PING' });
  audio.playChime(520, 0.1);
  statusLine.textContent = targets.length
    ? `Sent ping to ${targets.length} player(s)`
    : 'No other players yet';
});

muteBtn.addEventListener('click', () => {
  const muted = audio.toggleUserMute();
  muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
});

bridge.ready();
