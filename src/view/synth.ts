// Синтез звуков. Работает и в игре, и в OfflineAudioContext: так тест меряет громкость.
export type Ctx = BaseAudioContext;
export type Sound =
  | 'magnet' | 'pick' | 'hit' | 'done' | 'grow' | 'melt' | 'leave' | 'formUp' | 'formDown' | 'fuse' | 'boom' | 'refuse'
  | 'door' | 'gift' | 'gulp' | 'tape' | 'egg' | 'coupon' | 'switch' | 'open' | 'close' | 'buy' | 'boss' | 'bossDown' | 'letter' | 'tick';

const PENTA = [0, 2, 4, 7, 9];
export const BOSS_STEPS = 24;
/** Нота удара по боссу: на ступень пентатоники выше за удар, после 24-й держится. */
export const bossNote = (n: number): number => {
  const s = Math.min(BOSS_STEPS, Math.max(1, n)) - 1;
  return 392 * 2 ** ((Math.floor(s / 5) * 12 + PENTA[s % 5]!) / 12);
};
export const talkPitch = (power: number): number => 320 * (90 / 320) ** (Math.min(1, Math.max(0, (power - 1) / 15)));

let noiseCache: { rate: number; buffer: AudioBuffer } | null = null;
function noise(c: Ctx): AudioBuffer {
  if (noiseCache?.rate === c.sampleRate) return noiseCache.buffer;
  const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseCache = { rate: c.sampleRate, buffer };
  return buffer;
}

export class Synth {
  readonly c: Ctx;
  readonly out: AudioNode;
  constructor(c: Ctx, out: AudioNode) { this.c = c; this.out = out; }

  private env(t: number, attack: number, hold: number, release: number, peak: number): GainNode {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    g.connect(this.out);
    return g;
  }
  /** Тон с глиссандо. */
  tone(type: OscillatorType, from: number, to: number, ms: number, peak: number, at = 0, attack = 0.004, filter = 0): void {
    const t = this.c.currentTime + at, d = ms / 1000;
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    const g = this.env(t, attack, 0, d, peak);
    if (filter) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f).connect(g); } else o.connect(g);
    o.start(t); o.stop(t + d + attack + 0.03);
  }
  /** Шум через фильтр. */
  hiss(type: BiquadFilterType, from: number, to: number, ms: number, peak: number, at = 0, q = 1, attack = 0.003): void {
    const t = this.c.currentTime + at, d = ms / 1000;
    const s = this.c.createBufferSource();
    s.buffer = noise(this.c); s.loop = true;
    const f = this.c.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    if (to !== from) f.frequency.exponentialRampToValueAtTime(to, t + d);
    s.connect(f).connect(this.env(t, attack, 0, d, peak));
    s.start(t, Math.random() * 0.8); s.stop(t + d + attack + 0.03);
  }
  private bell(f: number, ms: number, peak: number, at = 0): void {
    this.tone('sine', f, f, ms, peak, at, 0.002);
    this.tone('sine', f * 2.76, f * 2.76, ms * 0.45, peak * 0.3, at, 0.002);
  }

  play(name: Sound, v = 0): void {
    const r = (a: number, b: number): number => a + Math.random() * (b - a);
    switch (name) {
      case 'magnet': {
        const low = 210 * (0.5 ** Math.min(1.4, v / 14));
        this.tone('sine', low * 1.7, low * 0.6, 90, 0.42); this.hiss('lowpass', 2600, 500, 45, 0.3); break;
      }
      case 'pick': this.tone('sine', 420, 760, 60, 0.16); this.hiss('highpass', 3000, 3000, 18, 0.07); break;
      case 'hit': {
        if (v >= 1000) { const f = bossNote(v - 1000); this.bell(f, 260, 0.46); this.tone('triangle', f / 2, f / 2, 120, 0.28); this.hiss('bandpass', 3200, 2400, 28, 0.2); this.tone('sine', 150, 70, 80, 0.3); break; }
        const k = r(0.96, 1.05);
        this.tone('sine', 1400 * k, 1400 * k, 90, 0.5, 0, 0.001); this.tone('sine', 2130 * k, 2130 * k, 80, 0.3, 0, 0.001); this.tone('sine', 190, 90, 70, 0.46); break;
      }
      case 'done': this.tone('sine', 300, 900, 70, 0.34); this.hiss('highpass', 1800, 5200, 90, 0.2); [784, 988, 1175].forEach((f, i) => this.bell(f, 190, 0.13, 0.05 + i * 0.055)); break;
      case 'grow': this.tone('sine', 210 / (1 + v / 40), 430 / (1 + v / 40), 130, 0.26); break;
      case 'melt': this.tone('sine', 480, 200, 150, 0.22); break;
      case 'leave': this.hiss('bandpass', 1500, 380, 380, 0.2, 0, 1.2, 0.06); break;
      case 'formUp': {
        const f = v >= 8 ? 62 : 88;
        for (let i = 0; i < 7; i++) this.tone('sawtooth', f * r(0.94, 1.1), f * 0.8, 52, 0.3, i * 0.042, 0.006, 640);
        this.hiss('bandpass', 420, 240, 300, 0.24, 0, 2); break;
      }
      case 'formDown': for (let i = 0; i < 9; i++) this.tone('triangle', 1500 - i * 125 + r(-70, 70), 1360 - i * 125, 44, 0.15, i * 0.036, 0.004); break;
      case 'fuse': for (let i = 0; i < 12; i++) this.hiss('highpass', r(4200, 6800), 5200, 34, r(0.03, 0.1), i * 0.036); break;
      case 'boom': this.tone('sine', 150, 34, 420, 0.6); this.hiss('lowpass', 2400, 140, 420, 0.5); break;
      case 'refuse': this.tone('sine', 170, 130, 70, 0.26); this.tone('sine', 150, 115, 80, 0.24, 0.09); break;
      case 'door': this.hiss('lowpass', 900, 300, 70, 0.3); this.bell(1318, 340, 0.16, 0.06); this.bell(1046, 420, 0.15, 0.2); break;
      case 'gift': [523, 659, 784, 1046, 1318].forEach((f, i) => this.bell(f, 240, 0.17, i * 0.062)); break;
      case 'gulp': this.tone('sine', 380, 120, 130, 0.42); this.tone('sine', 120, 260, 90, 0.36, 0.14); this.hiss('lowpass', 700, 260, 90, 0.2, 0.02); break;
      case 'tape': for (let i = 0; i < 9; i++) this.hiss('bandpass', 1300 + i * 260, 1900 + i * 260, 26, 0.24, i * 0.026, 2.4); break;
      case 'egg': for (let i = 0; i < 5; i++) this.hiss('highpass', r(1600, 4200), 2600, 20, r(0.16, 0.34), i * 0.022); this.tone('sine', 240, 110, 90, 0.24, 0.05); break;
      case 'coupon': this.hiss('highpass', 5200, 7600, 60, 0.09); this.bell(r(1900, 2300), 90, 0.06, 0.02); break;
      case 'switch': this.hiss('highpass', 2400, 2400, 12, 0.4); this.tone('square', 260, 160, 22, 0.2, 0, 0.001, 1600); this.hiss('highpass', 3400, 3400, 9, 0.22, 0.045); break;
      case 'open': this.tone('sine', 110, 320, 70, 0.4); this.hiss('bandpass', 500, 1500, 90, 0.3, 0, 1.6); this.hiss('bandpass', 700, 320, 520, 0.09, 0.09, 0.8, 0.1); break;
      case 'close': this.hiss('lowpass', 1200, 200, 130, 0.4, 0.3); this.tone('sine', 130, 52, 170, 0.5, 0.3); break;
      case 'buy': this.hiss('highpass', 2600, 2600, 22, 0.24); this.tone('square', 180, 120, 34, 0.18, 0.02, 0.001, 1300); this.bell(1568, 420, 0.22, 0.07); this.bell(2093, 480, 0.2, 0.12); break;
      case 'boss': for (let i = 0; i < 10; i++) this.tone('sine', 96, 52, 90, 0.16 + i * 0.03, i * 0.055); this.hiss('lowpass', 300, 1500, 560, 0.2, 0, 1, 0.3); break;
      case 'bossDown': this.tone('sine', 180, 30, 700, 0.65); this.hiss('lowpass', 3800, 160, 700, 0.55); [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => { this.tone('triangle', f, f, 230, 0.2, 0.42 + i * 0.105); this.bell(f * 2, 200, 0.08, 0.42 + i * 0.105); }); break;
      case 'letter': { const f = 330 * 2 ** ((PENTA[v % 5]! + 12 * Math.min(1, Math.floor(v / 5) * 0.5)) / 12); this.tone('sine', f * 1.5, f, 60, 0.24); this.hiss('lowpass', 1800, 700, 22, 0.16); break; }
      case 'tick': this.hiss('highpass', 3000, 3000, 14, 0.36); this.hiss('highpass', 2200, 2200, 20, 0.28, 0.07); break;
    }
  }

  /** Бормотание: слоги без слов, ниже для сильных. */
  talk(power: number): void {
    const f0 = talkPitch(power), n = 3 + Math.floor(Math.random() * 3);
    const vowels = [[760, 1220], [430, 2000], [500, 900], [330, 2250], [360, 760]];
    let at = 0;
    for (let i = 0; i < n; i++) {
      const d = 0.075 + Math.random() * 0.06, t = this.c.currentTime + at;
      const o = this.c.createOscillator(); o.type = 'sawtooth';
      const f = f0 * (0.9 + Math.random() * 0.3) * (i === n - 1 ? 0.9 : 1);
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (0.88 + Math.random() * 0.26), t + d);
      const v = vowels[Math.floor(Math.random() * vowels.length)]!;
      v.forEach((hz, k) => {
        const b = this.c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = hz * (f0 > 200 ? 1.18 : 0.94); b.Q.value = 6;
        o.connect(b).connect(this.env(t, 0.014, d * 0.35, d * 0.65, k ? 0.24 : 0.42));
      });
      o.start(t); o.stop(t + d + 0.06);
      at += d * 0.95 + (Math.random() < 0.25 ? 0.05 : 0);
    }
  }

  // ---------- фон ----------

  /** Гул холодильника: 55 и 110 Гц. Возвращает, как его выключить. */
  hum(level: number): (fade?: number) => void {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, this.c.currentTime);
    g.gain.exponentialRampToValueAtTime(level, this.c.currentTime + 1.2);
    g.connect(this.out);
    const list = [[55, 0.62], [110, 0.3], [165.4, 0.06]].map(([f, a]) => {
      const o = this.c.createOscillator(), k = this.c.createGain();
      o.frequency.value = f!; k.gain.value = a!; o.connect(k).connect(g); o.start(); return o;
    });
    return (fade = 0.6) => { const t = this.c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, fade / 3); for (const o of list) o.stop(t + fade + 0.2); };
  }

  /** Одна шестнадцатая кухонной перкуссии. mood: день или воскресенье. */
  beat(step: number, at: number, sunday: boolean): void {
    const s = step % 32, r = Math.random;
    // Ложка о чашку, крышка, чашка: негромко и с живым разбросом.
    if (s % 8 === 0) this.tone('sine', 118, 62, 120, sunday ? 0.082 : 0.055, at);
    if (s % 8 === 4) this.hiss('bandpass', 1900, 1300, 60, sunday ? 0.055 : 0.035, at, 1.4);
    if (s % 4 === 2 || (sunday && s % 2 === 1 && r() < 0.35)) { const f = 2300 + r() * 500; this.tone('sine', f, f, 46, 0.016 + r() * 0.01, at, 0.001); }
    if (s === 14 || s === 27) this.bellSoft(1180 + r() * 60, at, 0.022);
    if (sunday) {
      const bass = [55, 55, 65.4, 49][Math.floor(step / 16) % 4]!;
      if ([0, 3, 6, 10, 12].includes(step % 16)) this.tone('triangle', bass * 2, bass * 2, 170, 0.06, at, 0.008, 520);
      if (s % 8 === 6 && r() < 0.5) this.note(step, at, 0.03, 440);
    } else if (s % 8 === 0 && r() < 0.42 || s % 8 === 5 && r() < 0.18) this.note(step, at, 0.034, 330);
  }
  private bellSoft(f: number, at: number, peak: number): void { this.tone('sine', f, f, 240, peak, at, 0.002); this.tone('sine', f * 2.4, f * 2.4, 90, peak * 0.4, at, 0.002); }
  private note(step: number, at: number, peak: number, base: number): void {
    const f = base * 2 ** ((PENTA[Math.floor(Math.random() * 5)]! + (Math.floor(step / 64) % 2 ? -5 : 0)) / 12);
    this.tone('sine', f, f, 620, peak, at, 0.006); this.tone('sine', f * 4, f * 4, 120, peak * 0.2, at, 0.002);
  }
  clock(step: number, at: number): void { const f = step % 2 ? 1500 : 1850; this.hiss('bandpass', f, f, 16, 0.075, at, 5); this.tone('sine', f / 2, f / 2, 18, 0.018, at, 0.001); }
}
