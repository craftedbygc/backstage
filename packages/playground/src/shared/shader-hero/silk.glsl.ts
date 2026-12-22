/** Folded silk: a height field bent by layered sines, then lit. */
export const silk = /* glsl */ `
precision highp float;
out vec4 outColor;

uniform vec2 uResolution;
uniform vec2 uCenter;     // middle of the free area, in pixels from the bottom left
uniform float uUnit;      // half the free area's height, in pixels
uniform float uTime;
uniform vec2 uPointer;
uniform float uPointerForce;

uniform float uScale;
uniform float uFolds;
uniform float uDepth;
uniform float uTwist;
uniform float uDrift;
uniform int uPattern;     // the order of the options of Silk's pattern prop
uniform float uLayers;
uniform vec2 uStretch;
uniform vec2 uOffset;
uniform float uMirrors;
uniform float uWeave;
uniform float uDent;

uniform float uLightAngle;
uniform float uLightHeight;
uniform float uGloss;
uniform float uIntensity;
uniform vec3 uFillColor;
uniform float uFillAngle;
uniform float uFillHeight;
uniform float uFill;

uniform vec3 uShadow;
uniform vec3 uBody;
uniform vec3 uSheen;
uniform vec3 uCrest;
uniform float uCrestAmount;
uniform float uIridescence;
uniform float uFilmShift;
uniform float uFilmBands;

uniform float uReveal;
uniform float uGrain;
uniform float uVignette;
uniform float uExposure;
uniform float uPosterise;
uniform float uPixels;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

mat2 rotate(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

float cloth(vec2 p) {
  if (uMirrors > 0.5) {
    // Folds the plane into wedges, like a kaleidoscope.
    float wedge = 3.14159 / uMirrors;
    float a = abs(mod(atan(p.y, p.x), 2.0 * wedge) - wedge);
    p = length(p) * vec2(cos(a), sin(a));
  }
  p = rotate(uTwist) * (p + uOffset) * uScale * uStretch;
  float t = uTime + uDrift;
  // Each pass bends the space the next one reads, which is what makes folds.
  for (float i = 1.0; i <= uLayers; i++) {
    p.x += uFolds / i * sin(i * p.y * 1.1 + t * 0.31 + i * 1.7);
    p.y += uFolds / i * cos(i * p.x * 0.9 - t * 0.23 + i * 0.6);
  }
  if (uPattern == 1) return sin(p.x * 5.0);
  if (uPattern == 2) return sin(length(p) * 4.0);
  // Straight ramps instead of waves: every fold becomes a crease.
  if (uPattern == 3) return abs(fract(p.x * 0.4) * 2.0 - 1.0) + abs(fract(p.y * 0.4) * 2.0 - 1.0) - 1.0;
  if (uPattern == 4) return 1.6 * cos(p.x * 2.4) * cos(p.y * 2.4);
  return sin(p.x * 1.2 + p.y * 0.6) * 0.62 + sin(p.y * 1.9 - p.x * 0.4) * 0.38;
}

vec3 spectrum(float t) {
  return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.62)));
}

void main() {
  vec2 pixel = gl_FragCoord.xy;
  if (uPixels > 1.0) pixel = (floor(pixel / uPixels) + 0.5) * uPixels;
  vec2 p = (pixel - uCenter) / uUnit;

  // The pointer presses a shallow dent into the cloth.
  vec2 toPointer = p - uPointer;
  float press = exp(-dot(toPointer, toPointer) * 2.6) * uPointerForce * uDent;
  p += toPointer * press * 0.35;

  float e = 0.006;
  float h = cloth(p);
  float dx = cloth(p + vec2(e, 0.0)) - h;
  float dy = cloth(p + vec2(0.0, e)) - h;
  vec3 normal = normalize(vec3(-dx / e * uDepth, -dy / e * uDepth, 1.0));

  if (uWeave > 0.0) {
    vec2 thread = p * 90.0;
    normal = normalize(normal + uWeave * vec3(cos(thread.x) * 0.5, cos(thread.y) * 0.5, 0.0));
  }

  vec3 light = normalize(vec3(cos(uLightAngle), sin(uLightAngle), uLightHeight));
  vec3 halfway = normalize(light + vec3(0.0, 0.0, 1.0));
  float diffuse = max(dot(normal, light), 0.0);
  float specular = pow(max(dot(normal, halfway), 0.0), mix(6.0, 140.0, uGloss));
  float facing = clamp(normal.z, 0.0, 1.0);
  float rim = pow(1.0 - facing, 2.2);

  vec3 color = mix(uShadow, uBody, smoothstep(0.05, 0.95, diffuse));
  color = mix(color, uCrest * diffuse, uCrestAmount * smoothstep(-0.1, 0.9, h));
  color *= 0.42 + 0.58 * smoothstep(-1.0, 0.7, h);
  color += uSheen * specular * uIntensity;
  color += uSheen * rim * diffuse * 0.55;
  vec3 film = spectrum((h * 0.55 + facing * 1.4) * uFilmBands + 0.1 + uFilmShift);
  color += film * uIridescence * (specular * 0.9 + rim * diffuse * 0.8);

  if (uFill > 0.0) {
    vec3 fill = normalize(vec3(cos(uFillAngle), sin(uFillAngle), uFillHeight));
    float spot = pow(max(dot(normal, normalize(fill + vec3(0.0, 0.0, 1.0))), 0.0), mix(6.0, 140.0, uGloss));
    color += uFillColor * uFill * (max(dot(normal, fill), 0.0) * 0.35 + spot);
  }

  // The reveal opens along the folds instead of fading everything at once.
  float edge = uReveal * 2.6 - 1.3;
  color *= smoothstep(-0.55, 0.55, edge + h * 0.75 - length(p) * 0.12);

  vec2 screen = gl_FragCoord.xy / uResolution - 0.5;
  color *= 1.0 - uVignette * smoothstep(0.15, 0.85, length(screen));

  color *= uExposure;
  color = color / (1.0 + color * 0.28);
  color = pow(color, vec3(0.88));
  if (uPosterise > 0.5) {
    // Steps of brightness, so the hues stay the ones that were picked.
    float level = max(max(color.r, color.g), max(color.b, 0.001));
    color *= floor(level * uPosterise + 0.5) / uPosterise / level;
  }
  color += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uGrain;
  outColor = vec4(color, 1.0);
}
`
