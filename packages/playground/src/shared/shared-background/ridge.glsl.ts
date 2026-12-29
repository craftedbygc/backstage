/** A sky, a sun and ridges in the haze. Every uniform is a prop of `Background`. */
export const ridge = `
precision highp float;

uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uUnit;

uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec2 uSun;
uniform float uSunSize;
uniform float uGlow;
uniform vec3 uSunColor;
uniform float uPan;
uniform float uHeight;
uniform float uLevel;
uniform vec3 uFar;
uniform vec3 uNear;

out vec4 outColor;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise(float x) {
  float i = floor(x);
  float f = fract(x);
  return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f));
}
float outline(float x) {
  float sum = 0.0;
  float size = 0.5;
  for (int i = 0; i < 6; i++) {
    sum += noise(x) * size;
    x = x * 2.07 + 11.3;
    size *= 0.46;
  }
  return sum;
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uUnit;
  float pixel = 1.0 / uUnit;

  vec3 color = mix(uBottom, uTop, smoothstep(-0.5, 1.1, p.y));
  float toSun = length(p - uSun);
  color += uSunColor * uGlow * (0.5 * exp(-toSun * 2.4) + 0.3 * exp(-toSun * 9.0));
  color = mix(color, uSunColor, smoothstep(uSunSize + pixel, uSunSize - pixel, toSun));

  for (int i = 0; i < 5; i++) {
    float depth = float(i) / 4.0;
    float x = p.x * mix(1.7, 0.8, depth) + uPan * mix(0.12, 1.0, depth * depth);
    float top = uLevel - depth * 0.62
      + (outline(x + float(i) * 19.7) - 0.45) * uHeight * mix(0.5, 1.0, depth);
    vec3 hill = mix(uFar, uNear, pow(depth, 0.8));
    // Haze lies in the valleys
    hill = mix(hill, uFar, 0.35 * (1.0 - depth) * smoothstep(0.0, 0.5, top - p.y));
    color = mix(color, hill, smoothstep(top + pixel, top - pixel, p.y));
  }

  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  outColor = vec4(color + (dither - 0.5) / 255.0, 1.0);
}`
