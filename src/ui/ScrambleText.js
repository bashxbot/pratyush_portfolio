import gsap from 'gsap';

const KINETIC_GLYPHS = '·—+×/ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const GLYPH_COUNT = KINETIC_GLYPHS.length;

/**
 * High-precision GSAP-timed monospace character-scramble decoder.
 * Preserves whitespace boundaries and uses pre-allocated character buffers
 * + CSS layout containment to prevent DOM layout reflows during decode.
 */
export class ScrambleText {
  /**
   * @param {HTMLElement} element
   * @param {Object} [options]
   * @param {number} [options.duration=0.58]
   * @param {boolean} [options.reducedMotion=false]
   */
  constructor(element, { duration = 0.58, reducedMotion = false } = {}) {
    this.element = element;
    this.duration = duration;
    this.reducedMotion = reducedMotion;

    this._tween = null;
    this._state = { progress: 0 };
    this._buffer = [];
    this._target = '';
    this._lastStep = -1;
    this._stepCount = 18;
  }

  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    if (enabled && this._tween) {
      this._tween.kill();
      this._tween = null;
      if (this._target) {
        this.element.textContent = this._target;
      }
    }
  }

  /**
   * Starts a GSAP-driven decode animation toward targetText.
   * Returns the active GSAP tween (or null if immediate).
   * @param {string} targetText
   * @param {Object} [overrides]
   * @param {number} [overrides.duration]
   * @param {number} [overrides.delay]
   * @returns {gsap.core.Tween|null}
   */
  decode(targetText, { duration = this.duration, delay = 0 } = {}) {
    if (this._tween) {
      this._tween.kill();
      this._tween = null;
    }

    this._target = targetText;

    if (this.reducedMotion) {
      this.element.textContent = targetText;
      return null;
    }

    const len = targetText.length;
    this._buffer.length = len;
    this._state.progress = 0;
    this._lastStep = -1;

    // Seed initial scrambled frame immediately with matching length & spaces
    this._renderFrame(0, 0);

    this._tween = gsap.to(this._state, {
      progress: 1,
      duration,
      delay,
      ease: 'power2.inOut',
      onUpdate: () => {
        const step = Math.floor(this._state.progress * this._stepCount);
        if (step !== this._lastStep) {
          this._lastStep = step;
          this._renderFrame(this._state.progress, step);
        }
      },
      onComplete: () => {
        this.element.textContent = this._target;
        this._tween = null;
      },
    });

    return this._tween;
  }

  _renderFrame(progress, step) {
    const target = this._target;
    const len = target.length;
    const lockedCount = Math.floor(progress * len);
    // Leading scramble wave spans ~4 characters ahead of locked cursor
    const waveEnd = Math.min(len, lockedCount + 4);

    for (let i = 0; i < len; i++) {
      const ch = target[i];
      if (ch === ' ') {
        this._buffer[i] = ' ';
      } else if (i < lockedCount) {
        this._buffer[i] = ch;
      } else if (i < waveEnd) {
        const glyphIndex = ((i * 7 + step * 3) % GLYPH_COUNT + GLYPH_COUNT) % GLYPH_COUNT;
        this._buffer[i] = KINETIC_GLYPHS[glyphIndex];
      } else {
        // Distant trailing characters flicker between subtle block glyphs & underscores
        const tailIndex = ((i * 11 + step * 5) % 4 + 4) % 4;
        this._buffer[i] = KINETIC_GLYPHS[tailIndex === 3 ? 7 : tailIndex];
      }
    }

    this.element.textContent = this._buffer.join('');
  }

  dispose() {
    if (this._tween) {
      this._tween.kill();
      this._tween = null;
    }
  }
}
