import * as THREE from 'three';
import iceVert from '../shaders/ice.vert?raw';
import iceFrag from '../shaders/ice.frag?raw';

/**
 * Metadata and spatial staging for the 3 hero sculptural enclosures.
 */
export const MONOLITH_SPECS = [
  {
    id: 'artifact-01',
    index: 1,
    code: '01',
    title: 'Systems & Architecture',
    subtitle: 'Event-driven infrastructure, autonomous AI pipelines, and software built to scale.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: null,
    themeAccent: '#7dd3fc',
    particleColors: { rest: 0x1e3a5f, mid: 0x7dd3fc, peak: 0xffffff },
    type: 'torus-knot',
    position: [-0.85, 0.2, -18.0],
    facetScale: 1.85,
    coreTint: 0x1d6f96,
  },
  {
    id: 'title-built',
    index: 2,
    code: '',
    title: '',
    subtitle: '',
    isTitleOnly: true,
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: "WHAT I'VE BUILT",
    themeAccent: '#a8e6ff',
    particleColors: { rest: 0x1e3a5f, mid: 0xa8e6ff, peak: 0xffffff },
    type: 'concentrated',
    position: [0.0, 0.2, -38.0],
    facetScale: 1.85,
    coreTint: 0x1d6f96,
  },
  {
    id: 'artifact-02',
    index: 3,
    code: '02',
    title: 'FeedPlane',
    subtitle: 'Autonomous AI Instagram management — strategy, reel editing, QA, and self-publishing.',
    linkLabel: 'feedplane.com ↗',
    url: 'https://feedplane.com',
    logoUrl: '/logos/feedplane.svg',
    textTarget: null,
    themeAccent: '#ff5a36',
    particleColors: { rest: 0x5c1916, mid: 0xff5a36, peak: 0xffcbb8 },
    type: 'arch-monolith',
    position: [0.85, 0.0, -58.0],
    facetScale: 1.55,
    coreTint: 0xff5a36,
  },
  {
    id: 'artifact-03',
    index: 4,
    code: '03',
    title: 'GrowthyAI',
    subtitle: 'AI-powered web engineering, 24/7 voice agents, and automated CRM lead workflows.',
    linkLabel: 'growthyai.xyz ↗',
    url: 'https://growthyai.xyz',
    logoUrl: '/logos/growthyai.jpg',
    textTarget: null,
    themeAccent: '#10b981',
    particleColors: { rest: 0x0b3b2c, mid: 0x10b981, peak: 0xa7f3d0 },
    type: 'prism-cluster',
    position: [-0.75, 0.15, -78.0],
    facetScale: 2.1,
    coreTint: 0x10b981,
  },
  {
    id: 'title-socials',
    index: 5,
    code: '',
    title: '',
    subtitle: '',
    isTitleOnly: true,
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: 'SOCIALS',
    themeAccent: '#e4e4e7',
    particleColors: { rest: 0x27272a, mid: 0xd4d4d8, peak: 0xffffff },
    type: 'concentrated',
    position: [0.0, 0.2, -98.0],
    facetScale: 1.8,
    coreTint: 0xffffff,
  },
  {
    id: 'artifact-04',
    index: 6,
    code: '04',
    title: 'X',
    subtitle: 'Notes on distributed AI systems, software architecture, and autonomous tooling.',
    linkLabel: 'x.com ↗',
    url: 'https://x.com',
    logoUrl: '/logos/x.svg',
    textTarget: null,
    themeAccent: '#ffffff',
    particleColors: { rest: 0x27272a, mid: 0xa1a1aa, peak: 0xffffff },
    type: 'emblem',
    position: [0.85, 0.15, -118.0],
    facetScale: 1.8,
    coreTint: 0xffffff,
  },
  {
    id: 'artifact-05',
    index: 7,
    code: '05',
    title: 'LinkedIn',
    subtitle: 'Engineering leadership, technical architecture, and full profile.',
    linkLabel: 'linkedin.com ↗',
    url: 'https://linkedin.com',
    logoUrl: null,
    hudLogoUrl: '/logos/linkedin.svg',
    textTarget: 'in',
    themeAccent: '#0a66c2',
    particleColors: { rest: 0x0a66c2, mid: 0x38bdf8, peak: 0xffffff },
    type: 'emblem',
    position: [-0.75, 0.15, -138.0],
    facetScale: 1.8,
    coreTint: 0x0a66c2,
  },
  {
    id: 'skill-01',
    index: 12,
    code: '06',
    title: 'Product Development',
    subtitle: 'Designing, iterating, and shipping reliable software products from idea to deployment.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: null,
    themeAccent: '#38bdf8',
    particleColors: { rest: 0x082f49, mid: 0x38bdf8, peak: 0xe0f2fe },
    type: 'product-cube',
    position: [0.85, -19.5, -246.0],
    facetScale: 1.75,
    coreTint: 0x38bdf8,
  },
  {
    id: 'skill-02',
    index: 13,
    code: '07',
    title: 'System Design',
    subtitle: 'Architecting resilient backends, clear service boundaries, and scalable data workflows.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: null,
    themeAccent: '#22d3ee',
    particleColors: { rest: 0x083344, mid: 0x22d3ee, peak: 0xecfeff },
    type: 'system-network',
    position: [-0.85, -22.5, -264.0],
    facetScale: 1.75,
    coreTint: 0x22d3ee,
  },
  {
    id: 'skill-03',
    index: 14,
    code: '08',
    title: 'AI Guidance',
    subtitle: 'Structuring eval loops, context engineering, and guardrails to build production-ready AI systems.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: null,
    themeAccent: '#2dd4bf',
    particleColors: { rest: 0x042f2e, mid: 0x2dd4bf, peak: 0xccfbf1 },
    type: 'ai-bot',
    position: [0.85, -25.5, -282.0],
    facetScale: 1.6,
    coreTint: 0x2dd4bf,
  },
  {
    id: 'skill-04',
    index: 16,
    code: '09',
    title: 'Workflow Automation',
    subtitle: 'End-to-end autonomous pipelines — e.g. FeedPlane automating social media, visual approval, and comments/DMs with red teaming.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: null,
    themeAccent: '#38bdf8',
    particleColors: { rest: 0x0c4a6e, mid: 0x0ea5e9, peak: 0xbaf2ff },
    type: 'automation-pipeline',
    position: [-0.85, -28.5, -310.0],
    facetScale: 1.65,
    coreTint: 0x0ea5e9,
  },
  {
    id: 'skill-05',
    index: 17,
    code: '10',
    title: 'APK Reverse Engineering',
    subtitle: 'Started at 15; working knowledge of IDA, Ghidra, JADX, and Android bytecode inspection.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: null,
    themeAccent: '#14b8a6',
    particleColors: { rest: 0x134e4a, mid: 0x14b8a6, peak: 0x99f6e4 },
    type: 'apk-binary',
    position: [0.85, -31.5, -328.0],
    facetScale: 1.75,
    coreTint: 0x14b8a6,
  },
  {
    id: 'skill-06',
    index: 18,
    code: '11',
    title: 'Cybersecurity',
    subtitle: 'Foundational knowledge of application security principles, defensive posture, and red-teaming automated systems.',
    linkLabel: '',
    url: null,
    logoUrl: null,
    textTarget: null,
    themeAccent: '#7dd3fc',
    particleColors: { rest: 0x0f172a, mid: 0x7dd3fc, peak: 0xffffff },
    type: 'cyber-shield',
    position: [-0.85, -34.5, -346.0],
    facetScale: 1.75,
    coreTint: 0x7dd3fc,
  },
];

/**
 * Deterministic pseudo-noise used once at initialization to sculpt crystalline cleavage planes.
 */
function deterministicCrystalHash(x, y, z, seed) {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 19.13) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Sculpts a BufferGeometry into sharp non-indexed crystal facets with baked scaling
 * so the mesh itself maintains an orthonormal (1, 1, 1) scale matrix.
 */
function sculptCrystalGeometry(baseGeometry, { sx, sy, sz, displacement, seed }) {
  const posAttr = baseGeometry.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);

    // Quantize position slightly so co-located seam vertices stay locked (no cracks in hull)
    const qx = Math.round(v.x * 1000) / 1000;
    const qy = Math.round(v.y * 1000) / 1000;
    const qz = Math.round(v.z * 1000) / 1000;

    const h1 = deterministicCrystalHash(qx, qy, qz, seed);
    const h2 = deterministicCrystalHash(qy, qz, qx, seed + 7.1);

    // Angular plane cleavage along dominant axes
    const shear = Math.sin(qy * 1.45 + qx * 0.9) * 0.08;
    const radialScale = 1.0 + (h1 - 0.5) * displacement + shear;

    v.x = v.x * sx * radialScale + (h2 - 0.5) * 0.08;
    v.y = v.y * sy * (1.0 + (h2 - 0.5) * displacement * 0.8);
    v.z = v.z * sz * radialScale;

    posAttr.setXYZ(i, v.x, v.y, v.z);
  }

  const faceted = baseGeometry.index ? baseGeometry.toNonIndexed() : baseGeometry;
  if (faceted !== baseGeometry) {
    baseGeometry.dispose();
  }
  faceted.computeVertexNormals();
  faceted.computeBoundingSphere();
  return faceted;
}

/**
 * Encapsulates one hero sculptural artifact + its custom-shaded faceted crystalline ice enclosure.
 */
export class IceMonolith {
  /**
   * @param {Object} spec Entry from MONOLITH_SPECS
   * @param {Object} sharedResources
   * @param {THREE.Material} sharedResources.darkMetalMaterial
   * @param {THREE.Material} sharedResources.accentMetalMaterial
   * @param {THREE.Material} sharedResources.glowCoreMaterial
   * @param {THREE.Material} sharedResources.wireMaterial
   * @param {number} sharedResources.fogDensity
   * @param {THREE.Color} sharedResources.fogColor
   */
  constructor(spec, sharedResources) {
    this.spec = spec;
    this.root = new THREE.Group();
    this.root.name = spec.id;
    this.root.position.set(spec.position[0], spec.position[1], spec.position[2]);

    // Inner sculptural assembly + outer crystalline ice enclosure
    this.coreGroup = new THREE.Group();
    this.outerGroup = new THREE.Group();
    this.root.add(this.coreGroup);
    this.root.add(this.outerGroup);

    // Pre-allocated state & scratch objects (zero tick-loop allocations)
    this._inverseModel = new THREE.Matrix4();
    this._hover = 0;
    this._targetHover = 0;
    this._baseY = spec.position[1];
    this._phaseOffset = spec.index * 2.094;
    this._disposables = [];

    // References for per-specimen secondary motion
    this._ringA = null;
    this._ringB = null;
    this._orbitShards = [];
    this._shardBasePos = [];
    this._finGroup = null;

    this._buildInnerArtifact(spec.type, sharedResources);
    this._buildIceEnclosure(spec, sharedResources);
  }

  _buildInnerArtifact(type, res) {
    if (type === 'torus-knot') {
      const knotGeo = new THREE.TorusKnotGeometry(0.84, 0.19, 192, 32, 3, 4);
      const knotMesh = new THREE.Mesh(knotGeo, res.darkMetalMaterial);
      knotMesh.renderOrder = 1;
      this.coreGroup.add(knotMesh);

      const filamentGeo = new THREE.TorusKnotGeometry(0.84, 0.028, 160, 12, 3, 4);
      const filamentMesh = new THREE.Mesh(filamentGeo, res.glowCoreMaterial);
      filamentMesh.scale.setScalar(1.03);
      filamentMesh.renderOrder = 1;
      this.coreGroup.add(filamentMesh);

      const ringGeoA = new THREE.TorusGeometry(1.28, 0.015, 12, 96);
      this._ringA = new THREE.Mesh(ringGeoA, res.accentMetalMaterial);
      this._ringA.rotation.set(Math.PI * 0.34, 0.25, 0);
      this._ringA.renderOrder = 1;
      this.coreGroup.add(this._ringA);

      const ringGeoB = new THREE.TorusGeometry(1.42, 0.012, 12, 96);
      this._ringB = new THREE.Mesh(ringGeoB, res.glowCoreMaterial);
      this._ringB.rotation.set(-Math.PI * 0.28, -0.45, 0.3);
      this._ringB.renderOrder = 1;
      this.coreGroup.add(this._ringB);

      const nucleusGeo = new THREE.OctahedronGeometry(0.26, 0);
      const nucleus = new THREE.Mesh(nucleusGeo, res.glowCoreMaterial);
      nucleus.renderOrder = 1;
      this.coreGroup.add(nucleus);

      this._disposables.push(knotGeo, filamentGeo, ringGeoA, ringGeoB, nucleusGeo);
    } else if (type === 'arch-monolith') {
      // Top and bottom stepped architectural monolith pillars with open aperture center
      const slabLowerGeo = new THREE.BoxGeometry(0.88, 1.15, 0.88);
      const slabLower = new THREE.Mesh(slabLowerGeo, res.darkMetalMaterial);
      slabLower.position.y = -0.82;
      slabLower.renderOrder = 1;
      this.coreGroup.add(slabLower);

      const slabUpperGeo = new THREE.BoxGeometry(0.76, 1.05, 0.76);
      const slabUpper = new THREE.Mesh(slabUpperGeo, res.darkMetalMaterial);
      slabUpper.position.y = 0.86;
      slabUpper.renderOrder = 1;
      this.coreGroup.add(slabUpper);

      const plinthGeo = new THREE.BoxGeometry(1.12, 0.14, 1.12);
      const plinthBot = new THREE.Mesh(plinthGeo, res.accentMetalMaterial);
      plinthBot.position.y = -1.42;
      plinthBot.renderOrder = 1;
      const plinthTop = new THREE.Mesh(plinthGeo, res.accentMetalMaterial);
      plinthTop.position.y = 1.42;
      plinthTop.renderOrder = 1;
      this.coreGroup.add(plinthBot, plinthTop);

      // 4 precision vertical architectural fins
      this._finGroup = new THREE.Group();
      const finGeo = new THREE.BoxGeometry(0.045, 2.55, 0.56);
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        const fin = new THREE.Mesh(finGeo, res.accentMetalMaterial);
        fin.position.set(Math.cos(angle) * 0.62, 0, Math.sin(angle) * 0.62);
        fin.rotation.y = -angle;
        fin.renderOrder = 1;
        this._finGroup.add(fin);
      }
      this.coreGroup.add(this._finGroup);

      // Suspended glowing octahedral core inside the split monolith aperture
      const beaconGeo = new THREE.OctahedronGeometry(0.32, 0);
      this._ringA = new THREE.Mesh(beaconGeo, res.glowCoreMaterial);
      this._ringA.renderOrder = 1;
      this.coreGroup.add(this._ringA);

      // Precision datum wireframe frame
      const cageGeo = new THREE.BoxGeometry(1.28, 2.95, 1.28);
      const cageEdges = new THREE.EdgesGeometry(cageGeo);
      cageGeo.dispose();
      const cage = new THREE.LineSegments(cageEdges, res.wireMaterial);
      cage.renderOrder = 1;
      this.coreGroup.add(cage);

      this._disposables.push(slabLowerGeo, slabUpperGeo, plinthGeo, finGeo, beaconGeo, cageEdges);
    } else {
      // Faceted Prism Cluster
      const coreGeo = new THREE.IcosahedronGeometry(0.52, 1);
      const coreMesh = new THREE.Mesh(coreGeo, res.darkMetalMaterial);
      coreMesh.renderOrder = 1;
      this.coreGroup.add(coreMesh);

      const coreWireGeo = new THREE.EdgesGeometry(coreGeo);
      const coreWire = new THREE.LineSegments(coreWireGeo, res.wireMaterial);
      coreWire.scale.setScalar(1.06);
      coreWire.renderOrder = 1;
      this.coreGroup.add(coreWire);

      const shardGeo = new THREE.OctahedronGeometry(0.28, 0);
      shardGeo.scale(0.62, 1.95, 0.62);

      const count = 8;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const y = 1 - t * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * i;
        const dist = 1.06 + (i % 2) * 0.22;

        const bx = Math.cos(theta) * radiusAtY * dist;
        const by = y * dist * 1.1;
        const bz = Math.sin(theta) * radiusAtY * dist;

        const mat = i % 3 === 0 ? res.glowCoreMaterial : res.accentMetalMaterial;
        const shard = new THREE.Mesh(shardGeo, mat);
        shard.position.set(bx, by, bz);
        shard.lookAt(0, 0, 0);
        shard.rotateX(Math.PI * 0.5);
        shard.renderOrder = 1;

        this.coreGroup.add(shard);
        this._orbitShards.push(shard);
        this._shardBasePos.push(new THREE.Vector3(bx, by, bz));
      }

      const ringGeo = new THREE.TorusGeometry(1.38, 0.012, 12, 96);
      this._ringA = new THREE.Mesh(ringGeo, res.glowCoreMaterial);
      this._ringA.rotation.set(Math.PI * 0.42, 0.3, 0);
      this._ringA.renderOrder = 1;
      this.coreGroup.add(this._ringA);

      this._disposables.push(coreGeo, coreWireGeo, shardGeo, ringGeo);
    }
  }

  _buildIceEnclosure(spec, res) {
    let enclosureGeometry;

    if (spec.type === 'torus-knot') {
      enclosureGeometry = sculptCrystalGeometry(new THREE.IcosahedronGeometry(1.98, 1), {
        sx: 1.04,
        sy: 1.14,
        sz: 0.96,
        displacement: 0.22,
        seed: 11.4,
      });
    } else if (spec.type === 'arch-monolith') {
      enclosureGeometry = sculptCrystalGeometry(new THREE.CylinderGeometry(1.22, 1.54, 4.15, 7, 3), {
        sx: 1.02,
        sy: 1.04,
        sz: 1.02,
        displacement: 0.18,
        seed: 29.7,
      });
    } else {
      enclosureGeometry = sculptCrystalGeometry(new THREE.OctahedronGeometry(2.15, 1), {
        sx: 1.06,
        sy: 1.24,
        sz: 0.98,
        displacement: 0.24,
        seed: 43.2,
      });
    }

    const coreTint = new THREE.Color(spec.coreTint);

    const createIceMaterial = (passMode, side) =>
      new THREE.ShaderMaterial({
        vertexShader: iceVert,
        fragmentShader: iceFrag,
        transparent: true,
        depthWrite: false,
        side,
        uniforms: {
          uTime: { value: 0 },
          uHover: { value: 0 },
          uFacetDisplacement: { value: 1.0 },
          uPassMode: { value: passMode },
          uFacetScale: { value: spec.facetScale },
          uFogDensity: { value: res.fogDensity },
          uFogColor: { value: res.fogColor },
          uCoreTint: { value: coreTint },
          uInverseModel: { value: this._inverseModel },
        },
      });

    // Two-pass crystalline shell: back-face depth containment (order 2) -> front-face optics (order 3)
    this.backMaterial = createIceMaterial(0.0, THREE.BackSide);
    this.frontMaterial = createIceMaterial(1.0, THREE.FrontSide);

    this.outerBackMesh = new THREE.Mesh(enclosureGeometry, this.backMaterial);
    this.outerBackMesh.renderOrder = 2;

    this.outerFrontMesh = new THREE.Mesh(enclosureGeometry, this.frontMaterial);
    this.outerFrontMesh.renderOrder = 3;
    this.outerFrontMesh.userData.monolith = this;

    this.outerGroup.add(this.outerBackMesh);
    this.outerGroup.add(this.outerFrontMesh);

    this._disposables.push(enclosureGeometry, this.backMaterial, this.frontMaterial);
  }

  /**
   * Mesh used by Experience raycaster for hover detection.
   * @returns {THREE.Mesh}
   */
  getHitTarget() {
    return this.outerFrontMesh;
  }

  /**
   * Sets target hover state (0 or 1).
   * @param {boolean} hovered
   */
  setHovered(hovered) {
    this._targetHover = hovered ? 1 : 0;
  }

  /**
   * Advances sculptural rotation, hover reactivity, and shader uniforms without allocations.
   * @param {number} elapsedTime
   * @param {number} dt
   * @param {number} pointerNdcX
   * @param {number} pointerNdcY
   * @param {boolean} reducedMotion
   */
  update(elapsedTime, dt, pointerNdcX, pointerNdcY, reducedMotion) {
    const hoverLerp = reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);
    this._hover += (this._targetHover - this._hover) * hoverLerp;

    const motionMult = reducedMotion ? 0 : 1;
    const spinAccel = 1 + this._hover * 1.35;

    // Gentle levitation & counter-rotating inner/outer sculptural motion
    this.root.position.y =
      this._baseY + Math.sin(elapsedTime * 0.65 + this._phaseOffset) * 0.085 * motionMult;

    this.outerGroup.rotation.y += dt * 0.14 * spinAccel * motionMult;
    this.outerGroup.rotation.x =
      Math.sin(elapsedTime * 0.35 + this._phaseOffset) * 0.055 * motionMult +
      pointerNdcY * 0.08 * this._hover * motionMult;
    this.outerGroup.rotation.z =
      Math.cos(elapsedTime * 0.28 + this._phaseOffset) * 0.04 * motionMult -
      pointerNdcX * 0.08 * this._hover * motionMult;

    this.coreGroup.rotation.y -= dt * 0.26 * spinAccel * motionMult;
    this.coreGroup.rotation.x =
      Math.cos(elapsedTime * 0.45 + this._phaseOffset) * 0.09 * motionMult +
      pointerNdcY * 0.16 * this._hover * motionMult;

    // Secondary specimen-specific choreography
    if (this._ringA) {
      this._ringA.rotation.z += dt * (0.35 + this._hover * 0.7) * motionMult;
      this._ringA.rotation.y += dt * 0.18 * motionMult;
    }
    if (this._ringB) {
      this._ringB.rotation.x -= dt * (0.28 + this._hover * 0.65) * motionMult;
    }
    if (this._finGroup) {
      const expand = 1 + this._hover * 0.14;
      this._finGroup.scale.set(expand, 1, expand);
    }
    if (this._orbitShards.length > 0) {
      const radialBoost = 1 + this._hover * 0.22;
      for (let i = 0; i < this._orbitShards.length; i++) {
        const shard = this._orbitShards[i];
        const base = this._shardBasePos[i];
        const bob = Math.sin(elapsedTime * 1.1 + i * 0.85) * 0.045 * motionMult;
        shard.position.set(
          base.x * radialBoost,
          base.y * radialBoost + bob,
          base.z * radialBoost
        );
        shard.rotation.z += dt * 0.45 * spinAccel * motionMult;
      }
    }

    // Update world matrices once and sync inverse model matrix uniform (zero fragment invert)
    this.root.updateMatrixWorld();
    this._inverseModel.copy(this.outerFrontMesh.matrixWorld).invert();

    // Update shader uniforms
    this.backMaterial.uniforms.uTime.value = elapsedTime;
    this.backMaterial.uniforms.uHover.value = this._hover;
    this.frontMaterial.uniforms.uTime.value = elapsedTime;
    this.frontMaterial.uniforms.uHover.value = this._hover;
  }

  /**
   * Releases GPU buffers and shader materials cleanly.
   */
  dispose() {
    for (let i = 0; i < this._disposables.length; i++) {
      this._disposables[i].dispose();
    }
    this._disposables.length = 0;
  }
}
