export function createAudioManager() {
  let ctx = null;
  let masterGain = null;
  let mutedByHost = false;
  let mutedByUser = false;
  const mediaElements = new Set();

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = isMuted() ? 0 : 1;
      masterGain.connect(ctx.destination);
    }
    return ctx;
  }

  function isMuted() {
    return mutedByHost || mutedByUser;
  }

  function applyMuteState() {
    const muted = isMuted();
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
    }
    if (ctx) {
      if (muted && ctx.state === 'running') ctx.suspend().catch(() => {});
      if (!muted && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
    for (const el of mediaElements) {
      el.muted = muted;
    }
  }

  return {
    isMuted,
    setHostMuted(flag) {
      mutedByHost = Boolean(flag);
      applyMuteState();
    },
    toggleUserMute() {
      mutedByUser = !mutedByUser;
      applyMuteState();
      return mutedByUser;
    },
    registerMediaElement(el) {
      mediaElements.add(el);
      el.muted = isMuted();
    },
    playChime(freq = 660, duration = 0.14) {
      if (isMuted()) return;
      const audio = ensureContext();
      if (!audio) return;
      if (audio.state === 'suspended') audio.resume().catch(() => {});

      const osc = audio.createOscillator();
      const env = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.08, audio.currentTime);
      env.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);

      osc.connect(env);
      env.connect(masterGain);
      osc.start();
      osc.stop(audio.currentTime + duration);
    },
  };
}
