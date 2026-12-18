export const state = {
  me: null,               // { id, role: 'OWNER' | 'GUEST' }
  participants: [],       // [{ id, role }]
  displayMode: 'NORMAL',  // 'NORMAL' | 'MINIMIZED'
  ready: false,
};

export function isOwner() {
  return state.me?.role === 'OWNER';
}

export function otherParticipantIds() {
  return state.participants
    .map((p) => p.id)
    .filter((id) => id && id !== state.me?.id);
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
