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
uniform vec3 uStretch[${MAX_DROPLETS}];
out vec4 outColor;

uniform float uTension;
uniform float uSwell;
uniform float uSwellScale;
uniform float uSwellTime;
uniform float uFacets;
uniform float uRainbow;
uniform float uRim;
uniform float uReflections;
uniform vec3 uHottest;

uniform vec3 uRoomLow;
uniform vec3 uRoomHigh;
uniform vec4 uOverhead;   // colour and power
uniform vec4 uLeft;
uniform vec4 uRight;
uniform vec4 uBounce;
uniform vec3 uLightSpin;  // overhead width, left angle, right angle

uniform float uFloor;
uniform vec3 uFloorTint;
uniform float uMirror;
uniform float uFloorReach;
uniform float uRipples;
uniform float uRippleScale;

uniform vec3 uBackLow;
uniform vec3 uBackHigh;
uniform float uHaze;

uniform vec3 uFrom;
uniform float uOrbit;
uniform float uRoll;
uniform float uExposure;
uniform float uGrain;

mat2 rotate(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }

/* Distance to one droplet, which can be stretched into an ellipsoid. */
float droplet(vec3 p, int i) {
  vec3 s = uStretch[i];
  return length((p - uDrop[i].xyz) / s) * min(s.x, min(s.y, s.z)) - uDrop[i].w;
}

float map(vec3 p) {
  float sum = 0.0;
  for (int i = 0; i < ${MAX_DROPLETS}; i++)
    sum += exp(-uTension * droplet(p, i));
  // A slow swell keeps the surface alive when nothing is animated.
  vec3 q = p * uSwellScale;
  float swell = sin(q.x * 3.1 + uSwellTime * 0.9) * sin(q.y * 2.7 - uSwellTime * 0.7) * sin(q.z * 2.9 + uSwellTime * 0.5);
  return -log(max(sum, 1e-20)) / uTension + swell * uSwell;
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
    // A deep swell bends the distances, so take smaller steps through it.
    t += d * min(0.92, 0.03 / (uSwell * uSwellScale + 1e-4));
    if (t > 14.0) break;
  }
  return -1.0;
}

/* A dark studio: two long softboxes overhead, a strip light on each side. */
vec3 studio(vec3 d) {
  vec3 c = mix(uRoomLow, uRoomHigh, smoothstep(-0.3, 1.0, d.y));
  float around = atan(d.x, d.z);
  float bars = smoothstep(0.66, 0.72, d.y) * smoothstep(0.93, 0.87, d.y) + 0.35 * smoothstep(0.42, 0.45, d.y) * smoothstep(0.53, 0.5, d.y);
  c += uOverhead.a * uOverhead.rgb * bars * smoothstep(0.62, 0.3, abs(d.x) / uLightSpin.x);
  c += uLeft.a * uLeft.rgb * smoothstep(0.17, 0.1, abs(around - uLightSpin.y)) * smoothstep(0.75, 0.5, abs(d.y - 0.12));
  // Light bounced up from behind, so dark metal keeps its outline.
  c += uBounce.a * uBounce.rgb * smoothstep(0.35, -0.75, d.y) * smoothstep(0.35, -0.9, d.z);
  c += uRight.a * uRight.rgb * smoothstep(0.11, 0.05, abs(around - uLightSpin.z)) * smoothstep(0.7, 0.4, abs(d.y - 0.1));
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
  if (uFacets > 0.5) n = normalize(floor(n * uFacets + 0.5) + 1e-4);
  vec4 tint = vec4(0.0);
  float total = 1e-6;
  for (int i = 0; i < ${MAX_DROPLETS}; i++) {
    float w = exp(-uTension * droplet(p, i));
    tint += uTint[i] * w;
    total += w;
  }
  tint /= total;

  float facing = max(dot(n, -dir), 0.0);
  float edge = pow(1.0 - facing, 4.0);
  vec3 bounced = reflect(dir, n);
  vec3 metal = (studio(bounced) * uReflections + glowTowards(p, bounced)) * mix(tint.rgb, vec3(1.0), edge * uRim);
  metal *= 0.55 + 0.45 * smoothstep(uFloor, uFloor + 0.9, p.y);
  vec3 film = 0.5 + 0.5 * cos(6.28318 * (facing * 1.6 + p.y * 0.35 + vec3(0.0, 0.33, 0.67)));
  metal *= mix(vec3(1.0), film * 1.8, uRainbow);

  // Molten: hottest where you look straight in, a dark skin at the edge.
  float heat = tint.a * (0.06 + 1.5 * pow(facing, 2.6));
  vec3 molten = tint.rgb * heat * 1.1 + uHottest * pow(max(heat - 0.6, 0.0), 2.0) * 0.75;
  float skin = clamp(tint.a, 0.0, 1.0);
  return metal * mix(1.0, 0.5, skin) + molten;
}

vec3 backdrop(vec3 dir) {
  return mix(uBackLow, uBackHigh, smoothstep(-0.25, 0.1, dir.y) * smoothstep(0.55, 0.0, abs(dir.x)));
}

/* Light the glowing droplets scatter in the air along the ray. */
vec3 haze(vec3 from, vec3 dir) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_DROPLETS}; i++) {
    vec3 to = uDrop[i].xyz - from;
    float off = length(to - dir * dot(to, dir));
    float size = max(uDrop[i].w, 0.0);
    c += uTint[i].rgb * uTint[i].a * uHaze * size / (0.25 + off * off * 2.2);
  }
  return c;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uCentre) / uScale;
  uv = rotate(uRoll) * uv;
  vec3 from = vec3(0.0, uFrom.yz);
  vec3 dir = normalize(vec3(uv * uFrom.x, 0.0) - from);
  from.xz = rotate(uOrbit) * from.xz;
  dir.xz = rotate(uOrbit) * dir.xz;

  vec3 color = backdrop(dir);
  float toFloor = dir.y < 0.0 ? (uFloor - from.y) / dir.y : 1e5;
  float t = march(from, dir, 64);
  if (t > 0.0 && t < toFloor) {
    color = shade(from + dir * t, dir);
  } else if (toFloor < 1e4) {
    vec3 p = from + dir * toFloor;
    float fade = exp(-dot(p.xz, p.xz) * 0.035 / (uFloorReach * uFloorReach));
    vec3 up = vec3(dir.x, -dir.y, dir.z);
    if (uRipples > 0.0) {
      vec2 wave = p.xz * uRippleScale;
      up = normalize(up + uRipples * 0.12 * vec3(cos(wave.x + sin(wave.y * 0.7 + uTime)), 0.0, cos(wave.y * 1.3 - uTime + sin(wave.x * 0.6))));
    }
    vec3 mirrored = backdrop(up) + haze(p, up);
    float hit = march(p + up * 0.02, up, 40);
    if (hit > 0.0) mirrored = shade(p + up * hit, up);
    float fresnel = 0.16 + 0.84 * pow(1.0 - max(up.y, 0.0), 5.0);
    color = mix(color, mirrored * fresnel * uMirror * uFloorTint, fade);
    for (int i = 0; i < ${MAX_DROPLETS}; i++) {
      vec3 to = uDrop[i].xyz - p;
      color += fade * uTint[i].rgb * uTint[i].a * max(uDrop[i].w, 0.0) * uHaze / (0.3 + dot(to, to));
    }
  }
  color += haze(from, dir) * 0.6;

  color *= uExposure;
  color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);
  color = pow(clamp(color, 0.0, 1.0), vec3(0.4545));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453);
  outColor = vec4(color + (grain - 0.5) * uGrain, 1.0);
}`
