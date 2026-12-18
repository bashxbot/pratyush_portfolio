import * as THREE from 'three';

/**
 * Smooth CatmullRomCurve3 camera path scrubbed by normalized scroll progress,
 * layered with frame-rate-independent damped mouse parallax.
 *
 * All math objects are pre-allocated at construction for zero tick-loop GC pressure.
 */
export class CameraRig {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {Object} options
   * @param {boolean} [options.reducedMotion=false]
   */
  constructor(camera, { reducedMotion = false } = {}) {
    this.camera = camera;
    this.reducedMotion = reducedMotion;

    this.baseFov = 45;
    this.parallaxStrengthX = 0.55;
    this.parallaxStrengthY = 0.32;

    // 20 canonical waypoints mapped evenly at t = i / 19
    this.waypointProgress = Array.from({ length: 20 }, (_, i) => i / 19);

    this.positionCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 0.28, 9.6),      // 0: I BUILD THINGS (z = 2.0)
        new THREE.Vector3(1.65, 0.3, -11.2),    // 1: Systems & Architecture (z = -18.0)
        new THREE.Vector3(0.0, 0.22, -30.4),    // 2: WHAT I'VE BUILT (z = -38.0)
        new THREE.Vector3(-1.75, 0.12, -51.2),  // 3: FeedPlane (z = -58.0)
        new THREE.Vector3(1.75, 0.25, -71.2),   // 4: GrowthyAI (z = -78.0)
        new THREE.Vector3(0.0, 0.22, -90.4),    // 5: SOCIALS (z = -98.0)
        new THREE.Vector3(-1.75, 0.2, -111.2),  // 6: X (z = -118.0)
        new THREE.Vector3(1.75, 0.2, -131.2),   // 7: LinkedIn "in" (z = -138.0)
        new THREE.Vector3(0.0, 0.25, -158.0),   // 8: Supernova Space Finale (z = -168.0)
        new THREE.Vector3(0.0, 2.8, -196.0),    // 9: Ocean Surface ("BENEATH THE SURFACE")
        new THREE.Vector3(0.0, -12.0, -210.0),  // 10: Deep Ocean Abyss (About Me)
        new THREE.Vector3(0.0, -17.5, -222.0),  // 11: PRIMARY SKILLS (fluid headline at z = -234)
        new THREE.Vector3(-1.6, -19.5, -239.0), // 12: Product Development (z = -246)
        new THREE.Vector3(1.6, -22.5, -257.0),  // 13: System Design (z = -264)
        new THREE.Vector3(-1.6, -25.5, -275.0), // 14: AI Guidance (z = -282)
        new THREE.Vector3(0.0, -27.2, -286.0),  // 15: OTHER SKILLS (fluid headline at z = -298)
        new THREE.Vector3(1.6, -28.5, -303.0),  // 16: Workflow Automation (z = -310)
        new THREE.Vector3(-1.6, -31.5, -321.0), // 17: APK Reverse Engineering (z = -328)
        new THREE.Vector3(1.6, -34.5, -339.0),  // 18: Cybersecurity (z = -346)
        new THREE.Vector3(0.0, -37.0, -360.0),  // 19: CONNECT ASCII Footer
      ],
      false,
      'centripetal',
      0.5
    );

    this.lookAtCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 0.22, 2.0),      // 0: I BUILD THINGS
        new THREE.Vector3(-0.55, 0.18, -18.0),  // 1: Systems Torus-Knot
        new THREE.Vector3(0.0, 0.2, -38.0),     // 2: WHAT I'VE BUILT
        new THREE.Vector3(0.6, 0.0, -58.0),     // 3: FeedPlane
        new THREE.Vector3(-0.52, 0.15, -78.0),  // 4: GrowthyAI
        new THREE.Vector3(0.0, 0.2, -98.0),     // 5: SOCIALS
        new THREE.Vector3(0.6, 0.15, -118.0),   // 6: X
        new THREE.Vector3(-0.5, 0.15, -138.0),  // 7: LinkedIn
        new THREE.Vector3(0.9, 0.25, -168.0),   // 8: Supernova Remnant
        new THREE.Vector3(0.0, -1.8, -216.0),   // 9: Realistic Pelagic Waves
        new THREE.Vector3(0.0, -10.5, -225.0),  // 10: Deep Ocean Abyssal view
        new THREE.Vector3(0.0, -17.5, -236.0),  // 11: PRIMARY SKILLS focus
        new THREE.Vector3(0.65, -19.5, -246.0), // 12: Product Development
        new THREE.Vector3(-0.65, -22.5, -264.0),// 13: System Design
        new THREE.Vector3(0.65, -25.5, -282.0), // 14: AI Guidance
        new THREE.Vector3(0.0, -27.2, -300.0),  // 15: OTHER SKILLS focus
        new THREE.Vector3(-0.65, -28.5, -310.0),// 16: Workflow Automation
        new THREE.Vector3(0.65, -31.5, -328.0), // 17: APK Reverse Engineering
        new THREE.Vector3(-0.65, -34.5, -346.0),// 18: Cybersecurity
        new THREE.Vector3(0.0, -37.0, -376.0),  // 19: CONNECT ASCII Footer
      ],
      false,
      'centripetal',
      0.5
    );

    // Damped pointer state + drag-to-orbit inspection state
    this._targetPointerX = 0;
    this._targetPointerY = 0;
    this._currentPointerX = 0;
    this._currentPointerY = 0;
    this._orbitYaw = 0;
    this._orbitPitch = 0;
    this._targetOrbitYaw = 0;
    this._targetOrbitPitch = 0;
    this._fovKick = 0;

    // Pre-allocated scratch vectors (zero allocation in update)
    this._curvePos = new THREE.Vector3();
    this._curveLook = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);
    this._finalPos = new THREE.Vector3();
    this._finalLook = new THREE.Vector3();

    this.update(0, 1);
  }

  /**
   * Updates normalized pointer coordinates in [-1, 1].
   * @param {number} nx
   * @param {number} ny
   */
  setPointer(nx, ny) {
    this._targetPointerX = THREE.MathUtils.clamp(nx, -1, 1);
    this._targetPointerY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  /**
   * Applies drag-to-orbit delta around the current focal point.
   * @param {number} dx Normalized horizontal drag delta
   * @param {number} dy Normalized vertical drag delta
   */
  addOrbitDelta(dx, dy) {
    if (this.reducedMotion) return;
    this._targetOrbitYaw = THREE.MathUtils.clamp(this._targetOrbitYaw - dx * 2.2, -0.75, 0.75);
    this._targetOrbitPitch = THREE.MathUtils.clamp(this._targetOrbitPitch + dy * 1.4, -0.45, 0.45);
  }

  resetOrbit() {
    this._targetOrbitYaw = 0;
    this._targetOrbitPitch = 0;
  }

  /**
   * Toggles reduced motion mode dynamically.
   * @param {boolean} enabled
   */
  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    if (enabled) {
      this._currentPointerX = 0;
      this._currentPointerY = 0;
    }
  }

  /**
   * Adapts vertical FOV cleanly for portrait/mobile aspect ratios so sculptures never clip horizontally.
   * @param {number} aspect
   */
  resize(aspect) {
    const responsiveFov =
      aspect < 1.0
        ? THREE.MathUtils.clamp(this.baseFov / Math.pow(Math.max(aspect, 0.45), 0.42), 45, 68)
        : this.baseFov;

    if (Math.abs(this.camera.fov - responsiveFov) > 0.05) {
      this.camera.fov = responsiveFov;
    }
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Evaluates curve position, target gaze, and damped mouse parallax.
   * @param {number} progress Normalized scroll progress in [0, 1]
   * @param {number} dt Frame delta in seconds
   */
  update(progress, dt, scrollVelocity = 0) {
    const clampedProgress = THREE.MathUtils.clamp(progress, 0, 1);

    // Exponential smoothing for pointer parallax, drag-orbit, and velocity FOV kick
    if (this.reducedMotion) {
      this._currentPointerX = 0;
      this._currentPointerY = 0;
      this._orbitYaw = 0;
      this._orbitPitch = 0;
      this._fovKick = 0;
    } else {
      const damping = 1 - Math.exp(-5.5 * dt);
      this._currentPointerX += (this._targetPointerX - this._currentPointerX) * damping;
      this._currentPointerY += (this._targetPointerY - this._currentPointerY) * damping;
      this._orbitYaw += (this._targetOrbitYaw - this._orbitYaw) * damping;
      this._orbitPitch += (this._targetOrbitPitch - this._orbitPitch) * damping;

      const targetKick = Math.min(Math.abs(scrollVelocity), 1.5) * 3.4;
      this._fovKick += (targetKick - this._fovKick) * (1 - Math.exp(-8.0 * dt));
    }

    const desiredFov = this.baseFov + this._fovKick;
    if (Math.abs(this.camera.fov - desiredFov) > 0.04) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    // Populate pre-allocated vectors directly from Catmull-Rom curves
    this.positionCurve.getPoint(clampedProgress, this._curvePos);
    this.lookAtCurve.getPoint(clampedProgress, this._curveLook);

    // Derive camera orthonormal basis to apply local parallax + drag-orbit cleanly
    this._forward.subVectors(this._curveLook, this._curvePos).normalize();
    this._right.crossVectors(this._forward, this._worldUp).normalize();
    this._up.crossVectors(this._right, this._forward).normalize();

    const motionMult = this.reducedMotion ? 0 : 1;
    const offsetX = (this._currentPointerX * this.parallaxStrengthX + this._orbitYaw * 2.6) * motionMult;
    const offsetY = (this._currentPointerY * this.parallaxStrengthY + this._orbitPitch * 2.2) * motionMult;

    this._finalPos.copy(this._curvePos);
    this._finalPos.addScaledVector(this._right, offsetX);
    this._finalPos.addScaledVector(this._up, offsetY);

    // Subtle counter-look offset for deeper parallax separation inside crystal chambers
    this._finalLook.copy(this._curveLook);
    this._finalLook.addScaledVector(this._right, offsetX * 0.28);
    this._finalLook.addScaledVector(this._up, offsetY * 0.24);

    this.camera.position.copy(this._finalPos);
    this.camera.lookAt(this._finalLook);
  }
}
