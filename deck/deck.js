// A deck of edge-notched cards in a tray. Push a needle through a skill and lift: cards with a closed hole there go up with it,
// cards cut open there stay behind. Drawn here with WebGL, no library: the cards, the tray, the needles, the light and the shadows.
import { CARD, hole, print } from "./cards.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const EASE = { move: (t) => t * t * (3 - 2 * t), out: (t) => 1 - (1 - t) ** 3, drop: (t) => { const c = 1.25; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; } };
const rgb = (c) => [1, 3, 5].map((k) => { const v = parseInt(c.slice(k, k + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });

/* ---------- Shaders ---------- */
const VERT = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUv;
uniform mat4 uView, uSun, uPlace; out vec3 vPos, vNor; out vec2 vUv; out vec4 vSun;
void main(){ vec4 p = uPlace * vec4(aPos, 1.); vPos = p.xyz; vNor = mat3(uPlace) * aNor; vUv = aUv; vSun = uSun * vec4(p.xyz, 1.); gl_Position = uView * p; }`;
const CUT = `float cutOut(){ vec2 u = uCell.xy + clamp(vUv, .003, .997) * uCell.zw; float m = texture(uCut, u).r; return m; }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vPos, vNor; in vec2 vUv; in vec4 vSun; uniform sampler2D uInk, uCut; uniform sampler2DShadow uShade;
uniform vec4 uCell; uniform vec3 uEye, uLight, uBase, uField; uniform float uRough, uMetal, uKind, uGap, uWarm; out vec4 frag;
${CUT}
const vec2 P[12] = vec2[](vec2(-.33,-.41),vec2(-.84,-.07),vec2(-.7,.46),vec2(-.2,.62),vec2(.96,-.19),vec2(.47,-.48),vec2(.52,.77),vec2(.19,-.89),vec2(.51,.06),vec2(.9,.41),vec2(-.32,-.93),vec2(-.79,-.6));
float shade(float r, float b){ vec3 q = vSun.xyz / vSun.w * .5 + .5; float s = 0., a = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.283; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); for (int i = 0; i < 12; i++) s += texture(uShade, vec3(q.xy + m * P[i] * r, q.z - b)); return max(s / 12., step(.5, max(abs(q.x - .5), abs(q.y - .5)))); }
vec3 tone(vec3 c){ c = max(c, 0.); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); return pow(c, vec3(.4545)); }
void main(){
  float cover = 1.; vec3 n = normalize(vNor), v = normalize(uEye - vPos), base = uBase; if (dot(n, v) < 0.) n = -n;
  if (uKind > 1.5) { float s = 1. - shade(.012, .004), e = length(max(abs(vPos.xz - vec2(0., .1)) - vec2(2.5, 2.3), 0.)); float a = max(s * .3, .3 * exp(-e * 2.4)) * smoothstep(11., 5., length(vPos.xz)); frag = vec4(uField * (1. - a * vec3(.62, .82, .74)), 1.); return; }
  float open = 1.;
  if (uKind > .5) { float m = cutOut(); cover = clamp((m - .5) / max(fwidth(m), .001) + .5, 0., 1.); if (cover < .02) discard;
    if (gl_FrontFacing && vUv.x >= 0. && uGap >= 0.) base = pow(texture(uInk, uCell.xy + vUv * uCell.zw).rgb, vec3(2.2)); open = mix(1., smoothstep(-.1, 1.2, max(uGap, 0.) * 1.4 + (1. - vUv.y) * .55), .75); }
  float nl = max(dot(n, uLight), 0.), nv = max(dot(n, v), .02), s = nl > 0. ? shade(.0022, .0022) : 0.; vec3 h = normalize(uLight + v), f0 = mix(vec3(.04), base, uMetal);
  float a = uRough * uRough, nh = max(dot(n, h), 0.), d = nh * nh * (a * a - 1.) + 1., D = a * a / (3.1416 * d * d), k = a * .5, G = .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k)); vec3 F = f0 + (1. - f0) * pow(1. - max(dot(h, v), 0.), 5.);
  vec3 bounce = pow(uField, vec3(2.2)), sky = mix(bounce * .75, vec3(1., .98, .97), n.y * .5 + .5);
  vec3 col = (base * (1. - uMetal) * .3183 * 1.45 + min(D, 30.) * G * F) * vec3(1., .98, .94) * 2.75 * nl * s + base * (1. - uMetal) * sky * .62 * open;
  vec3 r = reflect(-v, n); vec3 room = mix(bounce * .7, vec3(1.5), smoothstep(-.2, .7, r.y + -r.x * .25)) * (.35 + .65 * smoothstep(.1, .35, abs(r.x - .2)));
  col += room * F * mix(.25, 1., uMetal) * open; frag = vec4(tone(col * .98), cover);
}`;
const DEEP = `#version 300 es
precision mediump float; in vec2 vUv; uniform sampler2D uCut; uniform vec4 uCell; uniform float uKind; ${CUT} void main(){ if (uKind > .5 && cutOut() < .5) discard; }`;

/* ---------- Matrices (column by column) ---------- */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const look = (eye, to) => { const z = norm(eye.map((v, k) => v - to[k])), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); };
const lens = (f, asp, near, far, sx, sy) => new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
const flat = (w, h, near, far) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);
/** Put a thing at x, y, z, leaning back by `tip` and swinging by `sway`. */
const place = (x, y, z, tip = 0, sway = 0) => { const a = Math.cos(tip), b = Math.sin(tip), c = Math.cos(sway), s = Math.sin(sway); return new Float32Array([c, s * a, s * b, 0, -s, c * a, c * b, 0, 0, -b, a, 0, x, y, z, 1]); };

/* ---------- Solid shapes: position, normal, picture place ---------- */
class Shape {
  v = []; i = [];
  add(p, n, u = [-1, 0]) { this.v.push(...p, ...n, ...u); return this.v.length / 8 - 1; }
  face(p, n, u) { const a = p.map((q, k) => this.add(q, n, u?.[k])); this.i.push(a[0], a[1], a[2], a[0], a[2], a[3]); return this; }
  // A box with softened edges, from its middle
  box([x, y, z], [w, h, d], r = .04) {
    const H = [w / 2, h / 2, d / 2]; r = Math.min(r, ...H);
    for (let f = 0; f < 6; f++) { const n = f >> 1, a = (n + 1) % 3, b = (n + 2) % 3, sg = f & 1 ? -1 : 1, cut = (e) => [-H[e], -H[e] + r * .4, -H[e] + r, H[e] - r, H[e] - r * .4, H[e]], A = cut(a), B = cut(b), first = this.v.length / 8;
      for (const q of B) for (const p of A) { const o = [0, 0, 0]; o[n] = sg * H[n]; o[a] = p; o[b] = q; const c = o.map((t, k) => clamp(t, -H[k] + r, H[k] - r)), e = o.map((t, k) => t - c[k]), l = Math.hypot(...e) || 1, N = e.map((t) => t / l); this.add([x + c[0] + N[0] * r, y + c[1] + N[1] * r, z + c[2] + N[2] * r], N); }
      for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const k = first + j * 6 + i; this.i.push(...(sg > 0 ? [k, k + 1, k + 7, k, k + 7, k + 6] : [k, k + 6, k + 7, k, k + 7, k + 1])); } }
    return this;
  }
  // Turned around the z axis: [radius, z] pairs from front to back
  turned(line, seg = 28) {
    for (let k = 1; k < line.length; k++) { const [r0, z0] = line[k - 1], [r1, z1] = line[k], l = Math.hypot(r1 - r0, z1 - z0) || 1, nr = (z0 - z1) / l, nz = (r1 - r0) / l, first = this.v.length / 8; for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, c = Math.cos(a), t = Math.sin(a); this.add([r0 * c, r0 * t, z0], [nr * c, nr * t, nz]); this.add([r1 * c, r1 * t, z1], [nr * c, nr * t, nz]); } for (let s = 0; s < seg; s++) { const q = first + s * 2; this.i.push(q, q + 1, q + 3, q, q + 3, q + 2); } }
    return this;
  }
}
const THICK = .028, DEEPNESS = 4.3, LIFT = 2.62; // how thick a card is, how long the tray is, how high the needles go
const cardShape = () => { const s = new Shape(), { w, h } = CARD, x = w / 2, t = THICK / 2, uv = [[0, 1], [1, 1], [1, 0], [0, 0]];
  s.face([[-x, 0, t], [x, 0, t], [x, h, t], [-x, h, t]], [0, 0, 1], uv); s.face([[x, 0, -t], [-x, 0, -t], [-x, h, -t], [x, h, -t]], [0, 0, -1], [[1, 1], [0, 1], [0, 0], [1, 0]]);
  s.face([[-x, h, t], [x, h, t], [x, h, -t], [-x, h, -t]], [0, 1, 0], [[0, .004], [1, .004], [1, .004], [0, .004]]); s.face([[x, 0, t], [x, 0, -t], [x, h, -t], [x, h, t]], [1, 0, 0], [[.997, 1], [.997, 1], [.997, 0], [.997, 0]]); s.face([[-x, 0, -t], [-x, 0, t], [-x, h, t], [-x, h, -t]], [-1, 0, 0], [[.003, 1], [.003, 1], [.003, 0], [.003, 0]]); return s; };
const trayShape = () => { const w = CARD.w + .5, d = DEEPNESS + .7; return new Shape().box([0, -.09, 0], [w, .14, d]).box([-w / 2 + .05, .42, 0], [.1, .98, d]).box([w / 2 - .05, .42, 0], [.1, .98, d]).box([0, .72, -d / 2 + .05], [w, 1.6, .1]).box([0, .16, d / 2 - .05], [w, .46, .1]); };
const plateShape = () => { const z = DEEPNESS / 2 + .365, w = 1.05, h = .17; return new Shape().face([[-w, .16 - h, z], [w, .16 - h, z], [w, .16 + h, z], [-w, .16 + h, z]], [0, 0, 1], [[0, .267], [1, .267], [1, 0], [0, 0]]); }; // the name plate shows the top strip of its own cell
const NEEDLE = DEEPNESS + 1.5;
const rodShape = () => new Shape().turned([[.004, -NEEDLE + .02], [.052, -NEEDLE + .22], [.052, 0]].reverse().map(([r, z]) => [r, z]));
const knobShape = () => new Shape().turned([[.001, .86], [.1, .84], [.165, .74], [.17, .6], [.12, .42], [.13, .2], [.09, 0], [.05, -.02]]);

/* ---------- Put it on the page ---------- */
export async function mount(canvas, frame, { still = false, field = "#f3ab95", onSort = () => {}, onPress = () => {} } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("no webgl2");
  await Promise.race([Promise.all([400, 700].map((w) => document.fonts.load(`${w} 20px "Special Gothic"`))), new Promise((r) => setTimeout(r, 1500))]);
  const program = (vs, fs) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let k = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); k < n; k++) { const a = gl.getActiveUniform(p, k); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
  const lit = program(VERT, FRAG), deep = program(VERT, DEEP), small = Math.min(innerWidth, innerHeight) < 700;
  const load = ({ v, i }) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 3], [2, 2, 6]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, o * 4); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(i), gl.STATIC_DRAW); return { vao, n: i.length }; };
  const G = { card: load(cardShape()), tray: load(trayShape()), plate: load(plateShape()), rod: load(rodShape()), knob: load(knobShape()), floor: load(new Shape().face([[-30, -.17, 20], [30, -.17, 20], [30, -.17, -20], [-30, -.17, -20]], [0, 1, 0])) };
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic"), pics = [0, 1].map((k) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); return t; });
  const SH = small ? 1024 : 2048, shadow = gl.createTexture(), fb = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shadow); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const light = norm([-.42, .86, .62]), sun = mul(flat(6.6, 6.6, 1, 30), look(light.map((v) => v * 15), [0, 1.6, 0])), flatField = [1, 3, 5].map((k) => parseInt(field.slice(k, k + 2), 16) / 255);
  let W = 1, H = 1, view, eye, reach = 24, shift = [0, 0], lean = [0, 0], want = [0, 0]; const F = 1 / Math.tan(12 * Math.PI / 180), AIM = [0, 2.2, 0];
  const camera = () => { const a = -.56 + lean[0], b = .4 + lean[1]; eye = [AIM[0] + Math.sin(a) * Math.cos(b) * reach, AIM[1] + Math.sin(b) * reach, AIM[2] + Math.cos(a) * Math.cos(b) * reach]; view = mul(lens(F, W / H, reach * .3, reach * 2.4, ...shift), look(eye, AIM)); };
  const project = (x, y, z) => { const p = [0, 1, 3].map((r) => view[r] * x + view[4 + r] * y + view[8 + r] * z + view[12 + r]); return [(p[0] / p[2] * .5 + .5) * W, (.5 - p[1] / p[2] * .5) * H]; };
  function fit() { // stand back until the whole lift fits its frame
    const c = canvas.getBoundingClientRect(), f = frame.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = c.width; H = c.height; canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    const keep = lean; lean = [0, 0]; shift = [0, 0]; const pts = []; for (const x of [-2.85, 2.85]) for (const [y, z] of [[-.17, 2.5], [-.17, -2.5], [CARD.h + LIFT, -2.1], [CARD.h + LIFT, 1.9], [1, 2.5]]) pts.push([x, y, z]);
    const span = () => { camera(); const q = pts.map((p) => project(...p)), X = q.map((p) => p[0]), Y = q.map((p) => p[1]); return [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; }; let lo = 8, hi = 120;
    for (let k = 0; k < 24; k++) { reach = (lo + hi) / 2; const [a, b, t, u] = span(); if (b - a > f.width || u - t > f.height) lo = reach; else hi = reach; }
    reach = hi; const [a, b, t, u] = span(); shift = [((f.left - c.left + f.width / 2) - (a + b) / 2) / W * 2, -((f.top - c.top + f.height / 2) - (t + u) / 2) / H * 2]; lean = keep; wake();
  }

  /* The deck, the needles, and what moves */
  let deck = null, cells = null, cards = [], rods = [], picks = [], moves = [], clock = 0, raf = 0, last = 0, seen = true;
  const go = (o, key, to, wait, time, ease = "move") => { moves = moves.filter((m) => m.o !== o || m.key !== key || m.at + m.wait < clock && m.done); moves.push({ o, key, to, wait, time, ease, at: clock }); };
  const spread = (i, n) => mix(-DEEPNESS / 2, DEEPNESS / 2, n > 1 ? i / (n - 1) : 1);
  function deal(next) {
    deck = next; const s = print(next, small ? 384 : 640); cells = s.cell;
    [s.ink, s.cut].forEach((src, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, pics[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); });
    const n = next.cards.length; cards = next.cards.map((c, i) => ({ c, i, x: Math.sin(i * 7.3) * .035, y: 0, z: spread(n - 1 - i, n), home: spread(n - 1 - i, n), tip: 0, sway: 0 }));
    rods = next.holes.map((name, k) => ({ name, k, x: hole(k, next.holes.length)[0], y: 0, out: NEEDLE + .6 })); picks = []; moves = []; wake();
  }
  /** Needles through these holes (numbers), then lift. */
  function sort(list) {
    const was = picks.length > 0, now = still; picks = [...list]; const t = (ms) => (now ? 0 : ms); let wait = 0; moves = [];
    if (was) { for (const o of [...cards, ...rods]) if (o.y > .001) go(o, "y", 0, 0, t(380)); for (const c of cards) { if (c.tip || c.z !== c.home) { go(c, "tip", 0, 0, t(300)); go(c, "z", c.home, 0, t(380)); } go(c, "sway", 0, 0, t(200)); } wait = t(360); }
    let slid = false; rods.forEach((r) => { const on = picks.includes(r.k); if (on ? r.out > 0 : r.out < NEEDLE) { slid = true; go(r, "out", on ? 0 : NEEDLE + .6, wait + t(on ? 70 * picks.indexOf(r.k) : 0), t(on ? 620 : 380), on ? "out" : "move"); } }); if (slid) wait += t(picks.length ? 640 : 200);
    const stay = cards.filter((c) => picks.every((k) => c.c.has[k])), up = cards.filter((c) => !stay.includes(c));
    if (picks.length) {
      for (const r of rods) if (picks.includes(r.k)) go(r, "y", LIFT, wait, t(760), "drop"); const mid = picks.reduce((s, k) => s + rods[k].x, 0) / picks.length;
      for (const c of up) { go(c, "y", LIFT, wait, t(760), "drop"); if (picks.length === 1) go(c, "sway", clamp(mid * .016 + Math.sin(c.i * 5.1) * .012, -.05, .05), wait + t(200), t(700), "drop"); }
      const n = stay.length, gap = Math.min(.95, DEEPNESS / Math.max(1, n - .4)); stay.forEach((c, k) => { go(c, "z", DEEPNESS / 2 - .1 - k * gap, wait + t(520 + k * 40), t(560), "out"); go(c, "tip", -.2, wait + t(520 + k * 40), t(560), "out"); });
    }
    onSort(stay.map((c) => c.c), picks.map((k) => rods[k].name)); wake();
  }
  function step(dt) {
    clock += dt * 1000; for (const m of moves) { const q = clock - m.at - m.wait; if (q < 0) continue; if (m.from === undefined) m.from = m.o[m.key]; const p = m.time ? clamp(q / m.time) : 1; m.o[m.key] = p >= 1 ? m.to : mix(m.from, m.to, EASE[m.ease](p)); m.done = p >= 1; }
    moves = moves.filter((m) => !m.done); const e = 1 - Math.exp(-dt * 5); lean = lean.map((v, k) => v + (want[k] - v) * e); return moves.length > 0 || Math.abs(want[0] - lean[0]) + Math.abs(want[1] - lean[1]) > .0005;
  }
  const draw = (u, g, at, kind = 0, look) => { gl.uniformMatrix4fv(u.uPlace, false, at); gl.uniform1f(u.uKind, kind); if (look && u.uBase) { gl.uniform3fv(u.uBase, look[0]); gl.uniform1f(u.uRough, look[1]); gl.uniform1f(u.uMetal, look[2]); } gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); };
  const GREEN = [rgb("#1b5140"), .42, 0], STEEL = [rgb("#c9ced3"), .24, 1], RED = [rgb("#d9341c"), .32, 0], STOCK = [rgb("#e9e6e0"), .85, 0], ZERO = place(0, 0, 0);
  function pieces(u) {
    if (u.uField) draw(u, G.floor, ZERO, 2, STOCK); draw(u, G.tray, ZERO, 0, GREEN); gl.uniform4fv(u.uCell, cells(cards.length)); if (u.uGap) gl.uniform1f(u.uGap, 1); draw(u, G.plate, ZERO, 1, STOCK);
    for (const r of rods) if (r.out < NEEDLE + .5) { const at = place(r.x, hole(r.k, rods.length)[1] + r.y, DEEPNESS / 2 + .55 + r.out); draw(u, G.rod, at, 0, STEEL); draw(u, G.knob, at, 0, RED); }
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); const by = [...cards].sort((a, b) => b.z - a.z);
    by.forEach((c, k) => { const f = by.slice(0, k).reverse().find((q) => Math.abs(q.y - c.y) < 1.2); gl.uniform4fv(u.uCell, cells(c.i)); if (u.uGap) gl.uniform1f(u.uGap, f ? Math.min(1, f.z - c.z) : 1); draw(u, G.card, place(c.x, c.y, c.z, c.tip, c.sway), 1, STOCK); }); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  function paint() {
    if (!deck) return; camera(); gl.enable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(deep.p); gl.uniformMatrix4fv(deep.u.uView, false, sun); gl.uniform1i(deep.u.uCut, 1); pieces(deep.u);
    gl.bindTexture(gl.TEXTURE_2D, shadow); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...flatField, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(lit.p); const u = lit.u;
    gl.uniformMatrix4fv(u.uView, false, view); gl.uniformMatrix4fv(u.uSun, false, sun); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uLight, light); gl.uniform3fv(u.uField, flatField); gl.uniform1i(u.uInk, 0); gl.uniform1i(u.uCut, 1); gl.uniform1i(u.uShade, 2); pieces(u);
  }
  const loop = (now) => { const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; const more = step(dt); paint(); raf = more && seen && !document.hidden ? requestAnimationFrame(loop) : 0; };
  function wake() { if (!raf && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); else { cancelAnimationFrame(raf); raf = 0; } }).observe(canvas); document.addEventListener("visibilitychange", wake); new ResizeObserver(fit).observe(canvas);

  // Pointing at a hole and pressing puts a needle through it
  const near = (e) => { const c = canvas.getBoundingClientRect(), x = e.clientX - c.left, y = e.clientY - c.top; let best = -1, far = 30; for (const r of rods) for (const [px, py] of [project(r.x, hole(r.k, rods.length)[1] + r.y, DEEPNESS / 2 + (r.out ? 0 : 1.2)), project(r.x, hole(r.k, rods.length)[1] + r.y, DEEPNESS / 2)]) { const d = Math.hypot(px - x, py - y); if (d < far) { far = d; best = r.k; } } return best; };
  canvas.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const c = canvas.getBoundingClientRect(); if (!still) want = [((e.clientX - c.left) / c.width - .5) * -.14, ((e.clientY - c.top) / c.height - .5) * .08]; canvas.style.cursor = near(e) >= 0 ? "pointer" : ""; wake(); });
  canvas.addEventListener("pointerleave", () => { want = [0, 0]; wake(); }); canvas.addEventListener("click", (e) => { const k = near(e); if (k >= 0) onPress(k); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; canvas.dispatchEvent(new CustomEvent("decklost")); });
  fit(); return { deal, sort, fit, get picks() { return picks; } };
}
