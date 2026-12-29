// npm run art: слои персонажей, вещи и предметы экрана → атласы WebP, рельеф и разметка в public/art.
import './browsers.mjs';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { BACKS, DEFS, UI } from './ui.mjs';
const { chromium } = await import('@playwright/test');

const SCALE = 1.6;
const GOODS_SCALE = 2.2;
const out = 'public/art/';
const cast = JSON.parse(readFileSync('style/cast/cast.json', 'utf8'));
const themeOf = Object.fromEntries([...readFileSync('src/core/content.ts', 'utf8').matchAll(/k\('(\w+)', '(\w+)'/g)].map((m) => [m[1], m[2]]));

/** Работает в странице: рисует, обрезает, пакует, считает рельеф. */
async function build({ jobs, relief, quality, reliefQuality }) {
  const draw = async (svg, box, scale) => {
    const [x, y, w, h] = box;
    const W = Math.ceil(w * scale), H = Math.ceil(h * scale);
    const text = svg.replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${W / scale} ${H / scale}" width="${W}" height="${H}">`);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    await img.decode();
    const c = new OffscreenCanvas(W, H);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    return { c, g, W, H };
  };
  const trim = ({ g, W, H }) => {
    const d = g.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 3) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  };
  const parser = new DOMParser();
  const ser = new XMLSerializer();
  const frames = [];
  const push = (key, r, box, scale, keep) => {
    const t = keep ? [0, 0, r.W, r.H] : trim(r);
    if (!t) return;
    // Смещение кадра в единицах SVG, чтобы собрать слой на место.
    frames.push({ key, src: r.c, t, scale, at: [box[0] + t[0] / scale, box[1] + t[1] / scale] });
  };
  for (const j of jobs) {
    const box = j.box ? [j.box[0] - 6, j.box[1] - 6, j.box[2] + 12, j.box[3] + 12] : null;
    if (!j.layers) { push(j.key, await draw(j.svg, j.box, j.scale), j.box, j.scale, true); continue; }
    const make = async (key, edit) => {
      const doc = parser.parseFromString(j.svg, 'image/svg+xml');
      edit(doc.documentElement);
      push(key, await draw(ser.serializeToString(doc.documentElement), box, j.scale), box, j.scale);
    };
    const hide = (list) => { for (const el of list) el.setAttribute('display', 'none'); };
    const tops = (root) => [...root.children].filter((el) => el.tagName === 'g' && el.id);
    const only = (root, id) => hide([...root.children].filter((el) => el.tagName !== 'defs' && el.id !== id));
    for (const l of j.layers) {
      const key = `${j.key}/${l.id}`;
      if (!l.eyes) { await make(key, (r) => only(r, l.id)); continue; }
      /** Соседи глаз, нарисованные после первого глаза, лежат поверх: их кладем к векам. */
      const extras = (root) => {
        const layer = tops(root).find((el) => el.id === l.id);
        const first = layer.querySelector('.eye');
        const all = [...first.parentElement.children].filter((el) => !el.classList.contains('eye'));
        const over = all.filter((el) => first.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
        return { layer, over, under: all.filter((el) => !over.includes(el)) };
      };
      const lonely = (x) => (x.over.length === l.eyes.length && ![...x.layer.querySelectorAll('.p')].some((p) => p.children.length) ? x.over : []);
      await make(`${key}/w`, (r) => { only(r, l.id); hide(r.querySelectorAll('.p,.t')); hide(extras(r).over); });
      for (let i = 0; i < l.eyes.length; i++) await make(`${key}/p${i}`, (r) => {
        only(r, l.id);
        const x = extras(r);
        // У «Пароля» зрачки – замочные скважины, нарисованные рядом с глазами: они и смотрят.
        const holes = lonely(x);
        hide([...x.over.filter((el) => el !== holes[i]), ...x.under]);
        hide(x.layer.querySelectorAll('.w,.t'));
        hide([...x.layer.querySelectorAll('.p')].filter((_, k) => k !== i));
      });
      await make(`${key}/t`, (r) => { only(r, l.id); hide(r.querySelectorAll('.w,.p')); const x = extras(r); hide([...x.under, ...lonely(x)]); });
    }
    // Тень – размытый силуэт всего персонажа, мелкий.
    const S = 0.4, pad = 26, sb = [box[0] - pad, box[1] - pad, box[2] + pad * 2, box[3] + pad * 2];
    const flat = await draw(j.svg, sb, S);
    const c = new OffscreenCanvas(flat.W, flat.H);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.filter = `blur(${7 * S}px)`;
    g.drawImage(flat.c, 0, 0);
    g.filter = 'none';
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, flat.W, flat.H);
    push(`${j.key}/shadow`, { c, g, W: flat.W, H: flat.H }, sb, S);
  }

  // Упаковка: линия горизонта, самые высокие первыми. Отступ и четные координаты нужны рельефу в половину размера.
  const PAD = 4;
  const area = frames.reduce((s, f) => s + (f.t[2] + PAD) * (f.t[3] + PAD), 0);
  const widest = Math.max(...frames.map((f) => (f.t[2] + PAD + 1) & ~1));
  const width = Math.max(widest, frames.length === 1 ? 0 : area > 3.2e6 ? 2048 : area > 8e5 ? 1536 : 1024);
  const sky = [{ x: 0, y: 0, w: width }];
  let height = 0;
  for (const f of frames.slice().sort((a, b) => b.t[3] - a.t[3])) {
    const w = (f.t[2] + PAD + 1) & ~1, h = (f.t[3] + PAD + 1) & ~1;
    let best = null;
    for (let i = 0; i < sky.length; i++) {
      if (sky[i].x + w > width) break;
      let y = 0, left = w;
      for (let k = i; left > 0; k++) { y = Math.max(y, sky[k].y); left -= sky[k].w; }
      if (!best || y < best.y) best = { i, x: sky[i].x, y };
    }
    f.x = best.x; f.y = best.y;
    height = Math.max(height, best.y + h);
    const seg = { x: best.x, y: best.y + h, w };
    let end = best.x + w;
    const rest = sky.slice(best.i).flatMap((s) => (s.x + s.w <= end ? [] : [{ x: Math.max(s.x, end), y: s.y, w: s.x + s.w - Math.max(s.x, end) }]));
    sky.splice(best.i, sky.length, seg, ...rest);
  }
  height = (height + 3) & ~3;
  const atlas = new OffscreenCanvas(width, height);
  const ag = atlas.getContext('2d');
  const map = {};
  for (const f of frames) {
    ag.drawImage(f.src, ...f.t, f.x, f.y, f.t[2], f.t[3]);
    map[f.key] = [f.x, f.y, f.t[2], f.t[3], +f.at[0].toFixed(2), +f.at[1].toFixed(2), f.scale];
  }
  const b64 = async (canvas, q) => {
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  };

  let bump = null;
  if (relief) {
    // Рельеф: светлые места слоя вздуваются, темный контур нет. Считаем во float.
    const N = 0.5, unit = SCALE_PER * N;
    const nw = width * N, nh = height * N;
    const img = new ImageData(nw, nh);
    for (let i = 0; i < nw * nh; i++) img.data.set([128, 128, 255, 255], i * 4);
    const box3 = (a, w, h, r) => {
      const pass = (src, n, m, step, jump) => {
        const dst = new Float32Array(src.length), k = 1 / (2 * r + 1);
        for (let j = 0; j < m; j++) {
          const o = j * jump;
          let sum = 0;
          for (let i = 0; i <= Math.min(r, n - 1); i++) sum += src[o + i * step];
          for (let i = 0; i < n; i++) {
            dst[o + i * step] = sum * k;
            if (i + r + 1 < n) sum += src[o + (i + r + 1) * step];
            if (i - r >= 0) sum -= src[o + (i - r) * step];
          }
        }
        return dst;
      };
      for (let t = 0; t < 3; t++) a = pass(pass(a, w, h, 1, w), h, w, w, 1);
      return a;
    };
    for (const f of frames) {
      if (/\/(p\d|t|shadow)$/.test(f.key)) continue;
      const w = Math.ceil(f.t[2] * N), h = Math.ceil(f.t[3] * N);
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.drawImage(f.src, ...f.t, 0, 0, f.t[2] * N, f.t[3] * N);
      const d = g.getImageData(0, 0, w, h).data;
      const m = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const v = Math.min(1, Math.max(0, (Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) / 255 - 0.36) / 0.18));
        m[i] = (d[i * 4 + 3] / 255) * v * v * (3 - 2 * v);
      }
      const H = new Float32Array(w * h);
      for (const [r, k] of [[1.5, 1.5], [4, 4.5], [10, 13], [23, 31]]) {
        const b = box3(m, w, h, Math.max(1, Math.round(r * unit)));
        for (let i = 0; i < H.length; i++) H[i] += b[i] * k;
      }
      const at = (x, y) => H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const nx = -1.8 * (at(x + 1, y) - at(x - 1, y)) * 0.5 * unit, ny = -1.8 * (at(x, y + 1) - at(x, y - 1)) * 0.5 * unit;
        const l = Math.hypot(nx, ny, 1);
        const o = ((f.y * N + y) * nw + f.x * N + x) * 4;
        img.data[o] = 127.5 + (127.5 * nx) / l; img.data[o + 1] = 127.5 + (127.5 * ny) / l; img.data[o + 2] = 127.5 + 127.5 / l;
      }
    }
    const c = new OffscreenCanvas(nw, nh);
    c.getContext('2d').putImageData(img, 0, 0);
    bump = await b64(c, reliefQuality);
  }
  return { webp: await b64(atlas, quality), bump, map, size: [width, height] };
}

const wrap = (svg) => `<svg xmlns="http://www.w3.org/2000/svg"><defs>${DEFS}</defs>${svg}</svg>`;
const sets = {};
for (const [key, info] of Object.entries(cast)) {
  const theme = themeOf[key.split('-')[0]];
  (sets[theme] ??= { relief: true, quality: 0.76, reliefQuality: 0.88, jobs: [] }).jobs.push({ key, box: info.box, layers: info.layers, scale: SCALE, svg: readFileSync(`style/cast/${key}.svg`, 'utf8') });
}
sets.goods = { quality: 0.9, jobs: readdirSync('style/goods').map((f) => {
  const svg = readFileSync(`style/goods/${f}`, 'utf8');
  return { key: f.replace('.svg', ''), box: svg.match(/viewBox="([^"]*)"/)[1].split(' ').map(Number), scale: GOODS_SCALE, svg };
}) };
sets.ui = { quality: 0.92, jobs: Object.entries(UI).map(([key, p]) => ({ key, box: p.box, scale: p.scale, svg: wrap(p.svg) })) };
for (const [k, p] of Object.entries(BACKS)) sets[`bg-${k}`] = { quality: 0.9, jobs: [{ key: k, box: p.box, scale: p.scale, svg: wrap(p.svg) }] };

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const atlases = {};
let total = 0;
await Promise.all(Object.entries(sets).map(async ([name, set]) => {
  const page = await browser.newPage();
  await page.goto('about:blank');
  const r = await page.evaluate(`(${build.toString().replace('SCALE_PER', String(SCALE))})(${JSON.stringify(set)})`);
  const webp = Buffer.from(r.webp, 'base64');
  writeFileSync(`${out}${name}.webp`, webp);
  let bump = 0;
  if (r.bump) { const b = Buffer.from(r.bump, 'base64'); writeFileSync(`${out}${name}-n.webp`, b); bump = b.length; }
  atlases[name] = { size: r.size, frames: r.map };
  total += webp.length + bump;
  console.log(`${name.padEnd(9)} ${r.size.join('×').padEnd(10)} ${(webp.length / 1024).toFixed(0)} КБ${bump ? `, рельеф ${(bump / 1024).toFixed(0)} КБ` : ''}`);
}));
await browser.close();
// Разметка: порядок ключей не зависит от того, какая страница закончила первой.
const sorted = Object.fromEntries(Object.keys(sets).map((k) => [k, atlases[k]]));
writeFileSync(`${out}art.json`, JSON.stringify({ cast, atlases: sorted }));
console.log(`всего ${(total / 1024 / 1024).toFixed(2)} МБ`);
