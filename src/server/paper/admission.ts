import type { Result } from '../../trading/types.ts';

// Keep requests for one account from occupying every connection waiting for
// the same row lock. PostgreSQL still serializes other processes and the worker.
type Lane = {
  tail: Promise<void>;
  requests: Map<string, Promise<Result>>;
};
const lanes = new Map<string, Lane>();
let outstanding = 0;
export class Busy extends Error {}

export function enqueue(account: string, request: string, run: () => Promise<Result>) {
  const lane: Lane = lanes.get(account) ?? { tail: Promise.resolve(), requests: new Map() };
  const retry = lane.requests.get(request);
  if (retry) return retry;
  if (outstanding >= 2048 || lane.requests.size >= 128) throw new Busy();
  outstanding++;
  lanes.set(account, lane);
  const deadline = performance.now() + 5000;
  const task = lane.tail.then(() => {
    if (performance.now() > deadline) throw new Busy();
    return run();
  });
  lane.requests.set(request, task);
  const release = () => {
    outstanding--;
    lane.requests.delete(request);
    if (!lane.requests.size) lanes.delete(account);
  };
  // A rejected mutation must not poison subsequent commands.
  lane.tail = task.then(release, release);
  return task;
}
