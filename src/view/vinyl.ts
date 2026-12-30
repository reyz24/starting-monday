// Живой пластик: слой персонажа – сетка со своим шейдером, свет и изгиб поверх плоского рисунка.
import { GlProgram, Matrix, Mesh, MeshGeometry, Shader, UniformGroup, type Texture } from 'pixi.js';
import { isLoaded, onForget, piece, plastic, sheet } from './assets.ts';

export const reliefReady = (atlas: string): boolean => plastic.on && isLoaded(`${atlas}-n`);

const vertex = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uTurn;
uniform vec2 uMove;
uniform vec4 uBody;
out vec2 vUV;
out vec2 vAt;
out float vAngle;
void main() {
  // Сначала движение слоя, потом изгиб всего персонажа, потом место на экране.
  vec2 p = vec2(uTurn.x * aPosition.x + uTurn.z * aPosition.y, uTurn.y * aPosition.x + uTurn.w * aPosition.y) + uMove;
  float up = uBody.x - p.y;
  float angle = atan(uTurn.y, uTurn.x);
  vAt = p;
  if (up > 0.0) {
    float s = up / uBody.y;
    p.x += uBody.w * sin(s * 3.1416) ;
    if (abs(uBody.z) > 0.0001) {
      float k = uBody.z / uBody.y;
      float a = k * up;
      p = vec2((1.0 - cos(a)) / k + p.x * cos(a), uBody.x - sin(a) / k + p.x * sin(a));
      angle += a;
    }
  }
  vAngle = angle;
  vUV = aUV;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p, 1.0)).xy, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 vUV;
in vec2 vAt;
in float vAngle;
uniform sampler2D uMap;
uniform sampler2D uRelief;
uniform vec3 uLight;
uniform float uNight;
uniform float uKind;
uniform float uAlpha;
uniform float uLamp;
out vec4 finalColor;
void main() {
  vec4 t = texture(uMap, vUV);
  if (t.a < 0.004) discard;
  vec3 c = t.rgb / t.a;
  if (uKind > 1.5) { finalColor = t * uAlpha; return; }
  vec2 n = texture(uRelief, vUV).rg * 2.0 - 1.0;
  float ca = cos(vAngle), sa = sin(vAngle);
  n = vec2(ca * n.x - sa * n.y, sa * n.x + ca * n.y);
  vec3 N = vec3(n, sqrt(max(0.02, 1.0 - dot(n, n))));
  vec3 L = normalize(uLight - vec3(vAt, 0.0));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float ink = smoothstep(0.30, 0.52, max(c.r, max(c.g, c.b)));
  float nh = dot(N, H);
  float gloss = 0.72 * smoothstep(0.952, 0.985, nh) + 0.10 * smoothstep(0.80, 0.97, nh);
  float d = dot(N, L);
  // Край с обратной стороны света ловит отсвет дверцы.
  float rim = pow(1.0 - N.z, 1.5) * max(0.0, -dot(N.xy, normalize(L.xy + 0.0001)));
  vec3 lit;
  if (uKind > 0.5) {
    lit = c + vec3(0.55 * smoothstep(0.952, 0.985, nh)) * ink;
  } else {
    vec3 day = c * mix(1.0, mix(0.84, 1.10, smoothstep(0.15, 0.95, d)), ink) + vec3(gloss) * ink * 0.85 + vec3(0.50, 0.85, 0.78) * rim * ink * 0.30;
    vec3 warm = vec3(1.0, 0.80, 0.47);
    float lamp = uLamp * smoothstep(0.05, 0.85, d);
    vec3 dark = c * mix(vec3(0.25, 0.28, 0.62), vec3(0.42, 0.38, 0.62), uLamp) + vec3(0.012, 0.014, 0.05);
    vec3 night = dark + (c * warm * lamp * 1.22 + warm * gloss * uLamp) * ink + vec3(0.20, 0.26, 0.62) * rim * ink * 0.5;
    lit = mix(day, night, uNight);
  }
  finalColor = vec4(min(lit, 1.0) * t.a, t.a) * uAlpha;
}`;

let program: GlProgram | null = null;
const geometries = new Map<string, MeshGeometry>();
onForget.push((theme) => { for (const [id, g] of geometries) if (id.startsWith(`${theme}:`)) { geometries.delete(id); g.destroy(true); } });

function grid(atlas: string, key: string): MeshGeometry {
  const id = `${atlas}:${key}`;
  let g = geometries.get(id);
  if (g) return g;
  const p = piece(atlas, key);
  const f = p.texture.frame, src = p.texture.source;
  const w = f.width / p.scale, h = f.height / p.scale;
  // Мелкой детали хватает редкой сетки: излом заметен только на длинных.
  const nx = Math.max(2, Math.min(plastic.grid, Math.ceil(w / 9))), ny = Math.max(2, Math.min(plastic.grid, Math.ceil(h / 9)));
  const positions = new Float32Array((nx + 1) * (ny + 1) * 2), uvs = new Float32Array(positions.length);
  const indices = new Uint32Array(nx * ny * 6);
  for (let y = 0, i = 0; y <= ny; y++) for (let x = 0; x <= nx; x++, i += 2) {
    positions[i] = p.x + (w * x) / nx; positions[i + 1] = p.y + (h * y) / ny;
    uvs[i] = (f.x + (f.width * x) / nx) / src.width; uvs[i + 1] = (f.y + (f.height * y) / ny) / src.height;
  }
  for (let y = 0, i = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const a = y * (nx + 1) + x, b = a + 1, c = a + nx + 1, d = c + 1;
    indices.set([a, b, c, b, d, c], i); i += 6;
  }
  g = new MeshGeometry({ positions, uvs, indices });
  geometries.set(id, g);
  return g;
}

export type Kind = 0 | 1 | 2;
interface Uniforms { uTurn: Float32Array; uMove: Float32Array; uBody: Float32Array; uLight: Float32Array; uNight: number; uKind: number; uAlpha: number; uLamp: number }

/** Один слой персонажа. Kind: 0 – пластик, 1 – белок глаза, 2 – без света. */
export class VinylLayer extends Mesh<MeshGeometry, Shader> {
  private readonly u: UniformGroup;
  constructor(atlas: string, key: string, kind: Kind) {
    program ??= GlProgram.from({ vertex, fragment, name: 'vinyl' });
    const map: Texture = piece(atlas, key).texture;
    const relief = sheet(`${atlas}-n`);
    const u = new UniformGroup({
      uTurn: { value: new Float32Array([1, 0, 0, 1]), type: 'vec4<f32>' },
      uMove: { value: new Float32Array(2), type: 'vec2<f32>' },
      uBody: { value: new Float32Array([0, 1, 0, 0]), type: 'vec4<f32>' },
      uLight: { value: new Float32Array([0, 0, 100]), type: 'vec3<f32>' },
      uNight: { value: 0, type: 'f32' }, uKind: { value: kind, type: 'f32' },
      uAlpha: { value: 1, type: 'f32' }, uLamp: { value: 1, type: 'f32' },
    });
    super({
      geometry: grid(atlas, key),
      shader: new Shader({ glProgram: program, resources: { uMap: map.source, uRelief: relief.source, vinyl: u } }),
    });
    this.u = u;
  }
  /** m – движение слоя, body – низ, рост, изгиб, волна. */
  pose(m: Matrix, body: readonly [number, number, number, number], light: readonly [number, number, number], night: number, lamp: number, alpha: number): void {
    const v = this.u.uniforms as unknown as Uniforms;
    v.uTurn[0] = m.a; v.uTurn[1] = m.b; v.uTurn[2] = m.c; v.uTurn[3] = m.d;
    v.uMove[0] = m.tx; v.uMove[1] = m.ty;
    v.uBody.set(body);
    v.uLight.set(light);
    v.uNight = night; v.uLamp = lamp; v.uAlpha = alpha;
    this.u.update();
  }
}
