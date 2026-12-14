import { requestInputSchema } from "../../../src/lib/documente/schema";
import { HttpError, json, readJson } from "../http";
import type { Env } from "../index";
import { hit } from "../ratelimit";
import { verifyTurnstile } from "../turnstile";

const MAX_BODY = 32 * 1024;

export async function createRequest(req: Request, env: Env): Promise<Response> {
  const ip = req.headers.get("CF-Connecting-IP");
  if (!(await hit(env, `request:${ip ?? "unknown"}`, 3600, 5))) {
    throw new HttpError(429, "prea_multe", "Prea multe cereri. Încearcă din nou peste o oră.");
  }

  const parsed = requestInputSchema.safeParse(await readJson<unknown>(req, MAX_BODY));
  if (!parsed.success) throw new HttpError(400, "invalid", "Datele trimise nu sunt valide.");
  const d = parsed.data;

  if (!(await verifyTurnstile(d.turnstileToken, ip, env.TURNSTILE_SECRET))) {
    throw new HttpError(403, "turnstile", "Verificarea anti-spam a eșuat. Reîncarcă pagina și încearcă din nou.");
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO requests (id, created_at, property_slug, property_title, kind, name, phone, email, message, consent_at, ip, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?2, ?10, 'nou')`,
    ).bind(id, now, d.propertySlug, d.propertyTitle, d.kind, d.nume, d.telefon, d.email, d.mesaj || null, ip),
    env.DB.prepare(`INSERT INTO events (request_id, type, at) VALUES (?1, 'request_received', ?2)`).bind(id, now),
  ]);
  return json({ ok: true }, 201);
}
