// Атласы и разметка из public/art. Темы марта грузятся сразу, остальное – в фоне.
import { Assets, ColorMatrixFilter, Rectangle, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import { KIND_LIST, THEME_LIST, themesOf } from '../core/content.ts';
import type { State, Theme } from '../core/types.ts';

export type Move = 'body' | 'swing' | 'fx' | 'still' | 'follow';
export interface EyeInfo { x: number; y: number; r: number; reach: number; look: [number, number]; lid: string; line: string }
export interface LayerInfo { id: string; move: Move; pivot?: [number, number]; with?: string; glow?: boolean; eyes?: EyeInfo[] }
export interface CastInfo { box: [number, number, number, number]; layers: LayerInfo[] }

type FrameData = [x: number, y: number, w: number, h: number, atX: number, atY: number, scale: number];
interface Art { cast: Record<string, CastInfo>; atlases: Record<string, { size: [number, number]; frames: Record<string, FrameData> }> }

/** Кусок атласа: текстура и место в единицах рисунка. */
export interface Piece { texture: Texture; x: number; y: number; scale: number; atlas: string }

/** Живой пластик: выключается параметром plastic=0. */
export const plastic = {
  on: new URLSearchParams(location.search).get('plastic') !== '0',
  grid: 34,
};

let art: Art;
const base = `${import.meta.env.BASE_URL}art/`;
const sources = new Map<string, Texture>();
const loading = new Map<string, Promise<void>>();
const pieces = new Map<string, Piece>();
const themeOf = new Map(KIND_LIST.map((k) => [k.code as string, k.theme]));

export const castInfo = (key: string): CastInfo => art.cast[key]!;
export const castKeys = (): string[] => Object.keys(art.cast);
export const atlasFrames = (atlas: string): string[] => Object.keys(art.atlases[atlas]!.frames);
export const atlasOf = (castKey: string): Theme => themeOf.get(castKey.slice(0, castKey.indexOf('-')))!;

export async function loadIndex(): Promise<void> { art = (await (await fetch(`${base}art.json`)).json()) as Art; }

export function loadAtlas(name: string): Promise<void> {
  let job = loading.get(name);
  if (!job) {
    job = Assets.load<Texture>({ src: `${base}${name}.webp`, data: { autoGenerateMipmaps: true, scaleMode: 'linear' } }).then((t) => { sources.set(name, t); });
    job.catch(() => loading.delete(name));
    loading.set(name, job);
  }
  return job;
}
export const isLoaded = (name: string): boolean => sources.has(name);
export const sheet = (name: string): Texture => sources.get(name)!;

export function piece(atlas: string, key: string): Piece {
  const id = `${atlas}:${key}`;
  let p = pieces.get(id);
  if (!p) {
    const f = art.atlases[atlas]!.frames[key];
    const src = sources.get(atlas);
    if (!f || !src) throw new Error(`нет картинки ${id}`);
    p = { texture: new Texture({ source: src.source, frame: new Rectangle(f[0], f[1], f[2], f[3]) }), x: f[4], y: f[5], scale: f[6], atlas };
    pieces.set(id, p);
  }
  return p;
}
export const hasPiece = (atlas: string, key: string): boolean => !!art.atlases[atlas]?.frames[key];

/** Спрайт, у которого ноль координат – ноль исходного рисунка. */
export function put(atlas: string, key: string): Sprite {
  const p = piece(atlas, key);
  const s = new Sprite(p.texture);
  s.anchor.set((-p.x * p.scale) / p.texture.width, (-p.y * p.scale) / p.texture.height);
  s.scale.set(1 / p.scale);
  return s;
}
export const ui = (key: string): Sprite => put('ui', key);

/** Темы, без которых заход не нарисовать: темы месяца и все, что уже на дверце. */
export function atlasesFor(s: State): Theme[] {
  const codes = [...s.cells.flat().flatMap((p) => [p.code, ...p.parts]), ...(s.boss?.from ?? []).flatMap((p) => [p.code, ...p.parts])];
  return [...new Set([...themesOf(s.themes, s.week), ...codes.map((c) => themeOf.get(c)!)])];
}
/** Остальное догружаем в фоне, по одному, чтобы не мешать игре. */
export async function loadRest(first: readonly string[] = []): Promise<void> {
  const relief = plastic.on ? THEME_LIST.map((t) => `${t}-n`) : [];
  for (const name of [...first.filter((n) => plastic.on || !n.endsWith('-n')), 'bg-shop', ...THEME_LIST, ...relief]) { try { await loadAtlas(name); } catch { /* попробуем, когда понадобится */ } }
}

// ---------- ночь ----------

const nightSheets = new Map<string, Texture>();
const nightPieces = new Map<string, Texture>();
let renderer: Renderer;
export const useRenderer = (r: Renderer): void => { renderer = r; };

/** Матрица ночи из style/night: почти без цвета, темно-синее. */
export function nightFilter(): ColorMatrixFilter {
  const f = new ColorMatrixFilter();
  f.matrix = [0.17, 0.11, 0.08, 0, 0.05, 0.13, 0.17, 0.11, 0, 0.065, 0.17, 0.21, 0.32, 0, 0.18, 0, 0, 0, 1, 0];
  return f;
}

/** Ночная копия атласа: печем один раз, дальше персонажи рисуются обычными спрайтами. */
export function nightTexture(atlas: string, key: string): Texture {
  const id = `${atlas}:${key}`;
  let t = nightPieces.get(id);
  if (!t) {
    let sheet = nightSheets.get(atlas);
    if (!sheet) {
      const day = sources.get(atlas)!;
      const s = new Sprite(day);
      s.filters = [nightFilter()];
      sheet = RenderTexture.create({ width: day.width, height: day.height, autoGenerateMipmaps: true, scaleMode: 'linear' });
      renderer.render({ container: s, target: sheet, clear: true });
      sheet.source.updateMipmaps();
      s.destroy();
      nightSheets.set(atlas, sheet);
    }
    const f = art.atlases[atlas]!.frames[key]!;
    t = new Texture({ source: sheet.source, frame: new Rectangle(f[0], f[1], f[2], f[3]) });
    nightPieces.set(id, t);
  }
  return t;
}
/** Освобождает ночные копии: они весят в видеопамяти столько же, сколько атласы. */
export function forgetNight(keep: readonly string[]): void {
  for (const [name, sheet] of nightSheets) {
    if (keep.includes(name)) continue;
    nightSheets.delete(name);
    for (const id of nightPieces.keys()) if (id.startsWith(`${name}:`)) nightPieces.delete(id);
    sheet.destroy(true);
  }
}
