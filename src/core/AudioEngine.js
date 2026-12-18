const WAYPOINT_FREQUENCIES = [440.0, 523.25, 659.25, 783.99, 987.77];

/**
 * Zero-dependency Web Audio API procedural sound engine.
 * Synthesizes a sub-bass ambient drone modulated by scroll velocity
 * and delicate crystalline FM chimes for waypoint transitions & artifact hover.
 */
export class AudioEngine {
  constructor({ onStateChange = null } = {}) {
    this.onStateChange = onStateChange;

    this.ctx = null;
    this.isUnlocked = false;
    this.isEnabled = false;
    this.userMuted = false;

    // Graph nodes initialized lazily on first user gesture
    this._masterGain = null;
    this._droneFilter = null;
    this._droneGain = null;
    this._lfo = null;
    this._lfoGain = null;
    this._droneOscs = [];

    this._lastHoverChimeMs = 0;
    this._baseCutoff = 115;
  }

  _ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master limiter + smooth gain envelope
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.25;
    compressor.connect(ctx.destination);

    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = 0;
    this._masterGain.connect(compressor);

    // Resonant low-pass filter for the sub-zero ambient drone
    this._droneFilter = ctx.createBiquadFilter();
    this._droneFilter.type = 'lowpass';
    this._droneFilter.frequency.value = this._baseCutoff;
    this._droneFilter.Q.value = 2.6;

    this._droneGain = ctx.createGain();
    this._droneGain.gain.value = 0.18;
    this._droneFilter.connect(this._droneGain);
    this._droneGain.connect(this._masterGain);

    // Slow breathing LFO modulating filter cutoff gently
    this._lfo = ctx.createOscillator();
    this._lfo.type = 'sine';
    this._lfo.frequency.value = 0.11;
    this._lfoGain = ctx.createGain();
    this._lfoGain.gain.value = 18;
    this._lfo.connect(this._lfoGain);
    this._lfoGain.connect(this._droneFilter.frequency);
    this._lfo.start();

    // Detuned sub-bass oscillators (55 Hz A1 core + subtle shimmer harmonic)
    const specs = [
      { type: 'sine', freq: 55.0, level: 0.55 },
      { type: 'triangle', freq: 55.38, level: 0.26 },
      { type: 'sine', freq: 110.0, level: 0.14 },
    ];

    for (let i = 0; i < specs.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = specs[i].type;
      osc.frequency.value = specs[i].freq;
      gain.gain.value = specs[i].level;
      osc.connect(gain);
      gain.connect(this._droneFilter);
      osc.start();
      this._droneOscs.push(osc);
    }

    return true;
  }

  /**
   * Unlocks Web Audio on first user interaction unless explicitly muted.
   * @param {boolean} [forceEnable=false]
   */
  unlock(forceEnable = false) {
    if (this.userMuted && !forceEnable) return;
    if (!this._ensureContext()) return;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.isUnlocked = true;
    this.isEnabled = true;
    this.userMuted = false;

    const now = this.ctx.currentTime;
    this._masterGain.gain.setTargetAtTime(0.75, now, 0.22);

    if (this.onStateChange) {
      this.onStateChange(true);
    }
  }

  /**
   * Toggles audio state cleanly from the HUD button.
   * @returns {boolean} Active enabled state
   */
  toggle() {
    if (!this.isUnlocked || !this.isEnabled) {
      this.unlock(true);
      this.triggerHoverChime(0, 1.0);
      return true;
    }

    this.isEnabled = false;
    this.userMuted = true;
    if (this.ctx && this._masterGain) {
      this._masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.08);
    }

    if (this.onStateChange) {
      this.onStateChange(false);
    }
    return false;
  }

  /**
   * Synthesizes a glassy FM crystal chime voice with zero retained allocations.
   * @param {number} carrierFreq
   * @param {number} [modRatio=2.756]
   * @param {number} [peakGain=0.075]
   * @param {number} [decay=1.35]
   * @param {number} [pan=0]
   */
  _playFMVoice(carrierFreq, modRatio = 2.756, peakGain = 0.075, decay = 1.35, pan = 0) {
    if (!this.isEnabled || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const carrier = this.ctx.createOscillator();
    const modulator = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const envGain = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(carrierFreq, now);

    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(carrierFreq * modRatio, now);

    // Bright icy transient that decays smoothly into a pure crystalline sine ring
    modGain.gain.setValueAtTime(carrierFreq * 1.45, now);
    modGain.gain.exponentialRampToValueAtTime(0.5, now + 0.24);

    envGain.gain.setValueAtTime(0.0001, now);
    envGain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    envGain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    modulator.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(envGain);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
      envGain.connect(panner);
      panner.connect(this._masterGain);
    } else {
      envGain.connect(this._masterGain);
    }

    carrier.start(now);
    modulator.start(now);
    carrier.stop(now + decay + 0.05);
    modulator.stop(now + decay + 0.05);
  }

  /**
   * Plays a delicate crystalline chime interval when crossing a waypoint threshold.
   * @param {number} waypointIndex 0..4
   */
  triggerWaypointChime(waypointIndex) {
    const baseFreq = WAYPOINT_FREQUENCIES[waypointIndex % WAYPOINT_FREQUENCIES.length];
    this._playFMVoice(baseFreq, 2.756, 0.068, 1.55, 0);
    // Subtle octave-fifth shimmer harmonic
    this._playFMVoice(baseFreq * 1.5, 2.0, 0.028, 1.85, 0.25);
  }

  /**
   * Plays a crisp glassy micro-ping when hovering over a specimen or particle emblem.
   * @param {number} [pan=0] Stereo pan [-1, 1]
   * @param {number} [pitchScale=1]
   */
  triggerHoverChime(pan = 0, pitchScale = 1.0) {
    const nowMs = performance.now();
    if (nowMs - this._lastHoverChimeMs < 150) return;
    this._lastHoverChimeMs = nowMs;

    this._playFMVoice(1046.5 * pitchScale, 2.756, 0.042, 0.95, pan);
  }

  /**
   * Plays a resonant two-note crystalline lock chime on particle morph click.
   * @param {boolean} locked
   */
  triggerMorphChime(locked) {
    if (locked) {
      this._playFMVoice(659.25, 2.756, 0.07, 1.45, -0.2);
      this._playFMVoice(987.77, 2.756, 0.05, 1.65, 0.2);
    } else {
      this._playFMVoice(523.25, 2.414, 0.055, 1.15, 0);
    }
  }

  /**
   * Modulates sub-bass filter cutoff & presence smoothly by instantaneous scroll velocity.
   * Zero allocations per tick.
   * @param {number} scrollVelocity
   */
  update(scrollVelocity) {
    if (!this.isEnabled || !this.ctx || !this._droneFilter) return;

    const now = this.ctx.currentTime;
    const speed = Math.min(Math.abs(scrollVelocity), 1.6);
    const targetCutoff = this._baseCutoff + speed * 420.0;
    const targetLevel = 0.17 + speed * 0.065;

    this._droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
    this._droneGain.gain.setTargetAtTime(targetLevel, now, 0.1);
  }

  dispose() {
    if (this.ctx) {
      for (let i = 0; i < this._droneOscs.length; i++) {
        try {
          this._droneOscs[i].stop();
        } catch {
          // Ignore already stopped oscillators
        }
      }
      if (this._lfo) {
        try {
          this._lfo.stop();
        } catch {
          // Ignore
        }
      }
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
