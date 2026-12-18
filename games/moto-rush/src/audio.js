// Clean audio manager stub — respects Free4Talk MINIMIZED auto-mute.
// Drop Web Audio oscillators / SFX buffers in here when you're ready.
export function createAudioManager() {
  let mutedByHost = false;
  let mutedByUser = true; // Flip to false once you add SFX

  function isMuted() {
    return mutedByHost || mutedByUser;
  }

  return {
    isMuted,
    setHostMuted(flag) {
      mutedByHost = Boolean(flag);
      if (mutedByHost) this.stopEngine();
    },
    toggleUserMute() {
      mutedByUser = !mutedByUser;
      if (mutedByUser) this.stopEngine();
      return mutedByUser;
    },
    // Hooks already called by main.js
    updateEngine(_speedNorm, _boosting) {},
    stopEngine() {},
    playCountdown(_step) {},
    playNearMiss(_combo) {},
    playCrash() {},
    playTurnStart() {},
    playNewBest() {},
  };
}
