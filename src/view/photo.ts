// Фото побежденного босса: выезжает снимок, его можно сохранить картинкой 1080×1080.
import { Container, Graphics, RenderTexture } from 'pixi.js';
import { bossName } from '../core/names.ts';
import type { Photo } from '../core/save.ts';
import { T, lang } from '../i18n/index.ts';
import { atlasOf, loadAtlas } from './assets.ts';
import { sfx } from './audio.ts';
import { BossBody } from './boss.ts';
import type { Stage } from './app.ts';
import type { Door } from './door.ts';
import { ease, tween } from './juice.ts';
import { BLUE, RED, type Scene } from './scene.ts';
import { label, magnetText, plate, sprite, textTexture } from './text.ts';

/** Снимок w×w: босс на огненном фоне, имя, сила, неделя. */
export function photoCard(p: Photo, w = 420): Container {
  const c = new Container();
  const inner = w - 40, pic = inner * 0.78;
  c.addChild(sprite(plate(w, Math.round(w * 1.06), 10, '#FFFDF6', { shadow: 3 })));
  const frame = new Container();
  frame.position.set(0, -w * 0.53 + 20 + pic / 2);
  const mask = new Graphics().rect(-inner / 2, -pic / 2, inner, pic).fill(0xffffff);
  const bg = new Graphics().rect(-inner / 2, -pic / 2, inner, pic).fill(0xff5a3c);
  const rays = new Graphics();
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283, b = a + 0.17; rays.moveTo(0, 0).lineTo(Math.cos(a) * w, Math.sin(a) * w).lineTo(Math.cos(b) * w, Math.sin(b) * w).closePath().fill(0xffb02e); }
  const body = new BossBody(p.from, p.power, false);
  // Босс нарисован от пола 716 вверх примерно на 480 единиц.
  const k = pic / 500;
  body.scale.set(k); body.position.set(26 * k, pic / 2 - 716 * k);
  body.update(0, null);
  const n = sprite(magnetText(String(p.power), 60, '#FF4B3E'));
  n.scale.set(Math.min(1, 150 / n.texture.width) * (w / 420)); n.position.set(inner / 2 - 52 * (w / 420), pic / 2 - 26 * (w / 420));
  frame.addChild(mask, bg, rays, body, n);
  frame.mask = mask;
  const name = sprite(textTexture(bossName(p.from, lang), { size: Math.round(w * 0.088), color: '#1E1B2E', wrap: inner, fit: w * 0.1 }));
  name.position.set(0, w * 0.53 - w * 0.135);
  const week = label(T.gallery.week(p.week), { size: Math.round(w * 0.055), color: '#5b4a86', font: 'Caveat' });
  week.position.set(0, w * 0.53 - w * 0.055);
  c.addChild(frame, name, week);
  return c;
}

/** PNG 1080×1080 с названием и адресом игры. */
export async function savePhoto(stage: Stage, p: Photo): Promise<void> {
  await Promise.all(p.from.map((x) => loadAtlas(atlasOf(`${x.code}-1`))));
  const { renderer } = stage.app;
  const root = new Container();
  root.addChild(new Graphics().rect(0, 0, 1080, 1080).fill(0x7fd9c8));
  const card = photoCard(p, 820);
  card.position.set(540, 480); card.rotation = -0.03;
  const title = label(T.title, { size: 58, color: '#ffffff', font: 'Pacifico', outline: '#2f8377' });
  title.position.set(540, 968);
  const url = label(location.host.includes('localhost') ? T.photo.caption : `${location.host}${location.pathname}`.replace(/\/$/, ''), { size: 26, color: '#0d4a43', weight: 800 });
  url.position.set(540, 1034);
  root.addChild(card, title, url);
  const target = RenderTexture.create({ width: 1080, height: 1080 });
  renderer.render({ container: root, target });
  const canvas = renderer.extract.canvas(target) as HTMLCanvasElement;
  const blob = await new Promise<Blob | null>((r) => { canvas.toBlob(r, 'image/png'); });
  root.destroy({ children: true });
  target.destroy(true);
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${bossName(p.from, lang)}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Выезжает снимок с кнопками «Сохранить» и «Дальше». */
export async function takePhoto(door: Door, scene: Scene, p: Photo): Promise<void> {
  const flash = new Graphics().rect(-400, -200, 2400, 1300).fill(0xffffff);
  door.over.addChild(flash);
  sfx.play('tick');
  void tween(260, (k) => { flash.alpha = 0.85 * (1 - k); }).then(() => flash.destroy());
  const card = photoCard(p);
  scene.root.addChild(card);
  await tween(420, (k) => { card.position.set(800, 1120 - 662 * k); card.rotation = 0.3 - 0.34 * k; }, ease.back);
  door.playing = false;
  door.mark = 'photo';
  await new Promise<void>((resolve) => {
    scene.button(T.photo.save, 1290, 420, 250, 60, BLUE, 40, () => { void savePhoto(door.stage, p); });
    scene.button(T.photo.next, 1290, 510, 250, 60, RED, 40, resolve);
  });
  door.playing = true;
  await tween(240, (k) => { card.y = 458 - 700 * k; }, ease.in);
}
