import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { assets, periods } from '../../trading/catalog.ts';
import { revision } from '../../server/paper/revisions.ts';
import { Busy } from '../../server/paper/admission.ts';
import { admit } from '../../server/paper/limits.ts';
import { auth } from '../../server/auth.ts';
import { db } from '../../server/paper/db.ts';
import { accountRequest, latest } from '../../server/paper/accounts.ts';
import { accountSchema, bodySchema, Invalid } from '../../server/paper/validation.ts';
import { candles, history, since, timeline } from '../../server/paper/history.ts';

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
async function readBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw new Invalid('Expected JSON.');
  const decoder = new TextDecoder();
  let size = 0,
    text = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 24000) {
      await reader.cancel();
      throw new Invalid('Request too large.');
    }
    text += decoder.decode(value, { stream: true });
  }
  return bodySchema.parse(JSON.parse(text + decoder.decode()));
}
async function handle(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session || req.headers.get('x-paper-user') !== session.user.id)
      return json({ error: 'Sign in again to continue.' }, 401);
    const owner = session.user.id;
    const origin = req.headers.get('origin');
    if (
      (origin &&
        origin !== new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:8081').origin) ||
      req.headers.get('sec-fetch-site') === 'cross-site'
    )
      return json({ error: 'Untrusted origin.' }, 403);
    if (!admit(owner, req.method === 'POST' ? 2 : 1)) return limited();
    if (req.method === 'POST') {
      if (
        req.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
        Number(req.headers.get('content-length')) > 24000
      )
        return json({ error: 'Invalid request.' }, 400);
      const { account, legacy, action, compact } = await readBody(req);
      return json(await accountRequest(owner, account, legacy, action, compact));
    }
    const params = new URL(req.url).searchParams;
    const account = accountSchema.parse(params.get('account'));
    const [row] = await db.execute<{ id: string }>(
      sql`select id from paper_account where owner=${owner} and name=${account}`,
    );
    if (!row) return json({ error: 'Open this portfolio first.' }, 404);
    const type = params.get('type');
    if (type === 'stream') {
      const slot = admit(owner, 2, true);
      return slot ? stream(req, row.id, owner, slot.release) : limited();
    }
    if (type === 'history') {
      const offset = z.coerce.number().int().nonnegative().parse(params.get('offset'));
      const legacy =
        offset === 0
          ? await db.execute(
              sql`select fill from legacy_fill where account=${row.id} order by ordinal`,
            )
          : [];
      const orderId = z
        .string()
        .regex(/^[a-zA-Z0-9-]{12,110}$/)
        .nullable()
        .parse(params.get('orderId'));
      const [order] = orderId
        ? await db.execute(
            sql`select ticket from paper_order where account=${row.id} and id=${orderId}`,
          )
        : [];
      return json({
        ticket: order?.ticket,
        ...(await history(db, row.id, offset, orderId ?? undefined)),
        legacy: legacy.map((x) => x.fill),
      });
    }
    const range = z.enum(periods).parse(params.get('range'));
    const symbol = params.get('symbol');
    if (symbol) {
      const asset = assets.find((a) => a.ticker === symbol);
      if (!asset) throw new Invalid('Unknown instrument.');
      const f = await latest();
      return json(await candles(symbol, f.source, since(range, f.clock, asset.crypto), f.clock));
    }
    return json(await timeline(row.id, since(range, Date.now(), account === 'Crypto')));
  } catch (error) {
    if (error instanceof Busy) return limited();
    if (error instanceof Invalid) return json({ error: error.message }, 422);
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return json({ error: 'Invalid portfolio request.' }, 400);
    console.error('Paper API failed', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'Your portfolio is temporarily unavailable. Try again shortly.' }, 503);
  }
}

let cache: Promise<string> | undefined;
let validUntil = 0;
async function batch() {
  if (cache && validUntil > Date.now()) return cache;
  validUntil = Date.now() + 700;
  cache = (async () => {
    const frame = await latest();
    const bars = await db.execute<{
      symbol: string;
      prices: number[];
    }>(sql`select i.symbol,array_agg(b.close::float8 order by time) as prices from instrument i cross join lateral
      (select time,close from market_bar where symbol=i.symbol and source=${frame.source} and time>=${frame.clock - 86400000} and time<=${frame.clock} order by time desc limit 42) b group by i.symbol`);
    for (const b of bars) frame.quotes[b.symbol].spark = b.prices;
    return JSON.stringify(frame);
  })();
  return cache;
}

function limited() {
  return Response.json(
    { error: 'Too many requests. Try again shortly.' },
    { status: 429, headers: { 'Retry-After': '5', 'Cache-Control': 'private, no-store' } },
  );
}
function stream(req: Request, id: string, owner: string, release: () => void) {
  const encode = new TextEncoder();
  let stopped = false;
  const end = Date.now() + 25000;
  const body = new ReadableStream({
    async pull(controller) {
      try {
        if (
          stopped ||
          req.signal.aborted ||
          Date.now() > end ||
          (await auth.api.getSession({ headers: req.headers }))?.user.id !== owner
        ) {
          release();
          controller.close();
          return;
        }
        const [frame, version] = await Promise.all([batch(), revision(id)]);
        if (!stopped && !req.signal.aborted)
          controller.enqueue(
            encode.encode(`data: {"frame":${frame},"revision":${JSON.stringify(version)}}\n\n`),
          );
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (error) {
        release();
        controller.error(error);
      }
    },
    cancel() {
      release();
      stopped = true;
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'private, no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
export const GET = handle;
export const POST = handle;
