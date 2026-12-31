// Раскладывает задания по потокам: файл с заданиями сам себе и главный, и рабочий.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

/** В рабочем потоке отвечает на задания; в главном ничего не делает. */
export function serve<J, R>(work: (job: J) => R): void {
  if (!isMainThread) parentPort!.on('message', (m: { index: number; job: J }) => parentPort!.postMessage({ index: m.index, result: work(m.job) }));
}

export async function spread<J, R>(url: string, jobs: readonly J[]): Promise<R[]> {
  const out: R[] = new Array(jobs.length);
  let next = 0;
  // На большой машине оставляем место другим, на маленькой, как в GitHub Actions, занимаем все.
  const cores = availableParallelism();
  const threads = Math.max(1, Math.min(jobs.length, cores > 8 ? cores - 4 : cores));
  await Promise.all(Array.from({ length: threads }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(url));
    const give = (): void => {
      if (next >= jobs.length) { void w.terminate().then(() => resolve()); return; }
      const index = next++;
      w.postMessage({ index, job: jobs[index]! });
    };
    w.on('message', (m: { index: number; result: R }) => { out[m.index] = m.result; give(); });
    w.on('error', reject);
    give();
  })));
  return out;
}
