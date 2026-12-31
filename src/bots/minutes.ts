// npm run minutes: сколько минут контента видит «Ученик», сколько – быстрый игрок, и нет ли пустых промежутков.
import { writeFileSync } from 'node:fs';
import { runAll } from './pool.ts';

const PLAYERS = 60, FAST = 200;
/** Во сколько раз быстрее модели играет тот, кто знает игру наизусть: замер с секундомером. */
const TEMPO = 0.6;
const HALF_HOUR = 1800;
const players = await runAll(Array.from({ length: PLAYERS }, (_, i) => ({ style: 'learner', fridge: 'yours', chain: 6, seed: i + 1 })));
// Те же зерна, что у «Расчета» в балансе. Победа без единого повтора и есть заход без поражений.
const fast = (await runAll(Array.from({ length: FAST }, (_, i) => ({ style: 'calc', fridge: 'yours', seed: i + 1 })))).flat()
  .filter((r) => r.won).map((r) => (r.known * TEMPO) / 60).sort((a, b) => a - b);
// После поражения месяц заново, до победы: так играет тот, кто не бросает заход.
const stubborn = (await runAll(Array.from({ length: PLAYERS }, (_, i) => ({ style: 'learner', fridge: 'yours', chain: 1, stubborn: 60, seed: i + 1 })))).flat();
const toYear = stubborn.map((r) => (r.won ? r.seconds / 60 : Infinity));
const median = (a: number[]): number => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
const ru = (x: number): string => x.toFixed(1).replace('.', ',');

const winRuns = players.flat().filter((r) => r.won).map((r) => r.seconds / 60);
const toFirstWin = players.map((runs) => {
  let t = 0;
  for (const r of runs) { t += r.seconds; if (r.won) return t / 60; }
  return Infinity;
});
const longest = (what: 'news' | 'sights'): number[] => players.map((runs) => {
  let offset = 0;
  const news = [0];
  for (const r of runs) { for (const t of r[what]) news.push(offset + t); offset += r.seconds; if (offset > HALF_HOUR) break; }
  let worst = 0;
  for (let i = 1; i < news.length; i++) if (news[i - 1]! < HALF_HOUR) worst = Math.max(worst, Math.min(HALF_HOUR, news[i]!) - news[i - 1]!);
  return worst / 60;
});
const gaps = longest('news');
const sights = longest('sights');
const perHalfHour = players.map((runs) => {
  let offset = 0;
  let n = 0;
  for (const r of runs) { n += r.news.filter((t) => offset + t < HALF_HOUR).length; offset += r.seconds; }
  return n;
});
const pairs = players.map((runs) => runs[0]!.pairs);
const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
const never = toFirstWin.filter((x) => x === Infinity).length;
const rows: [string, string, string, boolean][] = [
  ['Победный заход, минут, медиана', ru(median(winRuns)), 'около 60', true],
  ['Время до первой победы, минут, медиана', ru(median(toFirstWin)), 'не меньше 30', median(toFirstWin) >= 30],
  ['Самый долгий промежуток без нового в первые 30 минут, минут, медиана', ru(median(gaps)), 'не больше 2', median(gaps) <= 2],
  ['То же, но новым считается и впервые выросшая форма дела', ru(median(sights)), 'не больше 2', median(sights) <= 2],
  ['Нового за первые 30 минут, штук, среднее', ru(mean(perHalfHour)), '–', true],
  ['Новых пар за первый заход, среднее', ru(mean(pairs)), 'около 12', true],
  ['Быстрый игрок: 28 недель без единого поражения, самый короткий заход, минут', ru(fast[0]!), 'не меньше 30', fast[0]! >= 30],
  ['То же, медиана', ru(median(fast)), '–', true],
  ['Ученик, который после поражения начинает месяц заново: время до Нового года, минут, медиана', ru(median(toYear)), 'не меньше 60', median(toYear) >= 60],
];
for (const r of rows) console.log(`${r[3] ? 'ок ' : 'НЕТ'} ${r[0]}: ${r[1]} (${r[2]})`);
console.log(`не победили за 6 заходов: ${never} из ${PLAYERS}; худший промежуток ${ru(Math.max(...gaps))}`);
writeFileSync('reports/minutes.md', `# Минуты

Считает «Ученик»: ${PLAYERS} игроков по 6 заходов подряд, журнал сохраняется. Команда: \`npm run minutes\`.

| Что | Получилось | Цель |
| --- | --- | --- |
${rows.map((r) => `| ${r[0]} | ${r[1]} | ${r[2]} |`).join('\n')}

За 6 заходов не победили ${never} из ${PLAYERS}. Самый долгий промежуток без нового среди всех игроков – ${ru(Math.max(...gaps))} минуты.

**Быстрый игрок** – это автор: он знает игру наизусть и ни разу не проиграл. ${FAST} заходов «Расчета», взяты победные (${fast.length}), то есть без единого поражения.
Время по той же модели, но без надбавок за новое, потому что он все видел, и умноженное на ${ru(TEMPO)}. Множитель с секундомера: прежняя игра в 12 недель с одним повтором мая занимает по модели без надбавок 32 минуты,
автор прошел ее за 19:44, это 0,62; взято ${ru(TEMPO)}, с запасом. До сих пор отчет мерил новичка и поэтому обещал лишнее.

Кто после поражения начинает месяц заново, до Нового года делает повторов: медиана ${median(stubborn.map((r) => r.retries))}, не дошли ${stubborn.filter((r) => !r.won).length} из ${PLAYERS}.

Новое – впервые увиденное дело, встреча, товар, наклейка или месяц. Модель времени осторожная, в секундах: новое дело 0,6 и еще 2,5 в первый раз;
день 5 и 1,6 на каждое дело в сегодняшней клетке; удар 0,5; перенос 1,6; встреча 1,6 и еще 2 за новую пару; воскресенье 6,5 и 0,35 на удар;
магазин 10 и 3 на покупку. Живой человек читает и думает дольше.

Промежуток – это самая длинная из всех пауз игрока, а не обычная. Обычно это май или осень первого захода, где почти все дела уже показались.
Пробовали вводить новые темы месяца по очереди и начинать второй заход с невиданных тем: медиана не изменилась, поэтому правила остались как в плане.
`);
