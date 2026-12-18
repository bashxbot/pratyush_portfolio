import * as THREE from 'three';

const LENS_VERT = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LENS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform float uPulse;
  uniform float uMotionScale;
  uniform float uDistFade;
  uniform vec3 uAccentColor;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float t = uTime * uMotionScale;
    float angle = atan(p.y, p.x);

    // Event horizon singularity core
    float horizonRadius = 0.24 - uPulse * 0.015;
    float coreMask = smoothstep(horizonRadius - 0.012, horizonRadius + 0.008, r);

    // Razor-sharp asymmetric relativistic photon ring
    float ringDist = abs(r - (horizonRadius + 0.022));
    float photonRing = exp(-ringDist * 75.0) * (1.2 + uHover * 0.9 + uPulse * 1.4);

    // Relativistic bent upper/lower lensing arcs (Gargantua-style light bending)
    float warpY = p.y / max(abs(p.x) * 0.55 + 0.35, 0.2);
    float arcNoise = noise(vec2(angle * 3.0 - t * 0.9, r * 7.0 - t * 0.5));
    float upperArc = exp(-abs(r - (0.34 + 0.05 * sin(angle * 2.0 - t))) * 16.0) * smoothstep(-0.1, 0.55, abs(warpY));

    // Doppler beaming: one side slightly brighter as plasma approaches viewer
    float doppler = 0.72 + 0.45 * cos(angle - 0.65);

    // Gravitational shockwave ring on click
    float shock = exp(-abs(r - (0.28 + (1.0 - uPulse) * 0.58)) * 32.0) * uPulse * 1.5;

    float outerFalloff = 1.0 - smoothstep(0.45, 1.0, r);
    float glow = (photonRing + upperArc * (0.45 + 0.55 * arcNoise) * doppler + shock) * outerFalloff;

    vec3 col = mix(uAccentColor, vec3(1.0), clamp(photonRing * 0.65 + shock * 0.5, 0.0, 1.0)) * glow;
    float alpha = clamp((1.0 - coreMask) * 0.98 + glow * 0.85, 0.0, 1.0) * (1.0 - smoothstep(0.82, 1.0, r));

    // Pure black singularity inside event horizon
    col *= coreMask;
    gl_FragColor = vec4(col * uDistFade, alpha * uDistFade);
  }
`;

const STREAM_VERT = /* glsl */ `
  attribute float aOrbitRadius;
  attribute float aAngle;
  attribute float aSpeed;
  attribute float aSeed;

  uniform float uTime;
  uniform float uHover;
  uniform float uPulse;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform vec3 uPointerLocal;
  uniform float uPointerActive;

  varying float vAlpha;
  varying float vHeat;

  void main() {
    float t = uTime * uMotionScale;
    float theta = aAngle + t * aSpeed * (1.0 + uHover * 0.9);
    float r = aOrbitRadius + sin(t * 1.4 + aSeed * 12.0) * 0.08 + uPulse * 0.45 * (1.0 - aSeed * 0.5);

    vec3 pos = vec3(
      cos(theta) * r,
      (aSeed - 0.5) * 0.22 * (1.0 - r * 0.12),
      sin(theta) * r * 0.88
    );

    // Subtle pointer gravitational deflection
    vec3 toPtr = pos - uPointerLocal;
    float pDist = length(toPtr);
    float pull = smoothstep(0.45, 0.0, pDist) * uPointerActive;
    pos += normalize(toPtr + vec3(0.0001)) * pull * 0.2;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 0.5);

    vHeat = clamp(1.0 - (r - 1.1) / 2.8 + uHover * 0.3 + uPulse * 0.5, 0.0, 1.0);
    vAlpha = smoothstep(1.0, 1.35, r) * (1.0 - smoothstep(3.0, 4.2, r)) * (0.45 + 0.45 * aSeed);

    gl_PointSize = clamp(((6.5 + aSeed * 6.5) * uPixelRatio) / dist, 1.0, 6.5);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const STREAM_FRAG = /* glsl */ `
  uniform vec3 uAccentColor;
  uniform float uDistFade;

  varying float vAlpha;
  varying float vHeat;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;

    float soft = pow(smoothstep(0.5, 0.05, r), 1.8);
    vec3 col = mix(uAccentColor * 0.65, vec3(1.0), vHeat * 0.72);
    gl_FragColor = vec4(col * uDistFade, soft * vAlpha * uDistFade);
  }
`;

/**
 * Relativistic gravitational lensing Black Hole:
 * View-aligned spacetime lensing shader + 6,000-particle orbital accretion stream.
 */
export class BlackHole {
  constructor({ position = new THREE.Vector3(4.4, 1.35, -30.0), reducedMotion = false } = {}) {
    this.root = new THREE.Group();
    this.root.position.copy(position);
    this.reducedMotion = reducedMotion;

    this.isHovered = false;
    this._hover = 0;
    this._pulse = 0;

    // Pre-allocated raycast structures (zero tick allocations)
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._hitSphere = new THREE.Sphere(this.root.position, 3.6);
    this._hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._planeNormal = new THREE.Vector3();
    this._worldHit = new THREE.Vector3();
    this._localHit = new THREE.Vector3();

    this._build();
  }

  _build() {
    // 1. Billboard gravitational lensing plane
    this._lensGeo = new THREE.PlaneGeometry(7.2, 7.2);
    this._lensMat = new THREE.ShaderMaterial({
      vertexShader: LENS_VERT,
      fragmentShader: LENS_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uHover: { value: 0 },
        uPulse: { value: 0 },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uDistFade: { value: 1.0 },
        uAccentColor: { value: new THREE.Color(0x7dd3fc) },
      },
    });
    this._lensMesh = new THREE.Mesh(this._lensGeo, this._lensMat);
    this._lensMesh.renderOrder = 2;
    this.root.add(this._lensMesh);

    // 2. 6,000-particle orbital accretion stream
    const count = 6000;
    const positions = new Float32Array(count * 3);
    const orbitRadii = new Float32Array(count);
    const angles = new Float32Array(count);
    const speeds = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r1 = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;
      const r2 = (((Math.sin(i * 78.233) * 28411.123) % 1) + 1) % 1;
      const r3 = (((Math.sin(i * 39.425) * 19283.71) % 1) + 1) % 1;

      const rad = 1.15 + Math.pow(r1, 1.4) * 3.0;
      const ang = r2 * Math.PI * 2.0;

      orbitRadii[i] = rad;
      angles[i] = ang;
      speeds[i] = 0.55 / Math.pow(rad, 0.75);
      seeds[i] = r3;

      positions[i * 3] = Math.cos(ang) * rad;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = Math.sin(ang) * rad;
    }

    this._streamGeo = new THREE.BufferGeometry();
    this._streamGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this._streamGeo.setAttribute('aOrbitRadius', new THREE.BufferAttribute(orbitRadii, 1));
    this._streamGeo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    this._streamGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    this._streamGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this._streamMat = new THREE.ShaderMaterial({
      vertexShader: STREAM_VERT,
      fragmentShader: STREAM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHover: { value: 0 },
        uPulse: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uPointerLocal: { value: new THREE.Vector3() },
        uPointerActive: { value: 0 },
        uDistFade: { value: 1.0 },
        uAccentColor: { value: new THREE.Color(0x7dd3fc) },
      },
    });

    this._streamPoints = new THREE.Points(this._streamGeo, this._streamMat);
    this._streamPoints.rotation.set(0.38, 0.15, -0.22);
    this._streamPoints.renderOrder = 3;
    this.root.add(this._streamPoints);
  }

  triggerPulse() {
    this._pulse = 1.0;
  }

  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    const scale = enabled ? 0 : 1;
    this._lensMat.uniforms.uMotionScale.value = scale;
    this._streamMat.uniforms.uMotionScale.value = scale;
  }

  update(elapsedTime, dt, camera, pointerNdcX, pointerNdcY, pointerActive) {
    // Billboard lensing plane toward camera cleanly
    this._lensMesh.quaternion.copy(camera.quaternion);

    let hovered = false;
    if (pointerActive) {
      this._pointerNdc.set(pointerNdcX, pointerNdcY);
      this._raycaster.setFromCamera(this._pointerNdc, camera);
      hovered = this._raycaster.ray.intersectsSphere(this._hitSphere);

      if (hovered) {
        camera.getWorldDirection(this._planeNormal).negate();
        this._hitPlane.setFromNormalAndCoplanarPoint(this._planeNormal, this.root.position);
        if (this._raycaster.ray.intersectPlane(this._hitPlane, this._worldHit)) {
          this._localHit.copy(this._worldHit);
          this._streamPoints.worldToLocal(this._localHit);
          this._streamMat.uniforms.uPointerLocal.value.copy(this._localHit);
        }
      }
    }

    this.isHovered = hovered;
    this._streamMat.uniforms.uPointerActive.value = hovered ? 1.0 : 0.0;

    const targetHover = hovered ? 1.0 : 0.0;
    const damp = this.reducedMotion ? 1.0 : 1 - Math.exp(-6.0 * dt);
    this._hover += (targetHover - this._hover) * damp;
    this._pulse *= Math.exp(-3.2 * dt);

    const mScale = this.reducedMotion ? 0 : 1;
    this._streamPoints.rotation.x = 0.38 + pointerNdcY * 0.16 * this._hover * mScale;
    this._streamPoints.rotation.z = -0.22 + pointerNdcX * 0.18 * this._hover * mScale;

    // Faintly visible from far away (~0.18), full clarity when close
    const camDist = camera.position.distanceTo(this.root.position);
    const distFade = 0.18 + 0.82 * (1.0 - THREE.MathUtils.smoothstep(camDist, 14.0, 52.0));

    this._lensMat.uniforms.uTime.value = elapsedTime;
    this._lensMat.uniforms.uHover.value = this._hover;
    this._lensMat.uniforms.uPulse.value = this._pulse;
    this._lensMat.uniforms.uDistFade.value = distFade;

    this._streamMat.uniforms.uTime.value = elapsedTime;
    this._streamMat.uniforms.uHover.value = this._hover;
    this._streamMat.uniforms.uPulse.value = this._pulse;
    this._streamMat.uniforms.uDistFade.value = distFade;
  }

  dispose() {
    this._lensGeo.dispose();
    this._lensMat.dispose();
    this._streamGeo.dispose();
    this._streamMat.dispose();
  }
}
