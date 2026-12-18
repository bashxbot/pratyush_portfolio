import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

import { CameraRig } from './CameraRig.js';
import { MONOLITH_SPECS } from '../world/IceMonolith.js';
import { ParticleMorph } from '../world/ParticleMorph.js';
import { BlackHole } from '../world/BlackHole.js';
import { SpaceObjects } from '../world/SpaceObjects.js';
import { OceanZone } from '../world/OceanZone.js';
import frostTransitionFrag from '../shaders/frostTransition.frag?raw';

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uSkyAbyss;
  uniform vec3 uSkySlate;
  uniform vec3 uSkyGlow;
  uniform float uTime;
  uniform float uEnvMode;
  uniform float uMotionScale;

  varying vec3 vDir;

  float interleavedGradientNoise(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float softNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbmSilk(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * softNoise(p);
      p = p * 2.02 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
    float t = uTime * 0.12 * uMotionScale;

    float horizonBand = smoothstep(0.12, 0.52, h) * (1.0 - smoothstep(0.52, 0.94, h));
    vec3 col = mix(uSkyAbyss, uSkySlate, smoothstep(0.08, 0.52, h));
    col = mix(col, uSkyAbyss * 0.82, smoothstep(0.58, 0.98, h));

    // Smooth per-section volumetric light silk (zero hard polygons)
    float fpWeight = max(0.0, 1.0 - abs(uEnvMode - 3.0));
    float grWeight = max(0.0, 1.0 - abs(uEnvMode - 4.0));
    float xWeight  = max(0.0, 1.0 - abs(uEnvMode - 6.0));

    // FeedPlane: smooth rising vertical light streams
    float streamSilk = fbmSilk(vec2(vDir.x * 4.5, vDir.y * 1.4 - t * 1.8));
    // GrowthyAI: smooth flowing harmonic horizontal waves
    float waveSilk = fbmSilk(vec2(vDir.x * 2.4 - t * 0.9, vDir.y * 3.8 + sin(vDir.x * 3.0 + t) * 0.4));
    // General smooth ambient silk
    float baseSilk = fbmSilk(vec2(vDir.x * 2.2 + t * 0.35, vDir.y * 2.6 - t * 0.25));

    float silk = mix(baseSilk, streamSilk, fpWeight);
    silk = mix(silk, waveSilk, grWeight);

    // X section: crisp minimalist vertical monochrome light shaft
    float lightShaft = exp(-abs(vDir.x) * 4.2) * (0.4 + 0.6 * baseSilk) * xWeight;

    col += uSkyGlow * pow(horizonBand, 1.35) * (0.55 + silk * 0.85);
    col += uSkyGlow * lightShaft * 0.45;

    float dither = (interleavedGradientNoise(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(max(col + dither, vec3(0.0)), 1.0);
  }
`;

const DUST_VERT = /* glsl */ `
  attribute float aScale;
  attribute float aSeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform float uEnvMode;

  varying float vAlpha;
  varying float vDepthFade;

  void main() {
    vec3 pos = position;

    float t = uTime * 0.25 * uMotionScale;
    float fpWeight = max(0.0, 1.0 - abs(uEnvMode - 3.0));
    float grWeight = max(0.0, 1.0 - abs(uEnvMode - 4.0));

    // Base smooth laminar float
    vec3 offset = vec3(
      sin(t + aSeed * 18.0 + pos.z * 0.25) * 0.38,
      cos(t * 0.85 + aSeed * 24.0 + pos.x * 0.3) * 0.28,
      sin(t * 0.55 + aSeed * 12.0) * 0.24
    );

    // FeedPlane: smooth upward ascending pipeline stream
    float rise = fract(aSeed + t * 0.16) * 8.0 - 4.0;
    offset.y = mix(offset.y, rise, fpWeight * 0.72);
    offset.x = mix(offset.x, sin(t * 0.9 + aSeed * 20.0) * 0.18, fpWeight * 0.65);

    // GrowthyAI: smooth harmonic sine wave currents
    offset.y = mix(offset.y, sin(pos.x * 0.55 + t * 1.4 + aSeed * 6.0) * 0.65, grWeight * 0.8);

    pos += offset;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPosition.z, 0.1);

    float nearFade = smoothstep(0.8, 3.8, dist);
    float farFade = 1.0 - smoothstep(14.0, 42.0, dist);
    vDepthFade = nearFade * farFade;
    vAlpha = 0.26 + 0.44 * fract(aSeed * 7.31);

    gl_PointSize = clamp((aScale * 22.0 * uPixelRatio) / dist, 1.1, 7.5);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const DUST_FRAG = /* glsl */ `
  uniform vec3 uDustColor;

  varying float vAlpha;
  varying float vDepthFade;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float r = length(centered);
    if (r > 0.5) discard;

    // Soft radial falloff
    float falloff = pow(smoothstep(0.5, 0.0, r), 1.85);

    gl_FragColor = vec4(uDustColor, falloff * vAlpha * vDepthFade);
  }
`;

const FROST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Core WebGL rendering orchestrator:
 * Renderer, Scene, Sky Dome, Fog, Volumetric Dust Motes, Procedural Studio Env,
 * 3 Hero IceMonoliths, CameraRig, Raycaster, and single-pass EffectComposer post-processing.
 */
export class Experience {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} options
   * @param {boolean} [options.reducedMotion=false]
   * @param {function(Object|null): void} [options.onHoverChange]
   */
  constructor(
    canvas,
    { reducedMotion = false, onHoverChange = null, onParticleStateChange = null } = {}
  ) {
    this.canvas = canvas;
    this.reducedMotion = reducedMotion;
    this.onHoverChange = onHoverChange;
    this.onParticleStateChange = onParticleStateChange;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    // Pre-allocated interaction & raycast structures (zero tick allocations)
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2(0, 0);
    this._pointerActive = false;
    this._intersects = [];
    this._hoverTargets = [];
    this._hoveredMonolith = null;
    this._lastParticleHover = false;
    this._lastParticleLocked = false;
    this._projVec = new THREE.Vector3();
    this._anchorResult = { visible: false, x: 0, y: 0, opacity: 0, index: 0 };

    this.fogColor = new THREE.Color(0x090f17);
    this.fogDensity = 0.036;

    // Pre-allocated per-section environment palettes (19 stops: Space -> Supernova -> Ocean Surface -> Deep Abyss)
    this._envPalettes = [
      { abyss: new THREE.Color(0x030509), slate: new THREE.Color(0x0b1628), glow: new THREE.Color(0x0a1c34), fog: new THREE.Color(0x090f17), dust: new THREE.Color(0xa8e6ff) }, // 0: I BUILD THINGS
      { abyss: new THREE.Color(0x03060e), slate: new THREE.Color(0x0a1c38), glow: new THREE.Color(0x0c284a), fog: new THREE.Color(0x071122), dust: new THREE.Color(0x7dd3fc) }, // 1: Systems Torus-Knot
      { abyss: new THREE.Color(0x050811), slate: new THREE.Color(0x101c2e), glow: new THREE.Color(0x142640), fog: new THREE.Color(0x09101c), dust: new THREE.Color(0xa8e6ff) }, // 2: WHAT I'VE BUILT
      { abyss: new THREE.Color(0x110406), slate: new THREE.Color(0x2e0e11), glow: new THREE.Color(0x471510), fog: new THREE.Color(0x160709), dust: new THREE.Color(0xff7854) }, // 3: FeedPlane
      { abyss: new THREE.Color(0x020d09), slate: new THREE.Color(0x07261b), glow: new THREE.Color(0x083826), fog: new THREE.Color(0x04140e), dust: new THREE.Color(0x34d399) }, // 4: GrowthyAI
      { abyss: new THREE.Color(0x040406), slate: new THREE.Color(0x121218), glow: new THREE.Color(0x1a1a24), fog: new THREE.Color(0x07070b), dust: new THREE.Color(0xe4e4e7) }, // 5: SOCIALS
      { abyss: new THREE.Color(0x030304), slate: new THREE.Color(0x121215), glow: new THREE.Color(0x1c1c21), fog: new THREE.Color(0x060607), dust: new THREE.Color(0xe4e4e7) }, // 6: X
      { abyss: new THREE.Color(0x030a14), slate: new THREE.Color(0x07213d), glow: new THREE.Color(0x0a3466), fog: new THREE.Color(0x041221), dust: new THREE.Color(0x3b82f6) }, // 7: LinkedIn
      { abyss: new THREE.Color(0x020710), slate: new THREE.Color(0x081b30), glow: new THREE.Color(0x12395c), fog: new THREE.Color(0x030b14), dust: new THREE.Color(0xa8e6ff) }, // 8: Supernova
      { abyss: new THREE.Color(0x01060c), slate: new THREE.Color(0x041321), glow: new THREE.Color(0x07243b), fog: new THREE.Color(0x020810), dust: new THREE.Color(0x7dd3fc) }, // 9: BENEATH THE SURFACE
      { abyss: new THREE.Color(0x010509), slate: new THREE.Color(0x03131f), glow: new THREE.Color(0x07293c), fog: new THREE.Color(0x01080f), dust: new THREE.Color(0x38bdf8) }, // 10: About Me
      { abyss: new THREE.Color(0x010509), slate: new THREE.Color(0x03121e), glow: new THREE.Color(0x06273b), fog: new THREE.Color(0x01070d), dust: new THREE.Color(0x22d3ee) }, // 11: PRIMARY SKILLS
      { abyss: new THREE.Color(0x010408), slate: new THREE.Color(0x02111d), glow: new THREE.Color(0x06253a), fog: new THREE.Color(0x01060b), dust: new THREE.Color(0x38bdf8) }, // 12: Product Development
      { abyss: new THREE.Color(0x010408), slate: new THREE.Color(0x02101c), glow: new THREE.Color(0x052336), fog: new THREE.Color(0x01060b), dust: new THREE.Color(0x22d3ee) }, // 13: System Design
      { abyss: new THREE.Color(0x010307), slate: new THREE.Color(0x020f1a), glow: new THREE.Color(0x052132), fog: new THREE.Color(0x01050a), dust: new THREE.Color(0x2dd4bf) }, // 14: AI Guidance
      { abyss: new THREE.Color(0x010307), slate: new THREE.Color(0x020d17), glow: new THREE.Color(0x051e30), fog: new THREE.Color(0x01050a), dust: new THREE.Color(0x38bdf8) }, // 15: OTHER SKILLS
      { abyss: new THREE.Color(0x010306), slate: new THREE.Color(0x020c16), glow: new THREE.Color(0x041d2c), fog: new THREE.Color(0x010409), dust: new THREE.Color(0x0ea5e9) }, // 16: Workflow Automation
      { abyss: new THREE.Color(0x010205), slate: new THREE.Color(0x020b14), glow: new THREE.Color(0x041b29), fog: new THREE.Color(0x010408), dust: new THREE.Color(0x14b8a6) }, // 17: APK Reverse Engineering
      { abyss: new THREE.Color(0x010204), slate: new THREE.Color(0x020912), glow: new THREE.Color(0x031825), fog: new THREE.Color(0x010307), dust: new THREE.Color(0x7dd3fc) }, // 18: Cybersecurity
      { abyss: new THREE.Color(0x010204), slate: new THREE.Color(0x020810), glow: new THREE.Color(0x031420), fog: new THREE.Color(0x010205), dust: new THREE.Color(0xa8e6ff) }, // 19: CONNECT Footer
    ];
    this._voidBridgeColor = new THREE.Color(0x04070c);

    this._initRenderer();
    this._initScene();
    this._initStudioEnvironment();
    this._initLights();
    this._initAtmosphere();
    this._initMonoliths();
    this._initBlackHole();
    this._initParticleMorph();
    this._initCameraRig();
    this._initPostProcessing();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = this.fogColor;
    this.scene.fog = new THREE.FogExp2(this.fogColor.getHex(), this.fogDensity);

    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 0.1, 240);
    this.scene.add(this.camera);
  }

  _initStudioEnvironment() {
    // Lightweight procedural studio reflections generated once at boot (no external HDRI fetch)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x060a10);

    const panelGeo = new THREE.PlaneGeometry(1, 1);
    const keyMat = new THREE.MeshBasicMaterial({ color: 0xe3f6ff, side: THREE.DoubleSide });
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x3895bd, side: THREE.DoubleSide });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xa8e6ff, side: THREE.DoubleSide });

    const topStrip = new THREE.Mesh(panelGeo, keyMat);
    topStrip.position.set(0, 7.5, 0);
    topStrip.rotation.x = Math.PI / 2;
    topStrip.scale.set(14, 3.2, 1);

    const leftStrip = new THREE.Mesh(panelGeo, rimMat);
    leftStrip.position.set(-8, 2.2, 4);
    leftStrip.lookAt(0, 0, 0);
    leftStrip.scale.set(2.4, 11, 1);

    const rightFill = new THREE.Mesh(panelGeo, cyanMat);
    rightFill.position.set(8.5, -1.0, -3.5);
    rightFill.lookAt(0, 0, 0);
    rightFill.scale.set(4.5, 9, 1);

    envScene.add(topStrip, leftStrip, rightFill);

    this._envRenderTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this._envRenderTarget.texture;

    panelGeo.dispose();
    keyMat.dispose();
    cyanMat.dispose();
    rimMat.dispose();
    pmrem.dispose();
  }

  _initLights() {
    const hemi = new THREE.HemisphereLight(0x9bd6f2, 0x070a0f, 0.65);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xe0f5ff, 2.1);
    keyLight.position.set(-6, 9, 5);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x1d6f96, 1.85);
    rimLight.position.set(8, -2, -10);
    this.scene.add(rimLight);
  }

  _initAtmosphere() {
    // 1. Vertical gradient sky dome (dynamically themed per waypoint)
    this._skyGeometry = new THREE.SphereGeometry(115, 32, 24);
    this._skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSkyAbyss: { value: this._envPalettes[0].abyss.clone() },
        uSkySlate: { value: this._envPalettes[0].slate.clone() },
        uSkyGlow: { value: this._envPalettes[0].glow.clone() },
        uTime: { value: 0 },
        uEnvMode: { value: 0 },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
      },
    });
    this.skyDome = new THREE.Mesh(this._skyGeometry, this._skyMaterial);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    // 2. Drifting volumetric dust motes along the camera rail
    const count = 1350;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Deterministic Halton-like distribution centered along the Z rail
      const i3 = i * 3;
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 28411.123) % 1 + 1) % 1;
      const rz = ((Math.sin(i * 39.425) * 19283.71) % 1 + 1) % 1;

      positions[i3] = (rx - 0.5) * 18.0;
      positions[i3 + 1] = (ry - 0.5) * 10.5;
      positions[i3 + 2] = 12.0 - rz * 186.0;

      scales[i] = 0.55 + ((i * 0.6180339) % 1) * 1.45;
      seeds[i] = ((i * 0.381966) % 1);
    }

    this._dustGeometry = new THREE.BufferGeometry();
    this._dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this._dustGeometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    this._dustGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this._dustMaterial = new THREE.ShaderMaterial({
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uEnvMode: { value: 0 },
        uDustColor: { value: this._envPalettes[0].dust.clone() },
      },
    });

    this.dustMotes = new THREE.Points(this._dustGeometry, this._dustMaterial);
    this.dustMotes.frustumCulled = false;
    this.dustMotes.renderOrder = 4;
    this.scene.add(this.dustMotes);
  }

  _initMonoliths() {
    this.particleStations = [];

    // Section 00: Concentrated particle focus ("I BUILD THINGS")
    const introStation = new ParticleMorph({
      type: 'concentrated',
      spec: { index: 0, position: [0, 0.28, 2.0] },
      position: new THREE.Vector3(0, 0.28, 2.0),
      pixelRatio: this.pixelRatio,
      reducedMotion: this.reducedMotion,
      alwaysVisible: true,
      focusProgress: 0.0,
      textTarget: 'I BUILD THINGS',
      colors: { rest: 0x1e3a5f, mid: 0xa8e6ff, peak: 0xffffff },
    });
    this.particleStations.push(introStation);
    this.scene.add(introStation.root);

    // Stops 01..18: Showcase, Particle Headlines & Individual Underwater Skills (19 stops total: t = i / 18)
    for (let i = 0; i < MONOLITH_SPECS.length; i++) {
      const spec = MONOLITH_SPECS[i];
      const station = new ParticleMorph({
        type: spec.type,
        spec,
        position: new THREE.Vector3(spec.position[0], spec.position[1], spec.position[2]),
        pixelRatio: this.pixelRatio,
        reducedMotion: this.reducedMotion,
        alwaysVisible: true,
        focusProgress: spec.index / 19,
        logoUrl: spec.logoUrl || null,
        textTarget: spec.textTarget || null,
        colors: spec.particleColors || null,
      });
      this.particleStations.push(station);
      this.scene.add(station.root);
    }
  }

  _initBlackHole() {
    this.blackHole = new BlackHole({
      position: new THREE.Vector3(4.4, 1.35, -30.0),
      reducedMotion: this.reducedMotion,
    });
    this.scene.add(this.blackHole.root);

    this.spaceObjects = new SpaceObjects({
      reducedMotion: this.reducedMotion,
    });
    this.scene.add(this.spaceObjects.root);
  }

  _initParticleMorph() {
    this.oceanZone = new OceanZone({
      pixelRatio: this.pixelRatio,
      reducedMotion: this.reducedMotion,
    });
    this.scene.add(this.oceanZone.root);
  }

  _initCameraRig() {
    this.cameraRig = new CameraRig(this.camera, {
      reducedMotion: this.reducedMotion,
    });
    this.cameraRig.resize(this.width / Math.max(this.height, 1));
  }

  _initPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Single custom final post-processing pass: CA + >0.85 bloom + frost vignette + ACES + grain
    this.frostPass = new ShaderPass({
      name: 'FrostTransitionShader',
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uScrollVelocity: { value: 0 },
        uMotionScale: { value: this.reducedMotion ? 0 : 1 },
        uSubmerge: { value: 0 },
        uResolution: { value: new THREE.Vector2(this.width * this.pixelRatio, this.height * this.pixelRatio) },
      },
      vertexShader: FROST_VERT,
      fragmentShader: frostTransitionFrag,
    });

    this.composer.addPass(this.frostPass);
  }

  /**
   * Updates normalized pointer coordinates in [-1, 1] for camera parallax and hover raycasting.
   * @param {number} ndcX
   * @param {number} ndcY
   * @param {boolean} [active=true]
   */
  setPointer(ndcX, ndcY, active = true) {
    this._pointerNdc.set(ndcX, ndcY);
    this._pointerActive = active;
    this.cameraRig.setPointer(active ? ndcX : 0, active ? ndcY : 0);
  }

  /**
   * Updates reduced-motion setting across camera rig, shaders, and dust motes.
   * @param {boolean} enabled
   */
  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    const motionScale = enabled ? 0 : 1;
    this.cameraRig.setReducedMotion(enabled);
    this._skyMaterial.uniforms.uMotionScale.value = motionScale;
    this._dustMaterial.uniforms.uMotionScale.value = motionScale;
    this.blackHole.setReducedMotion(enabled);
    this.spaceObjects.setReducedMotion(enabled);
    for (let i = 0; i < this.particleStations.length; i++) {
      this.particleStations[i].setReducedMotion(enabled);
    }
    this.oceanZone.setReducedMotion(enabled);
    this.frostPass.uniforms.uMotionScale.value = motionScale;
  }

  /**
   * Handles viewport click on the active 3D particle station or space object.
   * @returns {{ active: boolean, locked: boolean }}
   */
  handlePointerClick() {
    if (this.blackHole && this.blackHole.isHovered) {
      this.blackHole.triggerPulse();
      return { active: true, locked: true };
    }
    if (this.spaceObjects && this.spaceObjects.handleClick()) {
      return { active: true, locked: true };
    }

    for (let i = 0; i < this.particleStations.length; i++) {
      if (this.particleStations[i].isHovered) {
        const locked = this.particleStations[i].toggleClickMorph();
        return { active: true, locked };
      }
    }

    return { active: false, locked: false };
  }

  /**
   * Handles viewport resizes cleanly with capped pixelRatio <= 2.
   * @param {number} width
   * @param {number} height
   */
  resize(width, height) {
    this.width = Math.max(width, 1);
    this.height = Math.max(height, 1);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);

    this.cameraRig.resize(this.width / this.height);

    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);

    this._dustMaterial.uniforms.uPixelRatio.value = this.pixelRatio;
    for (let i = 0; i < this.particleStations.length; i++) {
      this.particleStations[i].setPixelRatio(this.pixelRatio);
    }
    this.oceanZone.setPixelRatio(this.pixelRatio);
    this.frostPass.uniforms.uResolution.value.set(
      this.width * this.pixelRatio,
      this.height * this.pixelRatio
    );
  }

  /**
   * Updates camera, particle stations, particle footer, and renders final frame.
   * Zero allocations occur inside this loop.
   * @param {number} elapsedTime Seconds since start
   * @param {number} dt Frame delta in seconds
   * @param {number} scrollProgress Normalized [0, 1]
   * @param {number} scrollVelocity Instantaneous normalized velocity
   */
  update(elapsedTime, dt, scrollProgress, scrollVelocity) {
    // 1. Update camera path, parallax, orbit & velocity FOV kick
    this.cameraRig.update(scrollProgress, dt, scrollVelocity);

    // Keep sky dome centered on camera so horizon never shifts unnaturally
    this.skyDome.position.copy(this.camera.position);

    // 2. Update all 3 particle stations & detect hovered specimen
    const ptrX = this._pointerNdc.x;
    const ptrY = this._pointerNdc.y;
    let nextHovered = null;
    for (let i = 0; i < this.particleStations.length; i++) {
      const station = this.particleStations[i];
      station.update(elapsedTime, dt, scrollProgress, this.camera, ptrX, ptrY, this._pointerActive);
      if (station.isHovered && !nextHovered) {
        nextHovered = station;
      }
    }

    if (nextHovered !== this._hoveredMonolith) {
      this._hoveredMonolith = nextHovered;
      if (this.onHoverChange) {
        this.onHoverChange(nextHovered ? nextHovered.spec : null);
      }
    }

    // 3. Update Ocean & Abyssal Underwater Zone (fades in smoothly after LinkedIn)
    const oceanState = this.oceanZone.update(
      elapsedTime,
      dt,
      scrollProgress,
      scrollVelocity,
      this.camera,
      ptrX,
      ptrY,
      this._pointerActive
    );

    // 4. Update interactive Black Hole & Space Objects (hidden once submerged underwater)
    const spaceActive = oceanState.submerge < 0.7;
    this.blackHole.root.visible = spaceActive;
    this.spaceObjects.root.visible = spaceActive;
    if (spaceActive) {
      this.blackHole.update(elapsedTime, dt, this.camera, ptrX, ptrY, this._pointerActive);
      this.spaceObjects.update(elapsedTime, dt, this.camera, ptrX, ptrY, this._pointerActive);
    }

    // 5. Interpolate environment palette smoothly across 20 stops with dark void bridge
    const scaled = THREE.MathUtils.clamp(scrollProgress, 0, 1) * 19;
    const idxA = Math.min(18, Math.floor(scaled));
    const idxB = idxA + 1;
    const frac = scaled - idxA;
    const palA = this._envPalettes[idxA];
    const palB = this._envPalettes[idxB];
    const midDip = idxA >= 8 ? 0 : Math.sin(frac * Math.PI) * 0.65;

    this._skyMaterial.uniforms.uSkyAbyss.value.lerpColors(palA.abyss, palB.abyss, frac).lerp(this._voidBridgeColor, midDip);
    this._skyMaterial.uniforms.uSkySlate.value.lerpColors(palA.slate, palB.slate, frac).lerp(this._voidBridgeColor, midDip);
    this._skyMaterial.uniforms.uSkyGlow.value.lerpColors(palA.glow, palB.glow, frac).multiplyScalar(1 - midDip * 0.7);
    this._dustMaterial.uniforms.uDustColor.value.lerpColors(palA.dust, palB.dust, frac);
    this.fogColor.lerpColors(palA.fog, palB.fog, frac).lerp(this._voidBridgeColor, midDip);
    this.scene.fog.color.copy(this.fogColor);

    this._skyMaterial.uniforms.uTime.value = elapsedTime;
    this._skyMaterial.uniforms.uEnvMode.value = scaled;
    this._dustMaterial.uniforms.uEnvMode.value = scaled;

    // 6. Update dust motes and final frost/underwater post-process uniforms
    this._dustMaterial.uniforms.uTime.value = elapsedTime;
    this.frostPass.uniforms.uTime.value = elapsedTime;
    this.frostPass.uniforms.uScrollVelocity.value = scrollVelocity;
    this.frostPass.uniforms.uSubmerge.value = oceanState.submerge;

    // 7. Render composer pipeline
    this.composer.render(dt);
  }

  /**
   * Projects the active 3D station's callout anchor into 2D viewport pixel coordinates.
   * Reuses pre-allocated objects (zero tick allocations).
   * @returns {{ visible: boolean, x: number, y: number, opacity: number, index: number }}
   */
  getActiveScreenAnchor() {
    let bestStation = null;
    let bestReveal = 0.08;
    let bestIndex = 0;

    for (let i = 0; i < this.particleStations.length; i++) {
      const st = this.particleStations[i];
      if (st._reveal > bestReveal) {
        bestReveal = st._reveal;
        bestStation = st;
        bestIndex = st.spec.index;
      }
    }

    if (!bestStation || (bestStation.spec && bestStation.spec.isTitleOnly)) {
      this._anchorResult.visible = false;
      this._anchorResult.opacity = 0;
      this._anchorResult.index = bestStation && bestStation.spec ? bestStation.spec.index : 0;
      return this._anchorResult;
    }

    // Anchor on the lower-right or upper-right perimeter of the 3D sculpture
    this._projVec.copy(bestStation.root.position);
    this._projVec.x += bestStation.root.position.x > 0 ? -1.45 : 1.45;
    this._projVec.y += 0.85;
    this._projVec.project(this.camera);

    const sx = (this._projVec.x * 0.5 + 0.5) * this.width;
    const sy = (-this._projVec.y * 0.5 + 0.5) * this.height;

    this._anchorResult.visible = this._projVec.z < 1.0;
    this._anchorResult.x = sx;
    this._anchorResult.y = sy;
    this._anchorResult.opacity = bestReveal;
    this._anchorResult.index = bestIndex;
    return this._anchorResult;
  }

  dispose() {
    for (let i = 0; i < this.particleStations.length; i++) {
      this.particleStations[i].dispose();
    }
    this.blackHole.dispose();
    this.spaceObjects.dispose();
    this.oceanZone.dispose();
    this._skyGeometry.dispose();
    this._skyMaterial.dispose();
    this._dustGeometry.dispose();
    this._dustMaterial.dispose();
    this._envRenderTarget.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
