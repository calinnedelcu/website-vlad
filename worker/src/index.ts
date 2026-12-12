import { error, HttpError, withCors } from "./http";

export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ALLOWED_ORIGINS: string;
  PEPPER: string;
  ADMIN_PASSWORD_SHA256: string;
  TURNSTILE_SECRET: string;
}

async function route(_req: Request, _env: Env, _url: URL): Promise<Response> {
  return error(404, "not_found", "Resursa nu există.");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") return withCors(req, new Response(null, { status: 204 }), env);
    let res: Response;
    try {
      res = await route(req, env, new URL(req.url));
    } catch (e) {
      if (e instanceof HttpError) res = error(e.status, e.code, e.mesaj);
      else {
        console.error(e);
        res = error(500, "internal", "Eroare internă.");
      }
    }
    return withCors(req, res, env);
  },
} satisfies ExportedHandler<Env>;
