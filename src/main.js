import gsap from 'gsap';
import './style.css';
import { Experience } from './core/Experience.js';
import { HudOverlay } from './ui/HudOverlay.js';

const canvas = document.getElementById('webgl-canvas');
const hudRoot = document.getElementById('hud-root');

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionQuery.matches;

// Scroll interpolator state (primitives only, zero tick allocations)
let maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
let targetProgress = 0;
let currentProgress = 0;
let smoothedVelocity = 0;

const scrollProxy = { y: 0 };
let activeScrollTween = null;
let magneticTimer = 0;

// Drag-to-orbit inspection state
let isDragging = false;
let lastDragX = 0;
let lastDragY = 0;

function computeScrollTarget() {
  maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
  targetProgress = Math.min(Math.max(window.scrollY / maxScroll, 0), 1);
}

function cancelWaypointTween() {
  if (activeScrollTween) {
    activeScrollTween.kill();
    activeScrollTween = null;
  }
  if (magneticTimer) {
    window.clearTimeout(magneticTimer);
    magneticTimer = 0;
  }
}

function scheduleMagneticSnap() {
  if (reducedMotion || activeScrollTween) return;
  if (magneticTimer) window.clearTimeout(magneticTimer);
  magneticTimer = window.setTimeout(() => {
    const nearest = Math.round(targetProgress * 19);
    const snapTarget = nearest / 19;
    if (Math.abs(targetProgress - snapTarget) > 0.005 && Math.abs(targetProgress - snapTarget) < 0.024) {
      jumpToWaypoint(nearest, 0.55);
    }
  }, 280);
}

function jumpToWaypoint(index, duration = 1.15) {
  const clamped = Math.min(Math.max(index, 0), 19);
  const targetY = (clamped / 19) * maxScroll;

  cancelWaypointTween();

  if (reducedMotion) {
    window.scrollTo(0, targetY);
    computeScrollTarget();
    currentProgress = targetProgress;
    smoothedVelocity = 0;
    return;
  }

  scrollProxy.y = window.scrollY;
  activeScrollTween = gsap.to(scrollProxy, {
    y: targetY,
    duration,
    ease: 'power3.inOut',
    onUpdate: () => {
      window.scrollTo(0, scrollProxy.y);
    },
    onComplete: () => {
      activeScrollTween = null;
    },
  });
}

let hud;
let experience;

function applyReducedMotion(enabled) {
  reducedMotion = enabled;
  if (enabled) {
    cancelWaypointTween();
    currentProgress = targetProgress;
    smoothedVelocity = 0;
  }
  if (experience) experience.setReducedMotion(enabled);
  if (hud) hud.setReducedMotion(enabled);
}

hud = new HudOverlay(hudRoot, {
  reducedMotion,
  onSelectWaypoint: (idx) => jumpToWaypoint(idx),
  onToggleReducedMotion: () => applyReducedMotion(!reducedMotion),
});

experience = new Experience(canvas, {
  reducedMotion,
  onHoverChange: (spec) => {
    hud.setHoveredSpecimen(spec);
  },
  onParticleStateChange: (state) => {
    hud.setParticleState(state);
  },
});

computeScrollTarget();
currentProgress = targetProgress;

function onScroll() {
  computeScrollTarget();
  if (!activeScrollTween) {
    scheduleMagneticSnap();
  }
}

function onPointerDown(e) {
  if (e.target && e.target.closest && e.target.closest('#hud-root button, #hud-root a')) {
    return;
  }
  isDragging = true;
  lastDragX = e.clientX;
  lastDragY = e.clientY;
}

function onPointerMove(e) {
  const w = Math.max(window.innerWidth, 1);
  const h = Math.max(window.innerHeight, 1);
  const nx = (e.clientX / w) * 2 - 1;
  const ny = -((e.clientY / h) * 2 - 1);
  experience.setPointer(nx, ny, true);

  if (isDragging) {
    const dx = (e.clientX - lastDragX) / w;
    const dy = (e.clientY - lastDragY) / h;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    experience.cameraRig.addOrbitDelta(dx, dy);
  }
}

function onPointerUp() {
  if (isDragging) {
    isDragging = false;
    experience.cameraRig.resetOrbit();
  }
}

function onPointerLeave() {
  isDragging = false;
  experience.cameraRig.resetOrbit();
  experience.setPointer(0, 0, false);
}

function onClick(e) {
  if (e.target && e.target.closest && e.target.closest('#hud-root button, #hud-root a')) {
    return;
  }
  experience.handlePointerClick();
}

function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  experience.resize(width, height);
  computeScrollTarget();
}

function onMotionPreferenceChange(e) {
  applyReducedMotion(e.matches);
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('wheel', cancelWaypointTween, { passive: true });
window.addEventListener('touchstart', cancelWaypointTween, { passive: true });
window.addEventListener('pointerdown', onPointerDown, { passive: true });
window.addEventListener('pointermove', onPointerMove, { passive: true });
window.addEventListener('pointerup', onPointerUp, { passive: true });
window.addEventListener('pointerleave', onPointerLeave, { passive: true });
window.addEventListener('click', onClick);
window.addEventListener('resize', onResize);
motionQuery.addEventListener('change', onMotionPreferenceChange);

let rafId = 0;
let startTime = performance.now();
let lastTime = startTime;
let fpsFrames = 0;
let fpsTimer = 0;
let measuredFps = 60;

function tick(now) {
  rafId = window.requestAnimationFrame(tick);

  const rawDt = (now - lastTime) * 0.001;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
  const elapsedTime = (now - startTime) * 0.001;

  fpsFrames += 1;
  fpsTimer += rawDt;
  if (fpsTimer >= 0.25) {
    measuredFps = fpsFrames / fpsTimer;
    fpsFrames = 0;
    fpsTimer = 0;
  }

  const prevProgress = currentProgress;
  if (reducedMotion) {
    currentProgress = targetProgress;
    smoothedVelocity = 0;
  } else {
    const scrollDamp = 1 - Math.exp(-6.8 * dt);
    currentProgress += (targetProgress - currentProgress) * scrollDamp;

    if (Math.abs(targetProgress - currentProgress) < 0.00005) {
      currentProgress = targetProgress;
    }

    const instantVel = (currentProgress - prevProgress) / dt;
    const velDamp = 1 - Math.exp(-10.0 * dt);
    smoothedVelocity += (instantVel - smoothedVelocity) * velDamp;
  }

  experience.update(elapsedTime, dt, currentProgress, smoothedVelocity);
  const screenAnchor = experience.getActiveScreenAnchor();
  hud.update(currentProgress, smoothedVelocity, experience.camera.position.z, measuredFps, screenAnchor);
}

rafId = window.requestAnimationFrame(tick);

window.addEventListener('beforeunload', () => {
  window.cancelAnimationFrame(rafId);
  cancelWaypointTween();
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('wheel', cancelWaypointTween);
  window.removeEventListener('touchstart', cancelWaypointTween);
  window.removeEventListener('pointerdown', onPointerDown);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointerleave', onPointerLeave);
  window.removeEventListener('click', onClick);
  window.removeEventListener('resize', onResize);
  motionQuery.removeEventListener('change', onMotionPreferenceChange);
  hud.dispose();
  experience.dispose();
});
