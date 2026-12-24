// Draws vessels as resin, printed with a halftone screen: the light decides how large each square of ink is.
// Each piece is a capsule with a round normal, lit from the top left. A pulse swells what it passes.
import type { Piece } from "./grow";

export const MOST_VESSELS = 6, MOST_PULSES = 24;
export interface Pulse { vessel: number; route: number; at: number }
export interface Look {
  /** How far each vessel has grown, in pixels from its start. */
  grown: number[];
  /** How far blood has drained out of it, 0 full to 1 empty. */
  empty: number[];
  pulses: Pulse[];
}

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 ends;
layout(location=2) in vec4 sizes;
layout(location=3) in vec3 kind;
uniform vec2 room; uniform vec2 shift; uniform float grown[${MOST_VESSELS}]; 
out vec2 at; flat out vec4 e; flat out vec4 s; flat out vec3 k; flat out float front;
void main() {
  e = ends; s = sizes; k = kind; front = grown[int(kind.x)];
  vec2 along = ends.zw - ends.xy; float len = max(length(along), .001); along /= len;
  float r = max(sizes.x, sizes.y) * 1.9 + 3.;
  at = mix(ends.xy, ends.zw, corner.y) + along * (corner.y * 2. - 1.) * r + vec2(-along.y, along.x) * corner.x * r;
  vec2 p = (at + shift) / room * 2. - 1.;
  gl_Position = front < sizes.z ? vec4(2., 2., 2., 1.) : vec4(p.x, -p.y, 0., 1.);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; flat in vec4 e; flat in vec4 s; flat in vec3 k; flat in float front;
uniform float empty[${MOST_VESSELS}]; uniform vec4 pulses[${MOST_PULSES}]; uniform int beats; uniform float ratio; uniform bool shade; uniform vec3 ground;
uniform vec3 blood; uniform vec3 gloss; uniform float floor_y;
out vec4 color;
void main() {
  vec2 along = e.zw - e.xy; float len = max(length(along), .001);
  float most = clamp((front - s.z) / max(s.w - s.z, .001), 0., 1.);
  float t = clamp(dot(at - e.xy, along) / (len * len), 0., most);
  float d = mix(s.z, s.w, t);
  // Behind the front a vessel is thin, and fills out as the blood comes.
  float r = mix(s.x, s.y, t) * smoothstep(-6., 150., front - d + 12.);
  float beat = 0.;
  for (int i = 0; i < beats; i++) {
    vec4 p = pulses[i];
    if (int(p.x) != int(k.x)) continue;
    if (p.y >= 0. && (int(k.y) >> int(p.y) & 1) == 0) continue;
    float far = (d - p.z) / 20.;
    beat = max(beat, exp(-far * far));
  }
  r += beat * (r * .38 + 1.5);
  vec2 off = at - mix(e.xy, e.zw, t);
  float dist = length(off), edge = clamp((r - dist) * ratio + .5, 0., 1.);
  if (r < .15 || edge <= 0.) discard;
  float thin = min(1., r * ratio * 1.6);
  float dry = empty[int(k.x)];
  if (shade) { color = vec4(mix(ground, blood, .17 * (1. - dry)), edge * thin); gl_FragDepth = .999; return; }
  vec2 n = off / max(r, .001); float z = sqrt(max(0., 1. - dot(n, n)));
  vec3 normal = vec3(n, z);
  float light = dot(normal, normalize(vec3(-.5, -.68, .62)));
  // The screen stands still on the page, turned by 45 degrees, and only vessels with room for it have one.
  float cell = 3.5 * ratio; vec2 turned = mat2(.7071, .7071, -.7071, .7071) * gl_FragCoord.xy / cell, spot = abs(fract(turned) - .5);
  float tone = clamp(.5 + .62 * light, 0., 1.);
  // Light that goes through the resin leaves at the far side.
  tone = max(tone, .5 * pow(max(0., dot(normal, normalize(vec3(.55, .7, .25)))), 3.));
  float dot_ink = smoothstep(-.09, .09, tone * .62 - max(spot.x, spot.y)), screen = smoothstep(2.4, 4.2, r);
  // Light along the vessel does not count, so the gloss runs down its whole length, whatever way it goes.
  vec3 way = vec3(along / len, 0.), toward = vec3(-.42, -.46, .8); toward = normalize(toward - way * dot(toward, way));
  float shine = pow(max(0., dot(normal, toward)), 26.) * smoothstep(2.2, 4., r) * (1. - smoothstep(floor_y - 90., floor_y - 40., at.y));
  vec3 base = mix(mix(blood * .55, blood * 1.02, tone), mix(blood * .3, blood * 1.08, dot_ink), screen);
  base = mix(base, gloss, smoothstep(.45, .7, shine) * .8);
  base = mix(base, gloss, beat * .6);
  // Without blood it is bone.
  vec3 pale = mix(mix(vec3(.17, .15, .155), vec3(.42, .38, .39), tone), mix(vec3(.1, .088, .09), vec3(.62, .58, .58), dot_ink), screen);
  base = mix(base, pale, dry);
  // The trunk comes out of the red below it.
  base = mix(base, blood, smoothstep(floor_y - 44., floor_y - 4., at.y) * step(k.x, .5) * step(6., r));
  color = vec4(min(base, 1.), edge * thin);
  gl_FragDepth = .9 - clamp((r * z + k.z) / 160., 0., .85);
}`;

export class Resin {
  private count = 0;
  private pieces: WebGLBuffer;
  private spots = new Map<string, WebGLUniformLocation | null>();
  private constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext, private program: WebGLProgram, private paint: { ground: number[]; blood: number[]; gloss: number[] }) {
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.pieces = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pieces);
    [4, 4, 3].forEach((n, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, 44, i * 16); gl.vertexAttribDivisor(i + 1, 1); });
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  /** Nothing comes back where there is no WebGL 2. The page is complete without it. */
  static on(canvas: HTMLCanvasElement): Resin | null {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "low-power" });
    if (!gl) return null;
    const program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(program), ...(gl.getAttachedShaders(program) ?? []).map(s => gl.getShaderInfoLog(s))); return null; }
    const css = getComputedStyle(canvas), hex = (name: string) => { const v = css.getPropertyValue(name).trim(); return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16) / 255); };
    return new Resin(canvas, gl, program, { ground: hex("--specimen"), blood: hex("--blood"), gloss: hex("--gloss") });
  }
  private spot(name: string) { if (!this.spots.has(name)) this.spots.set(name, this.gl.getUniformLocation(this.program, name)); return this.spots.get(name)!; }
  load(pieces: Piece[], w: number, h: number) {
    const data = new Float32Array(pieces.length * 11), gl = this.gl, sharp = Math.min(devicePixelRatio || 1, 2);
    pieces.forEach((p, i) => data.set([p.a.x, p.a.y, p.b.x, p.b.y, p.ra, p.rb, p.da, p.db, p.vessel, p.routes, p.lift], i * 11));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pieces);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.count = pieces.length;
    this.canvas.width = Math.round(w * sharp); this.canvas.height = Math.round(h * sharp);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.spot("room"), w, h);
    gl.uniform1f(this.spot("ratio"), sharp); gl.uniform1f(this.spot("floor_y"), h);
    gl.uniform3fv(this.spot("ground"), this.paint.ground); gl.uniform3fv(this.spot("blood"), this.paint.blood); gl.uniform3fv(this.spot("gloss"), this.paint.gloss);
    gl.clearColor(this.paint.ground[0], this.paint.ground[1], this.paint.ground[2], 1);
  }
  draw(look: Look) {
    const gl = this.gl, fill = (list: number[]) => Float32Array.from({ length: MOST_VESSELS }, (_, i) => list[i] ?? 0), pulses = look.pulses.slice(-MOST_PULSES);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1fv(this.spot("grown"), fill(look.grown));
    gl.uniform1fv(this.spot("empty"), fill(look.empty));
    gl.uniform1i(this.spot("beats"), pulses.length);
    if (pulses.length) gl.uniform4fv(this.spot("pulses"), pulses.flatMap(p => [p.vessel, p.route, p.at, 0]));
    for (const shade of [1, 0]) {
      gl.uniform1i(this.spot("shade"), shade);
      gl.uniform2f(this.spot("shift"), shade ? 5 : 0, shade ? 7 : 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    }
  }
}
