// npm run balance: доля побед по стилям против целей раздела 10. С --quick – быстрая проверка.
import { writeFileSync } from 'node:fs';
import { runAll, type Job } from './pool.ts';
import type { Report } from './play.ts';

const quick = process.argv.includes('--quick');
const n = (full: number): number => Math.max(12, Math.round(quick ? full / 8 : full));

interface Row { name: string; jobs: Omit<Job, 'seed'>; count: number; pick?: number; model: string; min: number; max: number }
const learner = { style: 'learner', fridge: 'yours', chain: 6 } as const;
const ROWS: Row[] = [
  { name: 'Все сейчас', jobs: { style: 'now', fridge: 'yours' }, count: n(2000), model: '0', min: 0, max: 1 },
  { name: 'Все потом', jobs: { style: 'later', fridge: 'yours' }, count: n(2000), model: '0,6', min: 0, max: 3 },
  { name: 'Новичок', jobs: { style: 'novice', fridge: 'yours' }, count: n(2000), model: '1,1', min: 0, max: 5 },
  { name: 'Видит рост', jobs: { style: 'growth', fridge: 'yours' }, count: n(2000), model: '12,7', min: 15, max: 30 },
  { name: 'Расчет', jobs: { style: 'calc', fridge: 'yours' }, count: n(200), model: '90,5', min: 82, max: 96 },
  { name: 'Ученик, 1-й заход', jobs: learner, count: n(60), pick: 0, model: '35', min: 20, max: 50 },
  { name: 'Ученик, 6-й заход', jobs: learner, count: n(60), pick: 5, model: '87', min: 75, max: 95 },
  { name: 'Расчет, холодильник Студента', jobs: { style: 'calc', fridge: 'student' }, count: n(120), model: '–', min: 80, max: 97 },
  { name: 'Расчет, Бабушкин холодильник', jobs: { style: 'calc', fridge: 'granny' }, count: n(120), model: '–', min: 80, max: 97 },
  { name: 'Новичок, спокойный режим', jobs: { style: 'novice', fridge: 'yours', calm: true }, count: n(2000), model: '–', min: 35, max: 55 },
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
  const wins = (100 * list.filter((r) => r.won).length) / list.length;
  const weeks = list.reduce((sum, r) => sum + r.weeks, 0) / list.length;
  const ok = wins >= row.min && wins <= row.max;
  if (!ok) misses++;
  lines.push(`| ${row.name} | ${ru(wins)} % | ${row.model}${row.model === '–' ? '' : ' %'} | ${row.min}–${row.max} % | ${ru(weeks)} | ${list.length} | ${ok ? 'да' : 'нет'} |`);
  console.log(`${ok ? 'ок ' : 'НЕТ'} ${row.name}: ${ru(wins)} % (${row.min}–${row.max}), недель ${ru(weeks)}, заходов ${list.length}`);
}
let total = 0;
for (const runs of cache.values()) for (const r of runs) total += r.length;
console.log(`${total} заходов за ${Math.round((Date.now() - start) / 1000)} с`);
if (!quick) {
  writeFileSync('reports/balance.md', `# Баланс

Боты играют тем же ядром, что и игра. Всего заходов: ${total}. Команда: \`npm run balance\`.

| Стиль | Побед | В модели | Допустимо | Недель прожито | Заходов | В цели |
| --- | --- | --- | --- | --- | --- | --- |
${lines.join('\n')}

Будущих дел боты не знают: «Расчет» доигрывает неделю с чужим зерном. «Ученик» начинает со сценария первой недели, как живой игрок,
и играет шесть заходов подряд, журнал встреч сохраняется.
`);
}
process.exitCode = misses && !quick ? 1 : 0;
