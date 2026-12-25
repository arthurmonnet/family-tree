// The light of the film, in WebGL 2: threads, points, letters and ink are added up in HDR, then bloom and print.
// Everything drawn here is given in CSS pixels, origin top left. Loose map strokes are given in kilometres.
const Light = (() => {
  let gl,
    cv,
    W = 1,
    H = 1,
    dpr = 1,
    hdr = true,
    progs = {},
    tex = {},
    chain = [],
    scene,
    vao0,
    atlas = {},
    digits = {},
    big = {},
    atlasSize = [1, 1],
    inkReady = false;
  const FACE = 'Baskerville, "Baskerville Old Face", "Libre Baskerville", "Hoefler Text", Georgia, serif',
    DIDOT = 'Didot, "Bodoni 72", "Bodoni MT", Georgia, serif';
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 res; uniform float time;
`;
  const THREAD_V = HEAD + `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 col; layout(location=3) in vec4 s; layout(location=4) in vec4 q;
uniform int plies, steps; out vec4 v; flat out vec3 c;
vec2 at(float f){ float u = 1. - f; return u*u*u*a.xy + 3.*u*u*f*a.zw + 3.*u*f*f*b.xy + f*f*f*b.zw; }
float bell(float x, float w){ x /= w; return exp(-x*x); }
void main(){
  int ply = gl_InstanceID % plies, i = gl_VertexID >> 1; float e = (gl_VertexID & 1) == 1 ? 1. : -1.;
  float head = s.z, f = head * float(i) / float(steps), d = .004;
  vec2 p = at(f), t = at(min(f + d, 1.)) - at(max(f - d, 0.)); float l = length(t); vec2 n = l > 1e-6 ? vec2(-t.y, t.x) / l : vec2(0, 1);
  float side = ply == 0 ? 0. : ((ply & 1) == 1 ? 1. : -1.) * float((ply + 1) / 2) / float(max(1, plies / 2));
  float env = sin(3.14159 * clamp(f, 0., 1.)) * (head < .999 ? smoothstep(0., .05, head - f) : 1.);
  p += n * sin(5.2 * f + s.w + .35 * time) * side * s.y * env;
  float want = s.x * (ply == 0 ? 1. : .55), w = max(want, .62 / DPR), k = want / w, r = w * 2.6;
  p += n * e * r;
  float lit = smoothstep(q.y - .10, q.y + .02, f);                       // the front comes down from the ancestor
  float g = col.a * k * (ply == 0 ? 1. : .30) * mix(1., q.x, f) * (1. + q.z * lit);
  if (head < .999) g *= 1. + 1.6 * exp(-(head - f) * 22.);
  g *= 1. + 3.2 * bell(f - q.w, .09);
  v = vec4(e * r, w, g * min(1., head * 14.), 0.); c = ply == 0 ? col.rgb : mix(col.rgb, vec3(1., .93, .80), .25);
  gl_Position = vec4(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2., 0, 1);
}`;
  const CALM =
    `uniform vec4 calm; uniform float hush; float quiet(){ vec2 p = vec2(gl_FragCoord.x / ratio, res.y - gl_FragCoord.y / ratio); return 1. - .995 * hush * (1. - smoothstep(0., 90., length(max(max(calm.xy - p, p - calm.zw), 0.)))); }\n`;
  const THREAD_F = HEAD + CALM +
    `in vec4 v; flat in vec3 c; out vec4 o; void main(){ float x = v.x / v.y; o = vec4(c * v.z * exp(-x * x) * quiet(), 0); }`;
  const STROKE_V = HEAD + `
layout(location=0) in vec4 a; uniform vec2 mid, off; uniform float scale, width; out vec3 v; flat out float w;
void main(){
  vec2 A = (a.xy - mid) * scale + off, B = (a.zw - mid) * scale + off, d = B - A; float l = length(d); vec2 u = l > 1e-6 ? d / l : vec2(1, 0);
  float e = (gl_VertexID & 1) == 1 ? 1. : -1., s = float(gl_VertexID >> 1); w = max(width, .62 / DPR); float r = w * 2.6, x = s > .5 ? l + r : -r;
  vec2 p = A + u * x + vec2(-u.y, u.x) * e * r; v = vec3(e * r, x, l);
  gl_Position = vec4(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2., 0, 1);
}`;
  const STROKE_F = HEAD + CALM + `in vec3 v; flat in float w; uniform vec4 col; uniform float width; out vec4 o;
void main(){ float x = v.x / w, s = .5 * (tanh(clamp(1.35 * v.y / w, -8., 8.)) - tanh(clamp(1.35 * (v.y - v.z) / w, -8., 8.))); o = vec4(col.rgb * col.a * width / w * s * exp(-x * x) * quiet(), 0); }`;
  const SPRITE_V = HEAD + `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 col; layout(location=3) in vec4 s;
out vec2 q, uv; flat out vec4 c, k;
void main(){ q = vec2((gl_VertexID & 1) == 1 ? 1. : -1., (gl_VertexID >> 1) == 1 ? 1. : -1.); vec2 h = q * a.zw; float cs = cos(s.x), sn = sin(s.x);
  vec2 p = a.xy + vec2(h.x * cs - h.y * sn, h.x * sn + h.y * cs); uv = b.xy + (q * .5 + .5) * b.zw; c = col; k = s;
  gl_Position = vec4(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2., 0, 1); }`;
  const SPRITE_F = HEAD + CALM + `in vec2 q, uv; flat in vec4 c, k; uniform sampler2D type, ink; out vec4 o;
void main(){
  vec4 r0 = vec4(0); float r = dot(q, q);
  float t = texture(type, uv, k.y - .5).r, a = texture(ink, uv, -.4).r;
  if (k.z < .5) o = vec4(c.rgb * (r < 1. ? exp(-r * 5.2) * (1. - r) : 0.), 0);
  else if (k.z < 1.5) o = vec4(c.rgb * pow(t, 1.9), c.a > 0. ? c.a * smoothstep(0., .30, texture(type, uv, 3.2).r) : 0.);
  else if (k.z < 2.5) { float x = q.x * .5 + .5 + .012 * sin(q.y * 5. + 1.3), on = 1. - smoothstep(k.w - .05, k.w, x), d = (x - k.w) * 16.; o = vec4(a * (c.rgb * on + vec3(1.5, .92, .42) * exp(-d * d) * 1.9 * c.a), 0); }
  else if (k.z < 3.5) o = vec4(c.rgb * exp(-abs(q.x) * 5.5) * (1. - abs(q.x)) * exp(-q.y * q.y * 7.), 0);
  else if (k.z > 4.5) { float l = sqrt(r), d = (l - .97) * (l < .97 ? 60. : 110.); d = min(abs(d), 9.); o = vec4(c.rgb * exp(-d * d), 0); }
  else { float d = (sqrt(r) - .80) * 15.; o = vec4(c.rgb * exp(-d * d), 0); }
  if (k.z < 1.5 || k.z > 2.5) o *= quiet();
}`;
  // Grains of the opening. Their whole life is a function of time: nothing is simulated, nothing is stored.
  const GRAIN_V = HEAD + `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 s;
uniform float t, clock, seen, letgo, gather, drift; uniform vec2 pivot, mouse; uniform vec4 cam; out vec2 q; flat out vec3 c;
float ez(float x){ x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
vec2 air(vec2 p, float k, float w){ return vec2(sin(p.y * 5.1 + w * .37 + k * 6.3) + .5 * sin(p.y * 11.7 - w * .23 + k * 17.), cos(p.x * 4.3 - w * .31 + k * 9.1) + .5 * cos(p.x * 12.9 + w * .27 + k * 23.)); }
bool early(){ return s.y < .12 && !(abs(a.x - .5) < .26 && a.y > .40 && a.y < .76); }
vec3 place(float t, float w){
  float k = s.y, m = s.z, e;
  vec2 f = vec2(fract(sin(k * 127.1 + m * 311.7) * 43758.5), fract(sin(k * 269.5 + m * 183.3) * 28001.8)) * res * 1.1 - .05 * res; f += air(f / res.y, k, w) * res.y * .035;
  vec2 ink = res * .5 + (vec2(a.x - .5, a.y - .5) * res + vec2(a.w, b.x) * a.z * res.x) * drift, way = ink - f;
  float u = ez((t - b.y + 1.3 + .6 * m) / (1.25 + .6 * m)); if (early()) u = 1.; vec2 p = mix(f, ink, u) + vec2(-way.y, way.x) * .30 * u * (1. - u) * (k > .5 ? 1. : -1.); p += air(p / res.y, k, w * 1.7) * .9 * u;
  // Let each stroke carry the light once the grains have reached the pen.
  float settle = ez((t - b.y + .05) / .32);
  e = mix(.085 * (1. - .4 * ez(t)), mix(.50, .26, ez(t)), u * u) * (1. - .86 * settle);
  float off = .45 * (a.w + .5) + .30 * k, v = clamp((t - letgo - off) / (gather - letgo - off - .02 * m), 0., 1.);
  if (v > 0.) { vec2 d = p - pivot; float r = length(d), g = atan(d.y, d.x), h = v * v; r *= pow(1. - v, .85) * (1. + .22 * sin(3.14159 * v) * (m - .3)); g += h * (3.6 + 2.6 * m); float s1 = sin(g); p = pivot + vec2(cos(g), s1 * (s1 > 0. ? mix(1., .42, ez(v * 3.)) : 1.)) * r + air(p / res.y, m, w * 2.) * res.y * .022 * sin(3.14159 * v); e = mix(e, .58, ez(v * 2.8)) * (1. - .8 * ez((v - .82) / .18)); }
  float flight = min(.76 + .42 * k, s.x - gather), z = 1. + (t - s.x) / flight;
  if (t > gather) { vec2 home = (b.zw - cam.xy) * cam.z + vec2(cam.w, res.y * .5), d = home - pivot; float x = clamp(z, 0., 1.), o = 1. - pow(1. - x, 3.), r = length(d) * o, g = atan(d.y, d.x) + (1. - o) * (1.1 * (m - .5) - .7) * (d.y > 0. ? .12 : 1.); p = pivot + vec2(cos(g), sin(g)) * r; e = ez(x * 7.) * mix(.88, .56, x) * exp(-max(0., t - s.x) * 2.); }
  return vec3(p, e);
}
void main(){
  q = vec2((gl_VertexID & 1) == 1 ? 1. : -1., (gl_VertexID >> 1) == 1 ? 1. : -1.);
  vec3 P = place(t, clock), O = place(t - .022, clock - .022); vec2 d = P.xy - O.xy; float l = length(d); vec2 n = l > .01 ? d / l : vec2(1, 0);
  float near = exp(-dot(P.xy - mouse, P.xy - mouse) / (res.y * res.y * .012)), big = step(.965, s.y), r = max((.55 + .75 * s.z * s.z + 1.0 * big) * res.y / 900., .75 / DPR), run = min(l * .58, res.y * .038), thin = r / (r + run * .55);
  // at the door: few, uneven, quieter behind the title, and a trace of the writing to come
  if (t < 1.1) { vec2 d1 = (P.xy / res - vec2(.5, .60)) / vec2(.27, .17); float few = step(.62, fract(sin(s.y * 91.7 + s.z * 47.3) * 7919.13)), waits = early() ? .10 + .5 * near : few * (.25 + 2.2 * pow(s.z, 5.)) * (1. - .8 * exp(-dot(d1, d1))) * (1. + 7. * near); P.z *= mix(waits * (.6 + .4 * sin(clock * (.5 + s.y) + s.z * 40.)), 1., ez(t / 1.1)); }
  if (early() && t > 0.) P.z *= mix(.20, 1., ez((t - b.y + .5) / .6));
  r *= 1. - ez(t) * (.24 - .12 * s.y);
  vec2 p = P.xy - n * run * .5 + (n * q.x * (r * 2.4 + run) + vec2(-n.y, n.x) * q.y * r * 2.4);
  vec3 gold = vec3(1., .58, .20), ivory = vec3(1., .87, .66), tint = s.w < 0. ? gold : s.w > 0. ? ivory : vec3(1., .74, .44); tint = mix(mix(vec3(1., .78, .50), tint, ez((t - gather) * .8)), vec3(1., .93, .80), .25 * big);
  c = tint * P.z * seen * thin * 1.35 * (1. + 1.3 * big); gl_Position = vec4(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2., 0, 1);
}`;
  const GRAIN_F = HEAD +
    `in vec2 q; flat in vec3 c; out vec4 o; void main(){ float r = dot(q, q); o = vec4(r < 1. ? c * exp(-r * 4.) * (1. - r) : vec3(0), 0); }`;
  const FULL = HEAD +
    `out vec2 uv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2. - 1., 0, 1); }`;
  const NOISE = `float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;
  const GROUND = HEAD + NOISE + `in vec2 uv; out vec4 o; uniform vec4 pool; uniform vec2 drift;
void main(){ vec2 s = vec2(uv.x, 1. - uv.y), p = (s - .5) * vec2(res.x / res.y, 1); float n = 0., a = .5; vec2 q = (p + drift) * 1.7 + vec2(time * .012, -time * .008);
  for (int i = 0; i < 4; i++) { n += a * noise(q + 7.3 * float(i)); q *= 2.03; a *= .5; }
  vec3 c = vec3(.0010, .0022, .0030) + vec3(.0002, .0018, .0027) * smoothstep(.35, .85, n) * 1.5; vec2 d = (s * res - pool.xy) / res.y;
  float g = pool.w * exp(-dot(d, d) / (pool.z * pool.z)) * (.65 + .7 * n); c = c * (1. - .7 * min(g, 1.)) + vec3(.0290, .0148, .0052) * g; o = vec4(c, 1); }`;
  const DOWN = HEAD +
    `in vec2 uv; out vec4 o; uniform sampler2D t; void main(){ vec2 p = 1. / vec2(textureSize(t, 0)); vec3 c = texture(t, uv).rgb * .25;
  c += (texture(t, uv + p).rgb + texture(t, uv + p * vec2(-1, 1)).rgb + texture(t, uv + p * vec2(1, -1)).rgb + texture(t, uv - p).rgb) * .125;
  c += (texture(t, uv + p * vec2(2, 0)).rgb + texture(t, uv - p * vec2(2, 0)).rgb + texture(t, uv + p * vec2(0, 2)).rgb + texture(t, uv - p * vec2(0, 2)).rgb) * .0625; o = vec4(min(c, vec3(60)), 1); }`;
  const UP = HEAD +
    `in vec2 uv; out vec4 o; uniform sampler2D t; uniform float k; void main(){ vec2 p = 1.15 / vec2(textureSize(t, 0)); vec3 c = texture(t, uv).rgb * 4.;
  c += (texture(t, uv + vec2(p.x, 0)).rgb + texture(t, uv - vec2(p.x, 0)).rgb + texture(t, uv + vec2(0, p.y)).rgb + texture(t, uv - vec2(0, p.y)).rgb) * 2.;
  c += texture(t, uv + p).rgb + texture(t, uv - p).rgb + texture(t, uv + vec2(p.x, -p.y)).rgb + texture(t, uv + vec2(-p.x, p.y)).rgb; o = vec4(c / 16. * k, 1); }`;
  const PRINT = HEAD + NOISE + `in vec2 uv; out vec4 o; uniform sampler2D a, b; uniform float exposure;
void main(){ vec3 c = texture(a, uv).rgb + texture(b, uv).rgb * vec3(1.08, .96, .82) * .056; vec2 p = (uv - .5) * vec2(1., .9);
  c *= exposure * (1. - .80 * pow(dot(p, p) * 2., 1.7)); float m = max(c.r, max(c.g, c.b)); c = mix(c, vec3(m), .10 * smoothstep(1., 5., m)); c = 1. - exp(-c);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  vec2 g = gl_FragCoord.xy + vec2(fract(time * 7.13) * 911., fract(time * 3.71) * 577.); float n = hash(g) + hash(g + 17.7) - 1., l = dot(c, vec3(.3, .6, .1));
  c += n * (.0085 + .010 * l * (1. - l)); o = vec4(c, 1); }`;

  function program(v, f) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s.replaceAll('DPR', '(1. * ratio)').replace('uniform float time;', 'uniform float time, ratio;'));
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name;
      u[n] = gl.getUniformLocation(p, n);
    }
    return { p, u };
  }
  function target(w, h) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (
      const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [
        gl.TEXTURE_WRAP_T,
        gl.CLAMP_TO_EDGE,
      ]]
    ) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  // A growing list of instances: one Float32Array, one buffer.
  class Batch {
    constructor(size, sizes) {
      this.size = size;
      this.d = new Float32Array(size * 1024);
      this.n = 0;
      this.b = gl.createBuffer();
      this.sizes = sizes;
      this.vao = {};
    }
    room() {
      if ((this.n + 1) * this.size > this.d.length) {
        const d = new Float32Array(this.d.length * 2);
        d.set(this.d);
        this.d = d;
      }
      return this.n++ * this.size;
    }
    bind(div) {
      if (!this.vao[div]) {
        const v = this.vao[div] = gl.createVertexArray();
        gl.bindVertexArray(v);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.b);
        let o = 0;
        this.sizes.forEach((s, i) => {
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, s, gl.FLOAT, false, this.size * 4, o);
          gl.vertexAttribDivisor(i, div);
          o += s * 4;
        });
      }
      gl.bindVertexArray(this.vao[div]);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.b);
    }
    send(div) {
      this.bind(div);
      gl.bufferData(gl.ARRAY_BUFFER, this.d.subarray(0, this.n * this.size), gl.DYNAMIC_DRAW);
    }
  }
  let soft = { hush: 0, calm: [0, 0, 0, 0] }, rope, wire, ring, sprites, strokes = {};

  function init(canvas) {
    cv = canvas;
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return false;
    hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    progs = {
      thread: program(THREAD_V, THREAD_F),
      stroke: program(STROKE_V, STROKE_F),
      sprite: program(SPRITE_V, SPRITE_F),
      ground: program(FULL, GROUND),
      grain: program(GRAIN_V, GRAIN_F),
      down: program(FULL, DOWN),
      up: program(FULL, UP),
      print: program(FULL, PRINT),
    };
    vao0 = gl.createVertexArray();
    rope = new Batch(20, [4, 4, 4, 4, 4]);
    wire = new Batch(20, [4, 4, 4, 4, 4]);
    ring = new Batch(20, [4, 4, 4, 4, 4]);
    sprites = new Batch(16, [4, 4, 4, 4]);
    tex.ink = blank();
    tex.type = blank();
    return true;
  }
  function blank() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }
  function upload(src) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const x = gl.getExtension('EXT_texture_filter_anisotropic');
    if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  function resize(w, h, ratio) {
    W = w;
    H = h;
    dpr = ratio;
    const x = Math.max(2, Math.round(w * dpr)), y = Math.max(2, Math.round(h * dpr));
    if (cv.width === x && cv.height === y && scene) return;
    cv.width = x;
    cv.height = y;
    for (const t of [scene, ...chain]) {
      if (t) {
        gl.deleteTexture(t.t);
        gl.deleteFramebuffer(t.f);
      }
    }
    scene = target(x, y);
    chain = [];
    let a = x >> 1, b = y >> 1;
    while (chain.length < 7 && Math.min(a, b) > 6) {
      chain.push(target(a, b));
      a >>= 1;
      b >>= 1;
    }
  }

  // Letters. Whole words are drawn once by the browser, so kerning and accents are its own.
  const EM = 46, PAD = 18;
  function letters(lists) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), items = [];
    const width = 4096;
    for (const [face, words] of Object.entries(lists)) {
      for (const s of new Set(words)) items.push([face, s]);
      if (face === 'roman' || face === 'italic') { for (const ch of new Set(words.join(''))) if (ch.trim()) items.push([face, ch]); }
    }
    const font = { roman: `${EM}px ${FACE}`, italic: `italic ${EM}px ${FACE}`, title: `192px ${FACE}`, didot: `230px ${DIDOT}` },
      em = { roman: EM, italic: EM, title: 192, didot: 230 };
    let px = 4, py = 4, row = 0;
    const put = [];
    for (const [face, s] of items) {
      x.font = font[face];
      const m = x.measureText(s),
        lead = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)),
        w = Math.ceil(Math.max(m.width, m.actualBoundingBoxRight)) + lead + 2 * PAD + 6,
        h = Math.ceil(em[face] * 1.36) + 2 * PAD;
      if (px + w > width) {
        px = 4;
        py += row + 4;
        row = 0;
      }
      put.push([face, s, px, py, w, h, lead, m.width]);
      px += w + 4;
      row = Math.max(row, h);
    }
    c.width = width;
    c.height = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), py + row + 4);
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    x.textBaseline = 'alphabetic';
    for (const [face, s, a, b, w, h, lead, wide] of put) {
      x.font = font[face];
      x.fillText(s, a + PAD + 3 + lead, b + PAD + em[face]);
      atlas[face + '|' + s] = {
        u: a / c.width,
        v: b / c.height,
        uw: w / c.width,
        vh: h / c.height,
        w: w / em[face],
        h: h / em[face],
        ox: (PAD + 3 + lead) / em[face],
        oy: (PAD + em[face]) / em[face],
        adv: wide / em[face],
      };
    }
    tex.type = upload(c);
    atlasSize = [c.width, c.height];
  }
  function ink(meta) {
    const im = new Image();
    return new Promise((ok) => {
      im.onload = () => {
        tex.ink = upload(im);
        inkReady = true;
        ok(im);
      };
      im.onerror = () => ok(null);
      im.src = meta.src;
    });
  }

  // ---- drawing, called between begin() and end()
  const HOT = [1, .93, .80];
  let dimmer = 1, long = 0;
  const fade = (k) => {
    dimmer = k;
  };
  function begin() {
    long = 0;
    dimmer = 1;
    rope.n =
      wire.n =
      ring.n =
      sprites.n =
        0;
  }
  function thread(rich, c, r, g, b, i, w, spread, head, phase, end = 1, front = 2, gain = 0, pulse = -9) {
    i *= dimmer;
    if (i < .0015 || head <= 0) return;
    if (rich === true) long = Math.max(long, Math.abs(c[6] - c[0]) + Math.abs(c[7] - c[1]));
    const B = rich === 2 ? ring : rich ? rope : wire, o = B.room(), d = B.d;
    d[o] = c[0];
    d[o + 1] = c[1];
    d[o + 2] = c[2];
    d[o + 3] = c[3];
    d[o + 4] = c[4];
    d[o + 5] = c[5];
    d[o + 6] = c[6];
    d[o + 7] = c[7];
    d[o + 8] = r;
    d[o + 9] = g;
    d[o + 10] = b;
    d[o + 11] = i;
    d[o + 12] = w;
    d[o + 13] = spread;
    d[o + 14] = head;
    d[o + 15] = phase;
    d[o + 16] = end;
    d[o + 17] = front;
    d[o + 18] = gain;
    d[o + 19] = pulse;
  }
  const L8 = new Float32Array(8);
  function line(x0, y0, x1, y1, col, i, w, end = 1, head = 1) {
    L8[0] = x0;
    L8[1] = y0;
    L8[2] = x0 + (x1 - x0) / 3;
    L8[3] = y0 + (y1 - y0) / 3;
    L8[4] = x0 + (x1 - x0) / 1.5;
    L8[5] = y0 + (y1 - y0) / 1.5;
    L8[6] = x1;
    L8[7] = y1;
    thread(false, L8, col[0], col[1], col[2], i, w, 0, head, 0, end);
  }
  function sprite(x, y, hx, hy, r, g, b, a, kind, rot = 0, u = 0, v = 0, uw = 0, vh = 0, lod = 0, front = 0) {
    if (x + hx + hy < 0 || x - hx - hy > W || y + hx + hy < 0 || y - hx - hy > H) return;
    r *= dimmer;
    g *= dimmer;
    b *= dimmer;
    if (kind < 3) a *= dimmer;
    const o = sprites.room(), d = sprites.d;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = hx;
    d[o + 3] = hy;
    d[o + 4] = u;
    d[o + 5] = v;
    d[o + 6] = uw;
    d[o + 7] = vh;
    d[o + 8] = r;
    d[o + 9] = g;
    d[o + 10] = b;
    d[o + 11] = a;
    d[o + 12] = rot;
    d[o + 13] = lod;
    d[o + 14] = kind;
    d[o + 15] = front;
  }
  const dot = (x, y, r, i, c) => {
    if (i > .001) sprite(x, y, r, r, c[0] * i, c[1] * i, c[2] * i, 1, 0);
  };
  function jewel(x, y, u, i, c, core = HOT) { // u: size in pixels of the film's full-height unit, already scaled
    if (i < .002) return;
    dot(x, y, .0062 * u, 9 * i, core);
    dot(x, y, .021 * u, 1.15 * i, c);
    dot(x, y, .085 * u, .16 * i, c);
    if (u > 180) sprite(x, y, .125 * u, .0014 * u, .55 * i * c[0], .55 * i * c[1], .55 * i * c[2], 1, 3);
  }
  // align: -1 starts at x, 0 centred, 1 ends at x. y is the baseline. Returns the advance.
  function word(face, s, x, y, em, i, c, align = -1, rot = 0, lod = 0) {
    const t = atlas[face + '|' + s];
    if (!t) return 0;
    if (i < .004) return t.adv * em;
    const x0 = -(align + 1) / 2 * t.adv * em,
      cx = x0 + (t.w / 2 - t.ox) * em,
      cy = (t.h / 2 - t.oy) * em,
      cs = rot ? Math.cos(rot) : 1,
      sn = rot ? Math.sin(rot) : 0;
    i *= 1.5;
    sprite(
      x + cx * cs - cy * sn,
      y + cx * sn + cy * cs,
      t.w * em / 2,
      t.h * em / 2,
      c[0] * i,
      c[1] * i,
      c[2] * i,
      .86 * Math.min(1, i * .75),
      1,
      rot,
      t.u,
      t.v,
      t.uw,
      t.vh,
      lod,
    );
    return t.adv * em;
  }
  // Where each letter of a word stands, kerning included, in ems.
  const spots = {}, probe = document.createElement('canvas').getContext('2d');
  function spot(face, s) {
    return spots[face + '|' + s] ??= (() => {
      probe.font = `${face === 'italic' ? 'italic ' : ''}200px ${FACE}`;
      const l = [], ch = [...s];
      let t = '';
      for (const c of ch) {
        t += c;
        const w = probe.measureText(c).width;
        l.push([c, (probe.measureText(t).width - w) / 200, w / 200]);
      }
      return l;
    })();
  }
  // A name written along its thread. arc: { x, y, s } samples from the ancestor inwards; gap: from the ancestor to the first letter;
  // up: baseline above the thread, in pixels; out: the thread leaves to the right, so the word ends at the ancestor.
  function along(face, s, arc, gap, up, em, i, c, out) {
    if (i < .004) return;
    const L = spot(face, s), adv = L[L.length - 1][1] + L[L.length - 1][2];
    let k = out ? arc.n - 2 : 0;
    i *= 1.5;
    for (const pass of [0, 1]) {
      k = out ? arc.n - 2 : 0;
      for (const [ch, x, w] of L) {
        if (ch === ' ' || ch === '\u00a0') continue;
        const t = atlas[face + '|' + ch];
        if (!t) continue;
        const m = (x + w / 2) * em, a = gap + (out ? adv * em - m : m);
        if (out) { while (k > 0 && arc.s[k] > a) k--; }
        else while (k < arc.n - 2 && arc.s[k + 1] < a) k++;
        const f = (a - arc.s[k]) / (arc.s[k + 1] - arc.s[k] || 1),
          px = arc.x[k] + (arc.x[k + 1] - arc.x[k]) * f,
          py = arc.y[k] + (arc.y[k + 1] - arc.y[k]) * f;
        const j = Math.max(1, Math.min(arc.n - 2, k + (f > .5 ? 1 : 0))),
          g = out ? -1 : 1,
          tx = (arc.x[j + 1] - arc.x[j - 1]) * g,
          ty = (arc.y[j + 1] - arc.y[j - 1]) * g,
          l = Math.hypot(tx, ty) || 1,
          cs = tx / l,
          sn = ty / l;
        const cx = (t.w / 2 - t.ox - w / 2) * em, cy = (t.h / 2 - t.oy) * em - up;
        sprite(
          px + cx * cs - cy * sn,
          py + cx * sn + cy * cs,
          t.w * em / 2,
          t.h * em / 2,
          pass * c[0] * i,
          pass * c[1] * i,
          pass * c[2] * i,
          pass ? 0 : .86 * Math.min(1, i * .75),
          1,
          Math.atan2(sn, cs),
          t.u,
          t.v,
          t.uw,
          t.vh,
          0,
        );
      }
    }
  }
  const measure = (face, s) => atlas[face + '|' + s]?.adv ?? 0;
  function number(face, s, x, y, em, i, c, align = -1) {
    let w = 0;
    for (const ch of s) w += measure(face, ch) * em;
    let p = x - (align + 1) / 2 * w;
    for (const ch of s) p += word(face, ch, p, y, em, i, c);
    return w;
  }
  function hand(key, x, y, w, i, front, c) { // x, y: centre
    const r = INK.at[key];
    if (!r || !inkReady || i < .003 || front <= 0) return;
    const h = w * r[3] / r[2];
    sprite(
      x,
      y,
      w / 2,
      h / 2,
      c[0] * i,
      c[1] * i,
      c[2] * i,
      front < 1.02 ? i : 0,
      2,
      0,
      r[0] / INK.w,
      r[1] / INK.h,
      r[2] / INK.w,
      r[3] / INK.h,
      0,
      front * 1.1,
    );
  }
  function rounded(l, times) {
    for (; times > 0; times--) {
      const o = [l[0], l[1]];
      for (let k = 0; k + 3 < l.length; k += 2) {
        const a = l[k], b = l[k + 1], c = l[k + 2], d = l[k + 3];
        o.push(a * .75 + c * .25, b * .75 + d * .25, a * .25 + c * .75, b * .25 + d * .75);
      }
      o.push(l[l.length - 2], l[l.length - 1]);
      l = o;
    }
    return l;
  }
  function strokeSet(name, lines, loose, soften = 0) {
    if (soften) lines = lines.map((l) => rounded(l, soften));
    let n = 0;
    if (loose) n = lines.length / 4;
    else for (const l of lines) n += l.length / 2 - 1;
    const d = new Float32Array(n * 4);
    let o = 0;
    if (loose) d.set(lines);
    else {for (const l of lines) {
        for (let k = 0; k + 3 < l.length; k += 2) {
          d[o++] = l[k];
          d[o++] = l[k + 1];
          d[o++] = l[k + 2];
          d[o++] = l[k + 3];
        }
      }}
    const v = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(0, 1);
    strokes[name] = { v, n };
  }
  let seeds = null;
  function grains(d) {
    const v = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    if (seeds) {
      gl.deleteVertexArray(seeds.v);
      gl.deleteBuffer(seeds.b);
    }
    seeds = { v, b, n: d.length / 12 };
  }
  function use(p, time) {
    gl.useProgram(p.p);
    gl.uniform2f(p.u.res, W, H);
    if (p.u.time) gl.uniform1f(p.u.time, time);
    if (p.u.ratio) gl.uniform1f(p.u.ratio, dpr);
    if (p.u.hush) {
      gl.uniform1f(p.u.hush, soft.hush);
      gl.uniform4f(p.u.calm, ...soft.calm);
    }
  }
  function bindTex(u, unit, t) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(u, unit);
  }
  // map: { mid:[x,y], off:[x,y], scale, sets:[[name, width, colour, intensity]] }
  function end({ time, pool, drift = [0, 0], exposure = 1, map, grain, calm = [0, 0, 0, 0], hush = 0 }) {
    if (gl.isContextLost()) return;
    soft = { hush, calm };
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f);
    gl.viewport(0, 0, scene.w, scene.h);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(vao0);
    let p = progs.ground;
    use(p, time);
    gl.uniform4f(p.u.pool, ...pool);
    gl.uniform2f(p.u.drift, ...drift);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (map) {
      p = progs.stroke;
      use(p, time);
      gl.uniform2f(p.u.mid, ...map.mid);
      gl.uniform2f(p.u.off, ...map.off);
      gl.uniform1f(p.u.scale, map.scale);
      for (const [n, w, c, i] of map.sets) {
        if (i > .002) {
          gl.uniform1f(p.u.width, w);
          gl.uniform4f(p.u.col, c[0], c[1], c[2], i);
          gl.bindVertexArray(strokes[n].v);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, strokes[n].n);
        }
      }
    }
    p = progs.thread;
    use(p, time);
    for (const [B, plies, steps] of [[rope, 5, long > 1000 ? 120 : 44], [wire, 1, 32], [ring, 1, 96]]) {
      if (B.n) {
        gl.uniform1i(p.u.plies, plies);
        gl.uniform1i(p.u.steps, steps);
        B.send(plies);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, steps * 2 + 2, B.n * plies);
      }
    }
    p = progs.sprite;
    use(p, time);
    bindTex(p.u.type, 0, tex.type);
    bindTex(p.u.ink, 1, tex.ink);
    if (sprites.n) {
      sprites.send(1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sprites.n);
    }
    if (grain && seeds) {
      p = progs.grain;
      use(p, time);
      gl.uniform1f(p.u.t, grain.t);
      gl.uniform1f(p.u.clock, grain.clock);
      gl.uniform1f(p.u.seen, grain.seen);
      gl.uniform1f(p.u.letgo, grain.let);
      gl.uniform1f(p.u.gather, grain.gather);
      gl.uniform1f(p.u.drift, grain.drift);
      gl.uniform2f(p.u.pivot, ...grain.pivot);
      gl.uniform2f(p.u.mouse, ...grain.mouse);
      gl.uniform4f(p.u.cam, ...grain.cam);
      gl.bindVertexArray(seeds.v);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seeds.n);
    }
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(vao0);
    p = progs.down;
    use(p, time);
    let from = scene;
    for (const c of chain) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.f);
      gl.viewport(0, 0, c.w, c.h);
      bindTex(p.u.t, 0, from.t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = c;
    }
    gl.enable(gl.BLEND);
    p = progs.up;
    use(p, time);
    for (let i = chain.length - 2; i >= 0; i--) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, chain[i].f);
      gl.viewport(0, 0, chain[i].w, chain[i].h);
      bindTex(p.u.t, 0, chain[i + 1].t);
      gl.uniform1f(p.u.k, .80);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cv.width, cv.height);
    p = progs.print;
    use(p, time);
    bindTex(p.u.a, 0, scene.t);
    bindTex(p.u.b, 1, chain[0].t);
    gl.uniform1f(p.u.exposure, exposure);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {
    init,
    resize,
    letters,
    ink,
    begin,
    end,
    thread,
    line,
    sprite,
    dot,
    jewel,
    word,
    along,
    number,
    measure,
    hand,
    strokeSet,
    grains,
    fade,
    HOT,
    FACE,
    get hdr() {
      return hdr;
    },
  };
})();
