// Надписи рисуются на Canvas и живут текстурами: магнитные цифры, хром, бумага, записки.
import { CanvasSource, Sprite, Texture } from 'pixi.js';

const RES = 2;
export type Ctx = CanvasRenderingContext2D;

export function mix(a: string, b: string, k: number): string {
  const p = (s: string): number[] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** Рисует текстуру w×h единиц поля; ноль – в точке (ox, oy). */
export function paint(w: number, h: number, ox: number, oy: number, draw: (g: Ctx) => void, res = RES): Texture {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * res);
  c.height = Math.ceil(h * res);
  const g = c.getContext('2d')!;
  g.scale(res, res);
  g.translate(ox, oy);
  g.lineJoin = 'round';
  draw(g);
  const source = new CanvasSource({ resource: c, resolution: res, autoGenerateMipmaps: true, scaleMode: 'linear' });
  return new Texture({ source, defaultAnchor: { x: (ox * res) / c.width, y: (oy * res) / c.height } });
}
const cache = new Map<string, Texture>();
/** Все надписи, которые рисовались: тест ищет в них чужой язык. */
export const drawnTexts = (): string[] => [...cache.keys(), ...drawn];
const drawn = new Set<string>();
/** Большая картинка на один показ: в кэш не попадает, хозяин освобождает ее сам. */
export function once(key: string, make: () => Texture): Texture { drawn.add(key); return make(); }
export function cached(key: string, make: () => Texture): Texture {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}
export function sprite(t: Texture): Sprite {
  const s = new Sprite(t);
  if (t.defaultAnchor) s.anchor.copyFrom(t.defaultAnchor);
  return s;
}

const ruler = document.createElement('canvas').getContext('2d')!;
export function widthOf(text: string, font: string): number { ruler.font = font; return ruler.measureText(text).width; }
export const shadow = (g: Ctx, dx: number, dy: number, blur: number, color: string): void => {
  // Тень холста не слушается масштаба, поэтому множим сами.
  g.shadowOffsetX = dx * RES; g.shadowOffsetY = dy * RES; g.shadowBlur = blur * RES * 2; g.shadowColor = color;
};
export const noShadow = (g: Ctx): void => { g.shadowColor = 'transparent'; };

/** Магнитные буквы и цифры: толщина, тело, светлая середина, блик, по желанию белая кайма. */
export function magnetText(text: string, size: number, color: string, rim = true): Texture {
  return cached(`m|${text}|${size}|${color}|${rim}`, () => {
    const font = `900 ${size}px Rubik`;
    const w = widthOf(text, font) + size * 0.7;
    const h = size * 1.55;
    return paint(w, h, w / 2, size * 1.05, (g) => {
      g.font = font;
      g.textAlign = 'center';
      const dark = mix(color, '#0f084a', 0.4);
      if (rim) {
        shadow(g, 2, 4, 3, 'rgba(18,35,63,.35)');
        g.strokeStyle = '#fff'; g.lineWidth = size * 0.27; g.strokeText(text, 0, size * 0.0675);
        noShadow(g);
      } else shadow(g, 2, 4, 3, 'rgba(18,35,63,.35)');
      g.lineWidth = size * 0.13;
      g.strokeStyle = g.fillStyle = dark; g.strokeText(text, 0, size * 0.1125); noShadow(g); g.fillText(text, 0, size * 0.1125);
      g.strokeStyle = g.fillStyle = color; g.strokeText(text, 0, 0); g.fillText(text, 0, 0);
      g.fillStyle = mix(color, '#ffffff', 0.28); g.fillText(text, 0, 0);
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = size * 0.03; g.setLineDash([size * 0.5, size * 2]);
      g.strokeText(text, -size * 0.02, -size * 0.03);
    });
  });
}

/** Светящиеся ночью цифры. */
export function glowText(text: string, size: number, color = '#C8FF6B'): Texture {
  return cached(`g|${text}|${size}|${color}`, () => {
    const font = `900 ${size}px Rubik`;
    const w = widthOf(text, font) + size * 1.2;
    return paint(w, size * 2, w / 2, size * 1.35, (g) => {
      g.font = font; g.textAlign = 'center'; g.fillStyle = color;
      shadow(g, 0, 0, 9, color); g.fillText(text, 0, 0); g.fillText(text, 0, 0); noShadow(g); g.fillText(text, 0, 0);
    });
  });
}

/** Хромированная надпись Pacifico. */
export function chromeText(text: string, size: number, night = false, line = true): Texture {
  return cached(`c|${text}|${size}|${night}|${line}`, () => {
    const font = `${size}px Pacifico`;
    const tw = widthOf(text, font);
    const w = tw + size * 0.8, h = size * 2.3;
    const k = size / 62;
    return paint(w, h, size * 0.3, size * 1.45, (g) => {
      g.font = font;
      g.globalAlpha = 0.38; g.filter = `blur(${2 * RES}px)`; g.fillStyle = '#0b3b36'; g.fillText(text, 3 * k, 6 * k); g.filter = 'none'; g.globalAlpha = 1;
      g.fillStyle = night ? '#3e4d7a' : '#5d7384'; g.fillText(text, 0, 3 * k);
      const f = g.createLinearGradient(0, -size * 1.05, 0, size * 0.45);
      const stops = night ? ['#8f9be0', '#5d69b4', '#38428a', '#7a86d0', '#4b58a0'] : ['#ffffff', '#c5d3de', '#7e93a5', '#e8f1f7', '#9db0be'];
      [0, 0.3, 0.5, 0.62, 1].forEach((p, i) => f.addColorStop(p, stops[i]!));
      g.fillStyle = f; g.fillText(text, 0, 0);
      g.strokeStyle = night ? '#4b58a0' : '#f4fbff'; g.lineWidth = 1.1 * k; g.strokeText(text, 0, 0);
      if (line) {
        g.beginPath(); g.moveTo(6 * k, 24 * k); g.quadraticCurveTo(tw * 0.45, 12 * k, tw * 0.9, 22 * k);
        g.strokeStyle = night ? '#4b58a0' : '#eaf4fa'; g.lineWidth = 5 * k; g.lineCap = 'round'; g.stroke();
      }
    });
  });
}

export interface LabelStyle {
  font?: 'Nunito' | 'Caveat' | 'Rubik' | 'Dela Gothic One' | 'Pacifico';
  weight?: number;
  size: number;
  color: string;
  /** Предел ширины: строки переносятся. */
  wrap?: number;
  /** Предел высоты: шрифт уменьшается, пока текст не влезет в wrap×fit. */
  fit?: number;
  line?: number;
  align?: 'center' | 'left' | 'right';
  outline?: string;
}

function breakLines(text: string, font: string, wrap: number): string[] {
  const out: string[] = [];
  let cur = '';
  if (text.includes('\n')) return text.split('\n').flatMap((l) => breakLines(l, font, wrap));
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && widthOf(next, font) > wrap) { out.push(cur); cur = word; } else cur = next;
  }
  out.push(cur);
  return out;
}

export function textTexture(text: string, s: LabelStyle): Texture {
  return cached(`t|${text}|${JSON.stringify(s)}`, () => {
    const family = s.font ?? 'Nunito';
    const weight = s.weight ?? (family === 'Nunito' ? 900 : family === 'Rubik' ? 900 : family === 'Caveat' ? 700 : 400);
    let size = s.size;
    let font = '', lines: string[] = [], lh = 0, tw = 0;
    for (; ; size -= 1) {
      font = `${weight} ${size}px "${family}"`;
      lines = s.wrap ? breakLines(text, font, s.wrap) : [text];
      lh = size * (s.line ?? 1.12);
      tw = Math.max(...lines.map((l) => widthOf(l, font)));
      if (size <= 9 || ((!s.wrap || tw <= s.wrap) && (!s.fit || lines.length * lh <= s.fit))) break;
    }
    const pad = size * 0.35;
    const w = tw + pad * 2, h = lines.length * lh + pad * 2;
    const align = s.align ?? 'center';
    const ox = align === 'left' ? pad : align === 'right' ? w - pad : w / 2;
    return paint(w, h, ox, h / 2, (g) => {
      g.font = font; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = s.color;
      lines.forEach((l, i) => {
        const y = (i - (lines.length - 1) / 2) * lh + size * 0.34;
        if (s.outline) { g.strokeStyle = s.outline; g.lineWidth = size * 0.17; g.strokeText(l, 0, y); }
        g.fillText(l, 0, y);
      });
    });
  });
}
/** Надпись, центр по вертикали – в нуле. */
export const label = (text: string, s: LabelStyle): Sprite => sprite(textTexture(text, s));

export function setLabel(target: Sprite, t: Texture): void {
  if (target.texture === t) return;
  target.texture = t;
  if (t.defaultAnchor) target.anchor.copyFrom(t.defaultAnchor);
}

/** Прямоугольник с мягкой тенью. */
export function plate(w: number, h: number, r: number, color: string, o: { shadow?: number; stroke?: string; line?: number } = {}): Texture {
  return cached(`p|${w}|${h}|${r}|${color}|${JSON.stringify(o)}`, () => {
    const m = 22;
    return paint(w + m * 2, h + m * 2, w / 2 + m, h / 2 + m, (g) => {
      if (o.shadow !== 0) shadow(g, 2, 4, 3 * (o.shadow ?? 1), 'rgba(18,35,63,.35)');
      g.fillStyle = color; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, r); g.fill(); noShadow(g);
      if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.line ?? 3; g.stroke(); }
    });
  });
}

/** Кнопка-магнит с надписью, как в магазине. */
export function button(text: string, w: number, h: number, color: string, size = 24): Texture {
  return cached(`b|${text}|${w}|${h}|${color}|${size}`, () => {
    const m = 26;
    return paint(w + m * 2, h + m * 2 + 8, w / 2 + m, h / 2 + m, (g) => {
      const r = Math.min(18, h / 2);
      shadow(g, 5, 10, 7, 'rgba(18,35,63,.34)');
      g.fillStyle = mix(color, '#0f084a', 0.4); g.beginPath(); g.roundRect(-w / 2, -h / 2 + 7, w, h, r); g.fill(); noShadow(g);
      const f = g.createRadialGradient(-w * 0.14, -h * 0.28, 0, -w * 0.14, -h * 0.28, w * 0.95);
      f.addColorStop(0, mix(color, '#ffffff', 0.42)); f.addColorStop(0.42, color); f.addColorStop(1, mix(color, '#0f084a', 0.2));
      g.fillStyle = f; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, r); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = Math.max(3, h * 0.085); g.lineCap = 'round';
      g.beginPath(); g.moveTo(-w / 2 + 20, -h / 2 + h * 0.19); g.lineTo(-w / 2 + 20 + w * 0.5, -h / 2 + h * 0.19); g.stroke();
      let s = size;
      do { g.font = `900 ${s}px Nunito`; s -= 1; } while (g.measureText(text).width > w - 22 && s > 9);
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, 0, s * 0.42);
    });
  });
}

/** Синяя изолента с рваными краями. */
export function tape(w: number, h: number, text = ''): Texture {
  return cached(`tape|${w}|${h}|${text}`, () => paint(w + 40, h + 30, w / 2 + 20, h / 2 + 12, (g) => {
    const z = h / 6;
    g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2);
    for (let i = 1; i <= 6; i++) g.lineTo(w / 2 + (i % 2 ? 7 : 0), -h / 2 + z * i);
    g.lineTo(-w / 2, h / 2);
    for (let i = 5; i >= 0; i--) g.lineTo(-w / 2 - (i % 2 ? 7 : 0), -h / 2 + z * i);
    g.closePath();
    const f = g.createLinearGradient(0, -h / 2, 0, h / 2);
    f.addColorStop(0, '#6FA8FF'); f.addColorStop(0.35, '#2B6CF6'); f.addColorStop(1, '#174CC4');
    shadow(g, 2, 4, 3, 'rgba(18,35,63,.35)'); g.fillStyle = f; g.fill(); noShadow(g);
    g.strokeStyle = 'rgba(198,220,255,.85)'; g.lineWidth = Math.max(2.5, h * 0.11); g.lineCap = 'round';
    g.beginPath(); g.moveTo(-w / 2 + 9, -h * 0.3); g.lineTo(w / 2 - 9, -h * 0.3); g.stroke();
    g.strokeStyle = 'rgba(18,60,156,.35)'; g.lineWidth = 3;
    for (const [x, d] of [[0.22, 8], [0.61, -7], [0.8, 5]] as const) { if (w < 90) break; g.beginPath(); g.moveTo(-w / 2 + w * x, -h * 0.41); g.lineTo(-w / 2 + w * x + d, h * 0.41); g.stroke(); }
    if (text) {
      let s = h * 0.66;
      do { g.font = `900 ${s}px Nunito`; s -= 1; } while (g.measureText(text).width > w - 20 && s > 9);
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, 0, s * 0.42);
    }
  }));
}

/** Бумажная лента с репликой встречи. */
export function ribbon(text: string, keep = true): Texture {
  return (keep ? cached : once)(`r|${text}`, () => {
    const font = '700 34px Caveat';
    const w = Math.min(1100, Math.max(360, widthOf(text, font) + 70)), h = 74;
    return paint(w + 50, h + 40, w / 2 + 25, h / 2 + 14, (g) => {
      g.beginPath(); g.moveTo(-w / 2, -h / 2);
      g.lineTo(w / 2, -h / 2); g.lineTo(w / 2 - 12, -h / 6); g.lineTo(w / 2, h / 6); g.lineTo(w / 2 - 9, h / 2);
      g.lineTo(-w / 2, h / 2); g.lineTo(-w / 2 + 11, h / 6); g.lineTo(-w / 2, -h / 6); g.closePath();
      shadow(g, 4, 9, 6, 'rgba(5,8,32,.5)'); g.fillStyle = '#FFF8E7'; g.fill(); noShadow(g);
      let s = 36;
      do { g.font = `700 ${s}px Caveat`; s -= 1; } while (g.measureText(text).width > w - 50 && s > 12);
      g.textAlign = 'center'; g.fillStyle = '#3a2b52'; g.fillText(text, 0, s * 0.32);
    });
  });
}
