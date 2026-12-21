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
    osc.stop(stop + 0.015);
  }

  function noiseBurst(duration = 0.12, volume = 0.05, delay = 0) {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio || !masterGain) return;
    if (audio.state === 'suspended') audio.resume().catch(() => {});

    const sampleCount = Math.max(1, Math.floor(audio.sampleRate * duration));
    const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const src = audio.createBufferSource();
    src.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 1.2;

    const env = audio.createGain();
    const start = audio.currentTime + delay;
    env.gain.setValueAtTime(volume, start);
    env.gain.exponentialRampToValueAtTime(0.001, start + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(masterGain);
    src.start(start);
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
    playDisguisePoof() {
      noiseBurst(0.11, 0.06, 0);
      tone({ type: 'triangle', freq: 340, endFreq: 680, duration: 0.09, volume: 0.07 });
    },
    playLockToggle(locked) {
      if (locked) {
        tone({ type: 'square', freq: 420, endFreq: 560, duration: 0.05, volume: 0.045 });
      } else {
        tone({ type: 'triangle', freq: 520, endFreq: 350, duration: 0.055, volume: 0.045 });
      }
    },
    playCheckPulse() {
      tone({ type: 'sine', freq: 520, endFreq: 780, duration: 0.08, volume: 0.055 });
    },
    playWrongPropStun() {
      tone({ type: 'sawtooth', freq: 210, endFreq: 130, duration: 0.16, volume: 0.055, delay: 0 });
      tone({ type: 'sawtooth', freq: 160, endFreq: 95, duration: 0.22, volume: 0.05, delay: 0.12 });
    },
    playCatchChime() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        tone({
          type: 'triangle',
          freq: f,
          duration: idx === notes.length - 1 ? 0.22 : 0.1,
          volume: 0.085,
          delay: idx * 0.05,
        });
      });
    },
    playSqueak(gainScale = 1) {
      const vol = Math.max(0.012, Math.min(0.065, 0.05 * gainScale));
      tone({ type: 'sine', freq: 1120, endFreq: 1580, duration: 0.055, volume: vol, delay: 0 });
      tone({ type: 'sine', freq: 1460, endFreq: 1180, duration: 0.06, volume: vol * 0.85, delay: 0.065 });
    },
    playTaunt(gainScale = 1) {
      const vol = Math.max(0.015, Math.min(0.08, 0.065 * gainScale));
      tone({ type: 'triangle', freq: 660, endFreq: 880, duration: 0.075, volume: vol, delay: 0 });
      tone({ type: 'triangle', freq: 990, endFreq: 740, duration: 0.11, volume: vol, delay: 0.085 });
    },
    playCountdown(step) {
      if (step > 0) {
        tone({ type: 'sine', freq: 440, duration: 0.08, volume: 0.06 });
      } else {
        tone({ type: 'triangle', freq: 587.33, duration: 0.12, volume: 0.08, delay: 0 });
        tone({ type: 'triangle', freq: 880, duration: 0.22, volume: 0.09, delay: 0.08 });
      }
    },
    playRoundEnd(didWin) {
      if (didWin) {
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach((f, idx) => {
          tone({
            type: 'triangle',
            freq: f,
            duration: idx === chord.length - 1 ? 0.28 : 0.12,
            volume: 0.085,
            delay: idx * 0.075,
          });
        });
      } else {
        const chord = [392.0, 349.23, 293.66, 220.0];
        chord.forEach((f, idx) => {
          tone({
            type: 'sawtooth',
            freq: f,
            duration: idx === chord.length - 1 ? 0.26 : 0.12,
            volume: 0.045,
            delay: idx * 0.09,
          });
        });
      }
    },
    playReact() {
      tone({ type: 'sine', freq: 680, endFreq: 940, duration: 0.055, volume: 0.035 });
    },
  };
}
