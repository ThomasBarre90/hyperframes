// A winter night that turns into a spring dawn, in one shot: a snow blower clears the horizon,
// grass pushes through in its wake and draws "2027", the sun rises behind the digits, then a
// flail head comes back to mow them. The machines are drawn elsewhere and slipped in here
// between the layers of grass.
// Raw WebGL2. Everything is a pure function of `t`: seeded random, no clock, seekable anywhere.

const W = 1080;
const H = 1920;
const BASE_Y = 1300; // foot of the digits, on the ground line

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (t, a, b) => {
  const u = clamp01((t - a) / (b - a));
  return u * u * u * (u * (u * 6 - 15) + 10);
};

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const groundY = (x) => 1300 + 5 * Math.sin(x * 0.006 + 1) + 3 * Math.sin(x * 0.017);

const NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}`;

const COMMON = `#version 300 es
precision highp float;
uniform float uT, uDawn, uSunPow, uZoom, uPan;
uniform vec2 uSun;
uniform float uPlow, uCut;      // how far the blower has cleared, how far the digits are mown
uniform vec2 uHead;             // the flail head: x, and how much shadow it throws
const vec2 RES = vec2(${W}.0, ${H}.0);
const vec2 PIVOT = vec2(540.0, 1200.0);
`;

// ---------- sky, sun, hills and ground ----------
const BACK_VS = `#version 300 es
in vec2 aPos; out vec2 vPx;
void main() { vPx = vec2(aPos.x * .5 + .5, .5 - aPos.y * .5) * vec2(${W}.0, ${H}.0); gl_Position = vec4(aPos, 0., 1.); }`;

const BACK_FS = `${COMMON}${NOISE}
in vec2 vPx; out vec4 o;
float groundY(float x) { return 1300.0 + 5.0 * sin(x * 0.006 + 1.0) + 3.0 * sin(x * 0.017); }
vec3 ramp(float d, vec3 a, vec3 b, vec3 c, vec3 e, vec3 f, vec4 s) {
  vec3 k = mix(a, b, smoothstep(0.0, s.x, d));
  k = mix(k, c, smoothstep(s.x, s.y, d));
  k = mix(k, e, smoothstep(s.y, s.z, d));
  return mix(k, f, smoothstep(s.z, s.w, d));
}
void main() {
  vec2 w = (vPx - PIVOT - vec2(0., uPan)) / uZoom + PIVOT;      // world position
  vec2 sk = (vPx - PIVOT - vec2(0., uPan * .82)) / mix(1., uZoom, .4) + PIVOT; // the sky, farther
  float bank = (24. + 16. * vnoise(vec2(w.x * .013, 3.)) + 7. * vnoise(vec2(w.x * .06, 8.))) * smoothstep(-6., 26., w.x - uPlow);
  float flat0 = groundY(w.x), gy = flat0 - bank;
  float d = (1300. - sk.y) / 1300.;

  vec3 night = ramp(d, vec3(.150,.300,.375), vec3(.098,.225,.310), vec3(.055,.140,.215), vec3(.028,.070,.120), vec3(.012,.030,.062), vec4(.10,.30,.62,1.05));
  vec3 dawn = ramp(d, vec3(1.0,.830,.530), vec3(.985,.640,.340), vec3(.800,.430,.390), vec3(.340,.315,.500), vec3(.075,.175,.330), vec4(.10,.27,.52,1.05));
  vec3 blue = ramp(d, vec3(.640,.520,.560), vec3(.380,.420,.580), vec3(.185,.285,.460), vec3(.090,.165,.310), vec3(.030,.075,.165), vec4(.09,.28,.56,1.05));
  vec3 col = uDawn < .32 ? mix(night, blue, uDawn / .32) : mix(blue, dawn, (uDawn - .32) / .68);

  // Stars, gone as the light comes.
  vec2 sg = sk / 46.; vec2 ci = floor(sg); float sr = hash(ci);
  vec2 sp = vec2(hash(ci + 3.1), hash(ci + 7.7)) * .8 + .1;
  float star = smoothstep(.055 * sr + .012, .0, length(fract(sg) - sp)) * step(.62, sr);
  col += star * (.55 + .45 * sin(uT * (1. + sr * 2.) + sr * 40.)) * smoothstep(.12, .5, d) * (1. - smoothstep(0., .45, uDawn));

  // Sun: disc, halo and slow rays.
  vec2 sv = sk - uSun; float sd = length(sv);
  float ang = atan(sv.y, sv.x);
  float rays = .5 + .5 * sin(ang * 13. + uT * .10 + 3. * vnoise(vec2(ang * 3., uT * .08)));
  rays *= .5 + .5 * sin(ang * 21. - uT * .07);
  // Long thin clouds, lit from below near the sun.
  float cl = fbm(vec2(sk.x * .0022 + uT * .006, sk.y * .0125));
  cl = smoothstep(.50, .80, cl) * smoothstep(.10, .28, d) * (1. - smoothstep(.55, .95, d));
  vec3 cloudCol = mix(vec3(.16,.27,.35), mix(vec3(.74,.42,.50), vec3(1.,.74,.46), exp(-sd / 520.)), uDawn);
  col = mix(col, cloudCol, cl * mix(.35, .62, uDawn));
  col += uSunPow * vec3(1., .70, .34) * (.62 * exp(-sd / 210.) + .30 * exp(-sd / 560.));
  col += uSunPow * vec3(1., .80, .46) * rays * .20 * exp(-sd / 620.) * smoothstep(60., 260., sd);
  col = mix(col, vec3(1., .965, .84), uSunPow * smoothstep(84., 76., sd));

  // Two ridges in the mist.
  float r1 = 1300. - 74. - 78. * fbm(vec2(w.x * .0042 + 3., 2.));
  float r2 = 1300. - 22. - 46. * fbm(vec2(w.x * .0060 + 9., 7.)) - 20. * vnoise(vec2(w.x * .075, 4.)) * vnoise(vec2(w.x * .021, 9.)) - 5. * vnoise(vec2(w.x * .21, 6.));
  float haze = exp(-abs(w.x - uSun.x) / 460.) * uSunPow;
  col = mix(col, mix(vec3(.125,.255,.330), mix(vec3(.700,.420,.390), vec3(1.,.70,.40), haze), uDawn), smoothstep(-1.5, 1.5, w.y - r1) * .92);
  col = mix(col, mix(vec3(.075,.175,.235), mix(vec3(.395,.290,.290), vec3(.88,.54,.27), haze), uDawn), smoothstep(-1.5, 1.5, w.y - r2) * .95);

  // Ground: snow that melts in patches onto dark, already green earth.
  float g = smoothstep(-1., 1., w.y - gy);
  if (g > 0.) {
    float z = clamp((w.y - flat0) / 640., 0., 1.3);
    float ps = (max(w.y - flat0, -20.) + 170.) / 170.;       // ground plane in perspective
    vec2 gp = vec2((w.x - 540.) / ps, 1500. / ps);
    float n = fbm(gp * .0125 + 2.);
    vec3 snow = mix(vec3(.700,.800,.850), vec3(.360,.480,.560), pow(clamp(z, 0., 1.), .8));
    snow *= .86 + .26 * fbm(gp * .007 + 5.);
    vec2 sc = floor(w * .5);
    float glint = fract(sin(dot(sc, vec2(12.9898, 78.233))) * 43758.5453);
    snow += .30 * step(.9975, glint) * (.5 + .5 * sin(uT * 3. + glint * 9000.));
    snow = mix(snow, snow * vec3(1.18,.96,.78) + vec3(.10,.03,.0), uDawn);
    vec3 earth = mix(vec3(.070,.185,.100), vec3(.095,.190,.050), uDawn) * (.75 + .5 * n);
    // The blower opens the snow at the horizon; the thaw then rolls down towards us.
    float open = clamp((uPlow - w.x - z * 520.) / (70. + z * 420.), 0., 1.);
    float melt = smoothstep(-.09, .07, open * 1.12 - n + .02);
    // Its work light on the snow ahead.
    vec2 lp = vec2((w.x - uPlow - 130.) / 210., (w.y - flat0 - 10.) / 80.);
    snow += vec3(.20,.14,.06) * exp(-dot(lp, lp)) * (1. - uDawn);
    vec3 gc = mix(snow, earth, melt);
    col = mix(col, gc, g);
  }
  // Fine grain keeps the gradients from banding.
  col += (hash(vPx + fract(uT) * 61.) - .5) * .014;
  o = vec4(col, 1.);
}`;

// ---------- grass ----------
const BLADE_VS = `${COMMON}
layout(location=0) in vec2 aUV;      // side (-1..1), height (0..1)
layout(location=1) in vec4 aA;       // x, y, height, half width
layout(location=2) in vec4 aB;       // lean, growth start, growth length, hue
layout(location=3) in vec4 aC;       // kind (0 meadow, 1 digit, 2 foreground), rim, phase, time it is mown
uniform sampler2D uMask;
out float vU, vSide, vHue, vRim, vShadow, vKind, vSun;
void main() {
  float g = clamp((uT - aB.y) / aB.z, 0., 1.);
  g = 1. - pow(1. - g, 3.);
  float u = aUV.y;
  float h = aA.z * g;
  // Wind: a steady sway plus gusts that travel across the field.
  float gust = sin(uT * 1.15 - aA.x * .0052 + aA.y * .0016);
  float wind = (.10 * sin(uT * 2.1 + aC.z * 6.283) + .17 * gust * gust * gust + .05) * h;
  if (aC.x > .5 && aC.x < 1.5) wind *= .75;
  float bend = (aB.x * g + wind) * u * u;
  float prof = aA.w * (aC.x > 1.5 ? 1. : .55 + .45 * g) * pow(1. - u, .62) * (.72 + .56 * u * (1. - u) * 2.);
  if (aC.x > .5 && aC.x < 1.5) prof *= smoothstep(-.02, .30, u);
  vec2 off = vec2(bend + aUV.x * prof, -h * u * (1. - .10 * u));
  vec2 p = vec2(aA.x, aA.y);
  float cut = uT - aC.w;
  if (cut > 0.) {
    // Shredded: the blade spins away, thrown forward by the rotor, and drops.
    float a = (aB.w - .5) * 2., k = fract(aC.z * 7.13), an = cut * (9. + 9. * k) * sign(a + .001);
    off = mat2(cos(an), sin(an), -sin(an), cos(an)) * (off + vec2(0., h * .5)) * mix(1., .55, min(cut * 3., 1.));
    p += vec2(150. + 330. * a, -90. - 420. * k * k) * (1. - exp(-1.7 * cut)) / 1.7 + vec2(0., 560. * cut * cut);
    off *= smoothstep(1.15, .75, cut) * smoothstep(${BASE_Y}. + 60., ${BASE_Y}. + 20., p.y);
  }
  p += off;
  // The digits' long shadows, thrown towards us by the low sun.
  float dy = max(aA.y - ${BASE_Y}., 0.);
  float spread = 1. + dy * .0013;
  vec2 q = vec2(uSun.x + (aA.x - uSun.x) / spread, ${BASE_Y}. - 4. - dy * .52);
  vShadow = textureLod(uMask, q / RES, 2.5).a * smoothstep(-20., 30., q.x - uCut);
  float hs = smoothstep(290., 240., abs(q.x - uHead.x)) * smoothstep(${BASE_Y}. - 150., ${BASE_Y}. - 120., q.y);
  vShadow = aC.x < .5 ? max(vShadow, hs * uHead.y) * (1. - smoothstep(330., 500., dy)) : 0.;
  vec2 s = (p - PIVOT) * uZoom + PIVOT + vec2(0., uPan);
  vU = u; vSide = aUV.x; vHue = aB.w; vRim = aC.y; vKind = aC.x;
  vSun = exp(-distance(p, uSun) / (aC.x < .5 ? 520. : 420.));
  gl_Position = vec4(s.x / RES.x * 2. - 1., 1. - s.y / RES.y * 2., 0., 1.);
  if (g <= .001) gl_Position = vec4(2., 2., 0., 1.);
}`;

const BLADE_FS = `${COMMON}
in float vU, vSide, vHue, vRim, vShadow, vKind, vSun; out vec4 o;
void main() {
  vec3 root = mix(vec3(.045,.150,.040), vec3(.085,.235,.055), vHue);
  vec3 tip = mix(vec3(.215,.500,.120), vec3(.520,.735,.205), vHue);
  if (vKind > .5 && vKind < 1.5) { root *= 1.25; tip = mix(tip, vec3(.52,.80,.24), .30); }
  vec3 c = mix(root, tip, pow(vU, 1.15));
  c *= .90 + .16 * vSide;                                  // a lit side and a shaded side
  vec3 night = c * vec3(.62, .84, .92) + vec3(.012,.035,.055) + vec3(.10,.17,.19) * vU * vU * .55;
  vec3 day = c * vec3(1.10, 1.02, .82);
  float lit = uSunPow * (1. - .80 * vShadow);
  day *= 1. - .46 * vShadow * uSunPow;
  day += lit * vec3(1., .66, .20) * pow(vU, 1.7) * (.10 + .62 * vSun); // light through the blade
  day += uSunPow * vec3(1., .74, .32) * vRim * (.10 + .42 * vU) * (.35 + vSun);
  c = mix(night, day, uDawn);
  float a = 1.;
  if (vKind > 1.5) {                                       // foreground, out of focus
    c = mix(c, vec3(.05,.13,.035), .45);
    a = smoothstep(1., .25, abs(vSide)) * smoothstep(1., .8, vU) * .92;
  }
  o = vec4(c * a, a);
}`;

// ---------- snowflakes and golden motes ----------
const DOT_VS = `${COMMON}
layout(location=0) in vec2 aUV;
layout(location=1) in vec4 aA;       // x, y, radius, speed
layout(location=2) in vec4 aB;       // phase, sway, vanish threshold, alpha
uniform float uFall, uKind;
out vec2 vUV; out float vA, vSoft;
void main() {
  float y, x;
  if (uKind < .5) {
    y = mod(aA.y + uT * aA.w, 2040.) - 60.;
    x = mod(aA.x + uT * aA.w * .10 + sin(uT * .9 + aB.x * 6.283) * aB.y, 1160.) - 40.;
  } else {
    y = 1960. - mod(1960. - aA.y + uT * aA.w, 1500.);
    x = aA.x + sin(uT * .7 + aB.x * 6.283) * aB.y;
  }
  float on = smoothstep(aB.z, aB.z + .12, uFall);
  vA = aB.w * on * (uKind < .5 ? 1. : .55 + .45 * sin(uT * 2.3 + aB.x * 30.));
  vSoft = clamp(aA.z / 16., 0., 1.);
  vec2 s = vec2(x, y + uPan * .5) + aUV * aA.z;
  vUV = aUV;
  gl_Position = vec4(s.x / RES.x * 2. - 1., 1. - s.y / RES.y * 2., 0., 1.);
}`;
const DOT_FS = `${COMMON}
uniform float uKind;
in vec2 vUV; in float vA, vSoft; out vec4 o;
void main() {
  float r = length(vUV);
  float a = smoothstep(1., mix(.45, .0, vSoft), r) * vA;
  vec3 c = uKind < .5 ? vec3(.93,.97,1.) : vec3(1.,.86,.50);
  o = vec4(c * a, uKind < .5 ? a : 0.);
}`;

// ---------- what the machines throw: blown snow and grass clippings ----------
const BIT_VS = `${COMMON}
layout(location=0) in vec2 aUV;
layout(location=1) in vec4 aA;       // start x, y and velocity
layout(location=2) in vec4 aB;       // start time, life, size, alpha
layout(location=3) in vec4 aC;       // gravity, turn, spin, hue
uniform float uLeaf;
out vec2 vUV; out float vA, vHue, vSun;
void main() {
  float a = uT - aB.x, k = a / aB.y;
  vec2 p = aA.xy + aA.zw * (1. - exp(-1.3 * a)) / 1.3 + vec2(0., .5 * aC.x * a * a);
  float r = aC.y + aC.z * a;
  vec2 q = aUV * aB.z * (uLeaf > .5 ? vec2(1., .20) : vec2(1. + 1.6 * k));
  q = mat2(cos(r), sin(r), -sin(r), cos(r)) * q;
  vA = aB.w * smoothstep(0., .06, k) * smoothstep(1., uLeaf > .5 ? .75 : .25, k);
  if (uLeaf < .5) vA *= smoothstep(${BASE_Y}. - 2., ${BASE_Y}. - 40., p.y); // falls beyond the horizon
  vUV = aUV; vHue = aC.w;
  vSun = exp(-distance(p, uSun) / 420.);
  vec2 s = (p + q - PIVOT) * uZoom + PIVOT + vec2(0., uPan);
  gl_Position = vec4(s.x / RES.x * 2. - 1., 1. - s.y / RES.y * 2., 0., 1.);
  if (a < 0. || k > 1.) gl_Position = vec4(2., 2., 0., 1.);
}`;
const BIT_FS = `${COMMON}
uniform float uLeaf;
in vec2 vUV; in float vA, vHue, vSun; out vec4 o;
void main() {
  if (uLeaf > .5) {
    float a = smoothstep(1., .7, length(vUV)) * vA;
    vec3 c = mix(vec3(.17,.40,.09), vec3(.60,.80,.24), vHue) + vec3(1.,.66,.20) * (.08 + .40 * vSun) * uSunPow;
    o = vec4(c * a, a);
  } else {
    float a = smoothstep(1., 0., length(vUV)); a *= a * vA;
    vec3 c = mix(vec3(.80,.90,.97), vec3(1.,.93,.90), uDawn);
    o = vec4(c * a, a);
  }
}`;

// ---------- the band the machines are drawn on ----------
const BAND_VS = `${COMMON}
layout(location=0) in vec2 aPos;
uniform vec2 uBandPos, uBandSize;
out vec2 vUV;
void main() {
  vUV = aPos * .5 + .5;
  vec2 s = (uBandPos + vUV * uBandSize - PIVOT) * uZoom + PIVOT + vec2(0., uPan);
  gl_Position = vec4(s.x / RES.x * 2. - 1., 1. - s.y / RES.y * 2., 0., 1.);
}`;
const BAND_FS = `${COMMON}
uniform sampler2D uBand;
in vec2 vUV; out vec4 o;
void main() { o = texture(uBand, vUV); }`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(p, i);
    uniforms[name] = gl.getUniformLocation(p, name);
  }
  return { p, u: uniforms };
}

// One instanced draw: a small shape repeated for every row of `rows`.
function instanced(gl, shape, rows, groups) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows.flat()), gl.STATIC_DRAW);
  for (let i = 0; i < groups; i++) {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, groups * 16, i * 16);
    gl.vertexAttribDivisor(i + 1, 1);
  }
  gl.bindVertexArray(null);
  return () => {
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, shape.length / 2, rows.length);
  };
}

// The digits as a mask: where the grass stands, and what throws the shadow.
function digitMask(text) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff";
  g.font = '900 350px "Montserrat"';
  g.textAlign = "center";
  g.letterSpacing = "-6px";
  g.fillText(text, 537, BASE_Y + 6);
  const data = g.getImageData(0, 0, W, H).data;
  return { canvas: c, at: (x, y) => data[(Math.round(y) * W + Math.round(x)) * 4 + 3] / 255 };
}

// opts: { text, times: { sprout }, grownAt(x), mownAt(x), snowBits, leafBits, band }
// `grownAt` says when the blower has left column x free, `mownAt` when the flail reaches it.
export async function createMeadow(canvas, opts = {}) {
  await document.fonts.load('900 350px "Montserrat"');
  const T = { sprout: 3.9, ...opts.times };
  const { grownAt, mownAt, band } = opts;
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    preserveDrawingBuffer: true,
    alpha: false,
    premultipliedAlpha: true,
  });
  if (!gl) throw new Error("WebGL2 is not available");
  const mask = digitMask(opts.text ?? "2027");

  // ---- digits: blades rooted all over the figures, leaning out at their edges
  const r = seeded(5);
  const digits = [];
  let minX = W;
  let maxX = 0;
  for (let y = 980; y < BASE_Y + 14; y += 4.6) {
    for (let x = 20; x < W - 20; x += 4.6) {
      const px = x + (r() - 0.5) * 4.6;
      const py = y + (r() - 0.5) * 4.6;
      if (mask.at(px, py) < 0.5) continue;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      let nx = 0;
      let cover = 0;
      for (const [dx, dy] of [
        [-13, 0],
        [13, 0],
        [0, -15],
        [-9, -9],
        [9, -9],
      ]) {
        const m = mask.at(px + dx, py + dy);
        cover += m / 5;
        nx += dx * (1 - m);
      }
      digits.push([px, py, nx, 1 - cover]);
    }
  }
  digits.sort((a, b) => a[1] - b[1]);
  const span = (maxX - minX) / 4;
  const zero = digits.filter((d) => Math.floor((d[0] - minX) / span) === 1);
  const zeroX = (Math.min(...zero.map((d) => d[0])) + Math.max(...zero.map((d) => d[0]))) / 2;
  const digitRows = digits.map(([x, y, nx, edge]) => {
    const h = 24 + r() * 30;
    const start = grownAt(x) + 0.08 + ((BASE_Y - y) / 260) * 0.8 + r() * 0.25;
    return [
      x,
      y + h * 0.42,
      h,
      2.1 + r() * 1.5,
      (r() - 0.5) * 15 + nx * 0.85,
      start,
      0.85,
      r(),
      1,
      edge,
      r(),
      mownAt(x) + ((BASE_Y - y) / 260) * 0.16 + r() * 0.07,
    ];
  });

  // ---- meadow: dense near the horizon, tall and sparse near the camera
  const m = seeded(41);
  const cell = seeded(77);
  const patches = Array.from({ length: 26 }, () => [cell() * W, 1300 + cell() * 640, cell()]);
  const meadowRows = [];
  for (let i = 0; i < 15000; i++) {
    const x = -30 + m() * (W + 60);
    const z = Math.pow(m(), 1.75);
    const y = groundY(x) + 2 + z * 690;
    const scale = 0.42 + z * 2.3;
    // Tufts wake up patch by patch, like the snow that melts around them.
    let near = 1e9;
    let wake = 0;
    for (const [cx, cy, w] of patches) {
      const dist = Math.hypot(x - cx, (y - cy) * 1.7);
      if (dist < near) {
        near = dist;
        wake = w;
      }
    }
    const start = grownAt(x) + z * 1.0 + wake * 0.3 + Math.min(1, near / 190) * 0.3 + m() * 0.4;
    meadowRows.push([
      x,
      y,
      (24 + m() * 40) * scale,
      (1.5 + m() * 1.1) * scale,
      (m() - 0.5) * 26 * scale,
      start,
      1.4,
      m(),
      0,
      0,
      m(),
      1e6,
    ]);
  }
  meadowRows.sort((a, b) => a[1] - b[1]);
  // Grass between the digits' feet and the camera hides where they are rooted.
  const cut = meadowRows.findIndex((b) => b[1] > BASE_Y + 8);
  const behind = meadowRows.slice(0, cut);
  const front = meadowRows.slice(cut);

  // ---- a few big blurred blades right in front of the lens
  const f = seeded(9);
  const lens = [];
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = 540 + side * (300 + f() * 330);
    lens.push([
      x,
      1990 + f() * 40,
      260 + f() * 250,
      15 + f() * 15,
      side * -40 * f() + (f() - 0.5) * 130,
      T.sprout + 2.4 + f() * 1.6,
      2.6,
      f() * 0.6,
      2,
      0,
      f(),
      1e6,
    ]);
  }

  const strip = [];
  const SEG = 7;
  for (let i = 0; i <= SEG; i++) strip.push(-1, i / SEG, 1, i / SEG);
  const quad = [-1, -1, 1, -1, -1, 1, 1, 1];
  const drawBehind = instanced(gl, strip, behind, 3);
  const drawDigits = instanced(gl, strip, digitRows, 3);
  const drawFront = instanced(gl, strip, front, 3);
  const drawLens = instanced(gl, strip, lens, 3);

  const s = seeded(31);
  const flakes = Array.from({ length: 460 }, (_, i) => {
    const big = i < 26;
    const rad = big ? 11 + s() * 15 : 1.8 + Math.pow(s(), 2.2) * 6.5;
    return [
      s() * 1160,
      s() * 2040,
      rad,
      58 + rad * 15 + s() * 34,
      s(),
      8 + s() * 26,
      s() * 0.85,
      big ? 0.2 + s() * 0.14 : 0.5 + s() * 0.5,
    ];
  });
  const motes = Array.from({ length: 90 }, () => [
    s() * W,
    700 + s() * 1260,
    2 + Math.pow(s(), 2) * 7,
    14 + s() * 26,
    s(),
    16 + s() * 30,
    s() * 0.8,
    0.35 + s() * 0.5,
  ]);
  const drawFlakes = instanced(gl, quad, flakes, 2);
  const drawMotes = instanced(gl, quad, motes, 2);
  const drawSnowBits = instanced(gl, quad, opts.snowBits, 3);
  const drawLeafBits = instanced(gl, quad, opts.leafBits, 3);

  const back = program(gl, BACK_VS, BACK_FS);
  const blade = program(gl, BLADE_VS, BLADE_FS);
  const dot = program(gl, DOT_VS, DOT_FS);
  const bit = program(gl, BIT_VS, BIT_FS);
  const layer = program(gl, BAND_VS, BAND_FS);
  const backVao = gl.createVertexArray();
  gl.bindVertexArray(backVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quad), gl.STATIC_DRAW);
  const posLoc = gl.getAttribLocation(back.p, "aPos");
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask.canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const bandTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, bandTex);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.activeTexture(gl.TEXTURE0);
  const drawBand = (common, picture) => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bandTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE0);
    use(layer, { ...common, uBandPos: [band.x, band.y], uBandSize: [band.w, band.h] });
    gl.uniform1i(layer.u.uBand, 1);
    gl.bindVertexArray(backVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const use = (prog, state) => {
    gl.useProgram(prog.p);
    for (const [name, value] of Object.entries(state)) {
      const loc = prog.u[name];
      if (loc === undefined) continue;
      if (Array.isArray(value)) gl.uniform2f(loc, value[0], value[1]);
      else gl.uniform1f(loc, value);
    }
  };

  // state: { dawn, sun (0..1 rise), sunPow, snow, motes, zoom, pan, plow, cut, head: [x, shadow],
  // behind, machine: canvases to slip in behind the digits, and between them and the near
  // grass, or null }
  const render = (t, state) => {
    const common = {
      uT: t,
      uDawn: state.dawn,
      uPlow: state.plow,
      uCut: state.cut,
      uHead: state.head,
      uSunPow: state.sunPow,
      uZoom: state.zoom,
      uPan: state.pan,
      uSun: [zeroX, lerp(1420, 1158, state.sun)],
    };
    gl.viewport(0, 0, W, H);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    use(back, common);
    gl.bindVertexArray(backVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(blade, common);
    drawBehind();
    if (state.behind) drawBand(common, state.behind);
    use(blade, common);
    drawDigits();
    use(bit, { ...common, uLeaf: 0 });
    drawSnowBits();
    if (state.machine) drawBand(common, state.machine);
    use(blade, common);
    drawFront();
    use(bit, { ...common, uLeaf: 1 });
    drawLeafBits();
    use(dot, { ...common, uKind: 1, uFall: state.motes });
    drawMotes();
    use(blade, common);
    drawLens();
    use(dot, { ...common, uKind: 0, uFall: state.snow });
    drawFlakes();
  };
  return { render, zeroX };
}
