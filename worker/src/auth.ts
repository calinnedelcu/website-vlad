import { sha256Hex } from "../../src/lib/documente/canonical";
import { hashToken, newToken, timingSafeEqualHex } from "./crypto";
import { error, HttpError, json, readJson } from "./http";
import type { Env } from "./index";
import { hit } from "./ratelimit";

const SESSION_MS = 30 * 86400_000;
const FAIL_WINDOW_SEC = 15 * 60;
const MAX_FAILS = 5;
const LOCK_SEC = 3600;

const lockKey = (ip: string) => `loginlock:${ip}`;

async function isLocked(env: Env, ip: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 AS locked FROM rate_limits WHERE key = ?1 AND window_start > ?2")
    .bind(lockKey(ip), Math.floor(Date.now() / 1000))
    .first();
  return row !== null;
}

/** The lock is a rate_limits row whose window_start is the unlock time (epoch seconds). */
async function lock(env: Env, ip: string): Promise<void> {
  await env.DB.prepare("INSERT OR IGNORE INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)")
    .bind(lockKey(ip), Math.floor(Date.now() / 1000) + LOCK_SEC)
    .run();
}

export async function login(req: Request, env: Env): Promise<Response> {
  const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
  if (await isLocked(env, ip)) {
    throw new HttpError(429, "prea_multe", "Prea multe încercări. Încearcă din nou peste o oră.");
  }
  const body = await readJson<{ password?: unknown }>(req, 1024);
  const password = typeof body?.password === "string" ? body.password : "";
  const ok = timingSafeEqualHex(await sha256Hex(password), (env.ADMIN_PASSWORD_SHA256 ?? "").toLowerCase());
  if (!ok) {
    // hit() is true while count <= max, so the 5th failure (count 5 > 4) is the one that locks.
    if (!(await hit(env, `loginfail:${ip}`, FAIL_WINDOW_SEC, MAX_FAILS - 1))) await lock(env, ip);
    throw new HttpError(401, "parola_gresita", "Parolă greșită.");
  }
  const token = newToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MS).toISOString();
  await env.DB.prepare("INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?1, ?2, ?3)")
    .bind(await hashToken(token, env.PEPPER), now.toISOString(), expiresAt)
    .run();
  return json({ token, expiresAt });
}

function bearer(req: Request): string | null {
  const m = /^Bearer (\S+)$/.exec(req.headers.get("Authorization") ?? "");
  return m ? m[1] : null;
}

/** Null when the request carries a valid admin session; otherwise a 401 response. */
export async function requireAdmin(req: Request, env: Env): Promise<Response | null> {
  const token = bearer(req);
  if (token) {
    const row = await env.DB.prepare("SELECT 1 AS ok FROM sessions WHERE token_hash = ?1 AND expires_at > ?2")
      .bind(await hashToken(token, env.PEPPER), new Date().toISOString())
      .first();
    if (row) return null;
  }
  return error(401, "neautentificat", "Autentificare necesară.");
}

export async function logout(req: Request, env: Env): Promise<Response> {
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?1")
    .bind(await hashToken(bearer(req)!, env.PEPPER))
    .run();
  return new Response(null, { status: 204 });
}
