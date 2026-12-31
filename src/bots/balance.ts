// npm run balance: сколько заходов доходит до отпуска и до Нового года, по стилям, против целей. С --quick – быстрая проверка.
import { writeFileSync } from 'node:fs';
import { runAll, type Job } from './pool.ts';
import type { Report } from './play.ts';

const quick = process.argv.includes('--quick');
const n = (full: number): number => Math.max(12, Math.round(quick ? full / 8 : full));

type Range = [min: number, max: number];
interface Row { name: string; jobs: Omit<Job, 'seed'>; count: number; pick?: number; /** Допустимо, %: до отпуска и до Нового года. */ half: Range; year: Range }
const learner = { style: 'learner', fridge: 'yours', chain: 6 } as const;
const ROWS: Row[] = [
  { name: 'Все сейчас', jobs: { style: 'now', fridge: 'yours' }, count: n(2000), half: [0, 1], year: [0, 1] },
  { name: 'Все потом', jobs: { style: 'later', fridge: 'yours' }, count: n(2000), half: [0, 3], year: [0, 1] },
  { name: 'Новичок', jobs: { style: 'novice', fridge: 'yours' }, count: n(2000), half: [0, 5], year: [0, 2] },
  { name: 'Видит рост', jobs: { style: 'growth', fridge: 'yours' }, count: n(2000), half: [15, 30], year: [3, 12] },
  { name: 'Расчет', jobs: { style: 'calc', fridge: 'yours' }, count: n(200), half: [82, 96], year: [72, 92] },
  { name: 'Ученик, 1-й заход', jobs: learner, count: n(60), pick: 0, half: [20, 50], year: [12, 40] },
  { name: 'Ученик, 6-й заход', jobs: learner, count: n(60), pick: 5, half: [75, 95], year: [60, 92] },
  { name: 'Расчет, холодильник Студента', jobs: { style: 'calc', fridge: 'student' }, count: n(120), half: [80, 97], year: [62, 90] },
  { name: 'Расчет, Бабушкин холодильник', jobs: { style: 'calc', fridge: 'granny' }, count: n(120), half: [80, 97], year: [62, 90] },
  { name: 'Новичок, спокойный режим', jobs: { style: 'novice', fridge: 'yours', calm: true }, count: n(2000), half: [35, 55], year: [2, 15] },
];

const ru = (x: number): string => x.toFixed(1).replace('.', ',');
const start = Date.now();
const cache = new Map<object, Report[][]>();
const lines: string[] = [];
let misses = 0;
for (const row of ROWS) {
  const runs = cache.get(row.jobs) ?? await runAll(Array.from({ length: row.count }, (_, i) => ({ ...row.jobs, seed: i + 1 })));
  cache.set(row.jobs, runs);
  const list = runs.map((r) => r[row.pick ?? 0]!);
  const share = (f: (r: Report) => boolean): number => (100 * list.filter(f).length) / list.length;
  const half = share((r) => r.half), year = share((r) => r.won);
  const weeks = list.reduce((sum, r) => sum + r.weeks, 0) / list.length;
  const fits = (x: number, [min, max]: Range): boolean => x >= min && x <= max;
  const ok = fits(half, row.half) && fits(year, row.year);
  if (!ok) misses++;
  const range = ([min, max]: Range): string => `${min}–${max} %`;
  lines.push(`| ${row.name} | ${ru(half)} % | ${range(row.half)} | ${ru(year)} % | ${range(row.year)} | ${ru(weeks)} | ${list.length} | ${ok ? 'да' : 'нет'} |`);
  console.log(`${ok ? 'ок ' : 'НЕТ'} ${row.name}: до отпуска ${ru(half)} % (${range(row.half)}), до Нового года ${ru(year)} % (${range(row.year)}), недель ${ru(weeks)}, заходов ${list.length}`);
}
let total = 0;
for (const runs of cache.values()) for (const r of runs) total += r.length;
console.log(`${total} заходов за ${Math.round((Date.now() - start) / 1000)} с`);
if (!quick) {
  writeFileSync('reports/balance.md', `# Баланс

Боты играют тем же ядром, что и игра. Всего заходов: ${total}. Команда: \`npm run balance\`.

| Стиль | До отпуска | Допустимо | До Нового года | Допустимо | Недель прожито | Заходов | В цели |
| --- | --- | --- | --- | --- | --- | --- | --- |
${lines.join('\n')}

До отпуска – 12 недель, до Нового года – все 28. Первая половина с этапа 12 не менялась: у простых стилей доля до отпуска та же, что раньше была долей побед.

Будущих дел боты не знают: «Расчет» доигрывает неделю с чужим зерном. Пометки недели (длинная ночь, простуда, мороз) он видит, как и игрок. «Ученик» начинает со сценария первой недели, как живой игрок,
и играет шесть заходов подряд, журнал встреч сохраняется.
`);
}
process.exitCode = misses && !quick ? 1 : 0;
