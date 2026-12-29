import { z } from "zod";
import { signerFieldsSchema } from "../../../src/lib/documente/schema";
import { canonicalText, getTemplate, sha256Hex, templateByVersion, type DocKind, type SignerRole } from "../../../src/lib/documente";
import { hashToken } from "../crypto";
import { HttpError, json, readJson } from "../http";
import type { Env } from "../index";

const MAX_PNG = 300 * 1024;
// base64 of a 300 KB PNG is 400 KB, so this route needs more than the 32 KB JSON cap of the others.
// The rest is for the fields: a purchase offer has five of up to 1000 characters.
const MAX_BODY = Math.ceil((MAX_PNG * 4) / 3) + 32 * 1024;
const MIN_POINTS = 20;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const DATA_URL = "data:image/png;base64,";

type Fields = Record<string, string>;
interface Link {
  signerId: string;
  tokenHash: string;
  role: SignerRole;
  state: string;
  documentId: string;
  kind: DocKind;
  deal: Fields;
  templateVersion: string;
  status: string;
  documentSha256: string | null;
  fileKey: string | null;
  propertyTitle: string;
}
interface SignerRow {
  id: string;
  role: SignerRole;
  state: string;
  fields: string;
  signed_at: string | null;
  ip: string | null;
  signature_key: string | null;
}

const bodySchema = z.object({
  fields: z.unknown(),
  consent: z.literal(true),
  signaturePng: z.string(),
  points: z.number(),
  textSha256: z.string().regex(/^[0-9a-f]{64}$/),
});

const invalid = (mesaj = "Datele trimise nu sunt valide.") => new HttpError(400, "invalid", mesaj);

const LINK_SELECT = `SELECT s.id, s.role, s.state, s.expires_at, s.token_hash, d.id AS document_id, d.kind, d.deal_fields,
            d.template_version, d.status, d.document_sha256, d.file_key, d.property_title
     FROM signers s JOIN documents d ON d.id = s.document_id`;

/** Finds the signer by token and refuses unknown, cancelled and expired links (in that order). */
async function loadLink(env: Env, token: string): Promise<Link> {
  const unknown = () => new HttpError(404, "link_invalid", "Linkul nu este valid.");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw unknown();
  const tokenHash = await hashToken(token, env.PEPPER);
  const r = await env.DB.prepare(`${LINK_SELECT} WHERE s.token_hash = ?1`)
    .bind(tokenHash)
    .first<Record<string, string>>();
  if (!r) throw unknown();
  return toLink(r);
}

/** The agency's signer of a document (it signs from the admin, without a link). */
export async function loadAgencyLink(env: Env, documentId: string): Promise<Link> {
  const r = await env.DB.prepare(`${LINK_SELECT} WHERE s.document_id = ?1 AND s.role = 'agentie'`)
    .bind(documentId)
    .first<Record<string, string>>();
  if (!r) throw new HttpError(404, "not_found", "Documentul nu există.");
  return toLink(r);
}

function toLink(r: Record<string, string>): Link {
  if (r.status === "anulat") throw new HttpError(410, "document_anulat", "Documentul a fost anulat.");
  if (r.expires_at <= new Date().toISOString()) {
    throw new HttpError(410, "link_expirat", "Linkul a expirat. Cereți unul nou.");
  }
  return {
    signerId: r.id,
    tokenHash: r.token_hash,
    role: r.role as SignerRole,
    state: r.state,
    documentId: r.document_id,
    kind: r.kind as DocKind,
    deal: JSON.parse(r.deal_fields),
    templateVersion: r.template_version,
    status: r.status,
    documentSha256: r.document_sha256,
    fileKey: r.file_key,
    propertyTitle: r.property_title,
  };
}

async function signersOf(env: Env, documentId: string): Promise<SignerRow[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, role, state, fields, signed_at, ip, signature_key FROM signers WHERE document_id = ?1 ORDER BY rowid",
  )
    .bind(documentId)
    .all<SignerRow>();
  return results;
}

function fullText(link: Link, byRole: Partial<Record<SignerRole, Fields>>): Promise<string> {
  const template = templateByVersion(link.templateVersion) ?? getTemplate(link.kind);
  return sha256Hex(canonicalText({ template, deal: link.deal, signers: byRole as never }));
}

const fieldsByRole = (rows: SignerRow[]) =>
  Object.fromEntries(rows.map((s) => [s.role, JSON.parse(s.fields) as Fields])) as Partial<Record<SignerRole, Fields>>;

/**
 * Hash of a `semnat` document, computed and stored if a crash or race left it NULL.
 * Null (and nothing stored) when the document's template version is no longer kept: any other
 * template would produce a hash of text nobody signed.
 */
export async function ensureDocumentHash(
  env: Env,
  link: Pick<Link, "documentId" | "kind" | "deal" | "templateVersion">,
): Promise<string | null> {
  const stored = await env.DB.prepare("SELECT document_sha256 FROM documents WHERE id = ?1")
    .bind(link.documentId)
    .first<{ document_sha256: string | null }>();
  if (stored?.document_sha256) return stored.document_sha256;
  if (!templateByVersion(link.templateVersion)) return null;
  const hash = await fullText(link as Link, fieldsByRole(await signersOf(env, link.documentId)));
  await env.DB.prepare("UPDATE documents SET document_sha256 = ?2 WHERE id = ?1 AND document_sha256 IS NULL")
    .bind(link.documentId, hash)
    .run();
  return hash;
}

export async function getSign(env: Env, token: string): Promise<Response> {
  const link = await loadLink(env, token);
  const signers = await signersOf(env, link.documentId);
  const me = signers.find((s) => s.id === link.signerId)!;
  await env.DB.prepare("INSERT INTO events (document_id, signer_id, type, at) VALUES (?1, ?2, 'link_opened', ?3)")
    .bind(link.documentId, link.signerId, new Date().toISOString())
    .run();
  return json({
    role: link.role,
    kind: link.kind,
    templateVersion: link.templateVersion,
    deal: link.deal,
    fields: JSON.parse(me.fields),
    otherSigned: signers.some((s) => s.id !== link.signerId && s.state === "signed"),
    complete: link.status === "semnat",
    signed: link.state === "signed",
    fileReady: link.kind !== "contract_proprietar" || link.fileKey !== null,
    // Only these two name the property on their page; the other kinds keep their exact response.
    ...(link.kind === "contract_proprietar" || link.kind === "oferta_cumparare" ? { propertyTitle: link.propertyTitle } : {}),
  });
}

/** The uploaded contract, for the document's signers. */
export async function getSignFile(env: Env, token: string): Promise<Response> {
  const link = await loadLink(env, token);
  const obj = link.fileKey ? await env.FILES.get(link.fileKey) : null;
  if (!obj) throw new HttpError(404, "fisier_lipsa", "Contractul nu a fost încă încărcat.");
  return new Response(obj.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="contract.pdf"',
      "Cache-Control": "private, no-store",
    },
  });
}

/** Decoded size from the base64 length alone, so an oversized image is refused without decoding it. */
function decodedSize(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

function decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function postSign(req: Request, env: Env, token: string): Promise<Response> {
  return signAs(req, env, await loadLink(env, token), () => loadLink(env, token));
}

/** Signs as `link`'s signer. `reload` loads the link again and throws why it can no longer sign (expired, cancelled). */
export async function signAs(req: Request, env: Env, link: Link, reload: () => Promise<unknown>): Promise<Response> {
  const deja = () => new HttpError(409, "deja_semnat", "Ați semnat deja acest document.");
  if (link.state === "signed") throw deja();
  if (link.templateVersion !== getTemplate(link.kind).version) {
    throw new HttpError(409, "versiune", "Documentul a fost creat cu o versiune veche a modelului. Cereți unul nou.");
  }
  if (link.kind === "contract_proprietar" && link.fileKey === null) {
    throw new HttpError(409, "fisier_lipsa", "Contractul nu a fost încă încărcat.");
  }

  const parsed = bodySchema.safeParse(await readJson<unknown>(req, MAX_BODY));
  if (!parsed.success) throw invalid();
  const body = parsed.data;
  if (body.points < MIN_POINTS) {
    throw new HttpError(400, "semnatura_goala", "Semnătura este goală. Semnați în câmpul de mai jos.");
  }
  const b64 = body.signaturePng.startsWith(DATA_URL) ? body.signaturePng.slice(DATA_URL.length) : body.signaturePng;
  if (decodedSize(b64) > MAX_PNG) throw new HttpError(413, "semnatura_prea_mare", "Imaginea semnăturii este prea mare.");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) throw invalid("Semnătura nu este validă.");
  const bytes = decode(b64);
  if (!PNG_MAGIC.every((m, i) => bytes[i] === m)) throw invalid("Semnătura nu este o imagine PNG.");

  const fields = signerFieldsSchema(link.kind, link.role).safeParse(body.fields);
  if (!fields.success) throw invalid("Câmpurile semnatarului nu sunt valide.");
  const mine = fields.data as Fields;

  const template = getTemplate(link.kind);
  const seen = await sha256Hex(canonicalText({ template, deal: link.deal, signers: { [link.role]: mine } as never }, link.role));
  if (seen !== body.textSha256) {
    throw new HttpError(409, "text_diferit", "Textul documentului s-a schimbat. Reîncărcați pagina.");
  }

  // Everyone else already signed (as read now): this signature completes the document.
  const others = (await signersOf(env, link.documentId)).filter((s) => s.id !== link.signerId);
  const last = others.every((s) => s.state === "signed");
  const documentHash = last ? await fullText(link, { ...fieldsByRole(others), [link.role]: mine }) : null;

  // Unique key per attempt: a losing double tap deletes only its own object, never the winner's.
  const key = `signatures/${link.documentId}/${link.role}-${crypto.randomUUID()}.png`;
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: "image/png" } });

  const now = new Date().toISOString();
  const ip = req.headers.get("CF-Connecting-IP");
  const ua = req.headers.get("User-Agent")?.slice(0, 300) ?? null;
  const mineSigned = "EXISTS (SELECT 1 FROM signers WHERE id = ?1 AND signature_key = ?2)";
  let changes = 0;
  try {
    const res = await env.DB.batch([
      env.DB.prepare(
        `UPDATE signers SET state = 'signed', signed_at = ?3, consent_at = ?3, ip = ?4, user_agent = ?5,
                text_sha256 = ?6, fields = ?7, signature_key = ?2
         WHERE id = ?1 AND state = 'unused' AND expires_at > ?3 AND token_hash = ?9
           AND EXISTS (SELECT 1 FROM documents WHERE id = ?8 AND status != 'anulat')`,
      ).bind(link.signerId, key, now, ip, ua, seen, JSON.stringify(mine), link.documentId, link.tokenHash),
      env.DB.prepare(
        `UPDATE documents SET status = CASE WHEN EXISTS
           (SELECT 1 FROM signers WHERE document_id = ?3 AND state != 'signed') THEN 'partial' ELSE 'semnat' END
         WHERE id = ?3 AND status != 'anulat' AND ${mineSigned}`,
      ).bind(link.signerId, key, link.documentId),
      env.DB.prepare(
        `UPDATE documents SET document_sha256 = ?3
         WHERE id = ?4 AND status = 'semnat' AND document_sha256 IS NULL AND ${mineSigned}`,
      ).bind(link.signerId, key, documentHash, link.documentId),
      env.DB.prepare(
        `INSERT INTO events (document_id, signer_id, type, at, meta)
         SELECT ?3, ?1, 'signed', ?4, ?5 WHERE ${mineSigned}`,
      ).bind(link.signerId, key, link.documentId, now, JSON.stringify({ role: link.role })),
    ]);
    changes = res[0].meta.changes;
  } catch (e) {
    // The batch may have committed even though the call threw (lost response, timeout): then the signer row
    // points at this object and it must stay. Delete only when the row demonstrably does not reference it.
    const row = await env.DB.prepare("SELECT signature_key FROM signers WHERE id = ?1")
      .bind(link.signerId)
      .first<{ signature_key: string | null }>()
      .catch(() => ({ signature_key: key }));
    if (row?.signature_key !== key) await env.FILES.delete(key);
    throw e;
  }
  if (!changes) {
    await env.FILES.delete(key);
    await reload(); // throws the precise reason if it expired or was cancelled meanwhile
    throw deja();
  }

  let complete = last;
  if (!last) {
    // The other signer may have finished between the read above and the batch: then this batch made the
    // document `semnat` without a hash, and only this request can compute it.
    const doc = await env.DB.prepare("SELECT status, document_sha256 FROM documents WHERE id = ?1")
      .bind(link.documentId)
      .first<{ status: string; document_sha256: string | null }>();
    complete = doc?.status === "semnat";
    if (complete && !doc?.document_sha256) await ensureDocumentHash(env, link);
  }
  return json({ ok: true, complete }, 201);
}

const B64 = new TextEncoder().encode("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");

/** Table-driven base64: ~20x cheaper than String.fromCharCode(...chunks) + btoa (0.4 ms vs 9 ms per 300 KB). */
function toBase64(b: Uint8Array): string {
  const full = b.length - (b.length % 3);
  const out = new Uint8Array(Math.ceil(b.length / 3) * 4);
  let o = 0;
  let i = 0;
  for (; i < full; i += 3) {
    const v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
    out[o++] = B64[v >> 18];
    out[o++] = B64[(v >> 12) & 63];
    out[o++] = B64[(v >> 6) & 63];
    out[o++] = B64[v & 63];
  }
  const rest = b.length - full;
  if (rest) {
    const v = (b[i] << 16) | ((rest === 2 ? b[i + 1] : 0) << 8);
    out[o++] = B64[v >> 18];
    out[o++] = B64[(v >> 12) & 63];
    out[o++] = rest === 2 ? B64[(v >> 6) & 63] : 61;
    out[o++] = 61;
  }
  return new TextDecoder().decode(out);
}

/**
 * The document for download, at any stage. Until everyone has signed it is redacted: the caller gets their own
 * data only if they signed, and another party only by name, signing time and signature image.
 */
export async function getSignDocument(env: Env, token: string): Promise<Response> {
  const link = await loadLink(env, token);
  const complete = link.status === "semnat";
  const signers = await signersOf(env, link.documentId);
  const documentSha256 = complete ? (link.documentSha256 ?? (await ensureDocumentHash(env, link))) : null;
  if (complete && !documentSha256) {
    throw new HttpError(409, "versiune", "Documentul a fost creat cu o versiune veche a modelului.");
  }
  const signatures: Record<string, string> = {};
  for (const s of signers) {
    if (s.state !== "signed") continue;
    const obj = s.signature_key ? await env.FILES.get(s.signature_key) : null;
    if (!obj) throw new HttpError(500, "internal", "Semnătura lipsește.");
    signatures[s.role] = toBase64(new Uint8Array(await obj.arrayBuffer()));
  }
  return json({
    documentId: link.documentId,
    kind: link.kind,
    templateVersion: link.templateVersion,
    deal: link.deal,
    status: link.status,
    role: link.role,
    signers: signers.map((s) => {
      const signed = s.state === "signed";
      const fields = JSON.parse(s.fields) as Fields;
      if (!signed) return { role: s.role, state: s.state, fields: {}, signedAt: null, ip: null };
      if (complete || s.id === link.signerId) {
        return { role: s.role, state: s.state, fields, signedAt: s.signed_at, ip: s.ip, telefon: fields.telefon };
      }
      return { role: s.role, state: s.state, fields: { nume: fields.nume }, signedAt: s.signed_at, ip: null };
    }),
    documentSha256,
    signatures,
  });
}
