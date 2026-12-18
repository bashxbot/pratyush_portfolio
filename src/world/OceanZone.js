import * as THREE from 'three';

const WAVE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uScrollSwell;
  uniform float uMotionScale;

  varying vec3 vWorldPos;
  varying vec3 vMacroNormal;
  varying float vCrest;

  void main() {
    vec3 pos = position;
    float t = uTime * uMotionScale;
    float amp = 1.0 + uScrollSwell * 0.55;

    // 5 directional Gerstner-inspired wave swells
    float w1 = sin(pos.x * 0.09 + pos.y * 0.05 + t * 0.95) * 0.85 * amp;
    float w2 = cos(pos.x * 0.17 - pos.y * 0.13 + t * 1.25) * 0.44 * amp;
    float w3 = sin(pos.x * 0.34 + pos.y * 0.27 - t * 1.75) * 0.18 * amp;
    float w4 = cos(pos.x * 0.65 - pos.y * 0.48 + t * 2.15) * 0.07 * amp;

    float h = w1 + w2 + w3 + w4;
    pos.z += h;

    float dHx = (
      cos(pos.x * 0.09 + pos.y * 0.05 + t * 0.95) * 0.09 * 0.85 +
      -sin(pos.x * 0.17 - pos.y * 0.13 + t * 1.25) * 0.17 * 0.44 +
      cos(pos.x * 0.34 + pos.y * 0.27 - t * 1.75) * 0.34 * 0.18 +
      -sin(pos.x * 0.65 - pos.y * 0.48 + t * 2.15) * 0.65 * 0.07
    ) * amp;

    float dHy = (
      cos(pos.x * 0.09 + pos.y * 0.05 + t * 0.95) * 0.05 * 0.85 +
      sin(pos.x * 0.17 - pos.y * 0.13 + t * 1.25) * 0.13 * 0.44 +
      cos(pos.x * 0.34 + pos.y * 0.27 - t * 1.75) * 0.27 * 0.18 +
      sin(pos.x * 0.65 - pos.y * 0.48 + t * 2.15) * 0.48 * 0.07
    ) * amp;

    vec3 localNormal = normalize(vec3(-dHx, -dHy, 1.0));
    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);

    vWorldPos = worldPosition.xyz;
    vMacroNormal = normalize(mat3(modelMatrix) * localNormal);
    vCrest = clamp(h * 0.45 + 0.5, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const WAVE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uMotionScale;
  uniform float uReveal;
  uniform float uSubmerge;

  varying vec3 vWorldPos;
  varying vec3 vMacroNormal;
  varying float vCrest;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Multi-octave capillary wave heightfield for high-frequency liquid micro-normals
  float capillaryHeight(vec2 xz, float t) {
    float h = 0.0;
    vec2 p = xz * 0.45;
    h += noise2D(p + vec2(t * 0.42, -t * 0.31)) * 0.55;
    h += noise2D(p * 2.35 + vec2(-t * 0.65, t * 0.52)) * 0.28;
    h += noise2D(p * 5.10 + vec2(t * 0.95, t * 0.78)) * 0.14;
    return h;
  }

  vec3 computeWaterNormal(vec2 xz, vec3 macroN, float t) {
    const float eps = 0.08;
    float hc = capillaryHeight(xz, t);
    float hx = capillaryHeight(xz + vec2(eps, 0.0), t);
    float hz = capillaryHeight(xz + vec2(0.0, eps), t);
    vec3 microPerturb = vec3((hc - hx) / eps, 0.0, (hc - hz) / eps) * 0.28;
    return normalize(macroN + microPerturb);
  }

  void main() {
    if (uReveal < 0.01) discard;

    float t = uTime * 0.65 * uMotionScale;
    vec3 N = computeWaterNormal(vWorldPos.xz, normalize(vMacroNormal), t);
    if (!gl_FrontFacing) {
      N = -N;
    }

    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 5.0);

    vec3 obsidianTrough = vec3(0.004, 0.012, 0.022);
    vec3 deepScatter = vec3(0.018, 0.115, 0.165);
    vec3 skyReflect = vec3(0.06, 0.15, 0.24);
    vec3 moonDir = normalize(vec3(-0.22, 0.32, -0.92));

    float distFromCenter = length(vWorldPos.xz - vec2(0.0, -216.0));
    float radialFade = 1.0 - smoothstep(32.0, 88.0, distFromCenter);

    vec3 col;
    float alpha;

    if (gl_FrontFacing) {
      // Realistic dark pelagic surface: obsidian troughs + subsurface crest glow + sharp moonlight glints
      vec3 H = normalize(moonDir + V);
      float spec = pow(max(dot(N, H), 0.0), 340.0) * 2.4;
      float broadGlint = pow(max(dot(N, H), 0.0), 42.0) * 0.28;
      float crestScatter = pow(vCrest, 2.8) * pow(clamp(dot(V, -moonDir + N * 0.45), 0.0, 1.0), 2.5);

      col = mix(obsidianTrough, skyReflect, fresnel * 0.78);
      col += deepScatter * crestScatter * 0.85;
      col += vec3(0.72, 0.90, 1.0) * (spec + broadGlint);
      alpha = uReveal * radialFade * clamp(0.78 + fresnel * 0.22, 0.0, 0.98);
    } else {
      // Underwater underside: Snell's window refraction + dark total-internal-reflection border
      float snellWindow = smoothstep(0.28, 0.76, ndotv);
      float rippleCaustic = pow(max(0.0, capillaryHeight(vWorldPos.xz * 1.4, t)), 2.0);
      vec3 overheadLight = mix(vec3(0.008, 0.032, 0.055), vec3(0.14, 0.48, 0.66), snellWindow * (0.45 + 0.55 * rippleCaustic));

      col = overheadLight + vec3(0.35, 0.75, 0.95) * fresnel * 0.16;
      alpha = uReveal * radialFade * (0.68 + 0.28 * uSubmerge);
    }

    gl_FragColor = vec4(col, alpha);
  }
`;

const GODRAY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GODRAY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSubmerge;
  uniform float uMotionScale;
  uniform float uPhase;

  varying vec2 vUv;

  float hash11(float p) {
    return fract(sin(p * 127.1) * 43758.5453);
  }

  float noise1D(float x) {
    float i = floor(x);
    float f = fract(x);
    float u = f * f * (3.0 - 2.0 * f);
    return mix(hash11(i), hash11(i + 1.0), u);
  }

  void main() {
    if (uSubmerge < 0.01) discard;

    float t = uTime * 0.28 * uMotionScale;
    float rayCoord = vUv.x * 13.0 + (1.0 - vUv.y) * 2.4 + uPhase;
    float ray1 = noise1D(rayCoord + t);
    float ray2 = noise1D(rayCoord * 2.2 - t * 0.65);
    float beam = pow(ray1 * 0.65 + ray2 * 0.35, 2.6);

    float verticalFade = smoothstep(0.0, 0.48, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
    float sideFade = smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.76, 1.0, vUv.x));

    vec3 col = vec3(0.16, 0.55, 0.78) * beam * 0.48;
    float alpha = beam * verticalFade * sideFade * uSubmerge * 0.24;

    gl_FragColor = vec4(col, alpha);
  }
`;

const BUBBLE_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aSpeed;
  attribute float aSeed;

  uniform float uTime;
  uniform float uScrollSurge;
  uniform float uReveal;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform vec3 uPointerLocal;
  uniform float uPointerActive;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float t = uTime * uMotionScale;

    // Continuous upward buoyancy loop between y = -36 and y = -1.5
    float span = 34.5;
    float yOffset = mod((pos.y + 36.0) + t * aSpeed + uScrollSurge * (0.55 + aSeed * 0.7), span);
    pos.y = -36.0 + yOffset;

    pos.x += sin(t * 1.1 + aSeed * 20.0 + pos.y * 0.32) * 0.35;
    pos.z += cos(t * 0.9 + aSeed * 14.0 + pos.y * 0.26) * 0.32;

    vec3 toPtr = pos - uPointerLocal;
    float pDist = length(toPtr);
    float repel = smoothstep(1.8, 0.0, pDist) * uPointerActive * uMotionScale;
    pos += normalize(toPtr + vec3(0.0001)) * repel * 0.55;

    float surfaceFade = smoothstep(-35.8, -32.0, pos.y) * (1.0 - smoothstep(-2.8, -1.5, pos.y));

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 0.6);

    vAlpha = uReveal * surfaceFade * (0.38 + 0.45 * aSeed);
    // Fine realistic micro-effervescence rather than oversized cartoon circles
    gl_PointSize = clamp((aSize * 8.5 * uPixelRatio) / dist, 1.0, 5.0) * step(0.01, uReveal);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BUBBLE_FRAG = /* glsl */ `
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.01) discard;

    vec2 uv = gl_PointCoord - vec2(0.5);
    float r = length(uv);
    if (r > 0.5) discard;

    float core = exp(-r * 6.5);
    float rim = smoothstep(0.24, 0.42, r) * (1.0 - smoothstep(0.42, 0.5, r));
    vec3 col = mix(vec3(0.32, 0.78, 0.98), vec3(1.0), core * 0.75);

    gl_FragColor = vec4(col, (rim * 0.45 + core * 0.65) * vAlpha);
  }
`;

const PLANKTON_VERT = /* glsl */ `
  attribute float aSeed;

  uniform float uTime;
  uniform float uSubmerge;
  uniform float uPixelRatio;
  uniform float uMotionScale;

  varying float vAlpha;
  varying float vHue;

  void main() {
    vec3 pos = position;
    float t = uTime * 0.25 * uMotionScale;

    pos.x += sin(t + aSeed * 25.0 + pos.z * 0.18) * 0.85;
    pos.y += cos(t * 0.85 + aSeed * 19.0 + pos.x * 0.2) * 0.5;
    pos.z += sin(t * 0.65 + aSeed * 15.0) * 0.75;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 0.6);

    float twinkle = 0.5 + 0.5 * sin(uTime * (1.2 + aSeed * 1.8) * uMotionScale + aSeed * 31.0);
    vAlpha = uSubmerge * (0.22 + 0.5 * twinkle) * (1.0 - smoothstep(14.0, 44.0, dist));
    vHue = fract(aSeed * 3.7);

    gl_PointSize = clamp(((4.5 + aSeed * 4.5) * uPixelRatio) / dist, 1.0, 5.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PLANKTON_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vHue;

  void main() {
    if (vAlpha < 0.01) discard;
    float r = length(gl_PointCoord - vec2(0.5));
    if (r > 0.5) discard;

    float soft = pow(smoothstep(0.5, 0.04, r), 1.9);
    vec3 col = mix(vec3(0.20, 0.72, 0.96), vec3(0.16, 0.80, 0.72), vHue);
    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

const OCEAN_TEXT_VERT = /* glsl */ `
  attribute vec3 aStartWave;
  attribute vec3 aTargetText;
  attribute float aSeed;

  uniform float uTime;
  uniform float uMorph;
  uniform float uReveal;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform vec3 uPointerLocal;
  uniform float uPointerActive;

  varying float vAlpha;
  varying float vCrest;

  void main() {
    float t = uTime * uMotionScale;
    float m = clamp(uMorph * 1.25 - aSeed * 0.25, 0.0, 1.0);
    float sm = m * m * (3.0 - 2.0 * m);

    // Wave-crest mist starting shape undulating like water spray
    vec3 wavePos = aStartWave;
    wavePos.y += sin(wavePos.x * 0.55 + t * 1.6 + aSeed * 4.0) * 0.42;
    wavePos.z += cos(wavePos.x * 0.35 - t * 1.2) * 0.35;

    // Fluid buoyant upward shimmer on assembled text
    vec3 textPos = aTargetText;
    textPos.y += sin(textPos.x * 1.2 + t * 1.8) * 0.035 * uMotionScale;

    vec3 pos = mix(wavePos, textPos, sm);

    // Tight localized cursor water-ripple deflection
    vec3 toPtr = pos - uPointerLocal;
    float pDist = length(toPtr);
    float repel = smoothstep(0.45, 0.0, pDist) * uPointerActive * uMotionScale;
    pos += normalize(toPtr + vec3(0.0001)) * repel * 0.24;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 0.6);

    vCrest = clamp(sm * 0.65 + repel * 0.8 + 0.2 * sin(t * 2.0 + aSeed * 10.0), 0.0, 1.0);
    vAlpha = uReveal * (0.55 + 0.45 * sm) * (0.6 + 0.4 * aSeed);

    gl_PointSize = clamp(((8.0 + aSeed * 6.5) * uPixelRatio) / dist, 1.0, 7.0) * step(0.01, uReveal);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const OCEAN_TEXT_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vCrest;

  void main() {
    if (vAlpha < 0.01) discard;
    float r = length(gl_PointCoord - vec2(0.5));
    if (r > 0.5) discard;

    float soft = pow(smoothstep(0.5, 0.05, r), 1.7);
    vec3 deepSea = vec3(0.05, 0.35, 0.52);
    vec3 aqua    = vec3(0.22, 0.78, 0.98);
    vec3 foam    = vec3(1.12, 1.22, 1.30);

    vec3 col = mix(deepSea, aqua, smoothstep(0.1, 0.6, vCrest));
    col = mix(col, foam, smoothstep(0.6, 1.0, vCrest));
    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

/**
 * Realistic Pelagic Ocean & Abyssal Underwater Zone (centered at z = -216):
 * Multi-octave capillary wave normals, Snell's window underside, volumetric god-rays,
 * 2,400 micro-effervescence bubbles, and 1,800 bioluminescent abyssal plankton.
 */
export class OceanZone {
  constructor({ pixelRatio = 1, reducedMotion = false } = {}) {
    this.root = new THREE.Group();
    this.reducedMotion = reducedMotion;
    this._disposables = [];

    this._scrollSurge = 0;
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 218.0);
    this._dynamicPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 208.0);
    this._worldHit = new THREE.Vector3();
    this._headlines = [];

    this._buildWaveSurface();
    this._buildGodRays();
    this._buildBubbles(pixelRatio);
    this._buildPlankton(pixelRatio);
    this._initOceanHeadlines(pixelRatio);
  }

  _buildWaveSurface() {
    const geo = new THREE.PlaneGeometry(240, 210, 128, 96);
    this._waveMat = new THREE.ShaderMaterial({
      vertexShader: WAVE_VERT,
      fragmentShader: WAVE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uScrollSwell: { value: 0 },
        uReveal: { value: 0 },
        uSubmerge: { value: 0 },
      },
    });
    this._waveMesh = new THREE.Mesh(geo, this._waveMat);
    this._waveMesh.rotation.x = -Math.PI * 0.5;
    this._waveMesh.position.set(0, -1.2, -236.0);
    this._waveMesh.renderOrder = 2;
    this.root.add(this._waveMesh);
    this._disposables.push(geo, this._waveMat);
  }

  _buildGodRays() {
    this._godRays = [];
    const geo = new THREE.PlaneGeometry(52, 26);

    for (let i = 0; i < 3; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: GODRAY_VERT,
        fragmentShader: GODRAY_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uSubmerge: { value: 0 },
          uMotionScale: { value: this.reducedMotion ? 0 : 1 },
          uPhase: { value: i * 3.7 },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((i - 1) * 5.0, -15.5, -236.0 - i * 14.0);
      mesh.rotation.y = (i - 1) * 0.22;
      mesh.renderOrder = 3;
      this.root.add(mesh);
      this._godRays.push(mat);
      this._disposables.push(mat);
    }

    this._disposables.push(geo);
  }

  _buildBubbles(pixelRatio) {
    const count = 2400;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const speeds = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r1 = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;
      const r2 = (((Math.sin(i * 78.233) * 28411.123) % 1) + 1) % 1;
      const r3 = (((Math.sin(i * 39.425) * 19283.71) % 1) + 1) % 1;
      const r4 = (((Math.sin(i * 91.73) * 15731.9) % 1) + 1) % 1;

      positions[i * 3] = (r1 - 0.5) * 40.0;
      positions[i * 3 + 1] = -36.0 + r2 * 34.5;
      positions[i * 3 + 2] = -196.0 - r3 * 88.0;

      sizes[i] = 0.65 + r4 * 1.45;
      speeds[i] = 0.85 + r1 * 1.65;
      seeds[i] = r4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this._bubbleMat = new THREE.ShaderMaterial({
      vertexShader: BUBBLE_VERT,
      fragmentShader: BUBBLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScrollSurge: { value: 0 },
        uReveal: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uPointerLocal: { value: new THREE.Vector3(0, -16, -218) },
        uPointerActive: { value: 0 },
      },
    });

    this._bubbles = new THREE.Points(geo, this._bubbleMat);
    this._bubbles.frustumCulled = false;
    this._bubbles.renderOrder = 4;
    this.root.add(this._bubbles);
    this._disposables.push(geo, this._bubbleMat);
  }

  _buildPlankton(pixelRatio) {
    const count = 1800;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r1 = (((Math.sin(i * 19.31) * 43758.5453) % 1) + 1) % 1;
      const r2 = (((Math.sin(i * 53.71) * 29831.193) % 1) + 1) % 1;
      const r3 = (((Math.sin(i * 71.13) * 19283.711) % 1) + 1) % 1;

      positions[i * 3] = (r1 - 0.5) * 48.0;
      positions[i * 3 + 1] = -36.0 + r2 * 34.0;
      positions[i * 3 + 2] = -195.0 - r3 * 92.0;
      seeds[i] = r1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this._planktonMat = new THREE.ShaderMaterial({
      vertexShader: PLANKTON_VERT,
      fragmentShader: PLANKTON_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSubmerge: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
      },
    });

    this._plankton = new THREE.Points(geo, this._planktonMat);
    this._plankton.frustumCulled = false;
    this._plankton.renderOrder = 3;
    this.root.add(this._plankton);
    this._disposables.push(geo, this._planktonMat);
  }

  _initOceanHeadlines(pixelRatio) {
    const specs = [
      {
        text: 'BENEATH THE SURFACE',
        focusProgress: 9 / 19,
        pos: new THREE.Vector3(0.0, 0.85, -208.0),
        widthWorld: 8.4,
        heightWorld: 1.55,
        fontSize: 46,
      },
      {
        text: 'PRIMARY SKILLS',
        focusProgress: 11 / 19,
        pos: new THREE.Vector3(0.0, -17.3, -234.0),
        widthWorld: 7.4,
        heightWorld: 1.45,
        fontSize: 50,
      },
      {
        text: 'OTHER SKILLS',
        focusProgress: 15 / 19,
        pos: new THREE.Vector3(0.0, -27.0, -298.0),
        widthWorld: 7.0,
        heightWorld: 1.45,
        fontSize: 50,
      },
    ];

    for (let i = 0; i < specs.length; i++) {
      this._createOceanHeadline(specs[i], pixelRatio);
    }
  }

  _createOceanHeadline(spec, pixelRatio) {
    const count = 18000;
    const width = 760;
    const height = 140;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const validPoints = [];
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `500 ${spec.fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
      ctx.fillText(spec.text, width * 0.5, height * 0.5);

      const data = ctx.getImageData(0, 0, width, height).data;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3] < 100) continue;
          validPoints.push(
            (x / width - 0.5) * spec.widthWorld,
            -(y / height - 0.5) * spec.heightWorld
          );
        }
      }
    }

    const startWave = new Float32Array(count * 3);
    const targetText = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const pairs = Math.max(1, validPoints.length / 2);

    for (let i = 0; i < count; i++) {
      const r1 = (((Math.sin(i * 17.13) * 43758.5453) % 1) + 1) % 1;
      const r2 = (((Math.sin(i * 53.71) * 29831.193) % 1) + 1) % 1;
      const r3 = (((Math.sin(i * 91.29) * 19283.711) % 1) + 1) % 1;
      const i3 = i * 3;

      // Rolling wave-spray start distribution
      startWave[i3] = (r1 - 0.5) * 12.0;
      startWave[i3 + 1] = -1.6 + r2 * 2.2;
      startWave[i3 + 2] = (r3 - 0.5) * 4.5;

      const pIdx = (i % pairs) * 2;
      targetText[i3] = validPoints.length >= 2 ? validPoints[pIdx] + (r1 - 0.5) * 0.02 : startWave[i3];
      targetText[i3 + 1] = validPoints.length >= 2 ? validPoints[pIdx + 1] + (r2 - 0.5) * 0.02 : startWave[i3 + 1];
      targetText[i3 + 2] = (r3 - 0.5) * 0.08;
      seeds[i] = r3;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(startWave, 3));
    geo.setAttribute('aStartWave', new THREE.BufferAttribute(startWave, 3));
    geo.setAttribute('aTargetText', new THREE.BufferAttribute(targetText, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: OCEAN_TEXT_VERT,
      fragmentShader: OCEAN_TEXT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uReveal: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uPointerLocal: { value: new THREE.Vector3() },
        uPointerActive: { value: 0 },
      },
    });

    const points = new THREE.Points(geo, mat);
    points.position.copy(spec.pos);
    points.frustumCulled = false;
    points.renderOrder = 4;
    this.root.add(points);
    this._disposables.push(geo, mat);

    this._headlines.push({
      focusProgress: spec.focusProgress,
      pos: spec.pos,
      morph: 0,
      mat,
      points,
    });
  }

  setPixelRatio(pixelRatio) {
    this._bubbleMat.uniforms.uPixelRatio.value = pixelRatio;
    this._planktonMat.uniforms.uPixelRatio.value = pixelRatio;
    for (let i = 0; i < this._headlines.length; i++) {
      this._headlines[i].mat.uniforms.uPixelRatio.value = pixelRatio;
    }
  }

  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    const scale = enabled ? 0 : 1;
    this._waveMat.uniforms.uMotionScale.value = scale;
    this._bubbleMat.uniforms.uMotionScale.value = scale;
    this._planktonMat.uniforms.uMotionScale.value = scale;
    for (let i = 0; i < this._headlines.length; i++) {
      this._headlines[i].mat.uniforms.uMotionScale.value = scale;
    }
    for (let i = 0; i < this._godRays.length; i++) {
      this._godRays[i].uniforms.uMotionScale.value = scale;
    }
  }

  update(elapsedTime, dt, scrollProgress, scrollVelocity, camera, pointerNdcX, pointerNdcY, pointerActive) {
    // Only reveal after scrolling past the Supernova finale (stop 8 -> 8/18 ≈ 0.444)
    const reveal = THREE.MathUtils.smoothstep(scrollProgress, 0.44, 0.485);
    const submerge = THREE.MathUtils.smoothstep(-camera.position.y, 0.8, 7.5);
    const visible = reveal > 0.005;

    this.root.visible = visible;
    if (!visible) return { reveal: 0, submerge: 0 };

    const absVel = Math.min(Math.abs(scrollVelocity), 1.6);
    if (!this.reducedMotion) {
      this._scrollSurge += absVel * dt * 12.0;
    }

    let bubblePointerActive = 0;
    if (pointerActive && submerge > 0.15) {
      this._pointerNdc.set(pointerNdcX, pointerNdcY);
      this._raycaster.setFromCamera(this._pointerNdc, camera);
      if (this._raycaster.ray.intersectPlane(this._hitPlane, this._worldHit)) {
        this._bubbleMat.uniforms.uPointerLocal.value.copy(this._worldHit);
        bubblePointerActive = 1;
      }
    }

    this._waveMat.uniforms.uTime.value = elapsedTime;
    this._waveMat.uniforms.uScrollSwell.value = absVel;
    this._waveMat.uniforms.uReveal.value = reveal;
    this._waveMat.uniforms.uSubmerge.value = submerge;

    this._bubbleMat.uniforms.uTime.value = elapsedTime;
    this._bubbleMat.uniforms.uScrollSurge.value = this._scrollSurge;
    this._bubbleMat.uniforms.uReveal.value = reveal;
    this._bubbleMat.uniforms.uPointerActive.value = bubblePointerActive;

    this._planktonMat.uniforms.uTime.value = elapsedTime;
    this._planktonMat.uniforms.uSubmerge.value = submerge;

    for (let i = 0; i < this._godRays.length; i++) {
      this._godRays[i].uniforms.uTime.value = elapsedTime;
      this._godRays[i].uniforms.uSubmerge.value = submerge;
    }

    const morphDamp = this.reducedMotion ? 1.0 : 1 - Math.exp(-3.8 * dt);
    for (let i = 0; i < this._headlines.length; i++) {
      const h = this._headlines[i];
      const distFromStop = Math.abs(scrollProgress - h.focusProgress);
      const hReveal = 1.0 - THREE.MathUtils.smoothstep(distFromStop, 0.014, 0.038);
      const targetMorph = 1.0 - THREE.MathUtils.smoothstep(distFromStop, 0.012, 0.034);
      h.morph += (targetMorph - h.morph) * morphDamp;

      let ptrActive = 0;
      if (pointerActive && hReveal > 0.25) {
        this._pointerNdc.set(pointerNdcX, pointerNdcY);
        this._raycaster.setFromCamera(this._pointerNdc, camera);
        this._dynamicPlane.constant = -h.pos.z;
        if (this._raycaster.ray.intersectPlane(this._dynamicPlane, this._worldHit)) {
          h.points.worldToLocal(this._worldHit);
          h.mat.uniforms.uPointerLocal.value.copy(this._worldHit);
          ptrActive = 1;
        }
      }

      h.points.visible = hReveal > 0.005;
      h.mat.uniforms.uTime.value = elapsedTime;
      h.mat.uniforms.uReveal.value = hReveal;
      h.mat.uniforms.uMorph.value = h.morph;
      h.mat.uniforms.uPointerActive.value = ptrActive;
    }

    return { reveal, submerge };
  }

  dispose() {
    for (let i = 0; i < this._disposables.length; i++) {
      this._disposables[i].dispose();
    }
    this._disposables.length = 0;
  }
}
