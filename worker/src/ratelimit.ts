import type { Env } from "./index";

/** Fixed-window counter in D1. Returns true while the call is within `max` for the current window. */
export async function hit(env: Pick<Env, "DB">, key: string, windowSec: number, max: number): Promise<boolean> {
  const windowStart = Math.floor(Date.now() / 1000 / windowSec) * windowSec;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
     RETURNING count`,
  )
    .bind(key, windowStart)
    .first<{ count: number }>();
  return (row?.count ?? 1) <= max;
}
