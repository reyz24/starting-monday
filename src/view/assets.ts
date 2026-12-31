// Атласы и разметка из public/art. Темы марта грузятся сразу, остальное – в фоне.
import { Assets, ColorMatrixFilter, Rectangle, RendererType, RenderTexture, Sprite, Texture, type Renderer, type WebGLRenderer } from 'pixi.js';
import { KIND_LIST, THEME_LIST, themesOf } from '../core/content.ts';
import type { KindCode, State, Theme } from '../core/types.ts';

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

export async function loadIndex(): Promise<void> {
  // Без отдельного потока: распаковка и так не занимает главный, а загрузку видно браузеру и замерам.
  Assets.setPreferences({ preferWorkers: false });
  art = (await (await fetch(`${base}art.json`)).json()) as Art; }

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
/** Темы этих дел без повторов. */
export const themesFor = (codes: readonly KindCode[]): Theme[] => [...new Set(codes.map((c) => themeOf.get(c)!))];
/** Рельеф тем, которые сейчас на дверце: с ним дела становятся пластиковыми. */
export async function loadRelief(themes: readonly string[]): Promise<void> {
  if (!plastic.on) return;
  for (const t of themes) { try { await loadAtlas(`${t}-n`); } catch { /* останутся спрайты */ } }
}
/** Остальное только скачиваем: распакованные картинки занимают десятки мегабайт, их держим для текущего месяца. */
const warmed = new Set<string>();
export async function warm(names: readonly string[]): Promise<void> {
  for (const n of names) {
    if (warmed.has(n) || loading.has(n)) continue;
    warmed.add(n);
    try { await (await fetch(`${base}${n}.webp`, { priority: 'low' } as RequestInit)).arrayBuffer(); } catch { warmed.delete(n); }
  }
}
export const warmAll = (): Promise<void> => warm(['goods', 'bg-shop', ...THEME_LIST, ...(plastic.on ? THEME_LIST.map((t) => `${t}-n`) : [])]);

/** Новый месяц: темы, которых больше нет на дверце, освобождают память. */
export function keepOnly(themes: readonly string[]): void {
  for (const name of THEME_LIST) {
    if (themes.includes(name)) continue;
    for (const n of [name, `${name}-n`]) {
      if (!sources.has(n)) continue;
      // Распакованная картинка ждала бы сборщика мусора: закрываем сразу, как только тема выгружена.
      const pic: unknown = sources.get(n)!.source.resource;
      sources.delete(n);
      loading.delete(n);
      for (const id of [...pieces.keys()]) if (id.startsWith(`${n}:`)) pieces.delete(id);
      void Assets.unload(`${base}${n}.webp`).then(() => { if (typeof ImageBitmap !== 'undefined' && pic instanceof ImageBitmap) pic.close(); });
    }
    for (const f of onForget) f(name);
  }
  forgetNight(themes);
}
export const onForget: ((theme: string) => void)[] = [];

// ---------- ночь ----------

const nightSheets = new Map<string, Texture>();
const nightPieces = new Map<string, Texture>();
let renderer: Renderer;
export function useRenderer(r: Renderer): void {
  renderer = r;
  // Шейдер пластика написан для WebGL 2. Без него PixiJS рисует через WebGPU или обычным холстом: там остаются спрайты, а не остановка на первом же пластиковом деле.
  if (r.type !== RendererType.WEBGL || (r as WebGLRenderer).context.webGLVersion !== 2) plastic.on = false;
}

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
/** Печет ночные копии заранее, по одной, чтобы первая ночь не запнулась. */
export async function bakeNight(themes: readonly string[]): Promise<void> {
  for (const t of themes) {
    await new Promise((r) => { setTimeout(r, 400); });
    if (!sources.has(t) || nightSheets.has(t)) continue;
    const first = Object.keys(art.atlases[t]!.frames)[0]!;
    nightTexture(t, first);
  }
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
