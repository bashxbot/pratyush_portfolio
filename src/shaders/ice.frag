uniform float uTime;
uniform float uHover;
uniform float uPassMode;       // 0.0 = back-face interior shell, 1.0 = front-face crystalline shell
uniform float uFacetScale;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform vec3 uCoreTint;
uniform mat4 uInverseModel;    // Precomputed on CPU once per frame (zero fragment inverse overhead)

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vWorldNormal;
varying vec3 vLocalNormal;
varying vec3 vViewPos;
varying float vThickness;

// Compact deterministic 3D hash returning vec3 in [0, 1]
vec3 hash33(vec3 p) {
  p = vec3(
    dot(p, vec3(127.1, 311.7, 74.7)),
    dot(p, vec3(269.5, 183.3, 246.1)),
    dot(p, vec3(113.5, 271.9, 124.6))
  );
  return fract(sin(p) * 43758.5453123);
}

// Fast 3D Voronoi returning:
// x = closest distance (F1), y = edge distance (F2 - F1), z = deterministic cell ID
// outCellDir = direction vector to closest cell center (used for crisp crystal plane tilt)
vec3 voronoi3D(vec3 p, out vec3 outCellDir) {
  vec3 i = floor(p);
  vec3 f = fract(p);

  float f1 = 8.0;
  float f2 = 8.0;
  vec3 bestDir = vec3(0.0);
  float bestId = 0.0;

  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 neighbor = vec3(float(x), float(y), float(z));
        vec3 cellSeed = hash33(i + neighbor);
        vec3 diff = neighbor + (0.18 + 0.64 * cellSeed) - f;
        float dist = dot(diff, diff);

        if (dist < f1) {
          f2 = f1;
          f1 = dist;
          bestDir = diff;
          bestId = cellSeed.x;
        } else if (dist < f2) {
          f2 = dist;
        }
      }
    }
  }

  float d1 = sqrt(f1);
  float d2 = sqrt(f2);
  outCellDir = normalize(bestDir + vec3(1e-4));
  return vec3(d1, d2 - d1, bestId);
}

// Fast internal value noise for cryo-veins & suspended ice haze
float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash33(i + vec3(0.0, 0.0, 0.0)).x;
  float n100 = hash33(i + vec3(1.0, 0.0, 0.0)).x;
  float n010 = hash33(i + vec3(0.0, 1.0, 0.0)).x;
  float n110 = hash33(i + vec3(1.0, 1.0, 0.0)).x;
  float n001 = hash33(i + vec3(0.0, 0.0, 1.0)).x;
  float n101 = hash33(i + vec3(1.0, 0.0, 1.0)).x;
  float n011 = hash33(i + vec3(0.0, 1.0, 1.0)).x;
  float n111 = hash33(i + vec3(1.0, 1.0, 1.0)).x;

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);

  return mix(nxy0, nxy1, u.z);
}

// Procedural studio HDRI reflection lookup (creates crisp architectural softbox strips)
vec3 sampleStudioHDRI(vec3 R) {
  // Base cold architectural studio gradient
  float up = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 env = mix(vec3(0.020, 0.032, 0.050), vec3(0.085, 0.145, 0.215), pow(up, 1.5));

  // Primary overhead crisp cyan-white strip softbox
  float stripTop = smoothstep(0.66, 0.88, R.y) * smoothstep(0.55, 0.12, abs(R.x));
  env += vec3(0.95, 1.15, 1.35) * stripTop * 1.65;

  // Vertical architectural key light bar (left-front)
  vec3 keyDir = normalize(vec3(-0.62, 0.35, 0.70));
  float keyBand = smoothstep(0.92, 0.992, dot(R, keyDir));
  float keyCore = smoothstep(0.985, 0.999, dot(R, keyDir));
  env += vec3(0.75, 0.95, 1.18) * keyBand * 1.45 + vec3(1.6, 1.75, 1.9) * keyCore;

  // Secondary cool rim kicker (right-rear)
  vec3 rimDir = normalize(vec3(0.80, 0.18, -0.56));
  float rimBand = smoothstep(0.88, 0.985, dot(R, rimDir));
  env += vec3(0.32, 0.76, 1.05) * rimBand * 1.20;

  // Crisp horizon frost line reflection
  float horizonLine = exp(-abs(R.y - 0.06) * 26.0) * smoothstep(-0.3, 0.9, R.z);
  env += vec3(0.52, 0.84, 1.05) * horizonLine * 0.65;

  return env;
}

// Procedural view-space studio Matcap lookup for sculptural bevel sheen
vec3 sampleStudioMatcap(vec3 viewNormal) {
  vec2 mUv = viewNormal.xy * 0.5 + 0.5;
  float ring = smoothstep(0.48, 0.22, length(mUv - vec2(0.42, 0.68)));
  float lowerBounce = smoothstep(0.5, 0.05, mUv.y) * 0.25;
  float rimCurve = pow(clamp(1.0 - abs(viewNormal.z), 0.0, 1.0), 2.4);

  vec3 mat = vec3(0.03, 0.07, 0.12);
  mat += vec3(0.55, 0.88, 1.12) * ring * 0.95;
  mat += vec3(0.11, 0.44, 0.59) * lowerBounce;
  mat += vec3(0.70, 0.92, 1.05) * rimCurve * 0.55;
  return mat;
}

void main() {
  vec3 V_world = normalize(cameraPosition - vWorldPos);
  vec3 V_local = normalize(mat3(uInverseModel) * V_world);

  // Geometric flat triangle normal in local space for genuine cleaved crystal faces
  vec3 dpdx = dFdx(vLocalPos);
  vec3 dpdy = dFdy(vLocalPos);
  vec3 flatLocal = normalize(cross(dpdx, dpdy));
  if (!gl_FrontFacing) {
    flatLocal = -flatLocal;
  }

  vec3 baseLocalNormal = normalize(mix(normalize(vLocalNormal), flatLocal, 0.86));
  if (!gl_FrontFacing) {
    baseLocalNormal = -normalize(mix(normalize(-vLocalNormal), -flatLocal, 0.86));
  }

  // 3D Voronoi crystal facet evaluation in object space (no swimming during rotation)
  vec3 cellDir;
  vec3 vor = voronoi3D(vLocalPos * uFacetScale, cellDir);
  float edgeDist = vor.y;
  float cellId = vor.z;

  // Quantized micro-facet normal perturbation per crystal grain + fracture bevel
  float fractureMask = 1.0 - smoothstep(0.012, 0.085, edgeDist);
  float striation = sin(dot(vLocalPos, vec3(9.5, 16.0, -7.0)) + cellId * 12.0) * 0.5 + 0.5;
  vec3 facetTilt = normalize(mix(cellDir, vec3(striation - 0.5, cellId - 0.5, 0.25), 0.35));

  vec3 N_local = normalize(baseLocalNormal + facetTilt * (0.16 + fractureMask * 0.24));
  vec3 N_world = normalize(mat3(modelMatrix) * N_local);
  if (!gl_FrontFacing) {
    N_world = -N_world;
  }

  // Ensure normal faces incoming view hemisphere cleanly
  float NdotV = max(dot(N_world, V_world), 0.001);

  // 1. Schlick Fresnel rim glow (#a8e6ff -> #ffffff)
  float F0 = 0.036;
  float fresnel = F0 + (1.0 - F0) * pow(clamp(1.0 - NdotV, 0.0, 1.0), 3.6);
  vec3 fresnelTint = mix(vec3(0.659, 0.902, 1.0), vec3(1.0, 1.0, 1.0), smoothstep(0.35, 0.92, fresnel));

  // 2. Internal parallax depth illusion along refracted local ray (3-slice optical depth)
  vec3 refractedLocal = refract(-V_local, N_local, 1.0 / 1.309);
  vec3 internalAccum = vec3(0.0);
  float depthSteps[3];
  depthSteps[0] = 0.14;
  depthSteps[1] = 0.36;
  depthSteps[2] = 0.64;

  for (int i = 0; i < 3; i++) {
    float d = depthSteps[i];
    vec3 samplePos = vLocalPos + refractedLocal * d;
    vec3 innerCellDir;
    vec3 innerVor = voronoi3D(samplePos * (uFacetScale * 1.15) + vec3(float(i) * 3.1), innerCellDir);
    float innerCrack = 1.0 - smoothstep(0.01, 0.075, innerVor.y);
    float frostCloud = noise3D(samplePos * 3.2 + vec3(0.0, uTime * 0.04, 0.0));
    float absorption = exp(-d * 1.85);

    vec3 layerColor = mix(vec3(0.114, 0.435, 0.588), vec3(0.659, 0.902, 1.0), innerCrack);
    internalAccum += layerColor * (innerCrack * 0.55 + pow(frostCloud, 2.2) * 0.28) * absorption;
  }

  // 3. Subsurface scattering approximation (cool cyan #1d6f96 core scattering)
  vec3 keyLightDir = normalize(vec3(-0.55, 0.72, 0.42));
  vec3 fillLightDir = normalize(vec3(0.68, -0.30, -0.66));

  float wrapKey = clamp((dot(N_world, keyLightDir) + 0.45) / 1.45, 0.0, 1.0);
  float backScatterKey = pow(clamp(dot(V_world, normalize(-keyLightDir + N_world * 0.42)), 0.0, 1.0), 3.0);
  float backScatterFill = pow(clamp(dot(V_world, normalize(-fillLightDir + N_world * 0.35)), 0.0, 1.0), 2.5);

  vec3 deepCyan = vec3(0.114, 0.435, 0.588); // #1d6f96
  vec3 iceCyan = vec3(0.42, 0.78, 0.94);
  vec3 sssCore = mix(deepCyan * 0.55, iceCyan, clamp(1.0 - vThickness + backScatterKey * 0.65, 0.0, 1.0));
  vec3 sssColor = sssCore * (0.35 + wrapKey * 0.65 + (backScatterKey + backScatterFill * 0.6) * 0.85);
  sssColor = mix(sssColor, uCoreTint, 0.25);

  // 4. Studio HDRI + Matcap reflection lookup
  vec3 R_world = reflect(-V_world, N_world);
  vec3 hdriSpec = sampleStudioHDRI(R_world);
  vec3 viewNormal = normalize(mat3(viewMatrix) * N_world);
  vec3 matcapSpec = sampleStudioMatcap(viewNormal);

  // Crisp micro-facet GGX-like key highlight
  vec3 H = normalize(keyLightDir + V_world);
  float specLobe = pow(max(dot(N_world, H), 0.0), 110.0) * 1.8;

  vec3 studioReflection = mix(matcapSpec, hdriSpec, 0.72) + vec3(0.88, 0.96, 1.0) * specLobe;

  // Assemble final crystalline lighting
  vec3 hoverGlow = vec3(0.659, 0.902, 1.0) * (uHover * (0.28 + fresnel * 0.75));
  vec3 fractureHighlight = vec3(0.76, 0.94, 1.0) * fractureMask * (0.35 + fresnel * 0.55);

  vec3 color;
  float alpha;

  if (uPassMode < 0.5) {
    // Back-face interior volume pass: deep translucent cyan containment behind core sculpture
    color = sssColor * 0.68 + internalAccum * 0.42 + fresnelTint * fresnel * 0.35 + hoverGlow * 0.4;
    alpha = clamp(0.14 + fresnel * 0.22 + fractureMask * 0.14, 0.10, 0.42);
  } else {
    // Front-face crystalline enclosure pass: clear optical window in centers + brilliant facets/rims
    vec3 refractedTint = sssColor * 0.62 + internalAccum * 0.95;
    vec3 specularPart = studioReflection * (0.28 + fresnel * 1.15);
    vec3 rimPart = fresnelTint * fresnel * (1.15 + uHover * 0.45);

    color = refractedTint + specularPart + rimPart + fractureHighlight + hoverGlow;

    // Preserve clear optical visibility of inner suspended artifact while sharpening ridges/edges
    float specEnergy = clamp(dot(studioReflection, vec3(0.333)) * 0.35, 0.0, 0.55);
    alpha = clamp(
      0.16 + fresnel * 0.76 + fractureMask * 0.30 + specEnergy + uHover * 0.06,
      0.16,
      0.95
    );
  }

  // Exponential distance fog matching THREE.FogExp2
  float fogDepth = length(vViewPos);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * fogDepth * fogDepth);
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));
  alpha *= (1.0 - clamp(fogFactor * 0.88, 0.0, 0.88));

  gl_FragColor = vec4(color, alpha);
}
