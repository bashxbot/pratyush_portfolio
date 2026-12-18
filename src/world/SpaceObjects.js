import * as THREE from 'three';

const PULSAR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PULSAR_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform float uPulse;
  uniform float uMotionScale;
  uniform float uDistFade;
  uniform vec3 uColor;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float t = uTime * uMotionScale;
    float rot = 0.45 + sin(t * 0.5) * 0.15;
    float cs = cos(rot);
    float sn = sin(rot);
    vec2 rp = mat2(cs, -sn, sn, cs) * p;

    // Bright neutron core + twin polar synchrotron jets
    float core = exp(-r * 14.0) * (1.2 + uHover * 0.8);
    float jetBeam = exp(-abs(rp.x) * 26.0) * exp(-abs(rp.y) * 2.2) * (0.65 + 0.35 * sin(t * 6.0 - abs(rp.y) * 8.0));
    float pulseRing = exp(-abs(r - (0.18 + (1.0 - uPulse) * 0.72)) * 28.0) * uPulse * 1.4;

    float intensity = (core + jetBeam + pulseRing) * (1.0 - smoothstep(0.55, 1.0, r));
    vec3 col = mix(uColor, vec3(1.0), clamp(core * 0.8 + pulseRing * 0.5, 0.0, 1.0)) * intensity;
    gl_FragColor = vec4(col * uDistFade, clamp(intensity, 0.0, 1.0) * uDistFade);
  }
`;

const GALAXY_VERT = /* glsl */ `
  attribute float aRadius;
  attribute float aAngle;
  attribute float aSeed;

  uniform float uTime;
  uniform float uHover;
  uniform float uPulse;
  uniform float uPixelRatio;
  uniform float uMotionScale;

  varying float vAlpha;
  varying float vCore;

  void main() {
    float t = uTime * uMotionScale;
    float theta = aAngle + t * (0.28 / max(aRadius, 0.35)) * (1.0 + uHover * 1.2);
    float r = aRadius + uPulse * 0.35 * (1.0 - aSeed * 0.5);

    vec3 pos = vec3(
      cos(theta) * r,
      (aSeed - 0.5) * 0.28 * exp(-r * 0.45),
      sin(theta) * r
    );

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 0.5);

    vCore = exp(-r * 0.75);
    vAlpha = (1.0 - smoothstep(1.8, 3.4, r)) * (0.4 + 0.55 * aSeed);

    gl_PointSize = clamp(((5.5 + aSeed * 5.5) * uPixelRatio) / dist, 1.0, 5.5);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const GALAXY_FRAG = /* glsl */ `
  uniform vec3 uColorOuter;
  uniform float uDistFade;

  varying float vAlpha;
  varying float vCore;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;

    float soft = pow(smoothstep(0.5, 0.05, r), 1.8);
    vec3 col = mix(uColorOuter, vec3(1.0), vCore * 0.85);
    gl_FragColor = vec4(col * uDistFade, soft * vAlpha * uDistFade);
  }
`;

const REMNANT_VERT = /* glsl */ `
  attribute float aSeed;

  uniform float uTime;
  uniform float uHover;
  uniform float uPulse;
  uniform float uPixelRatio;
  uniform float uMotionScale;

  varying float vAlpha;
  varying float vEnergy;

  void main() {
    float t = uTime * 0.35 * uMotionScale;
    vec3 dir = normalize(position + vec3(0.0001));
    float radial = length(position);

    // Filamentary supernova shockwave breathing + click expansion
    float wave = sin(radial * 2.8 - t * 2.2 + aSeed * 8.0) * 0.14;
    vec3 pos = position + dir * (wave + uHover * 0.18 + uPulse * 0.55 * (1.0 - aSeed * 0.4));

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 0.5);

    vEnergy = clamp(0.35 + aSeed * 0.55 + uHover * 0.3 + uPulse * 0.6, 0.0, 1.0);
    vAlpha = (0.38 + 0.52 * aSeed) * (1.0 - smoothstep(2.2, 3.2, radial));

    gl_PointSize = clamp(((8.0 + aSeed * 8.5) * uPixelRatio) / dist, 1.5, 9.5);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const REMNANT_FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uDistFade;

  varying float vAlpha;
  varying float vEnergy;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;

    float soft = pow(smoothstep(0.5, 0.05, r), 1.8);
    vec3 col = mix(uColorA, uColorB, vEnergy);
    gl_FragColor = vec4(col * uDistFade, soft * vAlpha * uDistFade);
  }
`;

/**
 * Deep-space shader phenomena along the Z-corridor (faint from afar, sharp up close):
 * 1. Interactive Pulsar (neutron core + twin polar jets)
 * 2. Spiral Galaxy Cluster (5,000-particle logarithmic spiral)
 * 3. Filamentary Supernova Remnant (4,500-particle expanding shockwave shell)
 */
export class SpaceObjects {
  constructor({ reducedMotion = false } = {}) {
    this.root = new THREE.Group();
    this.reducedMotion = reducedMotion;

    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._disposables = [];

    this._pulsarPos = new THREE.Vector3(-4.8, 1.6, -68.0);
    this._pulsarSphere = new THREE.Sphere(this._pulsarPos, 2.8);
    this._pulsarHovered = false;
    this._pulsarHoverVal = 0;
    this._pulsarPulse = 0;

    this._galaxyPos = new THREE.Vector3(5.0, -1.2, -108.0);
    this._galaxySphere = new THREE.Sphere(this._galaxyPos, 3.4);
    this._galaxyHovered = false;
    this._galaxyHoverVal = 0;
    this._galaxyPulse = 0;

    this._remnantPos = new THREE.Vector3(0.9, 0.25, -168.0);
    this._remnantSphere = new THREE.Sphere(this._remnantPos, 3.4);
    this._remnantHovered = false;
    this._remnantHoverVal = 0;
    this._remnantPulse = 0;

    this._buildPulsar();
    this._buildGalaxy();
    this._buildSupernovaRemnant();
  }

  _buildPulsar() {
    const geo = new THREE.PlaneGeometry(5.6, 5.6);
    this._pulsarMat = new THREE.ShaderMaterial({
      vertexShader: PULSAR_VERT,
      fragmentShader: PULSAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHover: { value: 0 },
        uPulse: { value: 0 },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uDistFade: { value: 0.2 },
        uColor: { value: new THREE.Color(0x34d399) },
      },
    });
    this._pulsarMesh = new THREE.Mesh(geo, this._pulsarMat);
    this._pulsarMesh.position.copy(this._pulsarPos);
    this._pulsarMesh.renderOrder = 2;
    this.root.add(this._pulsarMesh);
    this._disposables.push(geo, this._pulsarMat);
  }

  _buildGalaxy() {
    const count = 5000;
    const positions = new Float32Array(count * 3);
    const radii = new Float32Array(count);
    const angles = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r1 = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;
      const r2 = (((Math.sin(i * 78.233) * 28411.123) % 1) + 1) % 1;
      const r3 = (((Math.sin(i * 39.425) * 19283.71) % 1) + 1) % 1;

      const rad = 0.15 + Math.pow(r1, 1.5) * 3.1;
      const arm = (i % 2) * Math.PI + rad * 1.45 + (r2 - 0.5) * 0.7;

      radii[i] = rad;
      angles[i] = arm;
      seeds[i] = r3;

      positions[i * 3] = Math.cos(arm) * rad;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = Math.sin(arm) * rad;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this._galaxyMat = new THREE.ShaderMaterial({
      vertexShader: GALAXY_VERT,
      fragmentShader: GALAXY_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHover: { value: 0 },
        uPulse: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uDistFade: { value: 0.2 },
        uColorOuter: { value: new THREE.Color(0xa8e6ff) },
      },
    });

    this._galaxyPoints = new THREE.Points(geo, this._galaxyMat);
    this._galaxyPoints.position.copy(this._galaxyPos);
    this._galaxyPoints.rotation.set(0.65, -0.3, 0.25);
    this._galaxyPoints.renderOrder = 2;
    this.root.add(this._galaxyPoints);
    this._disposables.push(geo, this._galaxyMat);
  }

  _buildSupernovaRemnant() {
    const count = 4500;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r1 = (((Math.sin(i * 19.13) * 43758.5453) % 1) + 1) % 1;
      const r2 = (((Math.sin(i * 43.71) * 28411.123) % 1) + 1) % 1;
      const r3 = (((Math.sin(i * 81.29) * 19283.71) % 1) + 1) % 1;

      // Filamentary shell lobes (non-spherical cosmic shockwave)
      const phi = Math.acos(1 - 2 * r1);
      const theta = r2 * Math.PI * 2.0;
      const filament = 1.0 + 0.42 * Math.sin(phi * 5.0) * Math.cos(theta * 4.0);
      const rad = (0.35 + Math.pow(r3, 0.45) * 2.1) * filament;

      positions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = rad * Math.cos(phi);
      positions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
      seeds[i] = r3;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this._remnantMat = new THREE.ShaderMaterial({
      vertexShader: REMNANT_VERT,
      fragmentShader: REMNANT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHover: { value: 0 },
        uPulse: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uDistFade: { value: 0.2 },
        uColorA: { value: new THREE.Color(0x1d6f96) },
        uColorB: { value: new THREE.Color(0xe0f2fe) },
      },
    });

    this._remnantPoints = new THREE.Points(geo, this._remnantMat);
    this._remnantPoints.position.copy(this._remnantPos);
    this._remnantPoints.renderOrder = 2;
    this.root.add(this._remnantPoints);

    // Crisp luminous neutron core + shockwave halo inside the remnant
    const coreGeo = new THREE.PlaneGeometry(4.4, 4.4);
    this._remnantCoreMat = new THREE.ShaderMaterial({
      vertexShader: PULSAR_VERT,
      fragmentShader: PULSAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHover: { value: 0 },
        uPulse: { value: 0 },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uDistFade: { value: 0.2 },
        uColor: { value: new THREE.Color(0x7dd3fc) },
      },
    });
    this._remnantCoreMesh = new THREE.Mesh(coreGeo, this._remnantCoreMat);
    this._remnantCoreMesh.position.copy(this._remnantPos);
    this._remnantCoreMesh.renderOrder = 3;
    this.root.add(this._remnantCoreMesh);

    this._disposables.push(geo, this._remnantMat, coreGeo, this._remnantCoreMat);
  }

  get isAnyHovered() {
    return this._pulsarHovered || this._galaxyHovered || this._remnantHovered;
  }

  handleClick() {
    if (this._pulsarHovered) {
      this._pulsarPulse = 1.0;
      return true;
    }
    if (this._galaxyHovered) {
      this._galaxyPulse = 1.0;
      return true;
    }
    if (this._remnantHovered) {
      this._remnantPulse = 1.0;
      return true;
    }
    return false;
  }

  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    const scale = enabled ? 0 : 1;
    this._pulsarMat.uniforms.uMotionScale.value = scale;
    this._galaxyMat.uniforms.uMotionScale.value = scale;
    this._remnantMat.uniforms.uMotionScale.value = scale;
    this._remnantCoreMat.uniforms.uMotionScale.value = scale;
  }

  _computeDistFade(camera, pos) {
    const dist = camera.position.distanceTo(pos);
    return 0.18 + 0.82 * (1.0 - THREE.MathUtils.smoothstep(dist, 14.0, 56.0));
  }

  update(elapsedTime, dt, camera, pointerNdcX, pointerNdcY, pointerActive) {
    this._pulsarMesh.quaternion.copy(camera.quaternion);
    this._remnantCoreMesh.quaternion.copy(camera.quaternion);

    this._pulsarHovered = false;
    this._galaxyHovered = false;
    this._remnantHovered = false;

    if (pointerActive) {
      this._pointerNdc.set(pointerNdcX, pointerNdcY);
      this._raycaster.setFromCamera(this._pointerNdc, camera);
      this._pulsarHovered = this._raycaster.ray.intersectsSphere(this._pulsarSphere);
      this._galaxyHovered = this._raycaster.ray.intersectsSphere(this._galaxySphere);
      this._remnantHovered = this._raycaster.ray.intersectsSphere(this._remnantSphere);
    }

    const damp = this.reducedMotion ? 1.0 : 1 - Math.exp(-6.0 * dt);
    this._pulsarHoverVal += ((this._pulsarHovered ? 1 : 0) - this._pulsarHoverVal) * damp;
    this._galaxyHoverVal += ((this._galaxyHovered ? 1 : 0) - this._galaxyHoverVal) * damp;
    this._remnantHoverVal += ((this._remnantHovered ? 1 : 0) - this._remnantHoverVal) * damp;

    this._pulsarPulse *= Math.exp(-3.2 * dt);
    this._galaxyPulse *= Math.exp(-3.2 * dt);
    this._remnantPulse *= Math.exp(-3.2 * dt);

    const mScale = this.reducedMotion ? 0 : 1;
    this._remnantPoints.rotation.y += dt * (0.08 + this._remnantHoverVal * 0.25) * mScale;

    this._pulsarMat.uniforms.uTime.value = elapsedTime;
    this._pulsarMat.uniforms.uHover.value = this._pulsarHoverVal;
    this._pulsarMat.uniforms.uPulse.value = this._pulsarPulse;
    this._pulsarMat.uniforms.uDistFade.value = this._computeDistFade(camera, this._pulsarPos);

    this._galaxyMat.uniforms.uTime.value = elapsedTime;
    this._galaxyMat.uniforms.uHover.value = this._galaxyHoverVal;
    this._galaxyMat.uniforms.uPulse.value = this._galaxyPulse;
    this._galaxyMat.uniforms.uDistFade.value = this._computeDistFade(camera, this._galaxyPos);

    const remFade = this._computeDistFade(camera, this._remnantPos);
    this._remnantMat.uniforms.uTime.value = elapsedTime;
    this._remnantMat.uniforms.uHover.value = this._remnantHoverVal;
    this._remnantMat.uniforms.uPulse.value = this._remnantPulse;
    this._remnantMat.uniforms.uDistFade.value = remFade;

    this._remnantCoreMat.uniforms.uTime.value = elapsedTime;
    this._remnantCoreMat.uniforms.uHover.value = this._remnantHoverVal;
    this._remnantCoreMat.uniforms.uPulse.value = this._remnantPulse;
    this._remnantCoreMat.uniforms.uDistFade.value = remFade;
  }

  dispose() {
    for (let i = 0; i < this._disposables.length; i++) {
      this._disposables[i].dispose();
    }
    this._disposables.length = 0;
  }
}
