import gsap from 'gsap';
import { MONOLITH_SPECS } from '../world/IceMonolith.js';
import { ScrambleText } from './ScrambleText.js';

const WAYPOINTS = [
  {
    index: 0,
    code: '',
    title: '',
    subtitle: 'Started programming at 13, got pulled into startups, kept learning new things, and fell in love with building products.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    isTitleOnly: false,
    themeAccent: '#a8e6ff',
  },
  ...MONOLITH_SPECS.map((spec) => ({
    index: spec.index,
    code: spec.code,
    title: spec.title,
    subtitle: spec.subtitle,
    linkLabel: spec.linkLabel || '',
    url: spec.url || null,
    logoUrl: spec.hudLogoUrl || spec.logoUrl || null,
    isTitleOnly: Boolean(spec.isTitleOnly),
    themeAccent: spec.themeAccent || '#a8e6ff',
  })),
  {
    index: 8,
    code: '',
    title: '',
    subtitle: '',
    linkLabel: '',
    url: null,
    logoUrl: null,
    isTitleOnly: true,
    themeAccent: '#a8e6ff',
  },
  {
    index: 9,
    code: '',
    title: '',
    subtitle: '',
    linkLabel: '',
    url: null,
    logoUrl: null,
    isTitleOnly: true,
    themeAccent: '#7dd3fc',
  },
  {
    index: 10,
    code: 'ABOUT ME',
    title: 'Systems, startups, and software that endures.',
    subtitle: 'Started programming at 13, got pulled into startups, and never stopped learning. Today I architect AI-native products, autonomous pipelines, and resilient systems—from FeedPlane to GrowthyAI.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    isTitleOnly: false,
    isAboutSection: true,
    themeAccent: '#38bdf8',
  },
  {
    index: 11,
    code: '',
    title: '',
    subtitle: '',
    linkLabel: '',
    url: null,
    logoUrl: null,
    isTitleOnly: true,
    themeAccent: '#22d3ee',
  },
  {
    index: 15,
    code: '',
    title: '',
    subtitle: '',
    linkLabel: '',
    url: null,
    logoUrl: null,
    isTitleOnly: true,
    themeAccent: '#38bdf8',
  },
  {
    index: 19,
    code: 'CONNECT',
    title: '',
    subtitle: '',
    linkLabel: '',
    url: null,
    logoUrl: null,
    isTitleOnly: true,
    isConnectFooter: true,
    themeAccent: '#a8e6ff',
  },
].sort((a, b) => a.index - b.index);

// Navigable showcase stops shown on the right rail
const RAIL_STOPS = [
  { index: 0, label: '00' },
  { index: 1, label: '01' },
  { index: 3, label: '02' },
  { index: 4, label: '03' },
  { index: 6, label: '04' },
  { index: 7, label: '05' },
  { index: 8, label: '06' },
  { index: 9, label: '07' },
  { index: 10, label: '08' },
  { index: 12, label: '09' },
  { index: 13, label: '10' },
  { index: 14, label: '11' },
  { index: 16, label: '12' },
  { index: 17, label: '13' },
  { index: 18, label: '14' },
  { index: 19, label: '15' },
];

const ASCII_RAMP = ' .:-=+*#%@';
const ASCII_W = 88;
const ASCII_H = 30;
const WAKE_GRID = new Float32Array(ASCII_W * ASCII_H);

function renderAnimatedAsciiHelmet(time, reducedMotion, ptrX, ptrY, ptrSpeed) {
  const t = reducedMotion ? 0.4 : time;
  const yaw = Math.sin(t * 0.75) * 0.42;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const scanY = Math.sin(t * 2.1) * 0.55;

  // Inject pointer wake impulse + decay existing wake ripples
  const pxCol = ptrX * (ASCII_W - 1);
  const pyRow = ptrY * (ASCII_H - 1);
  const inject = ptrSpeed > 0.001 && !reducedMotion;

  for (let row = 0; row < ASCII_H; row++) {
    for (let col = 0; col < ASCII_W; col++) {
      const idx = row * ASCII_W + col;
      WAKE_GRID[idx] *= 0.91;
      if (inject) {
        const dx = (col - pxCol) * 0.55;
        const dy = row - pyRow;
        const d2 = dx * dx + dy * dy;
        if (d2 < 24.0) {
          WAKE_GRID[idx] = Math.min(1.0, WAKE_GRID[idx] + Math.exp(-d2 * 0.18) * Math.min(1.0, ptrSpeed * 2.4));
        }
      }
    }
  }

  let out = '';
  for (let row = 0; row < ASCII_H; row++) {
    const ny = (row / (ASCII_H - 1)) * 2.0 - 1.0;
    for (let col = 0; col < ASCII_W; col++) {
      const nx = ((col / (ASCII_W - 1)) * 2.0 - 1.0) * 1.15;
      const wake = WAKE_GRID[row * ASCII_W + col];

      const domeY = (ny + 0.14) * 1.18;
      const r2 = nx * nx + domeY * domeY;
      const shoulder = ny > 0.56 && Math.abs(nx) < 0.88 - (ny - 0.56) * 0.35;

      if (r2 <= 0.72 || shoulder) {
        const nz = r2 <= 0.72 ? Math.sqrt(Math.max(0.0, 0.72 - r2)) : 0.36;
        const rx = nx * cy + nz * sy;
        const rz = -nx * sy + nz * cy;

        const inVisor = ny > -0.26 && ny < 0.10 && Math.abs(rx) < 0.62 && rz > 0.12;
        if (inVisor) {
          const visorGlint = Math.exp(-Math.pow((ny - scanY * 0.25) * 10.0, 2.0)) * 0.65;
          const idx = Math.min(9, Math.max(1, Math.floor((0.18 + visorGlint + wake * 0.6) * 9)));
          out += ASCII_RAMP[idx];
        } else {
          const key = Math.max(0, rx * 0.55 - ny * 0.55 + rz * 0.65);
          const rim = Math.pow(1.0 - Math.max(0, rz), 2.2) * 0.55;
          const pulse = 0.08 * Math.sin(ny * 10.0 - t * 3.0);
          const lum = Math.min(1, Math.max(0.12, key * 0.78 + rim + pulse + wake * 0.55));
          const idx = Math.min(9, Math.floor(lum * 9));
          out += ASCII_RAMP[idx];
        }
      } else if (wake > 0.06) {
        // ASCII Wake ripple trail in surrounding space
        const idx = Math.min(9, Math.max(1, Math.floor(wake * 8.5)));
        out += ASCII_RAMP[idx];
      } else {
        out += ' ';
      }
    }
    if (row < ASCII_H - 1) out += '\n';
  }
  return out;
}

/**
 * Minimalist editorial HUD synced to 9 3D particle stations:
 * 3D particle titles for every chapter header ("I BUILD THINGS", "SYSTEMS & ARCHITECTURE",
 * "WHAT I'VE BUILT", "SOCIALS") and hairline 3D-tracked callouts for projects & socials.
 */
export class HudOverlay {
  constructor(
    root,
    {
      reducedMotion = false,
      onSelectWaypoint = null,
      onToggleReducedMotion = null,
    } = {}
  ) {
    this.root = root;
    this.reducedMotion = reducedMotion;
    this.onSelectWaypoint = onSelectWaypoint;
    this.onToggleReducedMotion = onToggleReducedMotion;

    this._activeWaypoint = -1;
    this._hoveredSpec = null;
    this._particleState = { hovered: false, locked: false };
    this._scrollCueHidden = false;

    this._renderDOM();
    this._cacheElements();
    this._initScramblers();
    this._bindEvents();
    this._setWaypoint(0, true);
    this._playEntrance();
  }

  _renderDOM() {
    const railButtons = RAIL_STOPS.map(
      (stop) => `
        <button
          type="button"
          class="hud-rail-btn"
          data-wp="${stop.index}"
          aria-label="Jump to section ${stop.label}"
        >
          <span class="hud-rail-tick"></span>
          <span class="hud-rail-idx">${stop.label}</span>
        </button>
      `
    ).join('');

    this.root.innerHTML = `
      <div class="hud-preloader" id="hud-preloader" aria-hidden="true">
        <div class="hud-preloader-inner">
          <span class="hud-preloader-num" id="hud-preloader-num">000</span>
          <div class="hud-preloader-bar"><div class="hud-preloader-fill" id="hud-preloader-fill"></div></div>
        </div>
      </div>

      <div class="hud-frame" role="region" aria-label="Portfolio Navigation">
        <header class="hud-top">
          <div class="hud-controls">
            <button
              type="button"
              id="hud-motion-toggle"
              class="hud-text-btn"
              aria-pressed="${this.reducedMotion ? 'true' : 'false'}"
              title="Toggle reduced motion"
            >
              ${this.reducedMotion ? 'Reduced' : 'Motion'}
            </button>
          </div>
        </header>

        <svg class="hud-leader-svg" id="hud-leader-svg" aria-hidden="true">
          <g id="hud-leader-group" opacity="0">
            <polyline id="hud-leader-line" class="hud-leader-line" points="0,0 0,0 0,0" />
            <circle id="hud-anchor-dot" class="hud-anchor-dot" cx="0" cy="0" r="2.2" />
          </g>
        </svg>

        <aside class="hud-specimen-card is-hero" id="hud-card">
          <div class="hud-card-header" id="hud-card-header">
            <span class="hud-card-code" id="hud-code"></span>
          </div>
          <div class="hud-card-title-row" id="hud-title-row">
            <img
              id="hud-brand-logo"
              class="hud-brand-logo is-hidden"
              src=""
              alt=""
              width="24"
              height="24"
            />
            <h1 class="hud-card-title" id="hud-title"></h1>
          </div>
          <p class="hud-card-sub" id="hud-sub"></p>
          <a
            id="hud-card-link"
            class="hud-card-link is-hidden"
            href="#"
            target="_blank"
            rel="noopener noreferrer"
          >
            visit ↗
          </a>
          <div id="hud-about-links" class="hud-about-links is-hidden">
            <a href="https://feedplane.com" target="_blank" rel="noopener noreferrer">FeedPlane ↗</a>
            <a href="https://growthyai.xyz" target="_blank" rel="noopener noreferrer">GrowthyAI ↗</a>
            <a href="https://x.com" target="_blank" rel="noopener noreferrer">X ↗</a>
            <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
          </div>
          <div id="hud-primary-skills" class="hud-skills-group is-hidden">
            <div class="hud-skill-item">
              <span class="hud-skill-name">Product Development</span>
              <span class="hud-skill-desc">Designing, iterating, and shipping reliable software products from idea to deployment.</span>
            </div>
            <div class="hud-skill-item">
              <span class="hud-skill-name">System Design</span>
              <span class="hud-skill-desc">Architecting resilient backends, clear service boundaries, and scalable data workflows.</span>
            </div>
            <div class="hud-skill-item">
              <span class="hud-skill-name">AI Guidance for Production Systems</span>
              <span class="hud-skill-desc">Structuring eval loops, context engineering, and guardrails to build production-ready AI systems.</span>
            </div>
          </div>
          <div id="hud-other-skills" class="hud-skills-group is-hidden">
            <div class="hud-skill-item">
              <span class="hud-skill-name">End-to-End Workflow Automation</span>
              <span class="hud-skill-desc">Building autonomous automation pipelines—for example FeedPlane, automating social media management across content creation, visual approval, and comments/DMs with red teaming.</span>
            </div>
            <div class="hud-skill-item">
              <span class="hud-skill-name">APK Reverse Engineering</span>
              <span class="hud-skill-desc">Started reverse engineering APKs at 15; working knowledge of IDA, Ghidra, JADX, and Android bytecode inspection.</span>
            </div>
            <div class="hud-skill-item">
              <span class="hud-skill-name">Cybersecurity</span>
              <span class="hud-skill-desc">Foundational knowledge of application security principles, defensive posture, and red-teaming automated systems.</span>
            </div>
          </div>
        </aside>

        <nav class="hud-rail" aria-label="Scroll Waypoints">
          <div class="hud-rail-track" aria-hidden="true">
            <div class="hud-rail-fill" id="hud-rail-fill"></div>
          </div>
          <div class="hud-rail-stops">
            ${railButtons}
          </div>
        </nav>

        <div class="hud-scroll-cue" id="hud-scroll-cue">
          <span>Scroll to explore</span>
        </div>

        <footer class="hud-connect-footer" id="hud-connect-footer" aria-label="Connect Footer">
          <div class="hud-footer-frame">
            <div class="hud-footer-notch" aria-hidden="true"></div>
            <div class="hud-footer-headline">
              <span class="hud-footer-eyebrow" id="hud-footer-eyebrow">CONNECT</span>
              <h2 class="hud-footer-title">ALWAYS BUILDING <span>THE FUTURE.</span></h2>
            </div>

            <div class="hud-footer-body">
              <div class="hud-footer-col">
                <span class="hud-footer-col-label">PAGES</span>
                <button type="button" class="hud-footer-nav" data-wp="0">HOME</button>
                <button type="button" class="hud-footer-nav" data-wp="3">WHAT I'VE BUILT</button>
                <button type="button" class="hud-footer-nav is-sub" data-wp="3">— FEEDPLANE</button>
                <button type="button" class="hud-footer-nav is-sub" data-wp="4">— GROWTHYAI</button>
                <button type="button" class="hud-footer-nav" data-wp="10">ABOUT ME</button>
                <button type="button" class="hud-footer-nav" data-wp="12">PRIMARY SKILLS</button>
                <button type="button" class="hud-footer-nav" data-wp="16">OTHER SKILLS</button>
              </div>

              <div class="hud-footer-center">
                <pre class="hud-ascii-art" id="hud-ascii-art" aria-hidden="true"></pre>
                <a class="hud-footer-cta" href="https://x.com" target="_blank" rel="noopener noreferrer">
                  GET IN TOUCH ↗
                </a>
              </div>

              <div class="hud-footer-col">
                <span class="hud-footer-col-label">FOLLOW ON</span>
                <a href="https://x.com" target="_blank" rel="noopener noreferrer">X / TWITTER</a>
                <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer">LINKEDIN</a>
                <a href="https://feedplane.com" target="_blank" rel="noopener noreferrer">FEEDPLANE</a>
                <a href="https://growthyai.xyz" target="_blank" rel="noopener noreferrer">GROWTHYAI</a>
              </div>
            </div>

            <div class="hud-footer-bottom">
              <span>© 2026 SYSTEMS &amp; ARCHITECTURE</span>
              <span>SPACE → ABYSS</span>
            </div>
          </div>
        </footer>
      </div>
    `;
  }

  _cacheElements() {
    this._preloaderEl = this.root.querySelector('#hud-preloader');
    this._preloaderNumEl = this.root.querySelector('#hud-preloader-num');
    this._preloaderFillEl = this.root.querySelector('#hud-preloader-fill');
    this._motionBtn = this.root.querySelector('#hud-motion-toggle');

    this._cardEl = this.root.querySelector('#hud-card');
    this._headerEl = this.root.querySelector('#hud-card-header');
    this._titleRowEl = this.root.querySelector('#hud-title-row');
    this._leaderGroupEl = this.root.querySelector('#hud-leader-group');
    this._leaderLineEl = this.root.querySelector('#hud-leader-line');
    this._anchorDotEl = this.root.querySelector('#hud-anchor-dot');
    this._codeEl = this.root.querySelector('#hud-code');
    this._titleEl = this.root.querySelector('#hud-title');
    this._brandLogoEl = this.root.querySelector('#hud-brand-logo');
    this._subEl = this.root.querySelector('#hud-sub');
    this._linkEl = this.root.querySelector('#hud-card-link');
    this._aboutLinksEl = this.root.querySelector('#hud-about-links');
    this._primarySkillsEl = this.root.querySelector('#hud-primary-skills');
    this._otherSkillsEl = this.root.querySelector('#hud-other-skills');

    this._railFillEl = this.root.querySelector('#hud-rail-fill');
    this._scrollCueEl = this.root.querySelector('#hud-scroll-cue');
    this._connectFooterEl = this.root.querySelector('#hud-connect-footer');
    this._footerFrameEl = this.root.querySelector('.hud-footer-frame');
    this._footerEyebrowEl = this.root.querySelector('#hud-footer-eyebrow');
    this._asciiArtEl = this.root.querySelector('#hud-ascii-art');
    this._asciiPtr = { x: 0.5, y: 0.5, speed: 0 };
    this._railButtons = Array.from(this.root.querySelectorAll('.hud-rail-btn'));
  }

  _initScramblers() {
    this._codeScrambler = new ScrambleText(this._codeEl, {
      duration: 0.44,
      reducedMotion: this.reducedMotion,
    });
    this._titleScrambler = new ScrambleText(this._titleEl, {
      duration: 0.56,
      reducedMotion: this.reducedMotion,
    });
    this._footerScrambler = this._footerEyebrowEl
      ? new ScrambleText(this._footerEyebrowEl, {
          duration: 0.52,
          reducedMotion: this.reducedMotion,
        })
      : null;
  }

  _bindEvents() {
    this._onRailClick = (e) => {
      const btn = e.target.closest('.hud-rail-btn, .hud-footer-nav');
      if (!btn || !this.onSelectWaypoint) return;
      const wpIndex = Number(btn.dataset.wp);
      if (!Number.isNaN(wpIndex)) {
        this.onSelectWaypoint(wpIndex);
      }
    };

    this._onMotionClick = () => {
      if (this.onToggleReducedMotion) {
        this.onToggleReducedMotion();
      }
    };

    this._onAsciiMove = (e) => {
      if (!this._asciiArtEl) return;
      const rect = this._asciiArtEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const dx = nx - this._asciiPtr.x;
      const dy = ny - this._asciiPtr.y;
      this._asciiPtr.speed = Math.min(1, Math.hypot(dx, dy) * 14.0);
      this._asciiPtr.x = nx;
      this._asciiPtr.y = ny;
    };

    this.root.addEventListener('click', this._onRailClick);
    this._motionBtn.addEventListener('click', this._onMotionClick);
    if (this._connectFooterEl) {
      this._connectFooterEl.addEventListener('pointermove', this._onAsciiMove, { passive: true });
    }
  }

  _playEntrance() {
    if (this.reducedMotion) {
      if (this._preloaderEl) this._preloaderEl.style.display = 'none';
      return;
    }

    const counter = { val: 0 };
    const finishLoader = () => {
      gsap.to(counter, {
        val: 100,
        duration: 0.75,
        ease: 'power2.out',
        onUpdate: () => {
          const n = Math.round(counter.val);
          this._preloaderNumEl.textContent = String(n).padStart(3, '0');
          this._preloaderFillEl.style.transform = `scaleX(${(n / 100).toFixed(3)})`;
        },
        onComplete: () => {
          gsap.to(this._preloaderEl, {
            opacity: 0,
            duration: 0.55,
            ease: 'power2.inOut',
            onComplete: () => {
              this._preloaderEl.style.display = 'none';
            },
          });
          gsap.fromTo(
            [this.root.querySelector('.hud-top'), this._cardEl, this.root.querySelector('.hud-rail')],
            { opacity: 0 },
            { opacity: 1, duration: 0.85, stagger: 0.08, ease: 'power2.out' }
          );
        },
      });
    };

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(finishLoader);
    } else {
      finishLoader();
    }
  }

  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    this._motionBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    this._motionBtn.textContent = enabled ? 'Reduced' : 'Motion';
    this._codeScrambler.setReducedMotion(enabled);
    this._titleScrambler.setReducedMotion(enabled);
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = enabled;
    this._soundBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    this._soundBtn.textContent = enabled ? 'Sound On' : 'Sound Off';
  }

  setHoveredSpecimen(spec) {
    if (this._hoveredSpec === spec) return;
    this._hoveredSpec = spec;
    this._refreshProbeBadge();
  }

  setParticleState(state) {
    this._particleState.hovered = Boolean(state.hovered);
    this._particleState.locked = Boolean(state.locked);
    this._refreshProbeBadge();
  }

  _refreshProbeBadge() {
    if (this._hoveredSpec || this._particleState.hovered) {
      document.body.dataset.hover = 'true';
    } else {
      delete document.body.dataset.hover;
    }
  }

  _setWaypoint(index, immediate = false) {
    if (this._activeWaypoint === index) return;
    const isInitial = this._activeWaypoint === -1;
    this._activeWaypoint = index;

    const data = WAYPOINTS[index] || WAYPOINTS[0];

    for (let i = 0; i < this._railButtons.length; i++) {
      const btnWp = Number(this._railButtons[i].dataset.wp);
      this._railButtons[i].classList.toggle('is-active', btnWp === index);
    }

    const isHero = index === 0;
    const isAbout = Boolean(data.isAboutSection);
    const skillsGroup = data.skillsGroup || null;
    const isSkills = Boolean(skillsGroup);
    this._cardEl.classList.toggle('is-hero', isHero);
    this._cardEl.classList.toggle('is-about', isAbout);
    this._cardEl.classList.toggle('is-skills', isSkills);
    this._headerEl.classList.toggle('is-hidden', isHero || data.isTitleOnly);
    this._titleRowEl.classList.toggle('is-hidden', isHero || data.isTitleOnly);
    if (this._aboutLinksEl) {
      this._aboutLinksEl.classList.toggle('is-hidden', !isAbout);
    }
    if (this._primarySkillsEl) {
      this._primarySkillsEl.classList.toggle('is-hidden', skillsGroup !== 'primary');
    }
    if (this._otherSkillsEl) {
      this._otherSkillsEl.classList.toggle('is-hidden', skillsGroup !== 'other');
    }

    if (!isInitial && this.onWaypointChange) {
      this.onWaypointChange(index);
    }

    if (index === 19 && this._footerScrambler && !immediate && !this.reducedMotion) {
      this._footerScrambler.decode('CONNECT', { duration: 0.52 });
    }

    this._refreshProbeBadge();

    if (data.url) {
      this._linkEl.href = data.url;
      this._linkEl.textContent = data.linkLabel || 'Visit ↗';
      this._linkEl.classList.remove('is-hidden');
    } else {
      this._linkEl.classList.add('is-hidden');
    }

    if (this._brandLogoEl) {
      if (data.logoUrl) {
        this._brandLogoEl.src = data.logoUrl;
        this._brandLogoEl.alt = `${data.title} logo`;
        this._brandLogoEl.classList.remove('is-hidden');
      } else {
        this._brandLogoEl.classList.add('is-hidden');
      }
    }

    if (data.themeAccent) {
      document.documentElement.style.setProperty('--ice-cyan', data.themeAccent);
    }

    if (immediate || this.reducedMotion) {
      this._codeEl.textContent = data.code;
      this._titleEl.textContent = data.title;
      this._subEl.textContent = data.subtitle;
      return;
    }

    gsap.killTweensOf(this._subEl);
    this._subEl.textContent = data.subtitle;
    gsap.fromTo(
      this._subEl,
      { opacity: 0 },
      { opacity: 1, duration: 0.36, ease: 'power2.out' }
    );

    if (isHero || data.isTitleOnly) {
      this._codeScrambler.decode('', { duration: 0.01 });
      this._titleScrambler.decode('', { duration: 0.01 });
      this._codeEl.textContent = '';
      this._titleEl.textContent = '';
    } else {
      this._codeScrambler.decode(data.code, { duration: 0.44 });
      this._titleScrambler.decode(data.title, { duration: 0.56, delay: 0.04 });
    }
  }

  update(progress, velocity, cameraZ, fps, screenAnchor = null) {
    this._railFillEl.style.transform = `scaleY(${Math.max(0.02, Math.min(1, progress))})`;

    const waypointIndex = progress >= 0.974 ? 19 : Math.min(18, Math.max(0, Math.round(progress * 19)));
    if (waypointIndex !== this._activeWaypoint) {
      this._setWaypoint(waypointIndex, false);
    }

    const data = WAYPOINTS[waypointIndex];
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (this._connectFooterEl) {
      const footerFade = Math.min(1, Math.max(0, (progress - 0.962) / 0.032));
      const eased = footerFade * footerFade * (3.0 - 2.0 * footerFade);
      this._connectFooterEl.style.opacity = eased.toFixed(3);
      this._connectFooterEl.style.pointerEvents = eased > 0.35 ? 'auto' : 'none';
      if (this._footerFrameEl) {
        if (this.reducedMotion) {
          this._footerFrameEl.style.transform = 'scale(1)';
          this._footerFrameEl.style.filter = 'none';
          this._footerFrameEl.style.clipPath = 'none';
        } else {
          const inv = 1.0 - eased;
          const sc = 0.93 + eased * 0.07;
          const blurPx = inv * 10.0;
          const insetY = (inv * 10.0).toFixed(2);
          const insetX = (inv * 4.0).toFixed(2);
          this._footerFrameEl.style.transform = `scale(${sc.toFixed(4)})`;
          this._footerFrameEl.style.filter = blurPx > 0.1 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
          this._footerFrameEl.style.clipPath = `inset(${insetY}% ${insetX}% ${insetY}% ${insetX}% round 26px)`;
        }
      }
      if (footerFade > 0.02 && this._asciiArtEl) {
        this._asciiArtEl.textContent = renderAnimatedAsciiHelmet(
          performance.now() * 0.001,
          this.reducedMotion,
          this._asciiPtr.x,
          this._asciiPtr.y,
          this._asciiPtr.speed
        );
        this._asciiPtr.speed *= 0.85;
      }
    }

    if (data && data.isTitleOnly) {
      // Pure 3D particle title stations, Supernova, Ocean Headlines & Connect Footer stay uncluttered
      this._cardEl.style.opacity = '0';
      this._cardEl.style.pointerEvents = 'none';
      this._leaderGroupEl.setAttribute('opacity', '0');
    } else if (waypointIndex === 10) {
      // Deep Underwater About Me centered editorial composition
      const aboutW = Math.min(560, vw * 0.86);
      const aboutX = (vw - aboutW) * 0.5;
      const aboutY = vh * 0.34;
      const aboutDist = Math.abs(progress - 10 / 19);
      const aboutFade = 1.0 - Math.min(1, Math.max(0, (aboutDist - 0.011) / 0.018));
      this._cardEl.style.transform = `translate3d(${aboutX.toFixed(1)}px, ${aboutY.toFixed(1)}px, 0)`;
      this._cardEl.style.opacity = aboutFade.toFixed(3);
      this._cardEl.style.pointerEvents = aboutFade > 0.4 ? 'auto' : 'none';
      this._leaderGroupEl.setAttribute('opacity', '0');
    } else if (screenAnchor && screenAnchor.visible && screenAnchor.opacity > 0.22 && waypointIndex > 0) {
      const cardW = Math.min(340, vw * 0.72);
      const cardH = 140;
      const ax = Math.min(Math.max(screenAnchor.x, 40), vw - 40);
      const ay = Math.min(Math.max(screenAnchor.y, 90), vh - 90);

      const placeRight = ax < vw * 0.55;
      const rawCardX = placeRight ? ax + 68 : ax - 68 - cardW;
      const cardX = Math.min(Math.max(rawCardX, 32), vw - cardW - 68);
      const cardY = Math.min(Math.max(ay + 44, 88), vh - cardH - 36);

      const targetEdgeX = placeRight ? cardX - 10 : cardX + cardW + 10;
      const targetEdgeY = cardY + 14;
      const elbowX = placeRight ? Math.max(ax + 22, targetEdgeX - 28) : Math.min(ax - 22, targetEdgeX + 28);
      const elbowY = targetEdgeY;

      this._cardEl.style.transform = `translate3d(${cardX.toFixed(1)}px, ${cardY.toFixed(1)}px, 0)`;
      this._cardEl.style.opacity = Math.min(1, screenAnchor.opacity * 1.2).toFixed(3);
      this._cardEl.style.pointerEvents = 'auto';
      this._leaderLineEl.setAttribute(
        'points',
        `${ax.toFixed(1)},${ay.toFixed(1)} ${elbowX.toFixed(1)},${elbowY.toFixed(1)} ${targetEdgeX.toFixed(1)},${targetEdgeY.toFixed(1)}`
      );
      this._anchorDotEl.setAttribute('cx', ax.toFixed(1));
      this._anchorDotEl.setAttribute('cy', ay.toFixed(1));
      this._leaderGroupEl.setAttribute('opacity', Math.min(1, screenAnchor.opacity * 1.1).toFixed(2));
    } else if (waypointIndex === 0) {
      const heroW = Math.min(540, vw * 0.86);
      const heroX = (vw - heroW) * 0.5;
      const heroY = vh * 0.62;
      const introFade = Math.max(0, 1 - progress / 0.045);
      this._cardEl.style.transform = `translate3d(${heroX.toFixed(1)}px, ${heroY.toFixed(1)}px, 0)`;
      this._cardEl.style.opacity = introFade.toFixed(3);
      this._cardEl.style.pointerEvents = introFade > 0.4 ? 'auto' : 'none';
      this._leaderGroupEl.setAttribute('opacity', '0');
    } else {
      this._cardEl.style.opacity = '0';
      this._cardEl.style.pointerEvents = 'none';
      this._leaderGroupEl.setAttribute('opacity', '0');
    }

    const hideCue = progress > 0.035;
    if (hideCue !== this._scrollCueHidden) {
      this._scrollCueHidden = hideCue;
      this._scrollCueEl.classList.toggle('is-hidden', hideCue);
    }
  }

  dispose() {
    this.root.removeEventListener('click', this._onRailClick);
    this._motionBtn.removeEventListener('click', this._onMotionClick);
    this._codeScrambler.dispose();
    this._titleScrambler.dispose();
    gsap.killTweensOf('*');
  }
}
