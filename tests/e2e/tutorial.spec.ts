import { expect, test, type Page } from '@playwright/test';
import type { State } from '../../src/core/types.ts';
import { FIRST_LESSONS } from '../../src/core/firstWeek.ts';
import { LONG, card, clickAt, day, drag, hit, lesson, open, prob, ready, sleep, state, watch, type Box, type Look } from './helpers.ts';
import { follow, nextLesson, where } from './play.ts';

const start = async (page: Page, query = ''): Promise<void> => {
  await page.goto(`/?debug=1${query}`);
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(400);
  await clickAt(page, 800, 520);
  await page.waitForFunction(() => window.__sm.scene === 'lesson');
};
const fast = (page: Page, speed = 3): Promise<void> => page.evaluate((v) => { window.__sm.speed = v; }, speed);
const meet = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
const mid = (r: Box): Box => ({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h });

/** Записка внутри поля; она, рука, стрелка и чужие кольца не закрывают цифру, бирку и имя. */
function checkPlace(l: Look, where_: string): void {
  if (!l.note) return;
  const at = `${where_} ${l.key}`, n = l.note;
  expect(n.x, at).toBeGreaterThanOrEqual(0); expect(n.y, at).toBeGreaterThanOrEqual(0);
  expect(n.x + n.w, at).toBeLessThanOrEqual(1600); expect(n.y + n.h, at).toBeLessThanOrEqual(890);
  if (!l.spots) return;
  for (const [name, s] of Object.entries(l.spots)) {
    expect(meet(mid(n), s), `${at}: записка на «${name}»`).toBe(false);
    if (l.hand) expect(meet(mid(l.hand), { ...s, w: s.w * 0.8, h: s.h * 0.8 }), `${at}: рука на «${name}» ${JSON.stringify([l.hand, s])}`).toBe(false);
    for (const p of l.bow) expect(meet({ ...p, w: 6, h: 6 }, s), `${at}: стрелка на «${name}»`).toBe(false);
    for (const r of l.rings) for (let i = 0; i < 40; i++) {
      const p = { x: r.x + r.rx * Math.cos(i * 0.157), y: r.y + r.ry * Math.sin(i * 0.157), w: 4, h: 4 };
      expect(meet(p, s), `${at}: кольцо на «${name}» ${JSON.stringify([r, s])}`).toBe(false);
    }
  }
}

for (const lang of ['ru', 'en'] as const) {
  test(`новый игрок проходит первую неделю по одним запискам, ${lang}`, async ({ browser }) => {
    test.setTimeout(150_000 * LONG);
    const context = await browser.newContext({ locale: lang === 'ru' ? 'ru-RU' : 'en-US', viewport: { width: 1280, height: 720 } });
    const page = await context.newPage(), errors = watch(page);
    await start(page);
    await fast(page, 2);
    const seen = await follow(page, async (l) => {
      // Руку смотрим по всему ее пути.
      for (let i = 0; i < 6; i++) { const x = await lesson(page); if (x?.key === l.key) checkPlace(x, lang); await page.waitForTimeout(l.note ? 160 : 0); }
      await page.screenshot({ path: `test-shots/lesson-${lang}-${l.key}.png` });
    });
    expect(seen).toEqual([...FIRST_LESSONS, 'card']);
    const s = await state(page);
    expect([s.week, s.spoons, s.nerves, s.coupons]).toEqual([2, 20, 10, 7]);
    if (lang === 'en') expect((await page.evaluate(() => window.__sm.texts())).filter((t) => /[а-яё]/i.test(t))).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('на телефоне уроки закрываются пальцем в любом месте', async ({ browser }) => {
  test.setTimeout(120_000 * LONG);
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ru-RU' });
  const page = await context.newPage(), errors = watch(page);
  const tap = async (x: number, y: number): Promise<void> => { const p = await page.evaluate(([a, b]) => window.__sm.at(a!, b!), [x, y]); await page.touchscreen.tap(p.x, p.y); };
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(500);
  await tap(800, 520);
  for (const [key, x, y] of [['goal', 800, 722], ['spoons', 1200, 300], ['hit', 0, 0], ['why', 1300, 400]] as const) {
    const l = (await nextLesson(page))!;
    expect(l.key).toBe(key);
    checkPlace(l, 'телефон');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-shots/phone-${key}.png` });
    if (key === 'hit') { const c = await card(page, 'dishes'); await page.touchscreen.tap(c.x, c.y); } else await tap(x, y);
    await page.waitForFunction((k) => window.__sm.lesson?.key !== k, key);
  }
  expect((await nextLesson(page))!.key).toBe('tomorrow');
  expect(errors).toEqual([]);
  await context.close();
});

test('перезагрузка на каждом уроке возвращает тот же урок', async ({ page }) => {
  test.setTimeout(200_000 * LONG);
  await start(page);
  await fast(page);
  let checked = 0;
  await follow(page, async (l) => {
    await page.goto('/?debug=1&go=1');
    await page.waitForFunction(() => window.__sm);
    await fast(page);
    await page.waitForFunction((k) => window.__sm.lesson?.key === k && window.__sm.lesson.age > 0.5, l.key, { timeout: 30_000 * LONG });
    checked++;
  });
  expect(checked).toBe(FIRST_LESSONS.length + 1);
});

test('пропуск на первой карточке: неделя обычная, следующий заход без обучения, пройти заново – с первой карточки', async ({ page }) => {
  await start(page);
  // Карточка принимает нажатие через 0,35 игровой секунды, на медленной машине это дольше, чем по часам.
  await page.waitForFunction(() => window.__sm.lesson?.key === 'goal' && window.__sm.lesson.age > 0.5);
  await clickAt(page, 800, 806);
  await page.waitForFunction(() => window.__sm.scene === 'day');
  let s = await state(page);
  expect([s.scripted, s.tutor, s.cells[0]!.map((p) => p.code)]).toEqual([true, 3, ['dishes']]);
  // Стоматолог приходит и к тому, кто пропустил: набор дел первой недели один для всех.
  await hit(page, 'dishes');
  await page.waitForFunction(() => window.__sm.idle && window.__sm.state.cells[0]!.some((p) => p.code === 'dentist'));
  await page.waitForTimeout(700);
  expect(await lesson(page)).toBeNull();
  await drag(page, 'dentist', 4);
  s = await state(page);
  expect(s.cells[4]!.map((p) => p.code)).toEqual(['dentist']);
  // «Как играть» → «Пройти обучение заново» → «Да».
  await ready(page);
  await clickAt(page, 1566, 52);
  await page.waitForTimeout(700);
  await clickAt(page, 800, 826);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-shots/again.png' });
  await clickAt(page, 680, 550);
  await page.waitForFunction(() => window.__sm.lesson?.key === 'goal');
  expect((await page.evaluate(() => window.__sm.meta)).lessons).toEqual([]);
});

test('пропуск в среду, памятка остается, следующий заход обычный', async ({ page }) => {
  test.setTimeout(120_000 * LONG);
  await start(page);
  await fast(page);
  await follow(page, async () => {}, (s, w) => s.day === 2 && w === 'day');
  expect((await nextLesson(page))!.key).toBe('free');
  await clickAt(page, 640, 84);
  await page.waitForTimeout(700);
  expect(await lesson(page)).toBeNull();
  const seen = await follow(page, async () => {}, (s, w) => s.week === 2 && w === 'day');
  expect(seen).toEqual(['card']);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(600);
  await clickAt(page, 800, 610);
  await page.waitForTimeout(500);
  await clickAt(page, 680, 550);
  await page.waitForFunction(() => window.__sm.scene === 'day');
  const s = await state(page);
  expect([s.scripted, s.tutor, s.spoons, s.week]).toEqual([false, 3, 20, 1]);
});

test('нажатие мимо света ничего не меняет', async ({ page }) => {
  await start(page);
  await fast(page);
  const seen: string[] = [];
  await follow(page, async (l) => {
    if (!['hit', 'tomorrow', 'sleep', 'meet', 'watch'].includes(l.key)) return;
    seen.push(l.key);
    const before = await state(page);
    for (const [x, y] of [[1250, 340], [1026, 852], [1206, 84], [1300, 820], [420, 300]] as const) await clickAt(page, x, y);
    expect(await state(page)).toEqual(before);
    expect((await lesson(page))?.key).toBe(l.key);
    expect(await page.evaluate(() => window.__sm.refusal)).toBe('tutor');
  }, (s) => s.day === 2);
  expect(seen).toEqual(['hit', 'tomorrow', 'sleep', 'meet', 'watch']);
});

test('дело вернули с «Гаси свет и смотри»: урок уходит и возвращается, когда день снова пуст', async ({ page }) => {
  await start(page);
  await fast(page);
  await follow(page, async (l) => { if (l.key === 'watch') throw new Error('стоп'); }).catch(() => {});
  await drag(page, 'mom', 1);
  await page.waitForFunction(() => !window.__sm.lesson && window.__sm.idle);
  expect((await state(page)).cells[1]).toHaveLength(1);
  await drag(page, 'mom', 2);
  expect((await nextLesson(page))!.key).toBe('watch');
  await sleep(page);
  await page.waitForFunction(() => window.__sm.meeting === 'mom+dentist', null, { polling: 30 });
});

test('каждый отказ называет причину', async ({ page }) => {
  test.setTimeout(120_000 * LONG);
  await open(page, day(3, {
    3: [prob('mom', 3), prob('rent', 2, { sticker: 'urgent' })], 4: [prob('tax', 4), prob('zucchini', 3), prob('leak', 2)], 6: [prob('gym', 3, { iced: true })],
  }, { spoons: 0, foods: ['tea', 'ice'] }));
  const refused = async (key: string, text: RegExp): Promise<void> => {
    await expect.poll(() => page.evaluate(() => window.__sm.refusal)).toBe(key);
    expect((await page.evaluate(() => window.__sm.texts())).some((t) => t.startsWith('pill|') && text.test(t)), key).toBe(true);
  };
  const before = await state(page);
  await hit(page, 'mom'); await refused('noSpoons', /Ложек нет\. Отложи/);
  await sleep(page); await refused('notEmpty', /Сначала разбери сегодня/);
  await drag(page, 'mom', 4); await refused('full', /Тут уже 3, больше не влезет/);
  await ready(page);
  await drag(page, 'rent', 5); await refused('urgent', /Срочное – только на завтра/);
  await ready(page);
  await drag(page, 'mom', 1); await refused('badDay', /Этот день прошел/);
  await ready(page);
  await hit(page, 'zucchini'); await refused('notToday', /Уже отложено\. Тронешь в свой день/);
  await clickAt(page, 806, 84); await refused('nervesFull', /Нервы и так целы/);
  await drag(page, 'tax', 5); await refused('notToday', /Уже отложено/);
  await ready(page);
  await clickAt(page, 874, 84); await hit(page, 'gym'); await refused('iced', /Уже во льду/);
  expect(await state(page)).toEqual(before);
});

test('прогноз: дело в воскресенье меняет ленту, ярлык и испуганные яйца', async ({ page }) => {
  await open(page, day(4, { 4: [prob('fence', 5), prob('drill', 4), prob('mom', 1)], 6: [prob('gym', 3), prob('router', 3)] }, { spoons: 7 }));
  const outlook = (): Promise<unknown> => page.evaluate(() => window.__sm.outlook);
  // Роутер за две ночи ослабеет до 1.
  expect(await outlook()).toEqual({ tape: 'Босс: 4', verdict: 'ложек хватит', scared: 0 });
  await drag(page, 'fence', 6);
  await ready(page);
  expect(await outlook()).toEqual({ tape: 'Босс: 9', verdict: 'не хватит: 2', scared: 2 });
  await hit(page, 'drill');
  await ready(page);
  expect(await outlook()).toEqual({ tape: 'Босс: 9', verdict: 'не хватит: 3', scared: 3 });
  await drag(page, 'drill', 6);
  await ready(page);
  expect(await outlook()).toEqual({ tape: 'Босс: 12', verdict: 'не хватит: 6', scared: 5 });
  await page.screenshot({ path: 'test-shots/forecast.png' });
});

test('поражение показывает, куда ушли нервы', async ({ page }) => {
  const lost = {
    ...day(6, {}, { week: 5, spoons: 0, nerves: 2 }), phase: 'boss' as const, boss: { power: 28, max: 35, coupons: 7, from: [{ id: 1, code: 'dentist' as const, power: 35, parts: ['dentist' as const] }] },
    stats: { weeks: 4, meetings: 7, postponed: 31, bosses: 2, best: null, bites: [{ week: 3, power: 26, hits: 22, lost: 4, grown: 20 }] },
  };
  const errors = await open(page, lost).catch(() => []);
  await page.waitForFunction(() => window.__sm?.scene === 'end', null, { timeout: 30_000 * LONG });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-shots/lost.png' });
  const texts = (await page.evaluate(() => window.__sm.texts())).join('\n');
  for (const t of ['Куда ушли нервы', 'Неделя 3: босс 26, ложек 22', 'Неделя 5: босс 35, ложек 7', 'Растущие дела бей в первый же день', 'дела те же, ложек на 2 больше', 'новая игра с первой недели']) expect(texts).toContain(t);
  expect((await state(page)).stats.bites).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('подсказки по случаю: одна в день, каждая один раз, не блокируют игру', async ({ page }) => {
  await open(page, day(1, { 1: [prob('deadline', 1), prob('gym', 5)] }, { foods: ['tea'] }), { lessons: ['card'] });
  await page.waitForFunction(() => window.__sm.lesson?.tip);
  expect((await lesson(page))!.key).toBe('boom');
  // Удар проходит сквозь подсказку и закрывает ее.
  await hit(page, 'gym');
  expect((await state(page)).spoons).toBe(19);
  await page.waitForTimeout(1200);
  expect(await lesson(page)).toBeNull();
  expect((await page.evaluate(() => window.__sm.meta)).lessons).toEqual(['card', 'boom']);
});

test('наперекор советам уроки не застревают', async ({ page }) => {
  test.setTimeout(200_000 * LONG);
  const errors = watch(page);
  await start(page);
  await fast(page, 4);
  await follow(page, async () => {}, (s, w) => s.day === 2 && w === 'day');
  // Со среды все по-своему: бьем, что просят отложить, и откладываем, что просят ударить.
  for (let i = 0; i < 160; i++) {
    const w = await where(page), s: State = await state(page);
    if (s.week === 2 && w === 'day') break;
    const l = await lesson(page);
    if (w === 'lesson') { await page.waitForTimeout(500); await clickAt(page, 800, 784); await page.waitForTimeout(300); continue; }
    if (l?.button) { await clickAt(page, 300, 500); await page.waitForTimeout(150); continue; }
    if (w === 'day') {
      await page.waitForFunction(() => window.__sm.idle);
      const p = s.cells[s.day]![0];
      if (!p) await sleep(page);
      else if ((s.day + i) % 2 && s.spoons > 0) await hit(page, p.code);
      else await drag(page, p.code, s.day < 5 ? s.day + 1 : 6);
    } else if (w === 'boss') await clickAt(page, 836, 600);
    else if (w === 'rest') { await ready(page); await clickAt(page, 1400, 650); }
    else if (w === 'photo') { await ready(page); await clickAt(page, 1290, 510); }
    else if (w === 'shop') { await ready(page); await clickAt(page, 1455, 679); }
    await page.waitForTimeout(60);
  }
  expect((await state(page)).week).toBe(2);
  expect(errors).toEqual([]);
});
