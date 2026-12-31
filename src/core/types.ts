export type Lang = 'ru' | 'en';
export type Theme = 'home' | 'health' | 'money' | 'family' | 'work' | 'neigh' | 'phone' | 'dacha';
export type KindCode =
  | 'dishes' | 'clean' | 'guests' | 'leak' | 'plumber' | 'dentist' | 'cold' | 'gym' | 'diet' | 'cake'
  | 'tax' | 'rent' | 'debtor' | 'subs' | 'sale' | 'mom' | 'granny' | 'jubilee' | 'nephew' | 'uncle'
  | 'urgent' | 'report' | 'call' | 'mail' | 'deadline' | 'drill' | 'party' | 'violin' | 'meeting' | 'lift'
  | 'update' | 'password' | 'router' | 'hello' | 'memory' | 'garden' | 'rain' | 'sprouts' | 'zucchini' | 'fence';
export type Nature = 'plus1' | 'plus2' | 'double' | 'flat' | 'minus1' | 'gone2' | 'bomb3' | 'gift2' | 'gift3';

export interface NameParts { name: string; start: string; end: string }
export interface Kind {
  code: KindCode; theme: Theme; power: number; nature: Nature; forms: 2 | 3;
  ru: NameParts; en: NameParts;
}

export type MeetingOutcome = 'C' | 'G' | 'E' | 'M';
export interface Meeting { key: string; first: KindCode; second: KindCode; outcome: MeetingOutcome }

export type Habit =
  | 'ladle' | 'early' | 'brunch' | 'twomin' | 'thick' | 'quiet' | 'stash' | 'melt' | 'match' | 'perfect' | 'clip' | 'list';
export type Food = 'coffee' | 'energy' | 'pelmeni' | 'tea' | 'ice' | 'kompot' | 'firework';
export type FridgeCode = 'yours' | 'student' | 'granny';
export interface Fridge { code: FridgeCode; spoons: number; forks: number; nerves: number; cap: number; warm: boolean }

export type Sticker = 'urgent' | 'envelope';

export interface Problem {
  id: number;
  code: KindCode;
  power: number;
  /** Сколько ночей дело прожило на дверце. */
  age: number;
  sticker: Sticker | null;
  /** Из чего склеено; у обычного дела одна часть – оно само. */
  parts: KindCode[];
  /** Перенесено сегодня: до ночи его снова можно взять. */
  fresh: boolean;
  iced: boolean;
}

export interface BossPart { id: number; code: KindCode; power: number; parts: KindCode[] }
export interface Boss {
  power: number;
  max: number;
  /** Купоны, выбитые ударами: по одному за удар. */
  coupons: number;
  /** Все дела воскресенья от сильного к слабому, при равенстве раньше то, что раньше легло. */
  from: BossPart[];
}

export interface Shop { habits: (Habit | null)[]; foods: (Food | null)[]; rerolls: number }

export type Phase = 'morning' | 'day' | 'boss' | 'shop' | 'won' | 'lost';

export interface RunStats {
  weeks: number;
  meetings: number;
  postponed: number;
  bosses: number;
  best: TopBoss | null;
  /** Три самых сильных побежденных босса, от большего к меньшему. В старых сохранениях поля нет. */
  top?: TopBoss[];
  /** Воскресенья, где босс забрал нервы. В старых сохранениях поля нет. */
  bites?: Bite[];
}
/** Побежденный босс: сила, неделя и до трех кодов, из которых сложено имя. */
export interface TopBoss { power: number; week: number; codes: KindCode[] }
export interface Bite {
  week: number;
  /** Сила босса утром и сколько ударов сделано. */
  power: number;
  hits: number;
  /** Сколько нервов ушло на самом деле. */
  lost: number;
  /** Сколько силы дали дела, которые растут. */
  grown: number;
}

export interface State {
  seed: number;
  fridge: FridgeCode;
  calm: boolean;
  /** Первый заход: сценарий первой недели и первого магазина. */
  scripted: boolean;
  /** Шаг обучения: 0 – ударь, 1 – перенеси на завтра, 2 – сведи в среде, 3 – свободен. */
  tutor: 0 | 1 | 2 | 3;
  week: number;
  /** 0 – понедельник, 6 – воскресенье. */
  day: number;
  phase: Phase;
  spoons: number;
  /** Сколько ложек было утром понедельника: столько крючков на рейлинге. */
  weekSpoons: number;
  /** «Второе дыхание»: сколько ложек в неделю прибавили повторы месяца. До первого повтора поля нет. */
  boost?: number;
  forks: number;
  extraHits: number;
  nerves: number;
  maxNerves: number;
  coupons: number;
  /** Ложки, которые отнимет следующий понедельник за энергетики. */
  debt: number;
  carry: number;
  ladleUsed: boolean;
  cells: Problem[][];
  habits: Habit[];
  /** Усиленные привычки, всегда из своих. До первого усиления поля нет. */
  up?: Habit[];
  foods: Food[];
  themes: Theme[];
  boss: Boss | null;
  shop: Shop | null;
  /** Открытые пары, ключ встречи. */
  journal: string[];
  nextId: number;
  mixes: number;
  stats: RunStats;
}

export type Action =
  | { t: 'startDay' }
  | { t: 'hit'; id: number }
  | { t: 'move'; id: number; day: number }
  | { t: 'food'; slot: number; id?: number }
  | { t: 'endDay' }
  | { t: 'hitBoss' }
  | { t: 'endSunday' }
  | { t: 'buy'; offer: number; replace?: number }
  | { t: 'reroll' }
  | { t: 'leaveShop' };

export interface Who { id: number; code: KindCode; day: number }
export interface MeetSide { id: number; code: KindCode; power: number; parts: KindCode[] }
export type HitWith = 'spoon' | 'fork' | 'brunch';

export type GameEvent =
  | ({ t: 'arrive'; power: number; sticker: Sticker | null } & Who)
  | ({ t: 'hit'; from: number; to: number } & Who)
  | ({ t: 'done'; by: 'hit' | 'twomin' | 'food' } & Who)
  | ({ t: 'move'; from: number } & Who)
  | ({ t: 'reveal'; power: number } & Who)
  | ({ t: 'grow'; from: number; to: number } & Who)
  | ({ t: 'melt'; from: number; to: number } & Who)
  | ({ t: 'gone'; from: number } & Who)
  | ({ t: 'gift'; gift: 'nerve' | 'coupons'; amount: number } & Who)
  | ({ t: 'boom'; from: number; to: number } & Who)
  | { t: 'meet'; day: number; key: string; outcome: MeetingOutcome; first: MeetSide; second: MeetSide; isNew: boolean }
  | ({ t: 'merge'; from: number; to: number; parts: KindCode[] } & Who)
  | ({ t: 'fed'; from: number; to: number } & Who)
  | { t: 'food'; food: Food; id?: number }
  | ({ t: 'iced' } & Who)
  | ({ t: 'swap'; was: KindCode; power: number } & Who)
  | { t: 'spoons'; from: number; to: number; why: 'food' | 'warm' }
  /** Итоги года: эти боссы вернулись, каждый половиной силы. */
  | { t: 'year'; bosses: TopBoss[]; power: number }
  | { t: 'boss'; power: number; from: BossPart[] }
  | { t: 'bossHit'; from: number; to: number; with: HitWith }
  | { t: 'firework'; from: number; to: number }
  | { t: 'bossDown'; power: number; exact: boolean }
  | { t: 'bite'; left: number; amount: number }
  | { t: 'coupons'; from: number; to: number; why: 'boss' | 'gift' | 'buy' | 'vacation' }
  | { t: 'nerves'; from: number; to: number; why: 'boss' | 'rest' | 'gift' | 'food' | 'month' | 'vacation' }
  | { t: 'rest' }
  | { t: 'bought'; offer: number; item: Habit | Food; replaced: Habit | Food | null; /** Усилена своя привычка. */ up?: true }
  | { t: 'shelves' }
  | { t: 'week'; week: number }
  | { t: 'month'; month: number }
  /** Отпуск: середина захода. */
  | { t: 'vacation' }
  | { t: 'win' }
  | { t: 'lose' };

export type Refusal =
  | 'phase' | 'tutor' | 'noProblem' | 'notToday' | 'noSpoons' | 'full' | 'badDay' | 'urgent'
  | 'notEmpty' | 'fight' | 'noFood' | 'needTarget' | 'useless' | 'noOffer' | 'noCoupons' | 'needReplace'
  | 'sick' | 'sundayOnly' | 'noBoss';

export interface Result { state: State; events: GameEvent[]; refused?: Refusal }
