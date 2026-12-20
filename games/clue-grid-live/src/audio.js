// Web Audio API synthesized sound effects — zero external audio dependencies.
// Respects Free4Talk MINIMIZED auto-mute and user mute toggle.

export function createAudioManager() {
  let ctx = null;
  let masterGain = null;
  let mutedByHost = false;
  let mutedByUser = false;

  function isMuted() {
    return mutedByHost || mutedByUser;
  }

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

  function applyMuteState() {
    const muted = isMuted();
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
    }
    if (ctx) {
      if (muted && ctx.state === 'running') ctx.suspend().catch(() => {});
      if (!muted && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
  }

  function tone({
    type = 'sine',
    freq = 440,
    endFreq = null,
    duration = 0.1,
    volume = 0.08,
    delay = 0,
  }) {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio || !masterGain) return;
    if (audio.state === 'suspended') audio.resume().catch(() => {});

    const start = audio.currentTime + delay;
    const stop = start + duration;

    const osc = audio.createOscillator();
    const env = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq != null && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), stop);
    }

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(volume, start + Math.min(0.012, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(start);
    osc.stop(stop + 0.01);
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
    playKeyTap() {
      tone({ type: 'triangle', freq: 540, endFreq: 340, duration: 0.032, volume: 0.045 });
    },
    playBackspace() {
      tone({ type: 'sine', freq: 300, endFreq: 210, duration: 0.032, volume: 0.04 });
    },
    playGreenMatch(greenCount = 1) {
      const steps = Math.min(3, Math.max(1, greenCount));
      const notes = [523.25, 659.25, 783.99];
      for (let i = 0; i < steps; i++) {
        tone({
          type: 'triangle',
          freq: notes[i],
          duration: 0.1,
          volume: 0.075,
          delay: i * 0.055,
        });
      }
    },
    playWrongSubmit() {
      tone({ type: 'triangle', freq: 210, endFreq: 165, duration: 0.09, volume: 0.07, delay: 0 });
      tone({ type: 'triangle', freq: 165, endFreq: 130, duration: 0.11, volume: 0.06, delay: 0.08 });
    },
    playWinChime() {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, idx) => {
        tone({
          type: 'sine',
          freq: f,
          duration: idx === chord.length - 1 ? 0.24 : 0.13,
          volume: 0.085,
          delay: idx * 0.07,
        });
      });
    },
    playTimeoutBuzz() {
      tone({ type: 'sawtooth', freq: 290, endFreq: 230, duration: 0.14, volume: 0.045, delay: 0 });
      tone({ type: 'sawtooth', freq: 220, endFreq: 145, duration: 0.22, volume: 0.045, delay: 0.15 });
    },
    playCountdown(step) {
      if (step > 0) {
        tone({ type: 'sine', freq: 440, duration: 0.085, volume: 0.07 });
      } else {
        tone({ type: 'triangle', freq: 880, duration: 0.17, volume: 0.09 });
      }
    },
    playHintChime() {
      tone({ type: 'triangle', freq: 587.33, duration: 0.09, volume: 0.065, delay: 0 });
      tone({ type: 'sine', freq: 880, duration: 0.14, volume: 0.07, delay: 0.07 });
    },
    playReact() {
      tone({ type: 'sine', freq: 640, endFreq: 900, duration: 0.06, volume: 0.035 });
    },
  };
}
