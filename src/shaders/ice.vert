uniform float uTime;
uniform float uHover;
uniform float uFacetDisplacement;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vWorldNormal;
varying vec3 vLocalNormal;
varying vec3 vViewPos;
varying float vThickness;

void main() {
  vec3 pos = position;

  // Subtle crystalline micro-breathe on hover without distorting facet integrity
  float radial = length(pos);
  vec3 displaced = pos + normal * (uHover * 0.025 * sin(uTime * 1.6 + radial * 3.0)) * uFacetDisplacement;

  vec4 localPosition = vec4(displaced, 1.0);
  vec4 worldPosition = modelMatrix * localPosition;
  vec4 mvPosition = viewMatrix * worldPosition;

  vLocalPos = displaced;
  vWorldPos = worldPosition.xyz;
  vViewPos = -mvPosition.xyz;

  // Outer crystal meshes carry pure rigid transforms (scale 1,1,1), so mat3(modelMatrix) preserves normals cleanly
  vLocalNormal = normalize(normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);

  // Radial thickness heuristic for core cyan subsurface scattering
  vThickness = clamp(radial * 0.42, 0.25, 1.0);

  gl_Position = projectionMatrix * mvPosition;
}
