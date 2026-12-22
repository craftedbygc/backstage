/** How many droplets the shader has room for. */
export const MAX_DROPLETS = 8

/**
 * Raymarched metaballs over a mirror floor.
 *
 * The droplets are one surface: a soft minimum of their distances, whose
 * weights also blend their colours and glow. That is why two of them pull into
 * each other when they come close.
 */
export const liquid = `
precision highp float;

uniform vec2 uCentre;
uniform float uScale;
uniform float uTime;
uniform vec4 uDrop[${MAX_DROPLETS}];
uniform vec4 uTint[${MAX_DROPLETS}];
out vec4 outColor;

const float FLOOR = -1.2;
const float TENSION = 8.0;

float map(vec3 p) {
  float sum = 0.0;
  for (int i = 0; i < ${MAX_DROPLETS}; i++)
    sum += exp(-TENSION * (length(p - uDrop[i].xyz) - uDrop[i].w));
  // A slow swell keeps the surface alive when nothing is animated.
  float swell = sin(p.x * 3.1 + uTime * 0.9) * sin(p.y * 2.7 - uTime * 0.7) * sin(p.z * 2.9 + uTime * 0.5);
  return -log(max(sum, 1e-20)) / TENSION + swell * 0.022;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.002, -0.002);
  return normalize(
    e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) +
    e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

float march(vec3 from, vec3 dir, int steps) {
  float t = 0.0;
  for (int i = 0; i < steps; i++) {
    float d = map(from + dir * t);
    if (d < 0.002) return t;
    t += d * 0.92;
    if (t > 14.0) break;
  }
  return -1.0;
}

/* A dark studio: two long softboxes overhead, a strip light on each side. */
vec3 studio(vec3 d) {
  vec3 c = mix(vec3(0.006, 0.007, 0.011), vec3(0.075, 0.085, 0.12), smoothstep(-0.3, 1.0, d.y));
  float around = atan(d.x, d.z);
  float bars = smoothstep(0.66, 0.72, d.y) * smoothstep(0.93, 0.87, d.y) + 0.35 * smoothstep(0.42, 0.45, d.y) * smoothstep(0.53, 0.5, d.y);
  c += 2.0 * vec3(0.95, 0.98, 1.0) * bars * smoothstep(0.62, 0.3, abs(d.x));
  c += 1.5 * vec3(0.72, 0.84, 1.0) * smoothstep(0.17, 0.1, abs(around + 1.25)) * smoothstep(0.75, 0.5, abs(d.y - 0.12));
  // Light bounced up from behind, so dark metal keeps its outline.
  c += 0.2 * vec3(0.5, 0.66, 1.0) * smoothstep(0.35, -0.75, d.y) * smoothstep(0.35, -0.9, d.z);
  c += 1.0 * vec3(1.0, 0.86, 0.76) * smoothstep(0.11, 0.05, abs(around - 1.5)) * smoothstep(0.7, 0.4, abs(d.y - 0.1));
  return c;
}

/* What the glowing droplets add to whatever looks towards them. */
vec3 glowTowards(vec3 p, vec3 dir) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_DROPLETS}; i++) {
    vec3 to = uDrop[i].xyz - p;
    float dist = length(to) + 0.001;
    float size = max(uDrop[i].w, 0.0);
    c += uTint[i].rgb * uTint[i].a * size * size *
      pow(max(dot(dir, to / dist) * 0.5 + 0.5, 0.0), 14.0) * 2.4 / (0.4 + dist * dist);
  }
  return c;
}

vec3 shade(vec3 p, vec3 dir) {
  vec3 n = normalAt(p);
  vec4 tint = vec4(0.0);
  float total = 1e-6;
  for (int i = 0; i < ${MAX_DROPLETS}; i++) {
    float w = exp(-TENSION * (length(p - uDrop[i].xyz) - uDrop[i].w));
    tint += uTint[i] * w;
    total += w;
  }
  tint /= total;

  float facing = max(dot(n, -dir), 0.0);
  float edge = pow(1.0 - facing, 4.0);
  vec3 bounced = reflect(dir, n);
  vec3 metal = (studio(bounced) + glowTowards(p, bounced)) * mix(tint.rgb, vec3(1.0), edge * 0.7);
  metal *= 0.55 + 0.45 * smoothstep(FLOOR, FLOOR + 0.9, p.y);

  // Molten: hottest where you look straight in, a dark skin at the edge.
  float heat = tint.a * (0.06 + 1.5 * pow(facing, 2.6));
  vec3 molten = tint.rgb * heat * 1.1 + vec3(1.0, 0.55, 0.14) * pow(max(heat - 0.6, 0.0), 2.0) * 0.75;
  float skin = clamp(tint.a, 0.0, 1.0);
  return metal * mix(1.0, 0.5, skin) + molten;
}

vec3 backdrop(vec3 dir) {
  return mix(vec3(0.003, 0.003, 0.005), vec3(0.016, 0.018, 0.027), smoothstep(-0.25, 0.1, dir.y) * smoothstep(0.55, 0.0, abs(dir.x)));
}

/* Light the glowing droplets scatter in the air along the ray. */
vec3 haze(vec3 from, vec3 dir) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_DROPLETS}; i++) {
    vec3 to = uDrop[i].xyz - from;
    float off = length(to - dir * dot(to, dir));
    float size = max(uDrop[i].w, 0.0);
    c += uTint[i].rgb * uTint[i].a * 0.07 * size / (0.25 + off * off * 2.2);
  }
  return c;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uCentre) / uScale;
  vec3 from = vec3(0.0, 0.35, 7.5);
  vec3 dir = normalize(vec3(uv, 0.0) - from);

  vec3 color = backdrop(dir);
  float toFloor = dir.y < 0.0 ? (FLOOR - from.y) / dir.y : 1e5;
  float t = march(from, dir, 64);
  if (t > 0.0 && t < toFloor) {
    color = shade(from + dir * t, dir);
  } else if (toFloor < 1e4) {
    vec3 p = from + dir * toFloor;
    float fade = exp(-dot(p.xz, p.xz) * 0.035);
    vec3 up = vec3(dir.x, -dir.y, dir.z);
    vec3 mirrored = backdrop(up) + haze(p, up);
    float hit = march(p + up * 0.02, up, 40);
    if (hit > 0.0) mirrored = shade(p + up * hit, up);
    float fresnel = 0.16 + 0.84 * pow(1.0 - max(up.y, 0.0), 5.0);
    color = mix(color, mirrored * fresnel * 0.75, fade);
    for (int i = 0; i < ${MAX_DROPLETS}; i++) {
      vec3 to = uDrop[i].xyz - p;
      color += fade * uTint[i].rgb * uTint[i].a * max(uDrop[i].w, 0.0) * 0.07 / (0.3 + dot(to, to));
    }
  }
  color += haze(from, dir) * 0.6;

  color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);
  color = pow(clamp(color, 0.0, 1.0), vec3(0.4545));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453);
  outColor = vec4(color + (grain - 0.5) * 0.022, 1.0);
}`
