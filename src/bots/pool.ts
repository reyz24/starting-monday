// Раскладывает заходы по потокам: полный прогон занимает около минуты.
import type { FridgeCode } from '../core/types.ts';
import { playRun, type Report, type Seen } from './play.ts';
import type { Style } from './styles.ts';
import { serve, spread } from './threads.ts';

export interface Job { style: Style; seed: number; fridge: FridgeCode; calm?: boolean; /** Заходов подряд с общим журналом. */ chain?: number; /** После поражения начинает месяц заново, столько раз. */ stubborn?: number }

function runJob(j: Job): Report[] {
  const out: Report[] = [];
  const seen: Seen = new Set();
  let journal: string[] = [];
  for (let i = 0; i < (j.chain ?? 1); i++) {
    const r = playRun(j.style, j.seed * 31 + i * 7717, j.fridge, { calm: !!j.calm, journal, scripted: !!j.chain && i === 0 }, seen, j.stubborn);
    journal = r.journal;
    out.push(r);
  }
  return out;
}

serve(runJob);
export const runAll = (jobs: Job[]): Promise<Report[][]> => spread(import.meta.url, jobs);
