// An unhealthy feed must not take cancellation, history or sign-out offline.
// Collapse probe bursts into one bounded query. No financial data in responses.
export function health(client, mode, sqlite) {
  const auth = sqlite.prepare('SELECT 1 FROM session LIMIT 1');
  let until = 0,
    pending;
  async function probe() {
    auth.get();
    const [status] = await client`
      select (s.source=${mode}
        and f.frame->>'source'=${mode}
        and clock_timestamp()-s.completed_at between interval '-5 seconds' and interval '12 seconds'
        and extract(epoch from clock_timestamp())*1000-s.frame_time between -5000 and 12000
        and not coalesce((f.frame->>'paused')::boolean,false)
      ) as healthy from paper_worker_status s join market_frame f using(id) where s.id=1`;
    return { ready: true, market: !!status?.healthy };
  }
  return async (path) => {
    if (path === '/livez') return true;
    if (!pending || Date.now() >= until) {
      until = Date.now() + 1000;
      pending = probe().catch(() => ({ ready: false, market: false }));
    }
    const state = await pending;
    return path === '/readyz' ? state.ready : state.market;
  };
}
