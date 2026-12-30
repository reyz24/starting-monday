// npm run luck: решает расклад или игра, и помогает ли «второе дыхание» тому, кто не сдается.
import { writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { BOOST_MAX, BOOST_STEP } from '../core/items.ts';
import { STREAM, stream, type Rng } from '../core/rng.ts';
import { clone, isMonthStart, newRun, retryMonth } from '../core/rules.ts';
import type { State } from '../core/types.ts';
import { step, type Style } from './styles.ts';
import { serve, spread } from './threads.ts';

const DEALS = 60, TRIES = 10, PLAYERS = 1000, RETRIES = 30;

type Job = { t: 'deal'; seed: number; style: Style; bot: number } | { t: 'stubborn'; seed: number; bot: number; boost: boolean };

/** Играет до победы или поражения; возвращает последний чекпойнт месяца, как его запоминает игра. */
function play(s: State, style: Style, rng: Rng): State {
  let checkpoint = clone(s);
  while (s.phase !== 'won' && s.phase !== 'lost') {
    step(s, style, rng, null);
    if (isMonthStart(s) && s.week > checkpoint.week) checkpoint = clone(s);
  }
  return checkpoint;
}

/** Расклад: 1 – победа, 0 – поражение. Упрямый: сколько повторов месяца понадобилось, −1 – не хватило и тридцати. */
function work(j: Job): number {
  let s = newRun(j.seed);
  if (j.t === 'deal') { play(s, j.style, stream(j.bot, STREAM.bots, 777)); return s.phase === 'won' ? 1 : 0; }
  const rng = stream(j.bot, STREAM.bots, 42);
  for (let retries = 0; ; retries++) {
    const checkpoint = play(s, 'novice', rng);
    if (s.phase === 'won') return retries;
    if (retries === RETRIES) return -1;
    const again = retryMonth(checkpoint, s.journal);
    // Как было раньше: тот же повтор, но без прибавки.
    if (!j.boost) { delete again.boost; again.spoons = checkpoint.spoons; again.weekSpoons = checkpoint.weekSpoons; }
    s = again;
  }
}
serve(work);

if (isMainThread) {
  const range = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => i + from);
  const run = (jobs: Job[]): Promise<number[]> => spread(import.meta.url, jobs);
  const pct = (x: number): string => `${x.toFixed(x > 0 && x < 1 ? 1 : 0).replace('.', ',')} %`;
  const start = Date.now();

  const seeds = range(DEALS).map((i) => i * 31 + 7);
  const once = await run(seeds.map((seed) => ({ t: 'deal', seed, style: 'growth', bot: 1 })));
  const lost = seeds.filter((_, i) => !once[i]);
  const calc = await run(lost.flatMap((seed) => range(TRIES, 1).map((bot): Job => ({ t: 'deal', seed, style: 'calc', bot }))));
  const saved = lost.filter((_, i) => calc.slice(i * TRIES, (i + 1) * TRIES).some((x) => x)).length;
  const share = (100 * calc.filter((x) => x).length) / calc.length;
  console.log(`«Видит рост» проиграл ${lost.length} из ${DEALS}, из них «Расчет» хотя бы раз выиграл ${saved}, попыток выиграно ${pct(share)}`);

  const rows: string[] = [];
  for (const boost of [false, true]) {
    const list = await run(range(PLAYERS).map((i) => ({ t: 'stubborn', seed: i * 31 + 3, bot: i + 1, boost })));
    const sorted = list.map((x) => (x < 0 ? Infinity : x)).sort((a, b) => a - b);
    const at = (q: number): string => { const x = sorted[Math.floor(PLAYERS * q)]!; return x === Infinity ? `больше ${RETRIES}` : String(x); };
    const stuck = (100 * list.filter((x) => x < 0).length) / PLAYERS;
    const name = boost ? 'С прибавкой' : 'Без прибавки';
    rows.push(`| ${name} | ${at(0.5)} | ${at(0.9)} | ${pct(stuck)} |`);
    console.log(`${name}: медиана ${at(0.5)}, 90-й процентиль ${at(0.9)}, застряли ${pct(stuck)}`);
  }
  console.log(`${Math.round((Date.now() - start) / 1000)} с`);

  writeFileSync('reports/luck.md', `# Удача или игра

Команда: \`npm run luck\`. Боты играют тем же ядром, что и игра, и будущих дел не знают.

## Расклад или игра

Расклад – это какие дела и товары придут за 12 недель. Взяли ${DEALS} раскладов. «Видит рост» играет каждый один раз, «Расчет» берет проигранные и играет каждый ${TRIES} раз.

| Что | Сколько |
| --- | --- |
| Раскладов проиграл «Видит рост» | ${lost.length} из ${DEALS} |
| Из них «Расчет» выиграл хотя бы раз | ${saved} из ${lost.length} |
| Доля побед «Расчета» на этих раскладах | ${pct(share)} |

${saved === lost.length ? 'Непроходимых среди них нет: где проиграл один, выигрывает другой. Решает игра, а не расклад.' : `Не поддались ни разу: ${lost.length - saved}.`}

## Кто не сдается

${PLAYERS} «Новичков» после каждого поражения начинают месяц заново, до ${RETRIES} повторов. Дела при повторе те же.
«Второе дыхание» каждый раз прибавляет ${BOOST_STEP} ложки в неделю, всего не больше ${BOOST_MAX}, до конца захода.

| | Повторов до победы, медиана | 90-й процентиль | Не победили за ${RETRIES} повторов |
| --- | --- | --- | --- |
${rows.join('\n')}

90-й процентиль: девяти из десяти хватило стольких повторов или меньше. На первый заход прибавка не влияет, поэтому цели в \`reports/balance.md\` прежние.
`);
}
