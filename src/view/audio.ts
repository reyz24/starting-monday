// Звук: включается первым щелчком, молчит в свернутой вкладке, ничего не копит.
import { BOSS_STEPS, Synth, bossNote, type Sound } from './synth.ts';
import { clock } from './juice.ts';

export type { Sound } from './synth.ts';
export type Mood = 'day' | 'night' | 'sunday' | 'off';
declare const __VOICE__: boolean;

const MAX_VOICES = 14;
const TEMPO: Record<Mood, number> = { day: 84, night: 60, sunday: 110, off: 0 };

class Player {
  ctx: AudioContext | null = null;
  private synth: Synth | null = null;
  private music: Synth | null = null;
  private gains: { sound: GainNode; music: GainNode; master: GainNode } | null = null;
  private volume = { sound: 0.8, music: 0.6 };
  muted = false;
  private mood: Mood = 'off';
  private stopHum: ((fade?: number) => void) | null = null;
  private step = 0;
  private nextAt = 0;
  /** Когда закончатся недавние звуки: больше четырнадцати разом не играем. */
  private recent: number[] = [];
  private readonly last = new Map<string, number>();
  /** Сколько звуков сыграно и какими нотами били босса: для тестов. */
  readonly log: { count: number; notes: number[] } = { count: 0, notes: [] };
  private voice: AudioBuffer[] = [];

  /** Первое действие игрока: раньше браузер звук не разрешает. */
  unlock(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const c = new AudioContext();
      const master = c.createGain(), limit = c.createDynamicsCompressor(), sound = c.createGain(), music = c.createGain();
      limit.threshold.value = -10; limit.ratio.value = 6;
      sound.connect(limit); music.connect(limit); limit.connect(master).connect(c.destination);
      this.ctx = c;
      this.gains = { sound, music, master };
      this.synth = new Synth(c, sound);
      this.music = new Synth(c, music);
      this.level();
      const m = this.mood; this.mood = 'off'; this.setMood(m);
      if (__VOICE__) void this.loadVoice(c);
    } catch { /* без звука играть тоже можно */ }
  }
  private get ready(): boolean { return !!this.ctx && this.ctx.state === 'running' && !document.hidden && !clock.rush; }

  volumes(sound: number, music: number): void { this.volume = { sound, music }; this.level(); }
  toggle(): boolean { this.muted = !this.muted; this.level(); return this.muted; }
  private level(): void {
    if (!this.gains || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.gains.sound.gain.setTargetAtTime(this.volume.sound ** 1.6 * 0.95, t, 0.03);
    this.gains.music.gain.setTargetAtTime(this.volume.music ** 1.6 * 0.95, t, 0.05);
    this.gains.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02);
  }

  /** Можно ли занять голос: одинаковые звуки не чаще раза в 24 мс. */
  private free(name: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.last.get(name) ?? -1e9) < 24) return false;
    this.recent = this.recent.filter((t) => t > now);
    if (this.recent.length >= MAX_VOICES) return false;
    this.last.set(name, now);
    this.recent.push(now + ms);
    return true;
  }

  play(name: Sound, value = 0): void {
    if (!this.ready || !this.free(name, 180)) return;
    this.log.count++;
    if (name === 'hit' && value >= 1000) this.log.notes.push(Math.round(bossNote(Math.min(BOSS_STEPS, value - 1000))));
    this.synth!.play(name, value);
  }
  talk(power: number): void {
    if (!this.ready || !this.free('talk', 500)) return;
    this.log.count++;
    if (this.voice.length) this.speak(power); else this.synth!.talk(power);
  }

  setMood(m: Mood): void {
    if (m === this.mood) return;
    this.mood = m;
    this.stopHum?.(); this.stopHum = null;
    if (!this.ctx || !this.music || m === 'off') return;
    this.stopHum = this.music.hum(m === 'night' ? 0.06 : 0.036);
    this.step = 0;
    this.nextAt = this.ctx.currentTime + 0.25;
  }
  /** Зовется каждый кадр: раскладывает ближайшие 120 мс фона. В свернутой вкладке кадров нет, поэтому фон не копится. */
  update(): void {
    if (!this.ready || this.mood === 'off') return;
    const c = this.ctx!;
    if (this.nextAt < c.currentTime) this.nextAt = c.currentTime + 0.05;
    const len = this.mood === 'night' ? 1 : 60 / TEMPO[this.mood] / 4;
    while (this.nextAt < c.currentTime + 0.12) {
      const at = this.nextAt - c.currentTime;
      if (this.mood === 'night') this.music!.clock(this.step, at);
      else this.music!.beat(this.step, at, this.mood === 'sunday');
      this.step++;
      this.nextAt += len;
    }
  }
  sleep(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend(); else void this.ctx.resume();
  }

  // ---------- голос Саши ----------

  /** Если в public/audio лежит voice.mp3, режем запись на слоги по паузам. */
  private async loadVoice(c: AudioContext): Promise<void> {
    try {
      const b = await c.decodeAudioData(await (await fetch(`${import.meta.env.BASE_URL}audio/voice.mp3`)).arrayBuffer());
      const d = b.getChannelData(0), win = Math.floor(b.sampleRate * 0.01);
      const loud: number[] = [];
      for (let i = 0; i + win < d.length; i += win) { let s = 0; for (let k = 0; k < win; k++) s += d[i + k]! ** 2; loud.push(Math.sqrt(s / win)); }
      const gate = Math.max(...loud) * 0.18;
      for (let i = 0; i < loud.length; i++) {
        if (loud[i]! < gate) continue;
        let e = i;
        while (e < loud.length && loud[e]! >= gate && e - i < 26) e++;
        if (e - i >= 5) {
          const len = (e - i) * win, part = c.createBuffer(1, len, b.sampleRate), o = part.getChannelData(0);
          for (let k = 0; k < len; k++) o[k] = d[i * win + k]! * Math.min(1, k / 200, (len - k) / 400);
          this.voice.push(part);
        }
        i = e;
      }
    } catch { this.voice = []; }
  }
  private speak(power: number): void {
    const c = this.ctx!, n = 3 + Math.floor(Math.random() * 3);
    let t = c.currentTime;
    for (let i = 0; i < n; i++) {
      const s = c.createBufferSource();
      s.buffer = this.voice[Math.floor(Math.random() * this.voice.length)]!;
      s.playbackRate.value = 1.55 * (0.62 / 1.55) ** Math.min(1, (power - 1) / 15) * (0.94 + Math.random() * 0.12);
      s.connect(this.gains!.sound); s.start(t);
      t += (s.buffer.duration / s.playbackRate.value) * 0.9;
    }
  }
}
export const sfx = new Player();

/** Громкость фона и ударов в децибелах, посчитанная без колонок. */
export async function loudness(): Promise<{ hit: number; boss: number; day: number; sunday: number; night: number }> {
  const measure = async (seconds: number, fill: (s: Synth) => void, window: number): Promise<number> => {
    const c = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100);
    fill(new Synth(c, c.destination));
    const d = (await c.startRendering()).getChannelData(0);
    // Самое громкое окно: удар короткий, средняя громкость его бы занизила.
    const w = Math.floor(44100 * window);
    let best = 0;
    for (let i = 0; i + w <= d.length; i += w) { let s = 0; for (let k = 0; k < w; k++) s += d[i + k]! ** 2; best = Math.max(best, s / w); }
    return 10 * Math.log10(best + 1e-12);
  };
  const music = (sunday: boolean) => (s: Synth): void => { s.hum(0.036); const len = 60 / (sunday ? 110 : 84) / 4; for (let i = 0; i * len < 11; i++) s.beat(i, i * len, sunday); };
  const [hit, boss, day, sunday, night] = await Promise.all([
    measure(0.4, (s) => s.play('hit', 3), 0.05), measure(0.4, (s) => s.play('hit', 1004), 0.05),
    measure(12, music(false), 0.05), measure(12, music(true), 0.05), measure(6, (s) => { s.hum(0.06); for (let i = 0; i < 5; i++) s.clock(i, i); }, 0.05),
  ]);
  return { hit, boss, day, sunday, night };
}
