export const vertex = /* glsl */ `
precision highp float;

layout(location = 0) in vec3 aSphere;
layout(location = 1) in vec3 aKnot;
layout(location = 2) in vec3 aField;
layout(location = 3) in vec3 aWord;

uniform mat4 uProjection;
uniform float uTime;
uniform float uForm;
uniform float uStagger;
uniform float uTurbulence;
uniform float uSwirl;
uniform float uSpin;
uniform float uTilt;
uniform float uDistance;
uniform float uSize;
uniform float uFocus;
uniform float uBlur;
uniform vec3 uCold;
uniform vec3 uHot;
uniform vec3 uPointer;

out vec3 vColor;
out float vAlpha;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

vec3 flow(vec3 p) {
  // A cheap curl-like field: sines of the other two axes.
  return vec3(
    sin(p.y * 2.3 + uTime * 0.7) + cos(p.z * 3.1 - uTime * 0.4),
    sin(p.z * 2.7 - uTime * 0.6) + cos(p.x * 2.9 + uTime * 0.5),
    sin(p.x * 2.5 + uTime * 0.5) + cos(p.y * 3.3 - uTime * 0.7)
  );
}

mat3 rotateY(float a) { float s = sin(a), c = cos(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotateX(float a) { float s = sin(a), c = cos(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }

vec3 form(float index) {
  if (index < 0.5) return rotateY(uSpin) * aSphere;
  if (index < 1.5) return rotateY(uSpin * 0.8) * aKnot;
  if (index < 2.5) {
    vec3 p = aField;
    p.y += sin(p.x * 2.0 + uTime * 0.9) * 0.07 + sin(p.z * 3.0 - uTime * 0.7) * 0.05;
    return p;
  }
  return aWord;
}

void main() {
  float id = float(gl_VertexID);
  float random = hash(id);

  // Every point makes the same trip at its own moment.
  float whole = floor(uForm);
  float part = uForm - whole;
  float t = clamp(part * (1.0 + uStagger) - random * uStagger, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);
  vec3 from = form(whole);
  vec3 to = form(min(whole + 1.0, 3.0));
  vec3 p = mix(from, to, t);

  float moving = sin(t * 3.14159);
  p = rotateY(moving * uSwirl * (0.6 + random)) * p;
  p += flow(p * 1.3 + random) * (uTurbulence * (0.12 + moving) + 0.004);

  p = rotateX(uTilt) * p;

  // The pointer pushes points out of its way.
  vec2 away = p.xy - uPointer.xy;
  float push = exp(-dot(away, away) * 9.0) * uPointer.z;
  p.xy += normalize(away + 1e-4) * push * 0.28 * (0.4 + random);
  p.z += push * 0.3 * random;

  vec4 view = vec4(p.x, p.y, p.z - uDistance, 1.0);
  gl_Position = uProjection * view;

  // Out of focus points grow and fade, which reads as depth of field.
  float defocus = abs(-view.z - uFocus) * uBlur;
  float size = uSize * (0.45 + 1.1 * random * random) * (3.0 / -view.z);
  gl_PointSize = size + defocus * 11.0;
  float energy = clamp(moving * 0.9 + push * 1.6 + pow(random, 14.0), 0.0, 1.0);
  vColor = mix(uCold, uHot, energy);
  float area = size / max(gl_PointSize, 0.001);
  float near = smoothstep(uDistance + 1.4, uDistance - 1.0, -view.z);
  vAlpha = mix(0.16, 0.95, near) * max(area * area, 0.012);
}
`

export const fragment = /* glsl */ `
precision highp float;
in vec3 vColor;
in float vAlpha;
uniform float uOpacity;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float dot_ = smoothstep(0.5, 0.28, d);
  outColor = vec4(vColor * dot_ * vAlpha * uOpacity, 1.0);
}
`
