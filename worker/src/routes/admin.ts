import { z } from "zod";
import type { RequestRow } from "../../../src/lib/documente/api-types";
import { login, logout, requireAdmin } from "../auth";
import { error, HttpError, json, readJson } from "../http";
import type { Env } from "../index";
import {
  cancelDocument,
  createDocument,
  deleteDocument,
  documentDetail,
  listDocuments,
  regenerateLink,
  uploadContractFile,
} from "./admin-documents";
import { adminCollections } from "./collections";
import { loadAgencyLink, signAs } from "./sign";

type Row = Record<string, string | null>;

const toRequest = (r: Row): RequestRow =>
  ({
    id: r.id,
    createdAt: r.created_at,
    propertySlug: r.property_slug,
    propertyTitle: r.property_title,
    kind: r.kind,
    name: r.name,
    phone: r.phone,
    email: r.email,
    message: r.message,
    consentAt: r.consent_at,
    status: r.status,
    documentId: r.document_id,
  }) as RequestRow;

async function listRequests(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare("SELECT * FROM requests ORDER BY created_at DESC, id").all<Row>();
  return json({ requests: results.map(toRequest) });
}

async function patchRequest(req: Request, env: Env, id: string): Promise<Response> {
  const parsed = z.object({ status: z.enum(["nou", "preluat", "respins"]) }).safeParse(await readJson<unknown>(req, 1024));
  if (!parsed.success) throw new HttpError(400, "invalid", "Status invalid.");
  const now = new Date().toISOString();
  const [res] = await env.DB.batch([
    env.DB.prepare("UPDATE requests SET status = ?2 WHERE id = ?1").bind(id, parsed.data.status),
    env.DB.prepare(
      `INSERT INTO events (request_id, type, at, meta)
       SELECT id, 'request_updated', ?2, ?3 FROM requests WHERE id = ?1`,
    ).bind(id, now, JSON.stringify({ status: parsed.data.status })),
  ]);
  if (!res.meta.changes) throw new HttpError(404, "not_found", "Cererea nu există.");
  return json({ ok: true });
}

async function deleteRequest(env: Env, id: string): Promise<Response> {
  const exists = await env.DB.prepare("SELECT 1 AS ok FROM requests WHERE id = ?1").bind(id).first();
  if (!exists) throw new HttpError(404, "not_found", "Cererea nu există.");
  await env.DB.batch([
    env.DB.prepare("UPDATE documents SET request_id = NULL WHERE request_id = ?1").bind(id),
    env.DB.prepare("DELETE FROM events WHERE request_id = ?1").bind(id),
    env.DB.prepare("DELETE FROM requests WHERE id = ?1").bind(id),
    env.DB.prepare("INSERT INTO events (type, at, meta) VALUES ('deleted', ?1, ?2)").bind(
      new Date().toISOString(),
      JSON.stringify({ requestId: id }),
    ),
  ]);
  return new Response(null, { status: 204 });
}

async function getFile(env: Env, key: string): Promise<Response> {
  const obj = await env.FILES.get(key);
  if (!obj) throw new HttpError(404, "not_found", "Fișierul nu există.");
  return new Response(obj.body, {
    headers: { "Content-Type": key.startsWith("contracts/") ? "application/pdf" : "image/png", "Cache-Control": "private, no-store" },
  });
}

const notAllowed = () => error(405, "method_not_allowed", "Metodă nepermisă.");

/** Routes under /admin/. Everything but login needs a valid session. */
export async function adminRoute(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.slice("/admin/".length);
  const m = req.method;

  if (path === "login") return m === "POST" ? login(req, env) : notAllowed();

  const denied = await requireAdmin(req, env);
  if (denied) return denied;

  if (path === "logout") return m === "POST" ? logout(req, env) : notAllowed();
  if (path.startsWith("files/")) {
    if (m !== "GET") return notAllowed();
    return getFile(env, decodeURIComponent(path.slice("files/".length)));
  }

  const seg = path.split("/");
  if (seg[0] === "requests") {
    if (seg.length === 1) return m === "GET" ? listRequests(env) : notAllowed();
    if (seg.length === 2) {
      if (m === "PATCH") return patchRequest(req, env, seg[1]);
      if (m === "DELETE") return deleteRequest(env, seg[1]);
      return notAllowed();
    }
  }
  if (seg[0] === "collections") return adminCollections(req, env, seg.slice(1));
  if (seg[0] === "documents") {
    if (seg.length === 1) {
      if (m === "POST") return createDocument(req, env);
      if (m === "GET") return listDocuments(env, url.searchParams.get("kind"));
      return notAllowed();
    }
    const id = seg[1];
    if (seg.length === 2) {
      if (m === "GET") return documentDetail(env, id);
      if (m === "DELETE") return deleteDocument(env, id);
      return notAllowed();
    }
    if (seg.length === 3 && seg[2] === "file") return m === "PUT" ? uploadContractFile(req, env, id) : notAllowed();
    if (seg.length === 3 && seg[2] === "sign") {
      return m === "POST" ? signAs(req, env, await loadAgencyLink(env, id), () => loadAgencyLink(env, id)) : notAllowed();
    }
    if (seg.length === 3 && seg[2] === "cancel") return m === "POST" ? cancelDocument(env, id) : notAllowed();
    if (seg.length === 5 && seg[2] === "signers" && seg[4] === "regenerate") {
      return m === "POST" ? regenerateLink(env, id, seg[3]) : notAllowed();
    }
  }
  return error(404, "not_found", "Resursa nu există.");
}
