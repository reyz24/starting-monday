// Звук. Наполняется на этапе 5; экран уже зовет его в нужных местах.
export type Sound =
  | 'magnet' | 'pick' | 'hit' | 'done' | 'grow' | 'melt' | 'leave' | 'formUp' | 'formDown' | 'fuse' | 'boom' | 'refuse'
  | 'door' | 'gift' | 'gulp' | 'tape' | 'egg' | 'coupon' | 'switch' | 'open' | 'close' | 'buy' | 'boss' | 'bossDown' | 'letter' | 'marker' | 'tick';
export const sfx = {
  play(_name: Sound, _value = 0): void {},
  talk(_power: number): void {},
};
