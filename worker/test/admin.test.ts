import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import type { DocDetail, DocSummary, RequestRow } from "../../src/lib/documente/api-types";
import { getTemplate } from "../../src/lib/documente";
import { sha256Hex } from "../../src/lib/documente/canonical";
import worker from "../src/index";

const PASSWORD = "test-password-not-a-real-one-0123456789";
let testEnv: typeof env;
let ipCounter = 0;
const nextIp = () => `192.0.2.${++ipCounter}`;

const call = (path: string, init: RequestInit & { token?: string; ip?: string } = {}) => {
  const { token, ip, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("CF-Connecting-IP", ip ?? "192.0.2.250");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (rest.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return worker.fetch(new Request(`https://api.test${path}`, { ...rest, headers }), testEnv);
};
const send = (method: string, path: string, token?: string, body?: unknown) =>
  call(path, { method, token, body: body === undefined ? undefined : JSON.stringify(body) });

const login = async (password = PASSWORD, ip = nextIp()) =>
  call("/admin/login", { method: "POST", ip, body: JSON.stringify({ password }) });

let token: string;
beforeAll(async () => {
  testEnv = { ...env, ADMIN_PASSWORD_SHA256: await sha256Hex(PASSWORD) };
  token = ((await (await login()).json()) as { token: string }).token;
});

const owner = {
  nume: "Maria Ionescu",
  cnp: "1800501123455",
  actIdentitate: "TM 123456",
  cetatenie: "română",
  domiciliu: "Str. Florilor 3, Timișoara",
  telefon: "+40 733 000 111",
  email: "maria@example.com",
};
const deal = { pret: "100000 EUR" };
const createSale = (extra: Record<string, unknown> = {}) =>
  send("POST", "/admin/documents", token, {
    kind: "rezervare_vanzare",
    propertySlug: "apt-2",
    propertyTitle: "Apartament 2 camere",
    deal,
    ...extra,
  });
type Created = { id: string; links: { role: string; token: string; expiresAt: string }[] };

describe("auth", () => {
  it("rejects every admin route without a token", async () => {
    const routes: [string, string][] = [
      ["POST", "/admin/logout"],
      ["GET", "/admin/requests"],
      ["PATCH", "/admin/requests/x"],
      ["DELETE", "/admin/requests/x"],
      ["POST", "/admin/documents"],
      ["GET", "/admin/documents"],
      ["GET", "/admin/documents/x"],
      ["POST", "/admin/documents/x/cancel"],
      ["POST", "/admin/documents/x/signers/client/regenerate"],
      ["DELETE", "/admin/documents/x"],
      ["GET", "/admin/files/a/b.png"],
    ];
    for (const [m, p] of routes) {
      const res = await send(m, p);
      expect(res.status, `${m} ${p}`).toBe(401);
      expect(((await res.json()) as { error: string }).error).toBe("neautentificat");
    }
    expect((await send("GET", "/admin/requests", "bogus")).status).toBe(401);
  });

  it("logs in with the right password and returns a token with expiry", async () => {
    const res = await login();
    expect(res.status).toBe(200);
    const b = (await res.json()) as { token: string; expiresAt: string };
    expect(b.token).toHaveLength(43);
    expect(new Date(b.expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * 86400_000);
    const stored = await env.DB.prepare("SELECT token_hash FROM sessions").all<{ token_hash: string }>();
    expect(stored.results.some((r) => r.token_hash === b.token)).toBe(false);
  });

  it("answers 401 on a wrong password", async () => {
    expect((await login("wrong")).status).toBe(401);
  });

  it("locks the IP after 5 wrong passwords, even for the right one", async () => {
    const ip = nextIp();
    for (let i = 0; i < 5; i++) expect((await login("wrong", ip)).status).toBe(401);
    expect((await login(PASSWORD, ip)).status).toBe(429);
    expect((await login(PASSWORD, nextIp())).status).toBe(200);
  });

  it("logout deletes the session", async () => {
    const t = ((await (await login()).json()) as { token: string }).token;
    expect((await send("GET", "/admin/requests", t)).status).toBe(200);
    expect((await send("POST", "/admin/logout", t)).status).toBe(204);
    expect((await send("GET", "/admin/requests", t)).status).toBe(401);
  });

  it("refuses an expired session", async () => {
    const t = ((await (await login()).json()) as { token: string }).token;
    await env.DB.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    expect((await send("GET", "/admin/requests", t)).status).toBe(401);
    token = ((await (await login()).json()) as { token: string }).token;
  });
});

describe("documents", () => {
  it("creates a rezervare_vanzare with two links and two unused signers", async () => {
    const res = await createSale();
    expect(res.status).toBe(201);
    const b = (await res.json()) as Created;
    expect(b.links.map((l) => l.role).sort()).toEqual(["client", "proprietar"]);
    for (const l of b.links) {
      expect(l.token).toHaveLength(43);
      const left = new Date(l.expiresAt).getTime() - Date.now();
      expect(left).toBeGreaterThan(6.9 * 86400_000);
      expect(left).toBeLessThanOrEqual(7 * 86400_000);
    }
    const rows = await env.DB.prepare("SELECT role, state, token_hash FROM signers WHERE document_id = ?")
      .bind(b.id)
      .all<{ role: string; state: string; token_hash: string }>();
    expect(rows.results).toHaveLength(2);
    expect(rows.results.every((r) => r.state === "unused")).toBe(true);
    expect(rows.results.some((r) => b.links.some((l) => l.token === r.token_hash))).toBe(false);
    const doc = await env.DB.prepare("SELECT status, template_version FROM documents WHERE id = ?").bind(b.id).first();
    expect(doc).toEqual({ status: "trimis", template_version: "rezervare_vanzare@3" });
  });

  it("creates a viewing sheet with one signer", async () => {
    const res = await send("POST", "/admin/documents", token, {
      kind: "fisa_vizionare",
      propertyTitle: "Casă",
      deal: {},
    });
    expect(res.status).toBe(201);
    expect(((await res.json()) as Created).links.map((l) => l.role)).toEqual(["client"]);
  });

  it("rejects invalid deal fields, unknown kinds and bad prefill", async () => {
    expect((await createSale({ deal: { necunoscut: "x" } })).status).toBe(400);
    expect((await createSale({ kind: "altceva" })).status).toBe(400);
    expect((await createSale({ prefill: { client: { nume: "X" } } })).status).toBe(400);
  });

  it("creates from a request: marks it preluat and pre-fills the client", async () => {
    await env.DB.prepare(
      `INSERT INTO requests (id, created_at, property_slug, property_title, kind, name, phone, email, consent_at, status)
       VALUES ('req-1', '2026-12-01T10:00:00.000Z', 'apt-2', 'Apartament 2 camere', 'rezervare', 'Ion Popescu', '+40 722 123 456', 'ion@example.com', '2026-12-01T10:00:00.000Z', 'nou')`,
    ).run();
    const res = await createSale({ requestId: "req-1" });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as Created;
    const req = await env.DB.prepare("SELECT status, document_id FROM requests WHERE id = 'req-1'").first();
    expect(req).toEqual({ status: "preluat", document_id: id });
    const detail = (await (await send("GET", `/admin/documents/${id}`, token)).json()) as DocDetail;
    const client = detail.signers.find((s) => s.role === "client")!;
    expect(client.fields).toMatchObject({ nume: "Ion Popescu", telefon: "+40 722 123 456", email: "ion@example.com" });
    expect(detail.documentId).toBe(id);
    expect(JSON.stringify(detail)).not.toContain("token_hash");
    expect(detail.events.map((e) => e.type)).toEqual(["created"]);
  });

  it("answers 404 for an unknown request id", async () => {
    expect((await createSale({ requestId: "nope" })).status).toBe(404);
  });

  it("uses explicit prefill over request data", async () => {
    const res = await createSale({ prefill: { proprietar: owner } });
    const { id } = (await res.json()) as Created;
    const detail = (await (await send("GET", `/admin/documents/${id}`, token)).json()) as DocDetail;
    expect(detail.signers.find((s) => s.role === "proprietar")!.fields).toMatchObject({ nume: "Maria Ionescu" });
  });

  it("lists documents newest first, filtered by kind, with client name and signer states", async () => {
    const all = (await (await send("GET", "/admin/documents", token)).json()) as { documents: DocSummary[] };
    expect(all.documents.length).toBeGreaterThan(2);
    const dates = all.documents.map((d) => d.createdAt);
    expect([...dates].sort().reverse()).toEqual(dates);
    const fisa = (await (await send("GET", "/admin/documents?kind=fisa_vizionare", token)).json()) as {
      documents: DocSummary[];
    };
    expect(fisa.documents.every((d) => d.kind === "fisa_vizionare")).toBe(true);
    const withReq = all.documents.find((d) => d.clientName === "Ion Popescu")!;
    expect(withReq.status).toBe("trimis");
    expect(withReq.signers).toEqual(
      expect.arrayContaining([
        { role: "client", state: "unused" },
        { role: "proprietar", state: "unused" },
      ]),
    );
    expect((await send("GET", "/admin/documents?kind=x", token)).status).toBe(400);
  });

  it("returns 404 for an unknown document", async () => {
    expect((await send("GET", "/admin/documents/nope", token)).status).toBe(404);
  });

  it("cancels a document, refuses a second cancel and refuses cancelling a signed one", async () => {
    const { id } = (await (await createSale()).json()) as Created;
    expect((await send("POST", `/admin/documents/${id}/cancel`, token)).status).toBe(200);
    const detail = (await (await send("GET", `/admin/documents/${id}`, token)).json()) as DocDetail;
    expect(detail.status).toBe("anulat");
    expect(detail.cancelledAt).toBeTruthy();
    expect(detail.events.map((e) => e.type)).toEqual(["created", "cancelled"]);
    expect((await send("POST", `/admin/documents/${id}/cancel`, token)).status).toBe(409);

    const other = (await (await createSale()).json()) as Created;
    await env.DB.prepare("UPDATE documents SET status = 'semnat' WHERE id = ?").bind(other.id).run();
    expect((await send("POST", `/admin/documents/${other.id}/cancel`, token)).status).toBe(409);
    expect(await env.DB.prepare("SELECT status, cancelled_at FROM documents WHERE id = ?").bind(other.id).first()).toEqual({
      status: "semnat",
      cancelled_at: null,
    });
    const ev = await env.DB.prepare("SELECT COUNT(*) AS n FROM events WHERE document_id = ? AND type = 'cancelled'")
      .bind(other.id)
      .first<{ n: number }>();
    expect(ev!.n).toBe(0);
  });

  it("regenerates a link: new token, new expiry, event; 409 if signed", async () => {
    const created = (await (await createSale()).json()) as Created;
    const old = created.links.find((l) => l.role === "client")!;
    await env.DB.prepare("UPDATE signers SET expires_at = '2020-01-01T00:00:00.000Z' WHERE document_id = ?")
      .bind(created.id)
      .run();
    const res = await send("POST", `/admin/documents/${created.id}/signers/client/regenerate`, token);
    expect(res.status).toBe(200);
    const b = (await res.json()) as { role: string; token: string; expiresAt: string };
    expect(b.role).toBe("client");
    expect(b.token).not.toBe(old.token);
    expect(new Date(b.expiresAt).getTime()).toBeGreaterThan(Date.now() + 6.9 * 86400_000);
    const detail = (await (await send("GET", `/admin/documents/${created.id}`, token)).json()) as DocDetail;
    expect(detail.events.map((e) => e.type)).toContain("link_regenerated");
    expect(detail.signers.find((s) => s.role === "client")!.expiresAt).toBe(b.expiresAt);

    await env.DB.prepare("UPDATE signers SET state = 'signed' WHERE document_id = ? AND role = 'client'")
      .bind(created.id)
      .run();
    expect((await send("POST", `/admin/documents/${created.id}/signers/client/regenerate`, token)).status).toBe(409);
    expect((await send("POST", `/admin/documents/${created.id}/signers/proprietar/regenerate`, token)).status).toBe(200);
    expect((await send("POST", `/admin/documents/${created.id}/signers/nimeni/regenerate`, token)).status).toBe(404);
  });

  it("serves a signature PNG to the admin and 404s a missing one", async () => {
    await env.FILES.put("signatures/doc-x/client.png", new Uint8Array([137, 80, 78, 71]));
    const res = await send("GET", "/admin/files/signatures/doc-x/client.png", token);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([137, 80, 78, 71]);
    expect((await send("GET", "/admin/files/signatures/none.png", token)).status).toBe(404);
  });

  it("deletes rows and R2 objects and leaves one deleted event without personal data", async () => {
    const created = (await (await createSale({ prefill: { proprietar: owner } })).json()) as Created;
    const key = `signatures/${created.id}/client.png`;
    await env.FILES.put(key, new Uint8Array([1, 2, 3]));
    await env.DB.prepare("UPDATE signers SET signature_key = ?, state = 'signed' WHERE document_id = ? AND role = 'client'")
      .bind(key, created.id)
      .run();
    await env.DB.prepare("INSERT INTO events (document_id, type, at) VALUES (?, 'link_opened', '2026-12-01T00:00:00.000Z')")
      .bind(created.id)
      .run();

    const res = await send("DELETE", `/admin/documents/${created.id}`, token);
    expect(res.status).toBe(204);
    const n = async (sql: string) => (await env.DB.prepare(sql).bind(created.id).first<{ n: number }>())!.n;
    expect(await n("SELECT COUNT(*) AS n FROM signers WHERE document_id = ?")).toBe(0);
    expect(await n("SELECT COUNT(*) AS n FROM documents WHERE id = ?")).toBe(0);
    expect(await n("SELECT COUNT(*) AS n FROM events WHERE document_id = ?")).toBe(0);
    expect(await env.FILES.get(key)).toBeNull();

    const ev = await env.DB.prepare("SELECT * FROM events WHERE type = 'deleted' AND meta LIKE ?")
      .bind(`%${created.id}%`)
      .all<{ meta: string }>();
    expect(ev.results).toHaveLength(1);
    for (const k of ["nume", "telefon", "email"]) expect(ev.results[0].meta).not.toContain(k);
    expect(ev.results[0].meta).not.toContain("Maria");
  });

  it("deletes every object under the document's prefix, even ones no signer references", async () => {
    const { id } = (await (await createSale()).json()) as Created;
    for (let i = 0; i < 3; i++) await env.FILES.put(`signatures/${id}/orphan-${i}.png`, new Uint8Array([i]));
    await env.FILES.put(`signatures/${id}x/other.png`, new Uint8Array([9]));
    expect((await send("DELETE", `/admin/documents/${id}`, token)).status).toBe(204);
    expect((await env.FILES.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(0);
    expect(await env.FILES.head(`signatures/${id}x/other.png`)).not.toBeNull();
  });

  it("a retry after the rows are gone still sweeps the prefix and succeeds without a second deleted event", async () => {
    const { id } = (await (await createSale()).json()) as Created;
    expect((await send("DELETE", `/admin/documents/${id}`, token)).status).toBe(204);
    await env.FILES.put(`signatures/${id}/left-over.png`, new Uint8Array([1]));
    expect((await send("DELETE", `/admin/documents/${id}`, token)).status).toBe(204);
    expect((await env.FILES.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(0);
    const ev = await env.DB.prepare("SELECT COUNT(*) AS n FROM events WHERE type = 'deleted' AND meta LIKE ?")
      .bind(`%${id}%`)
      .first<{ n: number }>();
    expect(ev!.n).toBe(1);
  });

  it("sweeps more than one list page", async () => {
    const { id } = (await (await createSale()).json()) as Created;
    const real = env.FILES;
    const small = new Proxy(real, {
      get(t, prop) {
        if (prop === "list") return (o?: R2ListOptions) => t.list({ ...o, limit: 2 });
        const v = Reflect.get(t, prop) as unknown;
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
    for (let i = 0; i < 5; i++) await real.put(`signatures/${id}/p-${i}.png`, new Uint8Array([i]));
    const res = await worker.fetch(
      new Request(`https://api.test/admin/documents/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }),
      { ...testEnv, FILES: small as R2Bucket },
    );
    expect(res.status).toBe(204);
    expect((await real.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(0);
  });

  it("unlinks the request when its document is deleted", async () => {
    await env.DB.prepare(
      `INSERT INTO requests (id, created_at, property_slug, property_title, kind, name, phone, email, consent_at)
       VALUES ('req-2', '2026-12-02T10:00:00.000Z', 'apt-2', 'A', 'vizionare', 'Ana Pop', '+40 722 123 456', 'a@example.com', '2026-12-02T10:00:00.000Z')`,
    ).run();
    const { id } = (await (await createSale({ requestId: "req-2" })).json()) as Created;
    expect((await send("DELETE", `/admin/documents/${id}`, token)).status).toBe(204);
    expect(await env.DB.prepare("SELECT document_id FROM requests WHERE id = 'req-2'").first()).toEqual({ document_id: null });
  });
});

describe("contract_proprietar", () => {
  const fileDeal = { fileSha256: "a".repeat(64), fileSize: "12345" };
  const createContract = (extra: Record<string, unknown> = {}) =>
    send("POST", "/admin/documents", token, {
      kind: "contract_proprietar",
      propertyTitle: "Apartament 3 camere",
      deal: fileDeal,
      prefill: { proprietar: owner },
      ...extra,
    });

  it("creates a contract with an owner link only", async () => {
    const res = await createContract();
    expect(res.status).toBe(201);
    const b = (await res.json()) as Created;
    expect(b.links.map((l) => l.role)).toEqual(["proprietar"]);
    const agency = await env.DB.prepare("SELECT expires_at, fields, state FROM signers WHERE document_id = ? AND role = 'agentie'")
      .bind(b.id)
      .first();
    expect(agency).toEqual({ expires_at: "9999-12-31T00:00:00.000Z", fields: '{"nume":"Vlad Nedelcu"}', state: "unused" });
    const detail = (await (await send("GET", `/admin/documents/${b.id}`, token)).json()) as DocDetail;
    expect(detail.fileUploaded).toBe(false);
    expect(detail.dealFields).toEqual(fileDeal);
    expect(detail.signers.find((s) => s.role === "proprietar")!.fields).toMatchObject({ nume: "Maria Ionescu" });
  });

  it("lists a contract under the owner's name, and a sale still under the client's", async () => {
    const { id } = (await (await createContract()).json()) as Created;
    const { id: saleId } = (await (await createSale({ prefill: { proprietar: owner } })).json()) as Created;
    const list = ((await (await send("GET", "/admin/documents", token)).json()) as { documents: DocSummary[] }).documents;
    expect(list.find((d) => d.id === id)!.clientName).toBe("Maria Ionescu");
    expect(list.find((d) => d.id === saleId)!.clientName).toBeNull();
  });

  it("refuses a contract without a file hash", async () => {
    expect((await createContract({ deal: { fileSize: "12345" } })).status).toBe(400);
  });

  it("refuses prefill for the agency", async () => {
    expect((await createContract({ prefill: { agentie: { nume: "Altcineva" } } })).status).toBe(400);
    expect((await createContract({ prefill: { client: owner } })).status).toBe(400);
  });

  it("does not regenerate the agency link", async () => {
    const { id } = (await (await createContract()).json()) as Created;
    const res = await send("POST", `/admin/documents/${id}/signers/agentie/regenerate`, token);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid", mesaj: "Agenția semnează din administrare." });
  });

  it("reports an uploaded file in the detail", async () => {
    const { id } = (await (await createContract()).json()) as Created;
    await env.DB.prepare("UPDATE documents SET file_key = ? WHERE id = ?").bind(`contracts/${id}/original.pdf`, id).run();
    const detail = (await (await send("GET", `/admin/documents/${id}`, token)).json()) as DocDetail;
    expect(detail.fileUploaded).toBe(true);
  });

  it("deleting a contract removes its file", async () => {
    const { id } = (await (await createContract()).json()) as Created;
    const key = `contracts/${id}/original.pdf`;
    await env.FILES.put(key, new Uint8Array([37, 80, 68, 70]));
    expect((await send("DELETE", `/admin/documents/${id}`, token)).status).toBe(204);
    expect(await env.FILES.get(key)).toBeNull();
  });
});

describe("contract_reprezentare", () => {
  const { dealKeys } = getTemplate("contract_reprezentare");
  const repDeal: Record<string, string> = { ...Object.fromEntries(dealKeys.map((k) => [k, "x"])), comisionFix: "1500" };
  const prefill = { proprietar: { nume: "Maria Ionescu", telefon: "+40 733 000 111" } };
  const create = (d = repDeal, extra: Record<string, unknown> = {}) =>
    send("POST", "/admin/documents", token, { kind: "contract_reprezentare", propertyTitle: "Apartament 3 camere", deal: d, prefill, ...extra });

  it("creates an owner link only and stores the owner's prefill", async () => {
    const res = await create();
    expect(res.status).toBe(201);
    const b = (await res.json()) as Created;
    expect(b.links.map((l) => l.role)).toEqual(["proprietar"]);
    const detail = (await (await send("GET", `/admin/documents/${b.id}`, token)).json()) as DocDetail;
    expect(detail.signers.map((s) => [s.role, s.fields])).toEqual([
      ["proprietar", prefill.proprietar],
      ["agentie", { nume: "Vlad Nedelcu" }],
    ]);
  });

  it("refuses a consent answer given for the owner", async () => {
    for (const k of ["acordDate", "acordPromovare"]) {
      const res = await create(repDeal, { prefill: { proprietar: { ...prefill.proprietar, [k]: "Da, sunt de acord" } } });
      expect(res.status).toBe(400);
    }
  });

  it("is listed under the owner's name", async () => {
    const { id } = (await (await create()).json()) as Created;
    const list = ((await (await send("GET", "/admin/documents?kind=contract_reprezentare", token)).json()) as { documents: DocSummary[] }).documents;
    expect(list.find((d) => d.id === id)!.clientName).toBe("Maria Ionescu");
  });

  it("needs every deal field but the contract number", async () => {
    expect((await create({ ...repDeal, adresa: "" })).status).toBe(400);
    expect((await create({ ...repDeal, nrContract: "" })).status).toBe(201);
  });

  it("fits the body limit with every field at its maximum length in 2-byte letters", async () => {
    const a = (n: number) => "\u0103".repeat(n);
    const longest = {
      ...Object.fromEntries(dealKeys.map((k) => [k, a(300)])),
      nrContract: "12",
      comisionFix: "1500",
      descriere: a(2000),
      vicii: a(1000),
      modificari: a(3000),
    };
    const res = await create(longest, { propertyTitle: a(300) });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as Created;
    expect(((await (await send("GET", `/admin/documents/${id}`, token)).json()) as DocDetail).dealFields).toEqual(longest);
  });

  it("refuses an uploaded file", async () => {
    const { id } = (await (await create()).json()) as Created;
    const res = await call(`/admin/documents/${id}/file`, {
      method: "PUT",
      token,
      body: "%PDF",
      headers: { "Content-Type": "application/pdf", "Content-Length": "4" },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ mesaj: "Documentul nu acceptă un fișier." });
    expect((await env.FILES.list({ prefix: `contracts/${id}/` })).objects).toHaveLength(0);
  });
});

describe("contract file upload", () => {
  const bytes = new TextEncoder().encode("%PDF-1.4 contract bytes");
  const hex = async (b: Uint8Array) =>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (x) => x.toString(16).padStart(2, "0")).join("");
  const setup = async (b: Uint8Array = bytes) => {
    const res = await send("POST", "/admin/documents", token, {
      kind: "contract_proprietar",
      propertyTitle: "Apartament 3 camere",
      deal: { fileSha256: await hex(b), fileSize: String(b.byteLength) },
      prefill: { proprietar: owner },
    });
    const { id } = (await res.json()) as Created;
    return { id, key: `contracts/${id}/original.pdf` };
  };
  const put = (id: string, body: Uint8Array, headers: Record<string, string> = {}) =>
    call(`/admin/documents/${id}/file`, {
      method: "PUT",
      token,
      body,
      headers: { "Content-Type": "application/pdf", "Content-Length": String(body.byteLength), ...headers },
    });
  const stored = async (key: string) => {
    const o = await env.FILES.get(key);
    return o ? new Uint8Array(await o.arrayBuffer()) : null;
  };

  it("stores the uploaded contract when the hash matches", async () => {
    const { id, key } = await setup();
    const res = await put(id, bytes);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await stored(key)).toEqual(bytes);
    expect(await env.DB.prepare("SELECT file_key FROM documents WHERE id = ?").bind(id).first()).toEqual({ file_key: key });
    const ev = await env.DB.prepare("SELECT meta FROM events WHERE document_id = ? AND type = 'file_uploaded'").bind(id).first<{ meta: string }>();
    expect(JSON.parse(ev!.meta)).toEqual({ size: bytes.byteLength });
    const detail = (await (await send("GET", `/admin/documents/${id}`, token)).json()) as DocDetail;
    expect(detail.fileUploaded).toBe(true);
  });

  it("rejects bytes that do not match the hash", async () => {
    const { id, key } = await setup();
    const bad = new TextEncoder().encode("%PDF-1.4 contract bytez");
    expect(bad.byteLength).toBe(bytes.byteLength);
    const res = await put(id, bad);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "fisier_corupt", mesaj: "Fișierul primit nu corespunde amprentei. Încearcă din nou." });
    expect(await env.FILES.get(key)).toBeNull();
    expect(await env.DB.prepare("SELECT file_key FROM documents WHERE id = ?").bind(id).first()).toEqual({ file_key: null });
  });

  it("accepts the same file twice and keeps it when a bad retry follows", async () => {
    const { id, key } = await setup();
    expect((await put(id, bytes)).status).toBe(200);
    expect((await put(id, bytes)).status).toBe(200);
    const bad = new TextEncoder().encode("%PDF-1.4 contract bytez");
    expect((await put(id, bad)).status).toBe(400);
    expect(await stored(key)).toEqual(bytes);
  });

  it("refuses a new file after a signature", async () => {
    const { id, key } = await setup();
    await env.DB.prepare("UPDATE signers SET state = 'signed' WHERE document_id = ? AND role = 'proprietar'").bind(id).run();
    const res = await put(id, bytes);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "fisier_blocat", mesaj: "Contractul nu mai poate fi schimbat după prima semnătură." });
    expect(await env.FILES.get(key)).toBeNull();
  });

  it("refuses a body over 5 MB", async () => {
    const { id } = await setup();
    const res = await put(id, bytes, { "Content-Length": "5242881" });
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: string }).error).toBe("fisier_mare");
  });

  it("refuses a missing Content-Length, a wrong size, a cancelled or non-contract document", async () => {
    const { id } = await setup();
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(bytes);
        c.close();
      },
    });
    const noLength = await call(`/admin/documents/${id}/file`, {
      method: "PUT",
      token,
      body: stream,
      duplex: "half",
      headers: { "Content-Type": "application/pdf" },
    } as RequestInit);
    expect(noLength.status).toBe(411);
    expect((await put(id, bytes, { "Content-Length": String(bytes.byteLength + 1) })).status).toBe(400);
    expect((await put("nope", bytes)).status).toBe(404);
    const sale = (await (await createSale()).json()) as Created;
    expect((await put(sale.id, bytes)).status).toBe(400);
    await send("POST", `/admin/documents/${id}/cancel`, token);
    const res = await put(id, bytes);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("document_anulat");
  });

  it("serves contracts as PDF", async () => {
    const { id, key } = await setup();
    await put(id, bytes);
    const res = await send("GET", `/admin/files/${encodeURIComponent(key)}`, token);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });
});

describe("rate_limits purge", () => {
  const now = () => Math.floor(Date.now() / 1000);
  const put = (key: string, ws: number) =>
    env.DB.prepare("INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)").bind(key, ws).run();
  const has = async (key: string) =>
    (await env.DB.prepare("SELECT 1 AS x FROM rate_limits WHERE key = ?1").bind(key).first()) !== null;

  it("deletes rows older than 24 h but keeps in-window counters and active locks", async () => {
    await put("request:old", now() - 90_000);
    await put("loginlock:expired", now() - 90_000);
    await put("request:fresh", now() - 100);
    await put("loginlock:active", now() + 3000);
    await login("wrong-password", nextIp());
    expect(await has("request:old")).toBe(false);
    expect(await has("loginlock:expired")).toBe(false);
    expect(await has("request:fresh")).toBe(true);
    expect(await has("loginlock:active")).toBe(true);
  });
});

describe("requests", () => {
  it("lists newest first, patches the status and deletes", async () => {
    await env.DB.prepare(
      `INSERT INTO requests (id, created_at, property_slug, property_title, kind, name, phone, email, consent_at)
       VALUES ('req-3', '2026-12-03T10:00:00.000Z', 'apt-3', 'B', 'vizionare', 'Dan Vlad', '+40 722 123 456', 'd@example.com', '2026-12-03T10:00:00.000Z')`,
    ).run();
    await env.DB.prepare("INSERT INTO events (request_id, type, at) VALUES ('req-3', 'request_received', '2026-12-03T10:00:00.000Z')").run();
    const list = (await (await send("GET", "/admin/requests", token)).json()) as { requests: RequestRow[] };
    const dates = list.requests.map((r) => r.createdAt);
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(list.requests.find((r) => r.id === "req-3")).toMatchObject({ name: "Dan Vlad", status: "nou", kind: "vizionare" });

    expect((await send("PATCH", "/admin/requests/req-3", token, { status: "respins" })).status).toBe(200);
    expect(await env.DB.prepare("SELECT status FROM requests WHERE id = 'req-3'").first()).toEqual({ status: "respins" });
    expect((await send("PATCH", "/admin/requests/req-3", token, { status: "altceva" })).status).toBe(400);
    expect((await send("PATCH", "/admin/requests/nope", token, { status: "nou" })).status).toBe(404);

    expect((await send("DELETE", "/admin/requests/req-3", token)).status).toBe(204);
    expect(await env.DB.prepare("SELECT id FROM requests WHERE id = 'req-3'").first()).toBeNull();
    const ev = await env.DB.prepare("SELECT meta FROM events WHERE type = 'deleted' AND meta LIKE '%req-3%'").all<{ meta: string }>();
    expect(ev.results).toHaveLength(1);
    expect(ev.results[0].meta).not.toContain("Dan");
    expect((await send("DELETE", "/admin/requests/req-3", token)).status).toBe(404);
  });

  it("deleting a request that has a document keeps the document", async () => {
    await env.DB.prepare(
      `INSERT INTO requests (id, created_at, property_slug, property_title, kind, name, phone, email, consent_at)
       VALUES ('req-4', '2026-12-04T10:00:00.000Z', 'apt-3', 'B', 'vizionare', 'Eva Rus', '+40 722 123 456', 'e@example.com', '2026-12-04T10:00:00.000Z')`,
    ).run();
    const { id } = (await (await createSale({ requestId: "req-4" })).json()) as Created;
    expect((await send("DELETE", "/admin/requests/req-4", token)).status).toBe(204);
    expect(await env.DB.prepare("SELECT request_id FROM documents WHERE id = ?").bind(id).first()).toEqual({ request_id: null });
  });
});

describe("routing", () => {
  it("404s unknown admin routes and 405s wrong methods after auth", async () => {
    expect((await send("GET", "/admin/nothing", token)).status).toBe(404);
    expect((await send("PUT", "/admin/requests", token)).status).toBe(405);
    expect((await send("GET", "/admin/login", token)).status).toBe(405);
  });
});
