import { error, HttpError, withCors } from "./http";
import { adminRoute } from "./routes/admin";
import { uploadRoute } from "./routes/collections";
import { createRequest } from "./routes/requests";
import { getSign, getSignDocument, getSignFile, postSign } from "./routes/sign";

export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ALLOWED_ORIGINS: string;
  PEPPER: string;
  ADMIN_PASSWORD_SHA256: string;
  TURNSTILE_SECRET: string;
}

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  if (url.pathname === "/requests") {
    if (req.method !== "POST") return error(405, "method_not_allowed", "Metodă nepermisă.");
    return createRequest(req, env);
  }
  if (url.pathname.startsWith("/admin/")) return adminRoute(req, env, url);
  if (url.pathname.startsWith("/upload/")) return uploadRoute(req, env, url);
  if (url.pathname.startsWith("/sign/")) {
    const [token, sub, ...rest] = url.pathname.slice("/sign/".length).split("/");
    if (rest.length === 0 && sub === undefined) {
      if (req.method === "GET") return getSign(env, token);
      if (req.method === "POST") return postSign(req, env, token);
      return error(405, "method_not_allowed", "Metodă nepermisă.");
    }
    if (rest.length === 0 && sub === "document") {
      return req.method === "GET" ? getSignDocument(env, token) : error(405, "method_not_allowed", "Metodă nepermisă.");
    }
    if (rest.length === 0 && sub === "file") {
      return req.method === "GET" ? getSignFile(env, token) : error(405, "method_not_allowed", "Metodă nepermisă.");
    }
  }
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
