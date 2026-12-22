export const vertex = /* glsl */ `
precision highp float;

// The four stops of the morph, whatever shapes they hold.
layout(location = 0) in vec3 aFirst;
layout(location = 1) in vec3 aSecond;
layout(location = 2) in vec3 aThird;
layout(location = 3) in vec3 aFourth;
uniform vec4 uTurns;      // how much each stop turns with the camera's spin
uniform vec4 uRolls;      // how much each stop rolls like the field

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
uniform float uPush;
uniform float uPushWidth;

uniform vec3 uStretch;
uniform float uAmount;
uniform float uSizeSpread;
uniform float uNoiseScale;
uniform float uExplode;
uniform float uFall;
uniform float uWave;
uniform float uWaveLength;
uniform float uSnap;
uniform float uRoll;
uniform vec2 uPan;
uniform vec3 uTop;
uniform float uTopAmount;
uniform float uRainbow;
uniform float uHeat;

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
  int i = int(index + 0.5);
  vec3 p = i == 0 ? aFirst : i == 1 ? aSecond : i == 2 ? aThird : aFourth;
  p.y += (sin(p.x * 2.0 + uTime * 0.9) * 0.07 + sin(p.z * 3.0 - uTime * 0.7) * 0.05) * uRolls[i];
  return rotateY(uSpin * uTurns[i]) * p;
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
  p += flow(p * uNoiseScale + random) * (uTurbulence * (0.12 + moving) + 0.004);
  p *= uStretch;
  p += normalize(p + 1e-4) * uExplode * random * random * 3.0;
  p.y -= uFall * random * 3.0;
  p.y += sin(p.x * uWaveLength + uTime * 1.6) * uWave;
  if (uSnap > 0.0) p = floor(p / uSnap + 0.5) * uSnap;
  float height = clamp(p.y * 0.5 + 0.5, 0.0, 1.0);

  p = rotateX(uTilt) * p;
  p.xy = mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * p.xy + uPan;

  // The pointer pushes points out of its way.
  vec2 away = p.xy - uPointer.xy;
  float push = exp(-dot(away, away) * 9.0 / (uPushWidth * uPushWidth)) * uPointer.z * uPush;
  p.xy += normalize(away + 1e-4) * push * 0.28 * (0.4 + random);
  p.z += push * 0.3 * random;

  vec4 view = vec4(p.x, p.y, p.z - uDistance, 1.0);
  gl_Position = uProjection * view;

  // Out of focus points grow and fade, which reads as depth of field.
  float defocus = abs(-view.z - uFocus) * uBlur;
  float size = uSize * (0.45 + uSizeSpread * random * random) * (3.0 / -view.z);
  gl_PointSize = size + defocus * 11.0;
  float energy = clamp(moving * 0.9 + push * 1.6 + pow(random, 14.0) + uHeat, 0.0, 1.0);
  vColor = mix(mix(uCold, uTop, height * uTopAmount), uHot, energy);
  vColor = mix(vColor, 0.55 + 0.45 * cos(6.28318 * (height + random * 0.12 + vec3(0.0, 0.33, 0.67))), uRainbow);
  float area = size / max(gl_PointSize, 0.001);
  float near = smoothstep(uDistance + 1.4, uDistance - 1.0, -view.z);
  vAlpha = mix(0.16, 0.95, near) * max(area * area, 0.012);
  // A second random number: the first also decides when a point leaves.
  if (hash(id + 0.5) > uAmount) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`

export const fragment = /* glsl */ `
precision highp float;
in vec3 vColor;
in float vAlpha;
uniform float uOpacity;
uniform int uShape;
uniform bool uInk;
out vec4 outColor;
void main() {
  vec2 p = abs(gl_PointCoord - 0.5);
  float d = length(p);
  float mask = smoothstep(0.5, 0.28, d);
  if (uShape == 1) mask = 1.0;
  if (uShape == 2) mask *= smoothstep(0.3, 0.38, d);
  if (uShape == 3) mask = max(1.0 - (p.x * p.y * 160.0 + d * 2.0), 0.0);
  if (uShape == 4) mask = step(p.y, 0.09);
  // Light adds its colour to black. Ink takes the rest of the colours from white.
  vec3 color = uInk ? 1.0 - vColor : vColor;
  outColor = vec4(color * mask * vAlpha * uOpacity, 1.0);
}
`
