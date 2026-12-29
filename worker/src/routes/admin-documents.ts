import { z } from "zod";
import type {
  DocDetail,
  DocEvent,
  DocSigner,
  DocSummary,
} from "../../../src/lib/documente/api-types";
import { dealFieldsSchema, MAX_CONTRACT_BYTES, signerFieldsSchema } from "../../../src/lib/documente/schema";
import { getTemplate, normalizeText, type DocKind, type SignerRole } from "../../../src/lib/documente";
import { hashToken, newToken } from "../crypto";
import { HttpError, json, readJson } from "../http";
import type { Env } from "../index";
import { ensureDocumentHash } from "./sign";

const MAX_BODY = 32 * 1024;
const LINK_MS = 7 * 86400_000;
const KINDS = ["fisa_vizionare", "rezervare_vanzare", "rezervare_inchiriere", "contract_proprietar", "contract_inchiriere", "contract_reprezentare", "oferta_cumparare"] as const;
/** The agency signs from the admin: its signer row never has a usable link. */
const AGENCY_FIELDS = { nume: "Vlad Nedelcu" };
const AGENCY_EXPIRES_AT = "9999-12-31T00:00:00.000Z";

type Row = Record<string, string | number | null>;

const norm = (min: number, max: number) =>
  z.string().transform(normalizeText).pipe(z.string().min(min).max(max));

const createSchema = z.object({
  kind: z.enum(KINDS),
  requestId: z.string().min(1).max(100).optional(),
  propertySlug: norm(1, 120).optional(),
  propertyTitle: norm(1, 300),
  deal: z.record(z.string(), z.unknown()),
  prefill: z
    .object({ client: z.record(z.string(), z.unknown()), proprietar: z.record(z.string(), z.unknown()) })
    .partial()
    .strict()
    .optional(),
});

const notFound = () => new HttpError(404, "not_found", "Documentul nu există.");
const invalid = (mesaj = "Datele trimise nu sunt valide.") => new HttpError(400, "invalid", mesaj);
const expiryFromNow = () => new Date(Date.now() + LINK_MS).toISOString();

export async function createDocument(req: Request, env: Env): Promise<Response> {
  const parsed = createSchema.safeParse(await readJson<unknown>(req, MAX_BODY));
  if (!parsed.success) throw invalid();
  const d = parsed.data;
  const kind: DocKind = d.kind;
  const template = getTemplate(kind);

  const deal = dealFieldsSchema(kind).safeParse(d.deal);
  if (!deal.success) throw invalid("Câmpurile documentului nu sunt valide.");

  const prefill: Partial<Record<SignerRole, Record<string, string>>> = {};
  for (const [role, fields] of Object.entries(d.prefill ?? {}) as [SignerRole, unknown][]) {
    if (!template.roles.includes(role)) throw invalid("Rol necunoscut pentru acest document.");
    const p = signerFieldsSchema(kind, role).partial().safeParse(fields);
    if (!p.success) throw invalid("Datele semnatarului nu sunt valide.");
    // Consent is only valid if the owner chooses it, so it never starts filled in.
    if ("acordDate" in p.data || "acordPromovare" in p.data) throw invalid("Acordurile le dă doar semnatarul.");
    prefill[role] = p.data as Record<string, string>;
  }

  if (d.requestId) {
    const r = await env.DB.prepare("SELECT name, phone, email FROM requests WHERE id = ?1")
      .bind(d.requestId)
      .first<{ name: string; phone: string; email: string }>();
    if (!r) throw new HttpError(404, "not_found", "Cererea nu există.");
    prefill.client = { nume: r.name, telefon: r.phone, email: r.email, ...prefill.client };
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const expiresAt = expiryFromNow();
  const links: { role: SignerRole; token: string; expiresAt: string }[] = [];
  const stmts = [
    env.DB.prepare(
      `INSERT INTO documents (id, created_at, kind, request_id, property_slug, property_title, deal_fields, status, template_version)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'trimis', ?8)`,
    ).bind(id, now, kind, d.requestId ?? null, d.propertySlug ?? null, d.propertyTitle, JSON.stringify(deal.data), template.version),
  ];
  for (const role of template.roles) {
    const token = newToken();
    // The agency's token is hashed (the column is NOT NULL UNIQUE) and then dropped, so no link can reach it.
    const agency = role === "agentie";
    if (!agency) links.push({ role, token, expiresAt });
    const fields = agency ? AGENCY_FIELDS : ((role === "client" && !prefill.client ? {} : prefill[role]) ?? {});
    stmts.push(
      env.DB.prepare(
        `INSERT INTO signers (id, document_id, role, token_hash, expires_at, fields, state)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'unused')`,
      ).bind(
        crypto.randomUUID(),
        id,
        role,
        await hashToken(token, env.PEPPER),
        agency ? AGENCY_EXPIRES_AT : expiresAt,
        JSON.stringify(fields),
      ),
    );
  }
  stmts.push(
    env.DB.prepare("INSERT INTO events (document_id, type, at, meta) VALUES (?1, 'created', ?2, ?3)").bind(
      id,
      now,
      JSON.stringify({ kind, requestId: d.requestId ?? null }),
    ),
  );
  if (d.requestId) {
    stmts.push(
      env.DB.prepare("UPDATE requests SET status = 'preluat', document_id = ?2 WHERE id = ?1").bind(d.requestId, id),
      env.DB.prepare("INSERT INTO events (request_id, type, at, meta) VALUES (?1, 'request_updated', ?2, ?3)").bind(
        d.requestId,
        now,
        JSON.stringify({ status: "preluat", documentId: id }),
      ),
    );
  }
  await env.DB.batch(stmts);
  return json({ id, links }, 201);
}

export async function listDocuments(env: Env, kind: string | null): Promise<Response> {
  if (kind !== null && !(KINDS as readonly string[]).includes(kind)) throw invalid("Tip necunoscut.");
  const where = kind ? "WHERE d.kind = ?1" : "WHERE ?1 IS NULL";
  const binds = [kind];
  const docs = await env.DB.prepare(
    `SELECT d.id, d.kind, d.status, d.property_slug, d.property_title, d.created_at, r.name AS request_name
     FROM documents d LEFT JOIN requests r ON r.id = d.request_id
     ${where} ORDER BY d.created_at DESC, d.id`,
  )
    .bind(...binds)
    .all<Row>();
  const signers = await env.DB.prepare(
    `SELECT s.document_id, s.role, s.state, s.fields FROM signers s
     JOIN documents d ON d.id = s.document_id ${where} ORDER BY s.rowid`,
  )
    .bind(...binds)
    .all<Row>();

  const byDoc = new Map<string, Row[]>();
  for (const s of signers.results) byDoc.set(s.document_id as string, [...(byDoc.get(s.document_id as string) ?? []), s]);

  const documents: DocSummary[] = docs.results.map((r) => {
    const list = byDoc.get(r.id as string) ?? [];
    // The list's name slot: the client, or the owner on the kinds that have no client.
    const named = list.find((s) => s.role === (getTemplate(r.kind as DocKind).roles.includes("client") ? "client" : "proprietar"));
    const typed = (JSON.parse((named?.fields as string) ?? "{}") as Record<string, string>).nume;
    return {
      id: r.id,
      kind: r.kind,
      status: r.status,
      propertySlug: r.property_slug,
      propertyTitle: r.property_title,
      createdAt: r.created_at,
      clientName: typed || (r.request_name as string | null) || null,
      signers: list.map((s) => ({ role: s.role, state: s.state })),
    } as DocSummary;
  });
  return json({ documents });
}

export async function documentDetail(env: Env, id: string): Promise<Response> {
  const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?1").bind(id).first<Row>();
  if (!doc) throw notFound();
  const [signers, events] = await Promise.all([
    env.DB.prepare(
      `SELECT id, role, state, expires_at, fields, consent_at, signed_at, signature_key, ip, user_agent, text_sha256
       FROM signers WHERE document_id = ?1 ORDER BY rowid`,
    )
      .bind(id)
      .all<Row>(),
    env.DB.prepare("SELECT id, signer_id, type, at, meta FROM events WHERE document_id = ?1 ORDER BY id")
      .bind(id)
      .all<Row>(),
  ]);
  if (doc.status === "semnat" && !doc.document_sha256) {
    doc.document_sha256 = await ensureDocumentHash(env, {
      documentId: doc.id as string,
      kind: doc.kind as DocKind,
      deal: JSON.parse(doc.deal_fields as string),
      templateVersion: doc.template_version as string,
    });
  }
  const detail: DocDetail = {
    documentId: doc.id,
    kind: doc.kind,
    status: doc.status,
    requestId: doc.request_id,
    propertySlug: doc.property_slug,
    propertyTitle: doc.property_title,
    dealFields: JSON.parse(doc.deal_fields as string),
    templateVersion: doc.template_version,
    documentSha256: doc.document_sha256,
    createdAt: doc.created_at,
    cancelledAt: doc.cancelled_at,
    fileUploaded: doc.file_key !== null,
    signers: signers.results.map(
      (s) =>
        ({
          id: s.id,
          role: s.role,
          state: s.state,
          expiresAt: s.expires_at,
          fields: JSON.parse(s.fields as string),
          consentAt: s.consent_at,
          signedAt: s.signed_at,
          signatureKey: s.signature_key,
          ip: s.ip,
          userAgent: s.user_agent,
          textSha256: s.text_sha256,
        }) as DocSigner,
    ),
    events: events.results.map(
      (e) =>
        ({
          id: e.id,
          type: e.type,
          at: e.at,
          signerId: e.signer_id,
          meta: e.meta ? JSON.parse(e.meta as string) : null,
        }) as DocEvent,
    ),
  } as DocDetail;
  return json(detail);
}

async function statusOf(env: Env, id: string): Promise<string> {
  const doc = await env.DB.prepare("SELECT status FROM documents WHERE id = ?1").bind(id).first<{ status: string }>();
  if (!doc) throw notFound();
  return doc.status;
}

export async function cancelDocument(env: Env, id: string): Promise<Response> {
  const status = await statusOf(env, id);
  if (status === "semnat") throw new HttpError(409, "semnat", "Documentul este deja semnat și nu poate fi anulat.");
  if (status === "anulat") throw new HttpError(409, "anulat", "Documentul este deja anulat.");
  const now = new Date().toISOString();
  // Conditional update: a signer completing the document between the read above and here must win.
  const [res] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE documents SET status = 'anulat', cancelled_at = ?2 WHERE id = ?1 AND status IN ('trimis', 'partial')",
    ).bind(id, now),
    env.DB.prepare(
      `INSERT INTO events (document_id, type, at)
       SELECT id, 'cancelled', ?2 FROM documents WHERE id = ?1 AND status = 'anulat' AND cancelled_at = ?2`,
    ).bind(id, now),
  ]);
  if (!res.meta.changes) throw new HttpError(409, "semnat", "Documentul nu mai poate fi anulat.");
  return json({ ok: true });
}

export async function regenerateLink(env: Env, id: string, role: string): Promise<Response> {
  const status = await statusOf(env, id);
  if (role === "agentie") throw invalid("Agenția semnează din administrare.");
  const signer = await env.DB.prepare("SELECT id, state FROM signers WHERE document_id = ?1 AND role = ?2")
    .bind(id, role)
    .first<{ id: string; state: string }>();
  if (!signer) throw new HttpError(404, "not_found", "Semnatarul nu există.");
  if (status === "anulat") throw new HttpError(409, "anulat", "Documentul este anulat.");
  // A signed signer gets a new link only to download the finished copy, and only once everyone has signed.
  if (signer.state === "signed" && status !== "semnat") {
    throw new HttpError(409, "semnat", "Semnatarul a semnat deja.");
  }
  const token = newToken();
  const expiresAt = expiryFromNow();
  const tokenHash = await hashToken(token, env.PEPPER);
  // The state pin makes a signature landing between the read above and here win; only token and expiry change.
  const [res] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE signers SET token_hash = ?2, expires_at = ?3
       WHERE id = ?1 AND state = ?4 AND EXISTS (SELECT 1 FROM documents WHERE id = ?5 AND status != 'anulat')`,
    ).bind(signer.id, tokenHash, expiresAt, signer.state, id),
    env.DB.prepare(
      `INSERT INTO events (document_id, signer_id, type, at)
       SELECT ?1, ?2, 'link_regenerated', ?3 WHERE EXISTS (SELECT 1 FROM signers WHERE id = ?2 AND token_hash = ?4)`,
    ).bind(id, signer.id, new Date().toISOString(), tokenHash),
  ]);
  if (!res.meta.changes) throw new HttpError(409, "conflict", "Starea semnatarului s-a schimbat. Reîncărcați pagina.");
  return json({ role, token, expiresAt });
}

/** Deletes every object under `prefix` (also ones no row points to), page by page. */
export async function sweepPrefix(env: Env, prefix: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await env.FILES.list({ prefix, cursor });
    if (page.objects.length) await env.FILES.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

/** Idempotent: a retry after the rows are gone still sweeps the files and answers 204. */
export async function deleteDocument(env: Env, id: string): Promise<Response> {
  // Objects first: deleting is idempotent, so a failed DB step can simply be retried.
  await sweepPrefix(env, `signatures/${id}/`);
  await sweepPrefix(env, `contracts/${id}/`);
  const exists = await env.DB.prepare("SELECT 1 AS ok FROM documents WHERE id = ?1").bind(id).first();
  if (!exists) return new Response(null, { status: 204 });
  await env.DB.batch([
    env.DB.prepare("UPDATE requests SET document_id = NULL WHERE document_id = ?1").bind(id),
    env.DB.prepare("DELETE FROM events WHERE document_id = ?1").bind(id),
    env.DB.prepare("DELETE FROM signers WHERE document_id = ?1").bind(id),
    env.DB.prepare("DELETE FROM documents WHERE id = ?1").bind(id),
    // No FK, no personal data: just the id, so the erasure itself stays on record.
    env.DB.prepare("INSERT INTO events (type, at, meta) VALUES ('deleted', ?1, ?2)").bind(
      new Date().toISOString(),
      JSON.stringify({ documentId: id }),
    ),
  ]);
  return new Response(null, { status: 204 });
}

/**
 * Streams the owner contract into R2, which verifies the SHA-256 from the deal fields while storing.
 * The Worker never reads the bytes. A rejected put leaves any earlier object untouched, so a retry
 * with the same file succeeds and a failed retry with other bytes cannot damage the stored one.
 */
export async function uploadContractFile(req: Request, env: Env, id: string): Promise<Response> {
  const doc = await env.DB.prepare("SELECT kind, status, deal_fields FROM documents WHERE id = ?1")
    .bind(id)
    .first<{ kind: string; status: string; deal_fields: string }>();
  if (!doc) throw notFound();
  if (doc.kind !== "contract_proprietar") throw invalid("Documentul nu acceptă un fișier.");
  if (doc.status === "anulat") throw new HttpError(409, "document_anulat", "Documentul este anulat.");
  const signed = await env.DB.prepare("SELECT 1 AS ok FROM signers WHERE document_id = ?1 AND state = 'signed' LIMIT 1")
    .bind(id)
    .first();
  if (signed) throw new HttpError(409, "fisier_blocat", "Contractul nu mai poate fi schimbat după prima semnătură.");

  const header = req.headers.get("Content-Length");
  if (header === null || !/^\d+$/.test(header)) throw new HttpError(411, "invalid", "Lungimea fișierului lipsește.");
  const size = Number(header);
  if (size > MAX_CONTRACT_BYTES) throw new HttpError(413, "fisier_mare", "Fișierul depășește 5 MB.");
  const deal = JSON.parse(doc.deal_fields) as { fileSha256: string; fileSize: string };
  if (size !== Number(deal.fileSize)) throw invalid("Dimensiunea fișierului nu corespunde.");

  const key = `contracts/${id}/original.pdf`;
  try {
    await env.FILES.put(key, req.body, { sha256: deal.fileSha256, httpMetadata: { contentType: "application/pdf" } });
  } catch (e) {
    // R2 reports a checksum mismatch as error 10037; anything else is a real failure.
    if (e instanceof Error && /checksum|10037/i.test(e.message)) {
      throw new HttpError(400, "fisier_corupt", "Fișierul primit nu corespunde amprentei. Încearcă din nou.");
    }
    throw e;
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE documents SET file_key = ?2 WHERE id = ?1").bind(id, key),
    env.DB.prepare("INSERT INTO events (document_id, type, at, meta) VALUES (?1, 'file_uploaded', ?2, ?3)").bind(
      id,
      new Date().toISOString(),
      JSON.stringify({ size }),
    ),
  ]);
  return json({ ok: true });
}
