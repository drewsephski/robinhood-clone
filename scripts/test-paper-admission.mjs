import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Busy, enqueue } from '../src/server/paper/admission.ts';

test('concurrent retries share one execution only until completion', async () => {
  let calls = 0;
  const send = () => enqueue('book', 'buy', async () => ++calls);
  assert.deepEqual(await Promise.all([send(), send(), send()]), [1, 1, 1]);
  assert.equal(await send(), 2);
});

test('same-book operations stay in order after failure while other users progress', async () => {
  const gate = Promise.withResolvers();
  const sequence = [];
  const first = enqueue('owner-1', 'first', async () => {
    await gate.promise;
    sequence.push(1);
    throw Error('rolled back');
  });
  const second = enqueue('owner-1', 'second', async () => sequence.push(2));
  await enqueue('owner-2', 'first', async () => sequence.push(0));
  assert.deepEqual(sequence, [0]);
  gate.resolve();
  await assert.rejects(first, /rolled back/);
  await second;
  assert.deepEqual(sequence, [0, 1, 2]);
});

test('an oversized backlog sheds new work but accepts existing retries and recovers', async () => {
  const gate = Promise.withResolvers();
  const batch = Array.from({ length: 128 }, (_, i) =>
    enqueue('busy', String(i), () => gate.promise),
  );
  assert.throws(() => enqueue('busy', 'overflow', async () => 0), Busy);
  assert.equal(
    batch[0],
    enqueue('busy', '0', async () => 1),
  );
  gate.resolve(2);
  await Promise.all(batch);
  assert.equal(await enqueue('busy', 'overflow', async () => 3), 3);
});

test('expired waiters are rejected while the writer is blocked and never execute', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gate = Promise.withResolvers();
  const first = enqueue('slow', 'first', () => gate.promise);
  let calls = 0;
  const expired = enqueue('slow', 'cancel', async () => ++calls);
  t.mock.timers.tick(5000);
  await assert.rejects(expired, Busy);
  const retry = enqueue('slow', 'cancel', async () => ++calls);
  gate.resolve(42);
  assert.equal(await first, 42);
  assert.equal(await retry, 1);
  assert.equal(calls, 1);
});

test('many distinct owners share a bounded process budget', async () => {
  const gate = Promise.withResolvers();
  const batch = Array.from({ length: 2048 }, (_, i) =>
    enqueue('owner' + i, 'k', () => gate.promise),
  );
  assert.throws(() => enqueue('last', 'k', async () => 1), Busy);
  gate.resolve(1);
  await Promise.all(batch);
  assert.equal(await enqueue('last', 'k', async () => 1), 1);
});
