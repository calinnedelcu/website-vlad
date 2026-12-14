import type { Env } from "./index";

const KEEP_SEC = 24 * 3600;

/**
 * Fixed-window counter in D1. Returns true while the call is within `max` for the current window.
 * Times are epoch seconds. A login lock row stores its unlock time in `window_start` (see auth.ts), so
 * "window_start older than 24 h" removes expired counters and expired locks, never an active lock.
 * The purge rides on this write, so IP addresses do not pile up (no cron needed).
 */
export async function hit(env: Pick<Env, "DB">, key: string, windowSec: number, max: number): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / windowSec) * windowSec;
  const [row] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
       RETURNING count`,
    ).bind(key, windowStart),
    env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?1").bind(now - KEEP_SEC),
  ]);
  return ((row.results[0] as { count: number } | undefined)?.count ?? 1) <= max;
}
