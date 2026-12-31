// Данные игры из раздела 4 плана: дела, встречи, товары, холодильники, месяцы.
import type { Fridge, FridgeCode, Food, Habit, Kind, KindCode, Meeting, MeetingOutcome, Theme } from './types.ts';

export const THEMES: Record<Theme, { ru: string; en: string; color: string }> = {
  home: { ru: 'Быт', en: 'Home', color: '#FF8A3D' },
  health: { ru: 'Здоровье', en: 'Health', color: '#FF6FB1' },
  money: { ru: 'Деньги', en: 'Money', color: '#35C46B' },
  family: { ru: 'Родня', en: 'Family', color: '#9B5CF6' },
  work: { ru: 'Работа', en: 'Work', color: '#FF4B4B' },
  neigh: { ru: 'Соседи', en: 'Neighbors', color: '#FFC22E' },
  phone: { ru: 'Телефон', en: 'Phone', color: '#2F8BFF' },
  dacha: { ru: 'Дача', en: 'Garden', color: '#8FD63A' },
};
export const THEME_LIST = Object.keys(THEMES) as Theme[];

const k = (
  code: KindCode, theme: Theme, power: number, nature: Kind['nature'], forms: 2 | 3,
  ru: [name: string, start: string, end: string], en: [name: string, start: string, end: string],
): Kind => ({
  code, theme, power, nature, forms,
  ru: { name: ru[0], start: ru[1], end: ru[2] }, en: { name: en[0], start: en[1], end: en[2] },
});

export const KIND_LIST: Kind[] = [
  k('dishes', 'home', 1, 'plus1', 3, ['Посуда', 'посудо', 'посуда'], ['Dishes', 'Dish', 'dishes']),
  k('clean', 'home', 2, 'plus1', 3, ['Уборка', 'уборко', 'уборка'], ['Cleaning', 'Clean', 'cleaning']),
  k('guests', 'home', 3, 'flat', 3, ['Гости', 'госте', 'гости'], ['Guests', 'Guest', 'guests']),
  k('leak', 'home', 1, 'double', 3, ['Протечка', 'потопо', 'потоп'], ['Leak', 'Leak', 'leak']),
  k('plumber', 'home', 2, 'flat', 3, ['Сантехник', 'санте', 'сантехник'], ['Plumber', 'Plumb', 'plumber']),
  k('dentist', 'health', 2, 'double', 3, ['Стоматолог', 'стомато', 'стоматолог'], ['Dentist', 'Dent', 'dentist']),
  k('cold', 'health', 3, 'minus1', 2, ['Простуда', 'простудо', 'простуда'], ['Cold', 'Cold', 'cold']),
  k('gym', 'health', 3, 'flat', 3, ['Спортзал', 'спорто', 'спортзал'], ['Gym', 'Gym', 'gym']),
  k('diet', 'health', 1, 'plus1', 3, ['Диета', 'дието', 'диета'], ['Diet', 'Diet', 'diet']),
  k('cake', 'health', 2, 'minus1', 2, ['Торт', 'торто', 'торт'], ['Cake', 'Cake', 'cake']),
  k('tax', 'money', 3, 'plus2', 3, ['Налоги', 'налого', 'налог'], ['Taxes', 'Tax', 'taxes']),
  k('rent', 'money', 2, 'plus1', 3, ['Квартплата', 'кварто', 'квартплата'], ['Rent', 'Rent', 'rent']),
  k('debtor', 'money', 2, 'gift3', 2, ['Должник', 'долго', 'должник'], ['Debtor', 'Debt', 'debtor']),
  k('subs', 'money', 1, 'plus1', 3, ['Подписка', 'подписко', 'подписка'], ['Subscription', 'Sub', 'subscription']),
  k('sale', 'money', 3, 'gone2', 2, ['Распродажа', 'скидо', 'распродажа'], ['Sale', 'Sale', 'sale']),
  k('mom', 'family', 1, 'plus2', 3, ['Мама', 'мамо', 'мама'], ['Mom', 'Mom', 'mom']),
  k('granny', 'family', 2, 'gift2', 2, ['Бабушка', 'бабо', 'бабушка'], ['Granny', 'Gran', 'granny']),
  k('jubilee', 'family', 1, 'bomb3', 2, ['Юбилей', 'юбилее', 'юбилей'], ['Anniversary', 'Anni', 'anniversary']),
  k('nephew', 'family', 2, 'double', 3, ['Племянник', 'племяно', 'племянник'], ['Nephew', 'Neph', 'nephew']),
  k('uncle', 'family', 3, 'plus1', 3, ['Дядя', 'дяде', 'дядя'], ['Uncle', 'Unc', 'uncle']),
  k('urgent', 'work', 4, 'gone2', 2, ['Срочно!', 'срочно', 'аврал'], ['ASAP!', 'Asap', 'panic']),
  k('report', 'work', 2, 'plus2', 3, ['Отчет', 'отчето', 'отчет'], ['Report', 'Repo', 'report']),
  k('call', 'work', 2, 'flat', 2, ['Созвон', 'созвоно', 'созвон'], ['Video call', 'Call', 'call']),
  k('mail', 'work', 1, 'double', 3, ['Почта', 'почто', 'почта'], ['Mail', 'Mail', 'mail']),
  k('deadline', 'work', 1, 'bomb3', 3, ['Дедлайн', 'дедо', 'дедлайн'], ['Deadline', 'Dead', 'deadline']),
  k('drill', 'neigh', 2, 'flat', 2, ['Перфоратор', 'перфо', 'перфоратор'], ['Drill', 'Drill', 'drill']),
  k('party', 'neigh', 3, 'gone2', 2, ['Вечеринка', 'вечерино', 'вечеринка'], ['Party', 'Party', 'party']),
  k('violin', 'neigh', 1, 'plus1', 3, ['Скрипач', 'скрипо', 'скрипач'], ['Violinist', 'Viol', 'violinist']),
  k('meeting', 'neigh', 2, 'plus1', 3, ['Собрание', 'собрано', 'собрание'], ['House meeting', 'Meet', 'meeting']),
  k('lift', 'neigh', 3, 'flat', 3, ['Лифт', 'лифто', 'лифт'], ['Elevator', 'Eleva', 'elevator']),
  k('update', 'phone', 2, 'plus1', 3, ['Обновление', 'обновле', 'обновление'], ['Update', 'Up', 'update']),
  k('password', 'phone', 1, 'double', 3, ['Пароль', 'пароле', 'пароль'], ['Password', 'Pass', 'password']),
  k('router', 'phone', 3, 'minus1', 2, ['Роутер', 'роутеро', 'роутер'], ['Router', 'Route', 'router']),
  k('hello', 'phone', 1, 'bomb3', 2, ['«Привет»', 'привето', 'привет'], ['“Hey.”', 'Hey', 'hey']),
  k('memory', 'phone', 2, 'plus1', 3, ['Память', 'памяте', 'память'], ['Storage', 'Stor', 'storage']),
  k('garden', 'dacha', 2, 'plus1', 3, ['Огород', 'огородо', 'огород'], ['Garden', 'Garden', 'garden']),
  k('rain', 'dacha', 2, 'gone2', 2, ['Дождь', 'дожде', 'дождь'], ['Rain', 'Rain', 'rain']),
  k('sprouts', 'dacha', 1, 'double', 3, ['Рассада', 'рассадо', 'рассада'], ['Seedlings', 'Seed', 'seedlings']),
  k('zucchini', 'dacha', 1, 'plus2', 3, ['Кабачки', 'кабачко', 'кабачок'], ['Zucchini', 'Zucc', 'zucchini']),
  k('fence', 'dacha', 3, 'flat', 3, ['Забор', 'заборо', 'забор'], ['Fence', 'Fence', 'fence']),
];
export const KINDS = Object.fromEntries(KIND_LIST.map((x) => [x.code, x])) as Record<KindCode, Kind>;
/** Характеры, с которыми дело со временем дороже. */
export const GROWING: ReadonlySet<Kind['nature']> = new Set(['plus1', 'plus2', 'double', 'bomb3']);
export const KINDS_BY_THEME = Object.fromEntries(
  THEME_LIST.map((t) => [t, KIND_LIST.filter((x) => x.theme === t).map((x) => x.code)]),
) as Record<Theme, KindCode[]>;

/** Первое дело съедает или задает характер. Порядок в клетке на исход не влияет. */
export const MEETING_LIST: Meeting[] = (
  [
    ['guests', 'clean', 'C'],
    ['leak', 'plumber', 'C'],
    ['guests', 'dishes', 'M'],
    ['leak', 'dishes', 'E'],
    ['plumber', 'clean', 'M'],
    ['clean', 'dishes', 'M'],
    ['leak', 'guests', 'E'],
    ['diet', 'cake', 'C'],
    ['cold', 'gym', 'C'],
    ['gym', 'diet', 'G'],
    ['dentist', 'cake', 'M'],
    ['cold', 'cake', 'E'],
    ['dentist', 'cold', 'C'],
    ['gym', 'cake', 'M'],
    ['debtor', 'rent', 'C'],
    ['rent', 'sale', 'M'],
    ['subs', 'sale', 'E'],
    ['tax', 'debtor', 'G'],
    ['tax', 'subs', 'M'],
    ['subs', 'rent', 'C'],
    ['sale', 'debtor', 'E'],
    ['nephew', 'granny', 'C'],
    ['mom', 'uncle', 'C'],
    ['nephew', 'jubilee', 'M'],
    ['jubilee', 'granny', 'G'],
    ['uncle', 'jubilee', 'E'],
    ['mom', 'granny', 'M'],
    ['mom', 'nephew', 'C'],
    ['call', 'mail', 'C'],
    ['report', 'call', 'C'],
    ['deadline', 'urgent', 'M'],
    ['mail', 'report', 'E'],
    ['deadline', 'report', 'G'],
    ['urgent', 'mail', 'C'],
    ['call', 'deadline', 'C'],
    ['drill', 'violin', 'C'],
    ['party', 'drill', 'C'],
    ['meeting', 'lift', 'G'],
    ['meeting', 'party', 'M'],
    ['party', 'violin', 'E'],
    ['lift', 'drill', 'M'],
    ['meeting', 'violin', 'C'],
    ['router', 'update', 'C'],
    ['update', 'password', 'M'],
    ['hello', 'router', 'C'],
    ['memory', 'hello', 'G'],
    ['update', 'memory', 'E'],
    ['password', 'hello', 'C'],
    ['password', 'router', 'M'],
    ['rain', 'garden', 'C'],
    ['sprouts', 'garden', 'C'],
    ['fence', 'rain', 'M'],
    ['zucchini', 'sprouts', 'E'],
    ['fence', 'garden', 'G'],
    ['zucchini', 'rain', 'M'],
    ['zucchini', 'fence', 'C'],
    ['mom', 'dentist', 'C'],
    ['mom', 'clean', 'E'],
    ['granny', 'diet', 'E'],
    ['zucchini', 'guests', 'C'],
    ['cold', 'urgent', 'C'],
    ['router', 'call', 'C'],
    ['dishes', 'party', 'M'],
    ['lift', 'gym', 'C'],
    ['uncle', 'plumber', 'M'],
    ['uncle', 'fence', 'C'],
    ['mom', 'hello', 'C'],
    ['cake', 'jubilee', 'C'],
    ['sale', 'jubilee', 'G'],
    ['drill', 'call', 'E'],
    ['debtor', 'party', 'M'],
    ['tax', 'report', 'M'],
    ['zucchini', 'diet', 'G'],
    ['nephew', 'password', 'C'],
    ['guests', 'cake', 'C'],
    ['zucchini', 'granny', 'M'],
  ] as [KindCode, KindCode, MeetingOutcome][]
).map(([first, second, outcome]) => ({ key: `${first}+${second}`, first, second, outcome }));

const meetingIndex = new Map<KindCode, Map<KindCode, Meeting>>(KIND_LIST.map((x) => [x.code, new Map()]));
for (const m of MEETING_LIST) {
  meetingIndex.get(m.first)!.set(m.second, m);
  meetingIndex.get(m.second)!.set(m.first, m);
}
export const findMeeting = (a: KindCode, b: KindCode): Meeting | undefined => meetingIndex.get(a)!.get(b);

export const PRICES = {
  ladle: 12,
  early: 11,
  brunch: 11,
  twomin: 9,
  thick: 8,
  quiet: 8,
  stash: 7,
  melt: 7,
  match: 6,
  perfect: 5,
  clip: 5,
  list: 4,
  coffee: 4,
  energy: 5,
  pelmeni: 5,
  tea: 5,
  ice: 3,
  kompot: 2,
  firework: 10,
} as const;
export const HABITS: Habit[] = ['ladle', 'early', 'brunch', 'twomin', 'thick', 'quiet', 'stash', 'melt', 'match', 'perfect', 'clip', 'list'];
/** Обычные полки еды. Фейерверка здесь нет: он лежит на первой полке только в декабре. */
export const FOODS: Food[] = ['coffee', 'energy', 'pelmeni', 'tea', 'ice', 'kompot'];

export const FRIDGES: Record<FridgeCode, Fridge> = {
  yours: { code: 'yours', spoons: 20, forks: 0, nerves: 10, cap: 3, warm: false },
  student: { code: 'student', spoons: 11, forks: 8, nerves: 10, cap: 3, warm: false },
  granny: { code: 'granny', spoons: 16, forks: 0, nerves: 12, cap: 4, warm: true },
};

export const WEEKS = 28;
/** Отпуск: середина захода. */
export const HALF = 12;
export const VACATION_PAY = 10;
/** В магазинах каких недель первая полка еды – фейерверк. */
export const FIREWORK_SHOPS = { from: 24, to: 27 };
export const SUNDAY = 6;
export const MAX_HABITS = 5;
export const MAX_FOODS = 3;
export const REROLL_PRICE = 1;
export const CALM = { nerves: 16, rate: 0.88 };

/** Среднее число новых дел в день по неделям 1–28. */
export const ARRIVALS = [
  1.6, 1.8, 2.0, 2.2, 2.3, 2.4, 2.6, 2.7, 2.7, 2.8, 3.0, 3.2,
  2.4, 3.0, 3.1, 3.2, 3.1, 3.2, 3.3, 3.4, 3.2, 3.3, 3.4, 3.5, 3.3, 3.4, 3.5, 2.8,
];
/** Какая доля дел недели сильнее на единицу: ступени мая и осень. */
export const STRONG = [
  0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.75, 1, 1,
  0, 0, 0.25, 0.25, 0, 0.25, 0.25, 0.5, 0.25, 0.25, 0.25, 0.5, 0.25, 0.25, 0.25, 0,
];
/** Что висит на дверце, когда игрок вернулся из отпуска: сила дел со вторника по пятницу. */
export const SUMMER = { powers: [5, 4, 4, 4], age: 2 };

/** Что меняется по месяцам: доля «СРОЧНО» и доля «КОНВЕРТА» среди остальных. */
export const MONTHS = [
  { urgent: 0, envelope: 0 },
  { urgent: 0.2, envelope: 0 },
  { urgent: 0.25, envelope: 0.15 },
  { urgent: 0.2, envelope: 0.1 },
  { urgent: 0.2, envelope: 0.1 },
  { urgent: 0.2, envelope: 0.1 },
  { urgent: 0.2, envelope: 0.1 },
];
/** Март – 0, май – 2, сентябрь – 3, декабрь – 6. */
export const monthOf = (week: number): number => Math.min(MONTHS.length - 1, Math.floor((week - 1) / 4));
/** Осенью приходит тема, которой весной не было, остальные возвращаются. Номера в списке захода, 7 – эта самая тема. */
const FALL_THEMES = [[7, 1, 3], [3, 0, 5], [5, 2, 7], [7, 4, 6]];
/** Три темы месяца: соседние месяцы делят одну. */
export const themesOf = (themes: Theme[], week: number): Theme[] => {
  const m = monthOf(week);
  if (m < 3) return themes.slice(m * 2, m * 2 + 3);
  const all = [...themes, ...THEME_LIST.filter((t) => !themes.includes(t))];
  return FALL_THEMES[m - 3]!.map((i) => all[i]!);
};

/** Форма дела по силе: 1–3 – первая, 4–7 – вторая, от 8 – третья, если она нарисована. */
export const formOf = (code: KindCode, power: number): 1 | 2 | 3 =>
  power >= 8 ? KINDS[code].forms : power >= 4 ? 2 : 1;
