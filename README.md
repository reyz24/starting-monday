# Starting Monday

Отложить можно все. Но отложенное живет.

**Играть: https://reyz24.github.io/starting-monday/** – в браузере, без установки и регистрации. [Сразу май](https://reyz24.github.io/starting-monday/?from=may), [сразу декабрь](https://reyz24.github.io/starting-monday/?from=december). [Коротко на одной странице (PDF)](https://reyz24.github.io/starting-monday/onepager.pdf). [English below](#in-english).

![Воскресенье: босс Налогостоматогости](docs/img/sunday.jpg)

Пошаговая roguelike-головоломка о прокрастинации. Неделя обычного человека висит на дверце холодильника. Каждое утро прилетают дела: посуда, стоматолог, налоги, мама.
Любое можно отложить, но оно растет, тает, взрывается и знакомится с соседями по клетке, а в воскресенье все, что осталось, склеивается в одного босса. До отпуска 12 недель, а после него, конечно, понедельник: еще 16 недель до Нового года.

| | |
| --- | --- |
| ![День](docs/img/day.jpg) | ![Ночь](docs/img/night.jpg) |

## Как играть

- **Щелчок** бьет дело ложкой: минус одна сила и одна ложка. Ложек 20 на всю неделю.
- **Перетаскивание** откладывает дело на другой день. Цифры над днями показывают, во что оно вырастет.
- **Выключатель** гасит свет. Ночью видно, кто вырос, кто ушел сам, а кто с кем познакомился.
- **Лиловый «?» у головы** – на дверце есть знакомый. Сведи их в один день, и чаще всего оба уйдут сами. Кто с кем знаком, записано в журнале.
- **В воскресенье** бей босса и трать купоны на привычки и еду.
- **Если ложек на босса не хватит**, он заберет нервы. Кончатся нервы – конец игры. Хватит ли, видно под лентой «Босс».
- **После отпуска** каждый месяц приносит новое правило: длинная ночь, простуда, мороз. Привычки можно усилить, а 31 декабря возвращаются три самых больших босса года.
- **Проиграл** – начни месяц заново: дела те же, а ложек на 2 в неделю больше, и так с каждым повтором, до 20.
- Первая неделя учебная, памятка всегда под знаком «?». Пробел или щелчок ускоряет ночь, M выключает звук.

В игре 28 недель, 40 дел, 76 встреч, 19 привычек и блюд, 12 усилений, 3 холодильника, русский и английский языки.

## Как устроено

TypeScript, Vite, PixiJS (WebGL). Других библиотек в игре нет, все звуки синтезируются, на чужие домены запросов нет.

- `src/core` – правила без браузера. Состояние неизменяемое: функция берет состояние и действие, возвращает новое состояние и события. Экран ничего не считает, он проигрывает события.
- `src/bots` – боты играют тем же ядром и проверяют баланс: [reports/balance.md](reports/balance.md), [reports/minutes.md](reports/minutes.md). Кто знает игру наизусть и ни разу не проиграет, играет не меньше 31 минуты, новичок до первого Нового года – больше часа. Решает расклад или игра – [reports/luck.md](reports/luck.md): где один бот проиграл, другой выиграл все 50 раскладов из 50.
- `src/view` – экран: персонажи из слоев, свет и изгиб «живого пластика», сцены. Скорость: [reports/performance.md](reports/performance.md).
- `style` – эталоны: персонажи, вещи и экраны в SVG. `npm run art` собирает из них атласы.

```
npm install
npm run dev            # игра на http://localhost:5173
npm test               # правила, 1000 случайных заходов, тексты, геометрия
npm run test:e2e       # настоящий браузер: мышь, палец, 28 недель через интерфейс
npm run balance        # около 10 800 заходов ботов
npm run minutes        # минуты контента
npm run luck           # удача или игра, повторы месяца
npm run perf           # кадры и память в Chrome (Windows)
```

Нужен Node.js 24 или новее. Для браузерных тестов один раз: `npx playwright install`.

## Работа с ИИ

Код, рисунки и тексты сделал Claude по заданию автора. Что поручалось и чем проверено – [docs/AI_LOG.md](docs/AI_LOG.md), кто и почему что решил – [docs/DECISIONS.md](docs/DECISIONS.md), исходное задание – [docs/PLAN.md](docs/PLAN.md).

Автор – Александр Соснов, все права у автора. Шрифты – [docs/CREDITS.md](docs/CREDITS.md).

---

## In English

Put anything off. It won’t wait quietly.

**Play: https://reyz24.github.io/starting-monday/** – in the browser, no install, no sign-up. [Straight to May](https://reyz24.github.io/starting-monday/?from=may), [straight to December](https://reyz24.github.io/starting-monday/?from=december).

A turn-based roguelike puzzle about procrastination. An ordinary week hangs on a fridge door. Every morning brings chores: dishes, the dentist, taxes, mom.
You can put any of them off, but they grow, melt, blow up and meet their neighbors, and on Sunday whatever is left gets taped together into one boss. Vacation is 12 weeks away. After it comes Monday, of course, and 16 more weeks until New Year.

- **Click** a chore to hit it with a spoon: one power for one spoon. You get 20 spoons a week.
- **Drag** a chore to another day. The numbers show what it will grow into.
- **The switch** turns off the light. At night you see who grew, who left and who met whom.
- **A purple “?” by a chore’s head** means someone it knows is on the door. Put them on the same day, and most of the time both leave. The journal keeps track of who knows whom.
- **On Sunday** beat the boss and spend coupons on habits and food.
- **Short on spoons** for the boss? He takes your nerves. Run out of nerves and you lose. The forecast is right under the boss tape.
- **After the vacation** every month brings a new rule: a long night, a cold, a frost. Habits can be upgraded, and on December 31 your three biggest bosses of the year return.
- **Lost?** Start the month again: same chores, 2 more spoons a week with every retry, up to 20.
- The first week is a tutorial, and the cheat sheet lives under “?”. Space or a click speeds up the night, M mutes the sound.

28 weeks, 40 chores, 76 meetings, 19 habits and dishes, 12 upgrades, 3 fridges, English and Russian.

Built with TypeScript, Vite and PixiJS. The rules live in a pure core with no browser code; bots play the same core to check the balance. All sounds are synthesized, and nothing is requested from other domains.

By Aleksandr Sosnov. All rights reserved.
