import type { Result } from '../../trading/types.ts';

// One in-flight transaction per account per process. PostgreSQL remains the
// authority across workers. A Map preserves FIFO and lets queued work expire
// without waiting for the lock holder or retaining an abandoned promise chain.
type Job = { result: Promise<Result>; start: () => void };
type Lane = Map<string | symbol, Job>;
const lanes = new Map<string, Lane>();
let outstanding = 0;
export class Busy extends Error {}

export function enqueue(account: string, request: string | symbol, run: () => Promise<Result>) {
  const lane: Lane = lanes.get(account) ?? new Map();
  const retry = lane.get(request);
  if (retry) return retry.result;
  if (outstanding >= 2048 || lane.size >= 128) throw new Busy();

  const { promise, resolve, reject } = Promise.withResolvers<Result>();
  const deadline = performance.now() + 5000;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function remove() {
    outstanding--;
    lane.delete(request);
    if (!lane.size) lanes.delete(account);
  }

  async function start() {
    // Never time out an executing transaction with an ambiguous commit.
    clearTimeout(timer);
    try {
      if (performance.now() >= deadline) throw new Busy();
      resolve(await run());
    } catch (error) {
      reject(error);
    } finally {
      remove();
      lane.values().next().value?.start();
    }
  }

  outstanding++;
  lanes.set(account, lane);
  lane.set(request, { result: promise, start });
  if (lane.size === 1) void start();
  else
    timer = setTimeout(() => {
      remove();
      reject(new Busy());
    }, 5000);
  return promise;
}
