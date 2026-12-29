// Раскладывает заходы по потокам: полный прогон занимает около минуты.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import type { FridgeCode } from '../core/types.ts';
import { playRun, type Report, type Seen } from './play.ts';
import type { Style } from './styles.ts';

export interface Job { style: Style; seed: number; fridge: FridgeCode; calm?: boolean; /** Заходов подряд с общим журналом. */ chain?: number }

function runJob(j: Job): Report[] {
  const out: Report[] = [];
  const seen: Seen = new Set();
  let journal: string[] = [];
  for (let i = 0; i < (j.chain ?? 1); i++) {
    const r = playRun(j.style, j.seed * 31 + i * 7717, j.fridge, { calm: !!j.calm, journal, scripted: !!j.chain && i === 0 }, seen);
    journal = r.journal;
    out.push(r);
  }
  return out;
}

if (!isMainThread) parentPort!.on('message', (m: { index: number; job: Job }) => parentPort!.postMessage({ index: m.index, reports: runJob(m.job) }));

export async function runAll(jobs: Job[]): Promise<Report[][]> {
  const out: Report[][] = new Array(jobs.length);
  let next = 0;
  const threads = Math.max(1, Math.min(jobs.length, availableParallelism() - 4));
  await Promise.all(Array.from({ length: threads }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url));
    const give = (): void => {
      if (next >= jobs.length) { void w.terminate().then(() => resolve()); return; }
      const index = next++;
      w.postMessage({ index, job: jobs[index]! });
    };
    w.on('message', (m: { index: number; reports: Report[] }) => { out[m.index] = m.reports; give(); });
    w.on('error', reject);
    give();
  })));
  return out;
}
