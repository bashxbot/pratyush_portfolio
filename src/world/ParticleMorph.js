import * as THREE from 'three';

const PARTICLE_COUNT = 25000;

const PARTICLE_VERT = /* glsl */ `
  attribute vec3 aPositionStart;
  attribute vec3 aPositionTarget;
  attribute vec3 aRandom;

  uniform float uTime;
  uniform float uMorph;
  uniform float uMorphVelocity;
  uniform float uReveal;
  uniform float uPixelRatio;
  uniform float uMotionScale;
  uniform float uPointerActive;
  uniform float uShock;
  uniform vec3 uPointerLocal;

  varying float vSpeed;
  varying float vAlpha;
  varying float vMorph;

  // Compact trigonometric 3D vector potential -> divergence-free curl velocity
  vec3 samplePotential(vec3 p, float t) {
    float x = sin(p.y * 1.15 + t * 0.72) + cos(p.z * 0.95 - t * 0.54);
    float y = sin(p.z * 1.12 - t * 0.65) + cos(p.x * 1.05 + t * 0.48);
    float z = sin(p.x * 0.98 + t * 0.60) + cos(p.y * 1.18 - t * 0.51);
    return vec3(x, y, z);
  }

  vec3 curlNoise3D(vec3 p, float t) {
    const float eps = 0.08;
    vec3 px1 = samplePotential(p + vec3(eps, 0.0, 0.0), t);
    vec3 px0 = samplePotential(p - vec3(eps, 0.0, 0.0), t);
    vec3 py1 = samplePotential(p + vec3(0.0, eps, 0.0), t);
    vec3 py0 = samplePotential(p - vec3(0.0, eps, 0.0), t);
    vec3 pz1 = samplePotential(p + vec3(0.0, 0.0, eps), t);
    vec3 pz0 = samplePotential(p - vec3(0.0, 0.0, eps), t);

    float dFy_dz = (pz1.y - pz0.y) / (2.0 * eps);
    float dFz_dy = (py1.z - py0.z) / (2.0 * eps);
    float dFz_dx = (px1.z - px0.z) / (2.0 * eps);
    float dFx_dz = (pz1.x - pz0.x) / (2.0 * eps);
    float dFx_dy = (py1.y - py0.y) / (2.0 * eps);
    float dFy_dx = (px1.x - px0.x) / (2.0 * eps);

    return vec3(dFz_dy - dFy_dz, dFx_dz - dFz_dx, dFy_dx - dFx_dy);
  }

  void main() {
    float t = uTime * uMotionScale;

    // Stagger morph timing slightly per particle for organic crystalline assembly
    float localMorph = clamp((uMorph * 1.24) - aRandom.x * 0.24, 0.0, 1.0);
    float smoothMorph = localMorph * localMorph * (3.0 - 2.0 * localMorph);

    // 1. Swirling Curl-Noise Vortex state
    float spinAngle = t * (0.28 + aRandom.y * 0.35);
    float cs = cos(spinAngle);
    float sn = sin(spinAngle);
    vec3 vortexBase = aPositionStart;
    vortexBase.xz = mat2(cs, -sn, sn, cs) * vortexBase.xz;

    vec3 curlVel = curlNoise3D(vortexBase * 0.52, t * 0.65);
    vec3 vortexPos = vortexBase + curlVel * (0.52 + aRandom.z * 0.38) * uMotionScale;

    // 2. Crisp 3D Emblem target state (subtle breathing micro-drift)
    vec3 targetPos = aPositionTarget;
    targetPos += curlVel * 0.018 * uMotionScale;

    // Interpolate along a subtle helical arc during transit
    float midArc = sin(smoothMorph * 3.14159265);
    vec3 arcOffset = cross(normalize(targetPos - vortexPos + vec3(0.0001)), vec3(0.0, 1.0, 0.0)) * midArc * 0.45 * aRandom.y;
    vec3 pos = mix(vortexPos, targetPos, smoothMorph) + arcOffset;

    // Click shockwave impulse radiating from emblem center
    float radialDist = length(pos);
    vec3 radialDir = radialDist > 0.001 ? pos / radialDist : vec3(0.0, 1.0, 0.0);
    pos += radialDir * uShock * (0.45 + aRandom.z * 0.45) * sin(radialDist * 2.2 - uTime * 8.0);

    // 3. Tight, surgical pointer repulsion force in local space
    vec3 toParticle = pos - uPointerLocal;
    float pDist = length(toParticle);
    float repelRadius = 0.28;
    float repelMask = smoothstep(repelRadius, 0.0, pDist) * uPointerActive * uReveal;
    vec3 repelDir = pDist > 0.001 ? toParticle / pDist : vec3(0.0, 1.0, 0.0);
    vec3 swirlVec = normalize(cross(repelDir, vec3(0.0, 0.0, 1.0)) + vec3(0.0001));
    float repelForce = pow(repelMask, 1.6);
    pos += (repelDir * 0.22 + swirlVec * 0.10) * repelForce;

    // 4. Velocity metric for color ramp (#1e3a5f -> #7dd3fc -> #ffffff)
    float vortexSpeed = length(curlVel) * (1.0 - smoothMorph * 0.85) * 0.42;
    float transitSpeed = abs(uMorphVelocity) * (0.65 + midArc * 1.35) + midArc * 0.45;
    float shockSpeed = abs(uShock) * 0.9;
    float totalSpeed = vortexSpeed + transitSpeed + repelForce * 1.65 + shockSpeed;
    vSpeed = clamp(totalSpeed, 0.0, 1.35);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float camDist = max(-mvPosition.z, 0.5);

    // Depth & reveal attenuation
    vMorph = smoothMorph;
    vAlpha = uReveal * (0.58 + 0.42 * smoothMorph) * (0.65 + 0.35 * aRandom.z);

    float baseSize = (8.5 + aRandom.y * 8.0 + repelForce * 9.0) * uPixelRatio;
    gl_PointSize = clamp((baseSize / camDist) * uReveal, 0.0, 8.5);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform vec3 uColorRest;
  uniform vec3 uColorMid;
  uniform vec3 uColorPeak;

  varying float vSpeed;
  varying float vAlpha;
  varying float vMorph;

  void main() {
    if (vAlpha < 0.01) discard;

    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;

    float soft = pow(smoothstep(0.5, 0.04, r), 1.65);

    float t1 = smoothstep(0.08, 0.58, vSpeed + vMorph * 0.22);
    float t2 = smoothstep(0.56, 1.15, vSpeed);

    vec3 col = mix(uColorRest, uColorMid, t1);
    col = mix(col, uColorPeak, t2);

    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

/**
 * Generates a 3D sculptural target mesh for the given specimen type and samples its
 * edges & triangles into a Float32Array so the morphed silhouette reads razor-sharp.
 */
function buildTargetPositions(count, type = 'emblem') {
  const parts = [];

  if (type === 'torus-knot') {
    const knot = new THREE.TorusKnotGeometry(1.05, 0.24, 160, 24, 3, 4);
    parts.push(knot);

    const ringA = new THREE.TorusGeometry(1.62, 0.035, 5, 64);
    ringA.rotateX(Math.PI * 0.34);
    ringA.rotateY(0.25);
    parts.push(ringA);

    const ringB = new THREE.TorusGeometry(1.85, 0.03, 5, 64);
    ringB.rotateX(-Math.PI * 0.28);
    ringB.rotateY(-0.45);
    parts.push(ringB);

    const core = new THREE.OctahedronGeometry(0.36, 0);
    parts.push(core);
  } else if (type === 'arch-monolith') {
    const lower = new THREE.BoxGeometry(1.12, 1.38, 1.12);
    lower.translate(0, -1.0, 0);
    parts.push(lower);

    const upper = new THREE.BoxGeometry(0.96, 1.25, 0.96);
    upper.translate(0, 1.04, 0);
    parts.push(upper);

    const plinthBot = new THREE.BoxGeometry(1.45, 0.16, 1.45);
    plinthBot.translate(0, -1.75, 0);
    parts.push(plinthBot);

    const plinthTop = new THREE.BoxGeometry(1.45, 0.16, 1.45);
    plinthTop.translate(0, 1.75, 0);
    parts.push(plinthTop);

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.BoxGeometry(0.08, 3.1, 0.72);
      fin.rotateY(-angle);
      fin.translate(Math.cos(angle) * 0.82, 0, Math.sin(angle) * 0.82);
      parts.push(fin);
    }

    const beacon = new THREE.OctahedronGeometry(0.42, 0);
    parts.push(beacon);
  } else if (type === 'prism-cluster') {
    const nucleus = new THREE.IcosahedronGeometry(0.68, 1);
    parts.push(nucleus);

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const shardCount = 10;
    for (let i = 0; i < shardCount; i++) {
      const t = (i + 0.5) / shardCount;
      const y = 1 - t * 2;
      const rY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const dist = 1.35 + (i % 2) * 0.28;

      const shard = new THREE.OctahedronGeometry(0.36, 0);
      shard.scale(0.62, 1.95, 0.62);
      shard.lookAt(new THREE.Vector3(Math.cos(theta) * rY, y, Math.sin(theta) * rY));
      shard.translate(Math.cos(theta) * rY * dist, y * dist * 1.1, Math.sin(theta) * rY * dist);
      parts.push(shard);
    }

    const orbitRing = new THREE.TorusGeometry(1.82, 0.032, 5, 64);
    orbitRing.rotateX(Math.PI * 0.42);
    orbitRing.rotateY(0.3);
    parts.push(orbitRing);
  } else if (type === 'product-cube') {
    // Stacked product architecture planes + central shipping core
    for (let i = -1; i <= 1; i++) {
      const layer = new THREE.BoxGeometry(1.85 - Math.abs(i) * 0.25, 0.14, 1.85 - Math.abs(i) * 0.25);
      layer.translate(0, i * 0.72, 0);
      parts.push(layer);
    }
    const core = new THREE.OctahedronGeometry(0.48, 0);
    parts.push(core);
    const orbit = new THREE.TorusGeometry(1.68, 0.03, 5, 64);
    orbit.rotateX(Math.PI * 0.36);
    parts.push(orbit);
  } else if (type === 'system-network') {
    // Distributed node-graph lattice (hub + 6 outer service nodes + structural struts)
    const hub = new THREE.OctahedronGeometry(0.55, 0);
    parts.push(hub);
    const ring = new THREE.TorusGeometry(1.55, 0.032, 5, 48);
    ring.rotateX(Math.PI / 2);
    parts.push(ring);
    const ringTilt = new THREE.TorusGeometry(1.55, 0.025, 5, 48);
    ringTilt.rotateX(Math.PI * 0.32);
    ringTilt.rotateY(Math.PI * 0.24);
    parts.push(ringTilt);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const node = new THREE.IcosahedronGeometry(0.26, 0);
      node.translate(Math.cos(a) * 1.55, Math.sin(a * 2) * 0.35, Math.sin(a) * 1.55);
      parts.push(node);
    }
  } else if (type === 'ai-bot') {
    // Minimal architectural AI bot unit: faceted head, optical visor, dual sensors, halo & chassis
    const head = new THREE.BoxGeometry(1.38, 0.96, 1.04);
    head.translate(0, 0.42, 0);
    parts.push(head);
    const visor = new THREE.BoxGeometry(1.06, 0.34, 0.14);
    visor.translate(0, 0.46, 0.56);
    parts.push(visor);
    for (let s = -1; s <= 1; s += 2) {
      const eye = new THREE.OctahedronGeometry(0.13, 0);
      eye.translate(s * 0.28, 0.46, 0.65);
      parts.push(eye);
    }
    const antenna = new THREE.ConeGeometry(0.08, 0.52, 4);
    antenna.translate(0, 1.18, 0);
    parts.push(antenna);
    const halo = new THREE.TorusGeometry(0.95, 0.026, 5, 48);
    halo.rotateX(Math.PI * 0.45);
    halo.translate(0, 1.12, 0);
    parts.push(halo);
    const torso = new THREE.CylinderGeometry(0.46, 0.66, 0.95, 6);
    torso.translate(0, -0.68, 0);
    parts.push(torso);
  } else if (type === 'automation-pipeline') {
    // Interlocking autonomous pipeline loops + directional flow nodes
    for (let i = 0; i < 3; i++) {
      const loop = new THREE.TorusGeometry(1.18, 0.05, 6, 48);
      loop.rotateY((i * Math.PI) / 3);
      loop.rotateX(Math.PI * 0.22);
      parts.push(loop);
    }
    const core = new THREE.OctahedronGeometry(0.42, 0);
    parts.push(core);
  } else if (type === 'apk-binary') {
    // Dissected binary casing: split outer hex-shells + exposed inner core
    const inner = new THREE.IcosahedronGeometry(0.58, 0);
    parts.push(inner);
    for (let s = -1; s <= 1; s += 2) {
      const shell = new THREE.CylinderGeometry(1.15, 1.15, 1.5, 6, 1, true, s > 0 ? 0 : Math.PI, Math.PI * 0.82);
      shell.translate(s * 0.34, 0, 0);
      parts.push(shell);
    }
    const probe = new THREE.ConeGeometry(0.11, 1.35, 4);
    probe.rotateZ(-Math.PI / 4);
    probe.translate(0.95, 0.95, 0);
    parts.push(probe);
  } else if (type === 'cyber-shield') {
    // Faceted geometric defense shield + inner core
    const shield = new THREE.CylinderGeometry(1.42, 0.22, 1.95, 6);
    shield.scale(1.0, 1.0, 0.32);
    parts.push(shield);
    const guard = new THREE.TorusGeometry(1.75, 0.032, 5, 6);
    guard.rotateZ(Math.PI / 6);
    parts.push(guard);
    const core = new THREE.OctahedronGeometry(0.44, 0);
    core.translate(0, 0.15, 0.28);
    parts.push(core);
  } else {
    // 'emblem' — Terminus Cryo-Igloo Seal
    const hexOuter = new THREE.TorusGeometry(2.15, 0.085, 5, 6);
    hexOuter.rotateZ(Math.PI / 6);
    parts.push(hexOuter);

    const hexInner = new THREE.TorusGeometry(1.78, 0.042, 4, 6);
    hexInner.rotateZ(Math.PI / 6);
    parts.push(hexInner);

    for (let i = 0; i < 3; i++) {
      const rib = new THREE.TorusGeometry(1.36, 0.048, 5, 24, Math.PI);
      rib.rotateY((i * Math.PI) / 3);
      rib.translate(0, -0.35, 0);
      parts.push(rib);
    }

    const baseCollar = new THREE.TorusGeometry(1.36, 0.055, 5, 18);
    baseCollar.rotateX(Math.PI / 2);
    baseCollar.translate(0, -0.35, 0);
    parts.push(baseCollar);

    const core = new THREE.OctahedronGeometry(0.62, 0);
    core.scale(0.88, 1.45, 0.88);
    core.translate(0, 0.15, 0);
    parts.push(core);

    for (let i = 0; i < 4; i++) {
      const spike = new THREE.ConeGeometry(0.14, 0.58, 4);
      const angle = (i * Math.PI) / 2;
      spike.rotateZ(angle - Math.PI / 2);
      spike.translate(Math.cos(angle) * 2.48, Math.sin(angle) * 2.48, 0);
      parts.push(spike);
    }
  }

  // Extract edges & triangles from all parts
  const edgeSegments = [];
  const triangles = [];
  let totalArea = 0;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (let p = 0; p < parts.length; p++) {
    const geo = parts[p];
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    const pos = nonIdx.attributes.position;

    for (let i = 0; i < pos.count; i += 3) {
      vA.fromBufferAttribute(pos, i);
      vB.fromBufferAttribute(pos, i + 1);
      vC.fromBufferAttribute(pos, i + 2);

      ab.subVectors(vB, vA);
      ac.subVectors(vC, vA);
      const area = cross.crossVectors(ab, ac).length() * 0.5;

      if (area > 1e-6) {
        totalArea += area;
        triangles.push({
          ax: vA.x, ay: vA.y, az: vA.z,
          bx: vB.x, by: vB.y, bz: vB.z,
          cx: vC.x, cy: vC.y, cz: vC.z,
          cumArea: totalArea,
        });
      }
    }

    const edgesGeo = new THREE.EdgesGeometry(geo, 12);
    const edgePos = edgesGeo.attributes.position;
    for (let i = 0; i < edgePos.count; i += 2) {
      edgeSegments.push({
        ax: edgePos.getX(i), ay: edgePos.getY(i), az: edgePos.getZ(i),
        bx: edgePos.getX(i + 1), by: edgePos.getY(i + 1), bz: edgePos.getZ(i + 1),
      });
    }

    edgesGeo.dispose();
    if (nonIdx !== geo) nonIdx.dispose();
    geo.dispose();
  }

  const out = new Float32Array(count * 3);
  const edgeQuota = Math.floor(count * 0.68);

  // Sample 68% along crisp structural wireframe edges for instant emblem legibility
  for (let i = 0; i < edgeQuota; i++) {
    const seg = edgeSegments[i % edgeSegments.length];
    const t = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const jitter = (((Math.sin(i * 78.233) * 19283.71) % 1 + 1) % 1 - 0.5) * 0.025;
    const i3 = i * 3;
    out[i3] = seg.ax + (seg.bx - seg.ax) * t + jitter;
    out[i3 + 1] = seg.ay + (seg.by - seg.ay) * t + jitter;
    out[i3 + 2] = seg.az + (seg.bz - seg.az) * t + jitter;
  }

  // Sample remaining 32% area-weighted across emblem facets
  for (let i = edgeQuota; i < count; i++) {
    const r = ((((Math.sin(i * 39.425) * 28411.123) % 1) + 1) % 1) * totalArea;
    // Binary search cumulative area
    let lo = 0;
    let hi = triangles.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (triangles[mid].cumArea < r) lo = mid + 1;
      else hi = mid;
    }
    const tri = triangles[lo];

    let u = (((Math.sin(i * 91.7) * 41234.5) % 1) + 1) % 1;
    let v = (((Math.sin(i * 47.3) * 31987.2) % 1) + 1) % 1;
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;

    const i3 = i * 3;
    out[i3] = tri.ax * w + tri.bx * u + tri.cx * v;
    out[i3 + 1] = tri.ay * w + tri.by * u + tri.cy * v;
    out[i3 + 2] = tri.az * w + tri.bz * u + tri.cz * v;
  }

  return out;
}

/**
 * Generates distinct 3D volumetric cloud shapes for each station's resting state
 * so every waypoint has its own signature spatial silhouette before morphing.
 */
function buildStartCloudPositions(count, type = 'emblem') {
  const out = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const u = i / count;
    const r1 = (((Math.sin(i * 17.13) * 43758.5453) % 1) + 1) % 1;
    const r2 = (((Math.sin(i * 53.71) * 29831.193) % 1) + 1) % 1;
    const r3 = (((Math.sin(i * 91.29) * 19283.711) % 1) + 1) % 1;

    if (type === 'concentrated') {
      // Concentrated dense focal field for Section 00
      const phi = Math.acos(1 - 2 * r1);
      const theta = r2 * Math.PI * 2.0 + u * 6.0;
      const radius = 0.12 + Math.pow(r3, 1.35) * 1.45;
      out[i3] = radius * Math.sin(phi) * Math.cos(theta) * 1.5;
      out[i3 + 1] = radius * Math.cos(phi) * 0.72;
      out[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta) * 0.85;
    } else if (type === 'torus-knot') {
      // Toroidal orbital ring cloud
      const majorAngle = u * Math.PI * 2.0 * 7.0 + r1 * 0.5;
      const minorAngle = r2 * Math.PI * 2.0;
      const majorR = 2.05 + (r3 - 0.5) * 0.55;
      const minorR = 0.45 + r3 * 0.72;
      out[i3] = (majorR + minorR * Math.cos(minorAngle)) * Math.cos(majorAngle);
      out[i3 + 1] = minorR * Math.sin(minorAngle) * 1.15;
      out[i3 + 2] = (majorR + minorR * Math.cos(minorAngle)) * Math.sin(majorAngle);
    } else if (type === 'arch-monolith') {
      // Vertical data-stream column cloud
      const angle = (i % 6) * (Math.PI / 3) + u * 4.5 + (r1 - 0.5) * 0.65;
      const radius = 0.42 + Math.pow(r2, 0.8) * 1.55;
      const height = (r3 - 0.5) * 4.4;
      out[i3] = Math.cos(angle) * radius;
      out[i3 + 1] = height;
      out[i3 + 2] = Math.sin(angle) * radius;
    } else if (type === 'prism-cluster') {
      // Spherical nebular constellation cloud
      const phi = Math.acos(1 - 2 * r1);
      const theta = r2 * Math.PI * 2.0;
      const lobe = 1.0 + 0.35 * Math.sin(phi * 3.0) * Math.cos(theta * 3.0);
      const radius = (0.75 + Math.pow(r3, 0.6) * 2.15) * lobe;
      out[i3] = radius * Math.sin(phi) * Math.cos(theta);
      out[i3 + 1] = radius * Math.cos(phi);
      out[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    } else {
      // 3-arm galactic spiral vortex cloud
      const armAngle = (i % 3) * ((Math.PI * 2) / 3) + u * 11.5 + (r1 - 0.5) * 0.9;
      const radius = 0.45 + Math.pow(r2, 0.72) * 3.85;
      const height = (r3 - 0.5) * 2.6 * (1.1 - radius * 0.14);
      out[i3] = Math.cos(armAngle) * radius;
      out[i3 + 1] = height;
      out[i3 + 2] = Math.sin(armAngle) * radius;
    }
  }

  return out;
}

/**
 * 25,000-particle GPU morphing footer system at the final scroll waypoint.
 * Morphs cleanly between a swirling curl-noise vortex and a 3D architectural emblem
 * on pointer hover or click, with vertex-shader pointer repulsion and velocity color shift.
 */
export class ParticleMorph {
  /**
   * @param {Object} options
   * @param {THREE.Vector3} [options.position]
   * @param {number} [options.pixelRatio=1]
   * @param {boolean} [options.reducedMotion=false]
   */
  constructor({
    type = 'emblem',
    spec = null,
    position = new THREE.Vector3(0, 0.15, -78.0),
    pixelRatio = 1,
    reducedMotion = false,
    revealStart = 0.72,
    revealEnd = 0.94,
    alwaysVisible = false,
    focusProgress = 1.0,
    logoUrl = null,
    textTarget = null,
    colors = null,
  } = {}) {
    this.type = type;
    this.spec = spec;
    this.logoUrl = logoUrl;
    this.textTarget = textTarget;
    this.colors = colors || {
      rest: 0x1e3a5f,
      mid: 0x7dd3fc,
      peak: 0xffffff,
    };
    this.root = new THREE.Group();
    this.root.position.copy(position);

    this.reducedMotion = reducedMotion;
    this.revealStart = revealStart;
    this.revealEnd = revealEnd;
    this.alwaysVisible = alwaysVisible;
    this.focusProgress = focusProgress;
    this.isHovered = false;
    this.isLocked = false;
    this._morph = 0;
    this._targetMorph = 0;
    this._morphVelocity = 0;
    this._shock = 0;
    this._reveal = alwaysVisible ? 1 : 0;

    // Pre-allocated ray/plane intersection objects (zero tick allocations)
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._planeNormal = new THREE.Vector3();
    this._worldHit = new THREE.Vector3();
    this._localHit = new THREE.Vector3();

    this._buildGeometryAndMaterial(pixelRatio, reducedMotion);
  }

  _buildGeometryAndMaterial(pixelRatio, reducedMotion) {
    const startPositions = buildStartCloudPositions(PARTICLE_COUNT, this.type);
    const targetPositions = buildTargetPositions(PARTICLE_COUNT, this.type);
    const randoms = new Float32Array(PARTICLE_COUNT * 3);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      randoms[i3] = (((Math.sin(i * 17.13) * 43758.5453) % 1) + 1) % 1;
      randoms[i3 + 1] = (((Math.sin(i * 53.71) * 29831.193) % 1) + 1) % 1;
      randoms[i3 + 2] = (((Math.sin(i * 91.29) * 19283.711) % 1) + 1) % 1;
    }

    this.geometry = new THREE.BufferGeometry();
    // Three.js requires 'position' attribute for bounding checks & draw count
    this.geometry.setAttribute('position', new THREE.BufferAttribute(startPositions, 3));
    this.geometry.setAttribute('aPositionStart', new THREE.BufferAttribute(startPositions, 3));
    this.geometry.setAttribute('aPositionTarget', new THREE.BufferAttribute(targetPositions, 3));
    this.geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 3));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6.0);

    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uMorphVelocity: { value: 0 },
        uReveal: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uMotionScale: { value: reducedMotion ? 0 : 1 },
        uPointerActive: { value: 0 },
        uShock: { value: 0 },
        uPointerLocal: { value: new THREE.Vector3(0, 0, 0) },
        uColorRest: { value: new THREE.Color(this.colors.rest) },
        uColorMid: { value: new THREE.Color(this.colors.mid) },
        uColorPeak: { value: new THREE.Color(this.colors.peak).multiplyScalar(1.22) },
      },
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.root.add(this.points);

    if (this.logoUrl) {
      this._loadLogoTarget(this.logoUrl);
    } else if (this.textTarget) {
      this._buildTextTarget(this.textTarget);
    }
  }

  /**
   * Renders crisp typography onto an offscreen canvas and samples pixels onto 25,000 3D particles.
   * @param {string} text
   */
  _buildTextTarget(text) {
    const isShortMark = text.length <= 4;
    const width = isShortMark ? 300 : 760;
    const height = isShortMark ? 180 : 150;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const fontSize = isShortMark
      ? 124
      : Math.min(62, Math.max(34, Math.floor(660 / Math.max(text.length * 0.56, 1))));
    const weight = isShortMark ? '700' : '500';
    ctx.font = `${weight} ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.fillText(text, width * 0.5, height * 0.5);

    const data = ctx.getImageData(0, 0, width, height).data;
    const validPoints = [];
    const scaleX = isShortMark ? 3.2 : 6.4;
    const scaleY = isShortMark ? 1.9 : 1.26;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const a = data[(y * width + x) * 4 + 3];
        if (a < 100) continue;
        const nx = (x / width - 0.5) * scaleX;
        const ny = -(y / height - 0.5) * scaleY;
        validPoints.push(nx, ny);
      }
    }

    if (validPoints.length < 2) return;

    const targetAttr = this.geometry.getAttribute('aPositionTarget');
    const arr = targetAttr.array;
    const pointPairs = validPoints.length / 2;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const pIdx = (i % pointPairs) * 2;
      const jx = (((Math.sin(i * 19.31) * 43758.5453) % 1) + 1) % 1 - 0.5;
      const jy = (((Math.sin(i * 73.17) * 29831.193) % 1) + 1) % 1 - 0.5;
      const jz = (((Math.sin(i * 41.89) * 19283.711) % 1) + 1) % 1 - 0.5;

      const i3 = i * 3;
      arr[i3] = validPoints[pIdx] + jx * 0.014;
      arr[i3 + 1] = validPoints[pIdx + 1] + jy * 0.014;
      arr[i3 + 2] = jz * 0.07;
    }

    targetAttr.needsUpdate = true;
  }

  /**
   * Samples a real logo image (SVG/JPG/PNG) onto 25,000 3D particle target positions.
   * @param {string} url
   */
  _loadLogoTarget(url) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 200;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      // Sample corner pixel to detect solid background color (e.g., black/white JPG)
      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];
      const bgA = data[3];

      const validPoints = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const idx = (y * size + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];

          if (a < 95) continue;

          // If opaque background exists, filter out pixels matching corner background
          if (bgA > 200) {
            const diff = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
            if (diff < 65) continue;
          }

          const nx = (x / size - 0.5) * 4.0;
          const ny = -(y / size - 0.5) * 4.0;
          validPoints.push(nx, ny);
        }
      }

      if (validPoints.length < 2) return;

      const targetAttr = this.geometry.getAttribute('aPositionTarget');
      const arr = targetAttr.array;
      const pointPairs = validPoints.length / 2;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const pIdx = (i % pointPairs) * 2;
        const jx = (((Math.sin(i * 19.31) * 43758.5453) % 1) + 1) % 1 - 0.5;
        const jy = (((Math.sin(i * 73.17) * 29831.193) % 1) + 1) % 1 - 0.5;
        const jz = (((Math.sin(i * 41.89) * 19283.711) % 1) + 1) % 1 - 0.5;

        const i3 = i * 3;
        arr[i3] = validPoints[pIdx] + jx * 0.02;
        arr[i3 + 1] = validPoints[pIdx + 1] + jy * 0.02;
        arr[i3 + 2] = jz * 0.12;
      }

      targetAttr.needsUpdate = true;
    };
    img.src = url;
  }

  /**
   * Toggles locked emblem morph on click and triggers an outward radial impulse.
   * @returns {boolean} New locked state
   */
  toggleClickMorph() {
    if (this._reveal < 0.25) return false;
    this.isLocked = !this.isLocked;
    this._shock = 1.0;
    return this.isLocked;
  }

  setPixelRatio(pixelRatio) {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  setReducedMotion(enabled) {
    this.reducedMotion = enabled;
    this.material.uniforms.uMotionScale.value = enabled ? 0 : 1;
  }

  /**
   * Updates GPU uniforms, pointer plane projection, and morph spring without allocations.
   * @param {number} elapsedTime
   * @param {number} dt
   * @param {number} scrollProgress Normalized [0, 1]
   * @param {THREE.Camera} camera
   * @param {number} pointerNdcX
   * @param {number} pointerNdcY
   * @param {boolean} pointerActive
   */
  update(elapsedTime, dt, scrollProgress, camera, pointerNdcX, pointerNdcY, pointerActive) {
    // Isolate visibility strictly around each station's waypoint so adjacent elements never overlap
    const distFromWaypoint = Math.abs(scrollProgress - this.focusProgress);
    let inWindow;
    if (this.focusProgress <= 0.01) {
      inWindow = 1.0 - THREE.MathUtils.smoothstep(scrollProgress, 0.011, 0.028);
    } else {
      inWindow = 1.0 - THREE.MathUtils.smoothstep(distFromWaypoint, 0.011, 0.028);
    }
    this._reveal = this.alwaysVisible ? inWindow : THREE.MathUtils.smoothstep(scrollProgress, this.revealStart, this.revealEnd);
    this.points.visible = this._reveal > 0.005;

    // Intersect pointer ray against emblem plane only when this station is actively visible
    let hoveringZone = false;
    if (pointerActive && this._reveal > 0.35) {
      this._pointerNdc.set(pointerNdcX, pointerNdcY);
      this._raycaster.setFromCamera(this._pointerNdc, camera);

      camera.getWorldDirection(this._planeNormal).negate();
      this._hitPlane.setFromNormalAndCoplanarPoint(this._planeNormal, this.root.position);

      const hit = this._raycaster.ray.intersectPlane(this._hitPlane, this._worldHit);
      if (hit) {
        this._localHit.copy(this._worldHit);
        this.root.worldToLocal(this._localHit);
        this.material.uniforms.uPointerLocal.value.copy(this._localHit);

        if (this._localHit.length() < 3.45) {
          hoveringZone = true;
        }
      }
    }

    this.isHovered = hoveringZone;
    this.material.uniforms.uPointerActive.value = pointerActive && hoveringZone ? 1.0 : 0.0;

    // Morph target: automatically crystallize when scrolled to this station's waypoint
    const scrollMorph = 1.0 - THREE.MathUtils.smoothstep(distFromWaypoint, 0.018, 0.058);
    this._targetMorph = this.isLocked ? 1.0 : Math.max(scrollMorph, this.isHovered ? 1.0 : 0.0);

    const prevMorph = this._morph;
    if (this.reducedMotion) {
      this._morph = this._targetMorph;
      this._morphVelocity = 0;
      this._shock = 0;
    } else {
      const morphDamp = 1 - Math.exp(-3.4 * dt);
      this._morph += (this._targetMorph - this._morph) * morphDamp;
      const instantMorphVel = (this._morph - prevMorph) / dt;
      this._morphVelocity += (instantMorphVel - this._morphVelocity) * (1 - Math.exp(-8.0 * dt));
      this._shock *= Math.exp(-5.2 * dt);
    }

    // Gentle orbital presentation of emblem when assembled
    const motionMult = this.reducedMotion ? 0 : 1;
    this.root.rotation.y = Math.sin(elapsedTime * 0.28) * 0.16 * this._morph * motionMult;
    this.root.rotation.x = Math.cos(elapsedTime * 0.22) * 0.06 * this._morph * motionMult;

    this.material.uniforms.uTime.value = elapsedTime;
    this.material.uniforms.uMorph.value = this._morph;
    this.material.uniforms.uMorphVelocity.value = this._morphVelocity;
    this.material.uniforms.uReveal.value = this._reveal;
    this.material.uniforms.uShock.value = this._shock;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
