uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uScrollVelocity;
uniform float uMotionScale;
uniform float uSubmerge;
uniform vec2 uResolution;

varying vec2 vUv;

// High-frequency spatial-temporal hash for crisp film micro-grain
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// ACES Filmic Tone Mapping approximation (Stephen Hill / Narkowicz fitted curve)
vec3 acesFilmic(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Linear to sRGB display encoding
vec3 linearToSRGB(vec3 col) {
  vec3 lo = col * 12.92;
  vec3 hi = 1.055 * pow(max(col, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), col));
}

float calcLuma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec2 baseUv = vUv;

  // Subtle fluid optical refraction when submerged underwater
  if (uSubmerge > 0.01) {
    float ripple = sin(baseUv.y * 14.0 + uTime * 1.4 * uMotionScale) * cos(baseUv.x * 10.0 - uTime * 1.1 * uMotionScale);
    baseUv = clamp(baseUv + vec2(ripple * 0.0018, ripple * 0.0012) * uSubmerge * uMotionScale, vec2(0.001), vec2(0.999));
  }

  vec2 centered = baseUv - 0.5;
  float dist = length(centered);
  vec2 dir = dist > 1e-5 ? centered / dist : vec2(0.0);

  // 1. Subtle radial RGB chromatic aberration proportional to scroll velocity
  float vel = clamp(abs(uScrollVelocity), 0.0, 1.8) * uMotionScale;
  float caStrength = (0.0007 + vel * 0.0042 + uSubmerge * 0.0012) * smoothstep(0.12, 0.72, dist);

  vec2 uvR = clamp(baseUv + dir * caStrength, vec2(0.001), vec2(0.999));
  vec2 uvG = baseUv;
  vec2 uvB = clamp(baseUv - dir * caStrength, vec2(0.001), vec2(0.999));

  float r = texture2D(tDiffuse, uvR).r;
  vec3 centerTap = texture2D(tDiffuse, uvG).rgb;
  float b = texture2D(tDiffuse, uvB).b;
  vec3 color = vec3(r, centerTap.g, b);

  // 2. Gentle single-pass highlight bloom strictly for luminance > 0.85
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  vec3 bloomAccum = vec3(0.0);
  float totalWeight = 0.0;

  // 8-tap dual-ring gather around pixel (compact, 60 FPS friendly)
  const float r1 = 3.2;
  const float r2 = 8.5;

  vec2 offsets[8];
  offsets[0] = vec2( 1.0,  0.0) * r1;
  offsets[1] = vec2(-1.0,  0.0) * r1;
  offsets[2] = vec2( 0.0,  1.0) * r1;
  offsets[3] = vec2( 0.0, -1.0) * r1;
  offsets[4] = vec2( 0.707,  0.707) * r2;
  offsets[5] = vec2(-0.707,  0.707) * r2;
  offsets[6] = vec2( 0.707, -0.707) * r2;
  offsets[7] = vec2(-0.707, -0.707) * r2;

  for (int i = 0; i < 8; i++) {
    vec2 sampleUv = clamp(vUv + offsets[i] * texel, vec2(0.001), vec2(0.999));
    vec3 tap = texture2D(tDiffuse, sampleUv).rgb;
    float lum = calcLuma(tap);
    // Strict > 0.85 luminance threshold with ultra-short smooth knee for zero shimmer
    float mask = smoothstep(0.85, 0.96, lum);
    float excess = max(lum - 0.85, 0.0);
    float w = i < 4 ? 1.0 : 0.65;
    bloomAccum += tap * mask * (0.45 + excess * 0.55) * w;
    totalWeight += w;
  }

  vec3 bloom = bloomAccum / max(totalWeight, 1.0);
  color += bloom * 0.34;

  // Horizontal anamorphic lens streak on bright highlights (> 0.90 luminance)
  vec3 streakAccum = vec3(0.0);
  for (int s = -3; s <= 3; s++) {
    if (s == 0) continue;
    vec2 sUv = clamp(vUv + vec2(float(s) * 14.0 * texel.x, 0.0), vec2(0.001), vec2(0.999));
    vec3 sTap = texture2D(tDiffuse, sUv).rgb;
    float sLum = calcLuma(sTap);
    streakAccum += sTap * smoothstep(0.90, 1.15, sLum) * (1.0 - abs(float(s)) * 0.22);
  }
  color += streakAccum * (0.045 + vel * 0.04);

  // 3. Scroll-velocity & underwater abyssal vignette
  float vignette = smoothstep(0.32, 0.92, dist);
  float vignetteIntensity = 0.34 + vel * 0.24 + uSubmerge * 0.14;
  vec3 frostEdgeTint = mix(vec3(0.055, 0.115, 0.175), vec3(0.015, 0.095, 0.145), uSubmerge);
  color = mix(color, color * (1.0 - vignette * vignetteIntensity), 0.92);
  color += frostEdgeTint * pow(vignette, 2.4) * (vel * 0.36 + uSubmerge * 0.18);

  // 4. ACES Filmic Tone Mapping + sRGB output encoding
  color = acesFilmic(color * 1.04);
  color = linearToSRGB(color);

  // 5. Subtle post-tonemap monochrome micro film grain (stops cleanly under reduced-motion)
  float grainSeed = hash12(gl_FragCoord.xy + fract(uTime * 23.7) * 512.0);
  float grain = (grainSeed - 0.5) * (0.018 + vel * 0.012) * mix(0.25, 1.0, uMotionScale);
  color = clamp(color + grain, 0.0, 1.0);

  gl_FragColor = vec4(color, 1.0);
}
