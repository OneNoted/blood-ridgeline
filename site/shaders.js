const camera = `
uniform vec4 turn;
uniform vec3 lens;
uniform vec2 size;
uniform float relief;
uniform float reach;
vec3 seen(vec3 p) {
  float along = turn.x * p.x + turn.y * p.y;
  float up = p.z * relief;
  vec2 at = vec2(-turn.y * p.x + turn.x * p.y, turn.z * along - turn.w * up) * lens.z + lens.xy;
  return vec3(at, turn.w * along + turn.z * up);
}
vec4 clip(vec3 s) { return vec4(s.x / size.x * 2. - 1., 1. - s.y / size.y * 2., -s.z / reach, 1.); }
`

const head = "#version 300 es\nprecision highp float;\n"

export const ground = [head + camera + `
layout(location=0) in vec3 place;
layout(location=1) in vec4 light;
layout(location=2) in vec4 drape;
out float height;
out vec4 lit;
out vec4 cover;
void main() {
  height = place.z;
  lit = light;
  cover = drape;
  gl_Position = clip(seen(place));
}`, head + `
in float height;
in vec4 lit;
in vec4 cover;
uniform vec3 span;
uniform float interval;
uniform vec3 sun;
uniform float relief;
out vec4 color;
vec3 ramp(float t) {
  vec3 c = mix(vec3(.60, .70, .45), vec3(.44, .61, .39), smoothstep(0., .13, t));
  c = mix(c, vec3(.69, .74, .46), smoothstep(.12, .3, t));
  c = mix(c, vec3(.88, .79, .52), smoothstep(.28, .48, t));
  c = mix(c, vec3(.72, .52, .40), smoothstep(.48, .72, t));
  return mix(c, vec3(.99, .97, .92), smoothstep(.76, .97, t));
}
void main() {
  vec3 base = height < span.y ? mix(vec3(.80, .77, .62), vec3(.43, .57, .56), clamp((span.y - height) / max(1e-6, span.y - span.x), 0., 1.)) : ramp((height - span.y) / max(1e-6, span.z - span.y));
  base = mix(base, cover.rgb, cover.a);
  float k = height / interval;
  float width = fwidth(k);
  float line = 1. - smoothstep(.6, 1.5, abs(fract(k - .5) - .5) / max(width, 1e-6));
  float major = step(abs(fract(k / 4. + .125) - .125), .1);
  base *= 1. - line * mix(.13, .3, major) * (1. - smoothstep(.12, .5, width));
  vec3 n = normalize(vec3(lit.xy * relief, 1.));
  float direct = max(0., dot(n, sun)) * lit.z;
  vec3 light = vec3(.44, .50, .58) * (.62 + .38 * lit.w) + vec3(1.06, 1., .87) * direct * .92;
  color = vec4(base * light * mix(.86, 1.06, lit.w), 1.);
}`]

export const wall = [head + camera + `
layout(location=0) in vec4 place;
layout(location=1) in vec3 face;
uniform float base;
uniform float stage;
uniform bool water;
out float height;
flat out float shine;
out float arrival;
void main() {
  float top = max(place.z, stage);
  height = water ? mix(place.z, top, face.z) : mix(base, place.z, face.z);
  arrival = place.w;
  shine = dot(face.xy, normalize(vec2(-.55, -.83)));
  vec3 s = seen(vec3(place.xy, height));
  gl_Position = clip(s);
}`, head + `
in float height;
in float arrival;
flat in float shine;
uniform float stage;
uniform float base;
uniform float interval;
uniform bool water;
out vec4 color;
void main() {
  if (water) {
    if (height > stage || arrival > stage) discard;
    float under = clamp((stage - height) / (stage - base), 0., 1.);
    color = vec4(mix(vec3(.24, .56, .63), vec3(.06, .27, .37), sqrt(under)) * (.93 + .12 * shine), .93);
    return;
  }
  float bed = height / interval;
  float layer = mod(floor(bed), 2.);
  color = vec4(mix(vec3(.45, .35, .28), vec3(.53, .42, .33), layer) * (.9 + .22 * shine), 1.);
}`]

export const sea = [head + camera + `
layout(location=0) in vec3 place;
layout(location=1) in float arrives;
uniform float stage;
out float depth;
out float arrival;
void main() {
  depth = stage - place.z;
  arrival = arrives;
  gl_Position = clip(seen(vec3(place.xy, stage)));
}`, head + `
in float depth;
in float arrival;
uniform float stage;
uniform float fathom;
out vec4 color;
void main() {
  if (depth < 0. || arrival > stage + 1e-4) discard;
  float t = 1. - exp(-depth / fathom);
  float shore = 1. - smoothstep(.8, 2.2, depth / max(fwidth(depth), 1e-6));
  float lines = depth / fathom;
  float width = fwidth(lines);
  float isobath = (1. - smoothstep(.5, 1.4, abs(fract(lines - .5) - .5) / max(width, 1e-6))) * step(.5, lines) * (1. - smoothstep(.1, .4, width));
  vec3 tone = mix(vec3(.47, .76, .74), vec3(.09, .35, .46), t) + isobath * .05;
  color = vec4(mix(tone, vec3(.97, .99, .95), shore * .85), max(mix(.62, .97, t), shore * .9));
}`]

export const shadow = [head + camera + `
const vec2 corners[4] = vec2[4](vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(1, 1));
uniform vec2 half_size;
uniform float base;
out vec2 at;
void main() {
  at = corners[gl_VertexID] * (half_size + vec2(reach * .2));
  vec3 s = seen(vec3(at, base));
  gl_Position = vec4(clip(vec3(s.xy, 0.)).xy, .999, 1.);
}`, head + `
in vec2 at;
uniform vec2 half_size;
uniform float reach;
uniform vec3 shade;
out vec4 color;
void main() {
  vec2 d = abs(at - vec2(.012, -.018) * reach) - half_size;
  float away = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  float soft = 1. - smoothstep(-.03, .085, away / reach);
  color = vec4(shade, soft * soft * .42);
}`]

export const line = [head + camera + `
const vec2 corners[4] = vec2[4](vec2(0, -1), vec2(1, -1), vec2(0, 1), vec2(1, 1));
layout(location=0) in vec3 from;
layout(location=1) in vec3 to;
layout(location=2) in vec3 dress;
uniform float grow;
uniform float ratio;
uniform float lift;
out vec2 at;
flat out vec2 body;
out float run;
void main() {
  vec3 a = seen(from), b = seen(to);
  vec2 along = b.xy - a.xy;
  float size_ = length(along);
  vec2 dir = size_ > 0. ? along / size_ : vec2(1, 0);
  float radius = (dress.x * .5 + grow) * ratio;
  vec2 corner = corners[gl_VertexID];
  float s = mix(-radius - 1., size_ + radius + 1., corner.x);
  float t = corner.y * (radius + 1.);
  vec2 p = a.xy + dir * s + vec2(-dir.y, dir.x) * t;
  at = vec2(s, t);
  body = vec2(size_, radius);
  float share = clamp(s / max(size_, 1e-6), 0., 1.);
  run = mix(dress.y, dress.z, share);
  gl_Position = clip(vec3(p, mix(a.z, b.z, share) + lift));
}`, head + `
in vec2 at;
flat in vec2 body;
in float run;
uniform vec4 ink;
uniform float dash;
out vec4 color;
void main() {
  float away = length(vec2(at.x - clamp(at.x, 0., body.x), at.y));
  float cover = clamp(body.y - away + .5, 0., 1.);
  if (dash > 0.) cover *= step(fract(run / dash), .55);
  if (cover <= 0.) discard;
  color = vec4(ink.rgb, ink.a * cover);
}`]
