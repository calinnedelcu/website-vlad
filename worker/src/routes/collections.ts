import { z } from "zod";
import {
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_ITEMS,
  MAX_TOTAL_BYTES,
  sniffType,
  type CollectedFile,
  type CollectionDetail,
  type CollectionSummary,
  type UploadInfo,
} from "../../../src/lib/colectare";
import { isValidPhone } from "../../../src/lib/documente/schema";
import { normalizeText } from "../../../src/lib/documente";
import { hashToken, newToken } from "../crypto";
import { error, HttpError, json, readJson } from "../http";
import type { Env } from "../index";
import { hit } from "../ratelimit";
import { sweepPrefix } from "./admin-documents";

const LINK_MS = 30 * 86400_000;
const UPLOADS_PER_HOUR = 100;

interface Row {
  id: string;
  created_at: string;
  property_title: string;
  person_name: string | null;
  phone: string | null;
  items: string;
  expires_at: string;
}

const norm = (max: number) => z.string().transform(normalizeText).pipe(z.string().min(1).max(max));
const createSchema = z.object({
  propertySlug: norm(120).optional(),
  propertyTitle: norm(300),
  personName: norm(120).optional(),
  phone: norm(30).refine(isValidPhone).optional(),
  items: z.array(norm(120)).min(1).max(MAX_ITEMS),
});

const notAllowed = () => error(405, "method_not_allowed", "Metodă nepermisă.");
const notFound = () => new HttpError(404, "not_found", "Cererea de documente nu există.");
const noFile = () => new HttpError(404, "not_found", "Fișierul nu există.");
const fileKey = (collectionId: string, fileId: string) => `uploads/${collectionId}/${fileId}`;

async function newLink(env: Env) {
  const token = newToken();
  return { token, hash: await hashToken(token, env.PEPPER), expiresAt: new Date(Date.now() + LINK_MS).toISOString() };
}

async function filesOf(env: Env, id: string): Promise<CollectedFile[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, item, type, size, uploaded_at AS uploadedAt FROM collection_files WHERE collection_id = ?1 ORDER BY rowid",
  )
    .bind(id)
    .all<CollectedFile>();
  return results;
}

// ---- Admin ------------------------------------------------------------------

async function create(req: Request, env: Env): Promise<Response> {
  const parsed = createSchema.safeParse(await readJson<unknown>(req, 32 * 1024));
  if (!parsed.success) throw new HttpError(400, "invalid", "Datele trimise nu sunt valide.");
  const d = parsed.data;
  const id = crypto.randomUUID();
  const link = await newLink(env);
  await env.DB.prepare(
    `INSERT INTO collections (id, created_at, property_slug, property_title, person_name, phone, items, token_hash, expires_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
  )
    .bind(id, new Date().toISOString(), d.propertySlug ?? null, d.propertyTitle, d.personName ?? null, d.phone ?? null, JSON.stringify(d.items), link.hash, link.expiresAt)
    .run();
  return json({ id, token: link.token, expiresAt: link.expiresAt }, 201);
}

async function list(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.created_at, c.property_title, c.person_name, c.items,
            (SELECT COUNT(DISTINCT f.item) FROM collection_files f WHERE f.collection_id = c.id) AS received
     FROM collections c ORDER BY c.created_at DESC, c.id`,
  ).all<Row & { received: number }>();
  const collections: CollectionSummary[] = results.map((r) => ({
    id: r.id,
    propertyTitle: r.property_title,
    personName: r.person_name,
    createdAt: r.created_at,
    items: JSON.parse(r.items),
    received: r.received,
  }));
  return json({ collections });
}

async function detail(env: Env, id: string): Promise<Response> {
  const r = await env.DB.prepare("SELECT * FROM collections WHERE id = ?1").bind(id).first<Row>();
  if (!r) throw notFound();
  return json({
    id: r.id,
    propertyTitle: r.property_title,
    personName: r.person_name,
    phone: r.phone,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    items: JSON.parse(r.items),
    files: await filesOf(env, id),
  } satisfies CollectionDetail);
}

async function regenerate(env: Env, id: string): Promise<Response> {
  const link = await newLink(env);
  const res = await env.DB.prepare("UPDATE collections SET token_hash = ?2, expires_at = ?3 WHERE id = ?1").bind(id, link.hash, link.expiresAt).run();
  if (!res.meta.changes) throw notFound();
  return json({ id, token: link.token, expiresAt: link.expiresAt });
}

/**
 * Rows first, so an upload running at the same time finds no request and removes its own object; then the files.
 * Idempotent: a retry sweeps what a failed attempt left.
 */
async function remove(env: Env, id: string): Promise<Response> {
  const exists = await env.DB.prepare("SELECT 1 AS ok FROM collections WHERE id = ?1").bind(id).first();
  if (exists) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM collection_files WHERE collection_id = ?1").bind(id),
      env.DB.prepare("DELETE FROM collections WHERE id = ?1").bind(id),
      env.DB.prepare("INSERT INTO events (type, at, meta) VALUES ('deleted', ?1, ?2)").bind(new Date().toISOString(), JSON.stringify({ collectionId: id })),
    ]);
  }
  await sweepPrefix(env, `uploads/${id}/`);
  return new Response(null, { status: 204 });
}

async function removeFile(env: Env, id: string, fileId: string): Promise<Response> {
  const row = await env.DB.prepare("SELECT 1 AS ok FROM collection_files WHERE id = ?1 AND collection_id = ?2").bind(fileId, id).first();
  if (!row) throw noFile();
  await env.FILES.delete(fileKey(id, fileId));
  await env.DB.prepare("DELETE FROM collection_files WHERE id = ?1").bind(fileId).run();
  return new Response(null, { status: 204 });
}

/** Always a download: an uploaded file must never open on a page of ours. */
async function download(env: Env, id: string, fileId: string): Promise<Response> {
  const row = await env.DB.prepare("SELECT type FROM collection_files WHERE id = ?1 AND collection_id = ?2").bind(fileId, id).first<{ type: string }>();
  const obj = row && (await env.FILES.get(fileKey(id, fileId)));
  if (!obj) throw noFile();
  return new Response(obj.body, {
    headers: {
      "Content-Type": row.type,
      "Content-Disposition": "attachment",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

/** /admin/collections/…, after the session check. `seg` is what follows `collections`. */
export async function adminCollections(req: Request, env: Env, seg: string[]): Promise<Response> {
  const m = req.method;
  const [id, sub, fileId] = seg;
  if (seg.length === 0) return m === "GET" ? list(env) : m === "POST" ? create(req, env) : notAllowed();
  if (seg.length === 1) return m === "GET" ? detail(env, id) : m === "DELETE" ? remove(env, id) : notAllowed();
  if (seg.length === 2 && sub === "regenerate") return m === "POST" ? regenerate(env, id) : notAllowed();
  if (seg.length === 3 && sub === "files") return m === "GET" ? download(env, id, fileId) : m === "DELETE" ? removeFile(env, id, fileId) : notAllowed();
  throw new HttpError(404, "not_found", "Resursa nu există.");
}

// ---- Link (token in the path) -------------------------------------------------

async function byToken(env: Env, token: string): Promise<Row> {
  const r = /^[A-Za-z0-9_-]{20,64}$/.test(token)
    ? await env.DB.prepare("SELECT * FROM collections WHERE token_hash = ?1").bind(await hashToken(token, env.PEPPER)).first<Row>()
    : null;
  if (!r) throw new HttpError(404, "link_invalid", "Linkul nu este valid.");
  if (r.expires_at <= new Date().toISOString()) throw new HttpError(410, "link_expirat", "Linkul a expirat. Cereți unul nou.");
  return r;
}

/** The body, never holding more than `MAX_FILE_BYTES`, whatever length was declared. */
async function readFileBody(req: Request): Promise<Uint8Array> {
  const tooBig = () => new HttpError(413, "prea_mare", "Fișierul are peste 15 MB.");
  const header = req.headers.get("Content-Length");
  if (!header || !/^\d+$/.test(header)) throw new HttpError(411, "invalid", "Lungimea fișierului lipsește.");
  if (Number(header) > MAX_FILE_BYTES) throw tooBig();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_FILE_BYTES) {
      await reader.cancel();
      throw tooBig();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

async function upload(req: Request, env: Env, c: Row, itemParam: string | null): Promise<Response> {
  const item = /^\d{1,2}$/.test(itemParam ?? "") ? Number(itemParam) : -1;
  if (item < 0 || item >= (JSON.parse(c.items) as string[]).length) throw new HttpError(400, "invalid", "Documentul nu este pe listă.");
  if (!(await hit(env, `upload:${c.id}`, 3600, UPLOADS_PER_HOUR))) {
    throw new HttpError(429, "prea_multe", "Prea multe fișiere într-o oră. Încearcă din nou mai târziu.");
  }
  const bytes = await readFileBody(req);
  const type = sniffType(bytes);
  if (!type) throw new HttpError(400, "tip_nepermis", "Trimite o poză (JPG, PNG) sau un PDF.");

  const id = crypto.randomUUID();
  const key = fileKey(c.id, id);
  const uploadedAt = new Date().toISOString();
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: type } });
  // The limits and the request's existence are checked inside the INSERT, so uploads running at the same time cannot pass them together.
  let added = false;
  try {
    const res = await env.DB.prepare(
      `INSERT INTO collection_files (id, collection_id, item, type, size, uploaded_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6
       WHERE EXISTS (SELECT 1 FROM collections WHERE id = ?2)
         AND (SELECT COUNT(*) FROM collection_files WHERE collection_id = ?2) < ?7
         AND (SELECT COALESCE(SUM(size), 0) FROM collection_files WHERE collection_id = ?2) + ?5 <= ?8`,
    )
      .bind(id, c.id, item, type, bytes.byteLength, uploadedAt, MAX_FILES, MAX_TOTAL_BYTES)
      .run();
    added = res.meta.changes > 0;
  } finally {
    if (!added) await env.FILES.delete(key);
  }
  if (!added) throw new HttpError(409, "limita", "S-a atins limita de fișiere pentru acest link. Scrie-i lui Vlad.");
  return json({ id, item, type, size: bytes.byteLength, uploadedAt } satisfies CollectedFile, 201);
}

/** /upload/:token…; the link lists, adds and removes files, and never returns one. */
export async function uploadRoute(req: Request, env: Env, url: URL): Promise<Response> {
  const [token, sub, fileId, ...rest] = url.pathname.slice("/upload/".length).split("/");
  const m = req.method;
  if (rest.length || (sub !== undefined && sub !== "files")) throw new HttpError(404, "not_found", "Resursa nu există.");
  if (sub === undefined) {
    if (m !== "GET") return notAllowed();
    const c = await byToken(env, token);
    return json({ propertyTitle: c.property_title, items: JSON.parse(c.items), files: await filesOf(env, c.id) } satisfies UploadInfo);
  }
  if (fileId === undefined) return m === "POST" ? upload(req, env, await byToken(env, token), url.searchParams.get("item")) : notAllowed();
  return m === "DELETE" ? removeFile(env, (await byToken(env, token)).id, fileId) : notAllowed();
}
