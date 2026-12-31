// npm run luck: решает расклад или игра, и помогает ли «второе дыхание» тому, кто не сдается.
import { writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { HALF } from '../core/content.ts';
import { BOOST_MAX, BOOST_STEP } from '../core/items.ts';
import { STREAM, stream, type Rng } from '../core/rng.ts';
import { clone, isMonthStart, newRun, retryMonth } from '../core/rules.ts';
import type { State } from '../core/types.ts';
import { step, type Style } from './styles.ts';
import { serve, spread } from './threads.ts';

const DEALS = 60, TRIES = 10, PLAYERS = 1000, RETRIES = 30;

type Job = { t: 'deal'; seed: number; style: Style; bot: number } | { t: 'stubborn'; seed: number; bot: number; boost: boolean };
/** Расклад: far – 0 проиграл до отпуска, 1 дошел до отпуска, 2 до Нового года. Упрямый: повторы до отпуска и от него до Нового года, −1 – не хватило. */
type Answer = { far: 0 | 1 | 2 } | { spring: number; fall: number };

/** Играет до поражения, победы или понедельника после отпуска; возвращает последний чекпойнт месяца, как его запоминает игра. */
function play(s: State, style: Style, rng: Rng, toVacation: boolean): State {
  let checkpoint = clone(s);
  while (s.phase !== 'won' && s.phase !== 'lost' && !(toVacation && s.week > HALF)) {
    step(s, style, rng, null);
    if (isMonthStart(s) && s.week > checkpoint.week) checkpoint = clone(s);
  }
  return checkpoint;
}

function work(j: Job): Answer {
  let s = newRun(j.seed);
  if (j.t === 'deal') { play(s, j.style, stream(j.bot, STREAM.bots, 777), false); return { far: s.phase === 'won' ? 2 : s.week > HALF ? 1 : 0 }; }
  const rng = stream(j.bot, STREAM.bots, 42);
  /** Отрезок захода: сколько повторов месяца ушло, −1 – не хватило и тридцати. */
  const part = (toVacation: boolean): number => {
    for (let retries = 0; ; retries++) {
      const checkpoint = play(s, 'novice', rng, toVacation);
      if (s.phase !== 'lost') return retries;
      if (retries === RETRIES) return -1;
      const again = retryMonth(checkpoint, s.journal);
      // Как было раньше: тот же повтор, но без прибавки.
      if (!j.boost) { delete again.boost; again.spoons = checkpoint.spoons; again.weekSpoons = checkpoint.weekSpoons; }
      s = again;
    }
  };
  const spring = part(true);
  return { spring, fall: spring < 0 || !j.boost ? -1 : part(false) };
}
serve(work);

if (isMainThread) {
  const range = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => i + from);
  const run = (jobs: Job[]): Promise<Answer[]> => spread(import.meta.url, jobs);
  const far = async (jobs: Job[]): Promise<number[]> => (await run(jobs)).map((x) => ('far' in x ? x.far : 0));
  const pct = (x: number): string => `${x.toFixed(x > 0 && x < 1 ? 1 : 0).replace('.', ',')} %`;
  const part = (a: number[], f: (x: number) => boolean): number => (100 * a.filter(f).length) / a.length;
  const start = Date.now();

  const seeds = range(DEALS).map((i) => i * 31 + 7);
  const once = await far(seeds.map((seed) => ({ t: 'deal', seed, style: 'growth', bot: 1 })));
  const calc = await far(seeds.flatMap((seed) => range(TRIES, 1).map((bot): Job => ({ t: 'deal', seed, style: 'calc', bot }))));
  const tries = seeds.map((_, i) => calc.slice(i * TRIES, (i + 1) * TRIES));
  const lost = tries.filter((_, i) => !once[i]);
  const saved = lost.filter((t) => t.some((x) => x > 0)).length, share = part(lost.flat(), (x) => x > 0);
  const year = tries.filter((t) => t.includes(2)).length, yearShare = part(calc, (x) => x === 2);
  console.log(`«Видит рост» не дошел до отпуска в ${lost.length} из ${DEALS}, из них «Расчет» хотя бы раз дошел в ${saved}, удачных попыток ${pct(share)}; до Нового года в ${year} из ${DEALS}, попыток ${pct(yearShare)}`);

  const rows: string[] = [];
  const row = (name: string, list: number[]): void => {
    const sorted = list.map((x) => (x < 0 ? Infinity : x)).sort((a, b) => a - b);
    const at = (q: number): string => { const x = sorted[Math.floor(list.length * q)]!; return x === Infinity ? `больше ${RETRIES}` : String(x); };
    rows.push(`| ${name} | ${at(0.5)} | ${at(0.9)} | ${pct(part(list, (x) => x < 0))} |`);
    console.log(`${name}: медиана ${at(0.5)}, 90-й процентиль ${at(0.9)}, не дошли ${pct(part(list, (x) => x < 0))}`);
  };
  for (const boost of [false, true]) {
    const list = (await run(range(PLAYERS).map((i) => ({ t: 'stubborn', seed: i * 31 + 3, bot: i + 1, boost })))).flatMap((x) => ('spring' in x ? [x] : []));
    row(`${boost ? 'С прибавкой' : 'Без прибавки'}, до отпуска`, list.map((x) => x.spring));
    // Осенний отрезок считаем у тех, кто до него дошел.
    if (boost) row('С прибавкой, от отпуска до Нового года', list.filter((x) => x.spring >= 0).map((x) => x.fall));
  }
  console.log(`${Math.round((Date.now() - start) / 1000)} с`);

  writeFileSync('reports/luck.md', `# Удача или игра

Команда: \`npm run luck\`. Боты играют тем же ядром, что и игра, и будущих дел не знают.

## Расклад или игра

Расклад – это какие дела и товары придут за заход. Взяли ${DEALS} раскладов. «Видит рост» играет каждый один раз, «Расчет» – каждый ${TRIES} раз. Победа в первых трех строках – отпуск, то есть начало 13-й недели.

| Что | Сколько |
| --- | --- |
| Раскладов проиграл «Видит рост» | ${lost.length} из ${DEALS} |
| Из них «Расчет» выиграл хотя бы раз | ${saved} из ${lost.length} |
| Доля побед «Расчета» на этих раскладах | ${pct(share)} |
| Раскладов, где «Расчет» хотя бы раз из ${TRIES} дошел до Нового года | ${year} из ${DEALS} |
| Доля его попыток, дошедших до Нового года | ${pct(yearShare)} |

${saved === lost.length ? 'Непроходимых среди них нет: где проиграл один, выигрывает другой. Решает игра, а не расклад.' : `Не поддались ни разу: ${lost.length - saved}.`}

## Кто не сдается

${PLAYERS} «Новичков» после каждого поражения начинают месяц заново, до ${RETRIES} повторов на каждый отрезок. Дела при повторе те же.
«Второе дыхание» каждый раз прибавляет ${BOOST_STEP} ложки в неделю, всего не больше ${BOOST_MAX}, до конца захода.

| | Повторов, медиана | 90-й процентиль | Не дошли за ${RETRIES} повторов |
| --- | --- | --- | --- |
${rows.join('\n')}

90-й процентиль: девяти из десяти хватило стольких повторов или меньше. Осенний отрезок считается у тех, кто дошел до отпуска, прибавка весенних повторов у них остается. На первый заход прибавка не влияет, поэтому цели в \`reports/balance.md\` прежние.
`);
}
