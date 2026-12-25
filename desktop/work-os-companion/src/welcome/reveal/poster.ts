/**
 * The dashboard people know, as one sheet of paper. It is taken off by its top
 * right corner: the sheet wraps around a roller that travels toward the opposite
 * corner, so everything behind the roller lifts and folds over, back side up.
 * Drawn with WebGL. Without it the picture simply slides off.
 */
import type { Point } from "../assembly2/geometry";

/** How far the paper wraps before it leaves the roller, a little short of flat. */
const WRAP = Math.PI * 0.86, SIN = Math.sin(WRAP), COS = -Math.cos(WRAP);
/** Height at the bottom of the picture that stays with the bottom of the window. */
export const FOOT = 112; const CELLS = 72;

const SHARED = `precision highp float;
uniform vec2 size; uniform vec2 dir; uniform float at; uniform float roll; uniform float time;
const float WRAP = ${WRAP.toFixed(5)}; const float SIN = ${SIN.toFixed(5)}; const float COS = ${COS.toFixed(5)};
vec2 corner() { return vec2(size.x, 0.); }
vec2 side() { return vec2(-dir.y, dir.x); }`;
const SHEET_VERTEX = `${SHARED}
attribute vec2 cell; varying vec2 sheet;
void main() {
  sheet = cell * size;
  float along = dot(sheet - corner(), dir), across = dot(sheet - corner(), side()), past = at - along, z = 0.;
  if (past > roll * WRAP) {
    float free = past - roll * WRAP;
    along = at - roll * SIN + COS * free + 7. * min(free / 260., 1.) * sin(across * .0105 + time * 6. - free * .006);
    z = roll * (1. + COS) + SIN * free;
  } else if (past > 0.) { float angle = past / roll; along = at - roll * sin(angle); z = roll * (1. - cos(angle)); }
  vec2 p = corner() + dir * along + side() * across;
  gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., -z / 4000., 1.);
}`;
const SHEET_FRAGMENT = `${SHARED}
varying vec2 sheet;
uniform sampler2D art; uniform vec2 artSize; uniform float faded; uniform vec3 back;
vec3 print(vec2 p) {
  float k = size.x / artSize.x, high = size.y / k; vec2 q = p / k;
  q.y = q.y > high - ${FOOT}. ? artSize.y - (high - q.y) : min(q.y, artSize.y - ${FOOT + 1}.);
  return texture2D(art, q / artSize).rgb;
}
void main() {
  // Worked out for every pixel. Between the corners of a cell it would step.
  float past = at - dot(sheet - corner(), dir), angle = clamp(past / roll, 0., WRAP), free = max(0., past - roll * WRAP);
  vec3 ink = print(sheet); float grey = dot(ink, vec3(.3, .59, .11));
  if (angle > 1.5708) {
    float turn = (angle - 1.5708) / (WRAP - 1.5708);
    float light = .74 + .3 * sin(turn * 1.9) - .05 * min(free / 900., 1.) + .012 * sin(free * .02 + time * 6.);
    gl_FragColor = vec4(mix(back, back * grey, .13) * light, 1.); return;
  }
  vec3 color = mix(ink, vec3(grey), faded * .8) * (1. - faded * .05) * (1. - .34 * angle / 1.5708);
  if (at > 0.) {
    // The shade under the loose part: where on the sheet the paper above came from.
    // It carries on up the start of the curl, so there is no seam where that begins.
    float along = dot(sheet - corner(), dir), across = dot(sheet - corner(), side());
    float loose = (along - at + roll * SIN) / COS + WRAP * roll;
    vec2 over = corner() + dir * (at - loose) + side() * across, out_ = max(-over, over - size);
    color *= 1. - .36 * smoothstep(0., roll, at) * exp(-max(max(out_.x, out_.y), 0.) / 30.) * (1. - smoothstep(0., roll * 1.3, past));
  }
  gl_FragColor = vec4(color, 1.);
}`;
const SHADE_VERTEX = `attribute vec2 cell; varying vec2 cell_; void main() { cell_ = cell; gl_Position = vec4(cell.x * 2. - 1., 1. - cell.y * 2., 0., 1.); }`;
const SHADE_FRAGMENT = `${SHARED}
varying vec2 cell_;
void main() {
  float gap = at - roll - dot(cell_ * size - corner(), dir);
  gl_FragColor = vec4(.03, .04, .13, 1.) * (gap < 0. ? 0. : .5 * smoothstep(0., roll * 2., at) * exp(-gap / (roll * .95)));
}`;

export class Poster {
  w = 1; h = 1; at = 0; faded = 0;
  private gl: WebGLRenderingContext | null; private sheet: WebGLProgram | null = null; private shade: WebGLProgram | null = null; private count = 0;

  constructor(private node: HTMLCanvasElement, private art: HTMLImageElement, private dark: boolean) {
    const gl = this.gl = node.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return;
    this.sheet = program(gl, SHEET_VERTEX, SHEET_FRAGMENT); this.shade = program(gl, SHADE_VERTEX, SHADE_FRAGMENT);
    if (!this.sheet || !this.shade) { this.gl = null; return; }
    const cells: number[] = [];
    for (let y = 0; y < CELLS; y += 1) for (let x = 0; x < CELLS; x += 1) { const [a, b, c, d] = [x / CELLS, y / CELLS, (x + 1) / CELLS, (y + 1) / CELLS]; cells.push(a, b, c, b, a, d, a, d, c, b, c, d); }
    this.count = cells.length / 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, ...cells]), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, art);
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value);
  }

  /** From the corner that is pulled to the one across from it. */
  get reach() { return Math.hypot(this.w, this.h); }
  get roll() { return this.reach * 0.05; }
  get direction(): Point { return [-this.w / this.reach, this.h / this.reach]; }
  /** How far along that way a point of the window is. */
  along(x: number, y: number) { const [dx, dy] = this.direction; return (x - this.w) * dx + y * dy; }
  /** Where the loose corner is held once the roller has come this far. */
  corner(at = this.at): Point {
    const { roll } = this, [dx, dy] = this.direction, turn = Math.min(WRAP, at / roll), far = at - roll * Math.sin(turn) + COS * Math.max(0, at - roll * WRAP);
    return [this.w + dx * far, dy * far];
  }
  /** The roller that puts the loose corner under a point. */
  under(x: number, y: number) { const { roll } = this; return Math.max(0, (this.along(x, y) + roll * SIN + COS * roll * WRAP) / (1 + COS)); }

  size(w: number, h: number) {
    this.w = w; this.h = h;
    const dense = Math.min(2, window.devicePixelRatio || 1);
    if (this.gl) { this.node.width = Math.round(w * dense); this.node.height = Math.round(h * dense); }
    this.draw(this.at);
  }
  draw(at: number, faded = this.faded) {
    this.at = at; this.faded = faded;
    const { gl, node } = this;
    node.dataset.drawn = "";
    if (at > 0) node.dataset.moving = "";
    if (!gl) {
      const away = Math.min(1, at / this.reach);
      node.style.background = `url("${this.art.src}") 0 0 / cover`; node.style.transform = `translate(${-away * 40}%, ${away * 125}%) rotate(${away * -22}deg)`;
      return;
    }
    gl.viewport(0, 0, node.width, node.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const use = (made: WebGLProgram) => {
      gl.useProgram(made);
      const cell = gl.getAttribLocation(made, "cell"); gl.enableVertexAttribArray(cell); gl.vertexAttribPointer(cell, 2, gl.FLOAT, false, 0, 0);
      const put = (name: string, ...v: number[]) => { const spot = gl.getUniformLocation(made, name); if (v.length === 1) gl.uniform1f(spot, v[0]!); else if (v.length === 2) gl.uniform2f(spot, v[0]!, v[1]!); else gl.uniform3f(spot, v[0]!, v[1]!, v[2]!); };
      put("size", this.w, this.h); put("dir", ...this.direction); put("at", at); put("roll", this.roll); put("time", performance.now() / 1000 % 1000);
      return put;
    };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    use(this.shade!); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.DEPTH_TEST);
    const put = use(this.sheet!), ratio = this.art.naturalWidth / Number(this.art.dataset.width);
    put("artSize", this.art.naturalWidth / ratio, this.art.naturalHeight / ratio); put("faded", faded);
    if (this.dark) put("back", 0.29, 0.295, 0.28); else put("back", 0.965, 0.945, 0.885);
    gl.drawArrays(gl.TRIANGLES, 6, this.count);
  }
}

function program(gl: WebGLRenderingContext, vertex: string, fragment: string) {
  const made = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (gl.getProgramParameter(made, gl.LINK_STATUS)) return made;
  console.error("The old page can’t be drawn", gl.getProgramInfoLog(made), ...(gl.getAttachedShaders(made) ?? []).map((shader) => gl.getShaderInfoLog(shader)));
  return null;
}

const PICTURES = import.meta.glob<string>("../old/*/*.webp", { eager: true, query: "?url", import: "default" });
export const oldImage = (page: "day-on" | "day-off" | "overview", theme: string, width: number) => PICTURES[page === "overview" ? `../old/overview/${theme}-${width}.webp` : `../old/day/${theme}-${page.slice(4)}-${width}.webp`]!;

/** The pages before the redesign, photographed at four widths. The nearest one is used. */
const WIDTHS = [620, 1000, 1280, 1680];
export function oldPage(width: number, dark: boolean, page: "day-on" | "day-off" | "overview") {
  const near = WIDTHS.reduce((best, each) => (Math.abs(Math.log(each / width)) < Math.abs(Math.log(best / width)) ? each : best)), art = new Image(), theme = dark ? "dark" : "light";
  art.dataset.width = String(near);
  art.src = oldImage(page, theme, near);
  return art;
}
