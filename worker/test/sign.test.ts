import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { canonicalText, sha256Hex } from "../../src/lib/documente/canonical";
import { ACORD, getTemplate } from "../../src/lib/documente";
import { dataAzi, signerFieldsSchema } from "../../src/lib/documente/schema";
import type { DocDetail } from "../../src/lib/documente/api-types";
import worker from "../src/index";

const PASSWORD = "test-password-not-a-real-one-0123456789";
let testEnv: typeof env;
let adminToken: string;

const call = (path: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  headers.set("CF-Connecting-IP", "192.0.2.77");
  headers.set("User-Agent", "vitest-signer");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return worker.fetch(new Request(`https://api.test${path}`, { ...init, headers }), testEnv);
};
const admin = (method: string, path: string, body?: unknown) =>
  call(path, {
    method,
    headers: { Authorization: `Bearer ${adminToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeAll(async () => {
  testEnv = { ...env, ADMIN_PASSWORD_SHA256: await sha256Hex(PASSWORD) };
  const res = await call("/admin/login", { method: "POST", body: JSON.stringify({ password: PASSWORD }) });
  adminToken = ((await res.json()) as { token: string }).token;
});

const person = (nume: string, extra: Record<string, string> = {}) => ({
  nume,
  cnp: "1800501123455",
  actIdentitate: "TM 123456",
  cetatenie: "română",
  domiciliu: "Str. Florilor 3, Timișoara",
  telefon: "+40 733 000 111",
  email: "x@example.com",
  ...extra,
});
const deal = { pret: "100000 EUR" };

type Created = { id: string; links: { role: string; token: string }[] };
async function createSale(): Promise<{ id: string; tokens: Record<string, string> }> {
  const res = await admin("POST", "/admin/documents", {
    kind: "rezervare_vanzare",
    propertyTitle: "Apartament",
    deal,
  });
  const b = (await res.json()) as Created;
  return { id: b.id, tokens: Object.fromEntries(b.links.map((l) => [l.role, l.token])) };
}

const png = (bytes = 2000) => {
  const a = new Uint8Array(bytes);
  a.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let bin = "";
  for (const b of a) bin += String.fromCharCode(b);
  return btoa(bin);
};

async function hashFor(role: "client" | "proprietar", fields: Record<string, string>, d = deal) {
  const template = getTemplate("rezervare_vanzare");
  return sha256Hex(canonicalText({ template, deal: d, signers: { [role]: fields } as never }, role));
}

async function sign(
  token: string,
  role: "client" | "proprietar",
  fields: Record<string, string>,
  over: Record<string, unknown> = {},
) {
  return call(`/sign/${token}`, {
    method: "POST",
    body: JSON.stringify({
      fields,
      consent: true,
      signaturePng: png(),
      points: 40,
      textSha256: await hashFor(role, fields),
      ...over,
    }),
  });
}
const code = async (res: Response) => ((await res.json()) as { error: string }).error;
const detail = async (id: string) => (await (await admin("GET", `/admin/documents/${id}`)).json()) as DocDetail;

describe("GET /sign/:token", () => {
  it("returns the signer's view and logs link_opened", async () => {
    const { id, tokens } = await createSale();
    const res = await call(`/sign/${tokens.client}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      role: "client",
      kind: "rezervare_vanzare",
      templateVersion: "rezervare_vanzare@3",
      deal,
      fields: {},
      otherSigned: false,
      complete: false,
      signed: false,
      fileReady: true,
    });
    expect((await detail(id)).events.map((e) => e.type)).toContain("link_opened");
  });

  it.each(["fisa_vizionare", "rezervare_vanzare", "rezervare_inchiriere"])("keeps the same fields for %s, without the property", async (kind) => {
    const res = await admin("POST", "/admin/documents", { kind, propertyTitle: "Apartament", deal: {} });
    const b = (await res.json()) as Created;
    const info = (await (await call(`/sign/${b.links[0].token}`)).json()) as Record<string, unknown>;
    expect(Object.keys(info).sort()).toEqual(
      ["complete", "deal", "fields", "fileReady", "kind", "otherSigned", "role", "signed", "templateVersion"],
    );
  });

  it("404 link_invalid for an unknown token", async () => {
    const res = await call(`/sign/${"A".repeat(43)}`);
    expect(res.status).toBe(404);
    expect(await code(res)).toBe("link_invalid");
  });

  it("410 link_expirat after expiry, on GET and POST", async () => {
    const { id, tokens } = await createSale();
    await env.DB.prepare("UPDATE signers SET expires_at = '2000-01-01T00:00:00.000Z' WHERE document_id = ?").bind(id).run();
    const g = await call(`/sign/${tokens.client}`);
    expect(g.status).toBe(410);
    expect(await code(g)).toBe("link_expirat");
    const p = await sign(tokens.client, "client", person("Ion Popescu"));
    expect(p.status).toBe(410);
    expect(await code(p)).toBe("link_expirat");
  });

  it("410 document_anulat after cancel, on GET and POST", async () => {
    const { id, tokens } = await createSale();
    expect((await admin("POST", `/admin/documents/${id}/cancel`)).status).toBe(200);
    const g = await call(`/sign/${tokens.client}`);
    expect(g.status).toBe(410);
    expect(await code(g)).toBe("document_anulat");
    const p = await sign(tokens.client, "client", person("Ion Popescu"));
    expect(p.status).toBe(410);
    expect(await code(p)).toBe("document_anulat");
    expect((await detail(id)).signers.every((s) => s.state === "unused")).toBe(true);
  });
});

describe("POST /sign/:token", () => {
  it("client then owner: status partial then semnat, hashes and R2 objects stored", async () => {
    const { id, tokens } = await createSale();
    const client = person("Ion Popescu");
    const owner = person("Maria Ionescu");

    const r1 = await sign(tokens.client, "client", client);
    expect(r1.status).toBe(201);
    let d = await detail(id);
    expect(d.status).toBe("partial");
    expect(d.documentSha256).toBeNull();
    const c = d.signers.find((s) => s.role === "client")!;
    expect(c.state).toBe("signed");
    expect(c.textSha256).toBe(await hashFor("client", client));
    expect(c.ip).toBe("192.0.2.77");
    expect(c.userAgent).toBe("vitest-signer");
    expect(c.consentAt).toBeTruthy();
    expect(c.signatureKey).toMatch(new RegExp(`^signatures/${id}/client[.-]`));
    expect(await env.FILES.head(c.signatureKey!)).not.toBeNull();

    const view = (await (await call(`/sign/${tokens.proprietar}`)).json()) as { otherSigned: boolean };
    expect(view.otherSigned).toBe(true);
    expect((await call(`/sign/${tokens.proprietar}/document`)).status).toBe(200);

    const r2 = await sign(tokens.proprietar, "proprietar", owner);
    expect(r2.status).toBe(201);
    d = await detail(id);
    expect(d.status).toBe("semnat");
    const template = getTemplate("rezervare_vanzare");
    expect(d.documentSha256).toBe(
      await sha256Hex(canonicalText({ template, deal, signers: { client, proprietar: owner } })),
    );
    expect(d.events.filter((e) => e.type === "signed")).toHaveLength(2);
    expect((await env.FILES.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(2);
  });

  it("serves a partly signed /document without the other party's data", async () => {
    const { tokens } = await createSale();
    const owner = person("Maria Ionescu");
    await sign(tokens.proprietar, "proprietar", owner);

    type Partial = {
      status: string;
      role: string;
      documentSha256: string | null;
      signers: { role: string; state: string; fields: Record<string, string>; signedAt: string | null; ip: string | null; telefon?: string }[];
      signatures: Record<string, string>;
    };
    const byClient = (await (await call(`/sign/${tokens.client}/document`)).json()) as Partial;
    expect(byClient.status).toBe("partial");
    expect(byClient.role).toBe("client");
    expect(byClient.documentSha256).toBeNull();
    const o = byClient.signers.find((s) => s.role === "proprietar")!;
    expect(o).toMatchObject({ state: "signed", fields: { nume: "Maria Ionescu" }, ip: null });
    expect(o.signedAt).toBeTruthy();
    expect(o.telefon).toBeUndefined();
    expect(JSON.stringify(byClient)).not.toContain(owner.cnp);
    expect(JSON.stringify(byClient)).not.toContain("192.0.2.77");
    expect(byClient.signers.find((s) => s.role === "client")).toMatchObject({ state: "unused", fields: {}, signedAt: null, ip: null });
    expect(Object.keys(byClient.signatures)).toEqual(["proprietar"]);

    // The signer who signed gets their own data back in full.
    const byOwner = (await (await call(`/sign/${tokens.proprietar}/document`)).json()) as Partial;
    expect(byOwner.signers.find((s) => s.role === "proprietar")).toMatchObject({ fields: owner, ip: "192.0.2.77", telefon: owner.telefon });
  });

  it("serves /document once complete, to either signer", async () => {
    const { id, tokens } = await createSale();
    await sign(tokens.client, "client", person("Ion Popescu"));
    await sign(tokens.proprietar, "proprietar", person("Maria Ionescu"));
    for (const t of [tokens.client, tokens.proprietar]) {
      const res = await call(`/sign/${t}/document`);
      expect(res.status).toBe(200);
      const b = (await res.json()) as {
        documentId: string;
        kind: string;
        templateVersion: string;
        deal: unknown;
        documentSha256: string;
        signers: { role: string; fields: { nume: string }; signedAt: string; ip: string; telefon: string }[];
        signatures: Record<string, string>;
      };
      expect(b.documentId).toBe(id);
      expect(b.kind).toBe("rezervare_vanzare");
      expect(b.documentSha256).toHaveLength(64);
      expect(b.signers.map((s) => s.role).sort()).toEqual(["client", "proprietar"]);
      expect(b.signers[0].telefon).toBe("+40 733 000 111");
      expect(b.signers[0].ip).toBe("192.0.2.77");
      expect(b.signatures.client).toBe(png());
      expect(b.signatures.proprietar).toBe(png());
    }
    const again = (await (await call(`/sign/${tokens.client}`)).json()) as { complete: boolean; signed: boolean };
    expect(again).toMatchObject({ complete: true, signed: true });
  });

  it("/document returns exact PNG bytes for every length mod 3", async () => {
    const { tokens } = await createSale();
    const c = person("Ion Popescu");
    const o = person("Maria Ionescu");
    await sign(tokens.client, "client", c, { signaturePng: png(2001) });
    await sign(tokens.proprietar, "proprietar", o, { signaturePng: png(2002) });
    const b = (await (await call(`/sign/${tokens.client}/document`)).json()) as { signatures: Record<string, string> };
    expect(b.signatures.client).toBe(png(2001));
    expect(b.signatures.proprietar).toBe(png(2002));
  });

  it("/document honours expiry", async () => {
    const { id, tokens } = await createSale();
    await sign(tokens.client, "client", person("Ion Popescu"));
    await sign(tokens.proprietar, "proprietar", person("Maria Ionescu"));
    await env.DB.prepare("UPDATE signers SET expires_at = '2000-01-01T00:00:00.000Z' WHERE document_id = ?").bind(id).run();
    expect((await call(`/sign/${tokens.client}/document`)).status).toBe(410);
  });

  it("two parallel POSTs for one token: exactly one 201, one 409 deja_semnat, one R2 object", async () => {
    const { id, tokens } = await createSale();
    const fields = person("Ion Popescu");
    const [a, b] = await Promise.all([
      sign(tokens.client, "client", fields),
      sign(tokens.client, "client", fields),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await code(a.status === 409 ? a : b)).toBe("deja_semnat");
    const d = await detail(id);
    expect(d.events.filter((e) => e.type === "signed")).toHaveLength(1);
    const objects = (await env.FILES.list({ prefix: `signatures/${id}/` })).objects;
    expect(objects).toHaveLength(1);
    expect(objects[0].key).toBe(d.signers.find((s) => s.role === "client")!.signatureKey);
  });

  it("a second POST after signing is 409 deja_semnat", async () => {
    const { tokens } = await createSale();
    const f = person("Ion Popescu");
    expect((await sign(tokens.client, "client", f)).status).toBe(201);
    const res = await sign(tokens.client, "client", f);
    expect(res.status).toBe(409);
    expect(await code(res)).toBe("deja_semnat");
  });

  it("both signers at once: document ends semnat with its hash", async () => {
    const { id, tokens } = await createSale();
    const [a, b] = await Promise.all([
      sign(tokens.client, "client", person("Ion Popescu")),
      sign(tokens.proprietar, "proprietar", person("Maria Ionescu")),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    const d = await detail(id);
    expect(d.status).toBe("semnat");
    expect(d.documentSha256).toHaveLength(64);
  });

  it("refuses an empty signature (points < 20) with 400 semnatura_goala", async () => {
    const { id, tokens } = await createSale();
    const res = await sign(tokens.client, "client", person("Ion Popescu"), { points: 3 });
    expect(res.status).toBe(400);
    expect(await code(res)).toBe("semnatura_goala");
    expect((await detail(id)).status).toBe("trimis");
  });

  it("413 for a PNG over 300 KB", async () => {
    const { tokens } = await createSale();
    const res = await sign(tokens.client, "client", person("Ion Popescu"), { signaturePng: png(300 * 1024 + 1) });
    expect(res.status).toBe(413);
  });

  it("accepts a 300 KB PNG sent as a data URL", async () => {
    const { tokens } = await createSale();
    const res = await sign(tokens.client, "client", person("Ion Popescu"), {
      signaturePng: `data:image/png;base64,${png(300 * 1024)}`,
    });
    expect(res.status).toBe(201);
  });

  it("400 invalid for a non-PNG, missing consent or bad fields", async () => {
    const { tokens } = await createSale();
    const f = person("Ion Popescu");
    expect((await sign(tokens.client, "client", f, { signaturePng: btoa("not a png at all") })).status).toBe(400);
    expect((await sign(tokens.client, "client", f, { consent: false })).status).toBe(400);
    expect((await sign(tokens.client, "client", { ...f, nume: "" })).status).toBe(400);
    expect((await sign(tokens.client, "client", { ...f, sursa: "" })).status).toBe(400);
  });

  it("409 text_diferit when the hash does not match the fields", async () => {
    const { id, tokens } = await createSale();
    const res = await sign(tokens.client, "client", person("Ion Popescu"), { textSha256: "0".repeat(64) });
    expect(res.status).toBe(409);
    expect(await code(res)).toBe("text_diferit");
    expect((await detail(id)).status).toBe("trimis");
    expect((await env.FILES.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(0);
  });

  it("cedilla and comma-below names give the same hash and are stored as comma-below", async () => {
    const a = await createSale();
    const b = await createSale();
    const cedilla = person("Ştefan Ţurcanu");
    const comma = person("Ștefan Țurcanu");
    const ra = await sign(a.tokens.client, "client", cedilla, { textSha256: await hashFor("client", cedilla) });
    expect(ra.status).toBe(201);
    expect((await sign(b.tokens.client, "client", comma)).status).toBe(201);
    const da = (await detail(a.id)).signers.find((s) => s.role === "client")!;
    const db = (await detail(b.id)).signers.find((s) => s.role === "client")!;
    expect(da.textSha256).toBe(db.textSha256);
    expect(da.fields.nume).toBe("Ștefan Țurcanu");
  });
});

describe("self-healing and failure paths", () => {
  it("/document computes and stores a missing document_sha256 of a semnat document", async () => {
    const { id, tokens } = await createSale();
    const client = person("Ion Popescu");
    const owner = person("Maria Ionescu");
    await sign(tokens.client, "client", client);
    await sign(tokens.proprietar, "proprietar", owner);
    const expected = (await detail(id)).documentSha256;
    await env.DB.prepare("UPDATE documents SET document_sha256 = NULL WHERE id = ?").bind(id).run();

    const res = await call(`/sign/${tokens.client}/document`);
    expect(((await res.json()) as { documentSha256: string }).documentSha256).toBe(expected);
    const row = await env.DB.prepare("SELECT document_sha256 FROM documents WHERE id = ?").bind(id).first();
    expect(row).toEqual({ document_sha256: expected });
  });

  it("admin detail heals a missing document_sha256 too", async () => {
    const { id, tokens } = await createSale();
    await sign(tokens.client, "client", person("Ion Popescu"));
    await sign(tokens.proprietar, "proprietar", person("Maria Ionescu"));
    const expected = (await detail(id)).documentSha256;
    await env.DB.prepare("UPDATE documents SET document_sha256 = NULL WHERE id = ?").bind(id).run();
    expect((await detail(id)).documentSha256).toBe(expected);
  });

  it("keeps the R2 object when the batch committed but the call threw", async () => {
    const { id, tokens } = await createSale();
    const real = env.DB;
    const flaky = new Proxy(real, {
      get(t, prop) {
        if (prop === "batch") {
          return async (stmts: D1PreparedStatement[]) => {
            await t.batch(stmts);
            throw new Error("response lost");
          };
        }
        const v = Reflect.get(t, prop) as unknown;
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
    const f = person("Ion Popescu");
    const body = JSON.stringify({ fields: f, consent: true, signaturePng: png(), points: 40, textSha256: await hashFor("client", f) });
    const res = await worker.fetch(
      new Request(`https://api.test/sign/${tokens.client}`, { method: "POST", body, headers: { "Content-Type": "application/json" } }),
      { ...testEnv, DB: flaky as D1Database },
    );
    expect(res.status).toBe(500);
    const s = (await detail(id)).signers.find((x) => x.role === "client")!;
    expect(s.state).toBe("signed");
    expect(await env.FILES.head(s.signatureKey!)).not.toBeNull();
  });
});

describe("regenerating the link of a signed signer (download link for the copy)", () => {
  const regen = (id: string, role: string) => admin("POST", `/admin/documents/${id}/signers/${role}/regenerate`);

  it("on a semnat document: new link only downloads, signing state is untouched", async () => {
    const { id, tokens } = await createSale();
    await sign(tokens.client, "client", person("Ion Popescu"));
    await sign(tokens.proprietar, "proprietar", person("Maria Ionescu"));
    await env.DB.prepare("UPDATE signers SET expires_at = '2000-01-01T00:00:00.000Z' WHERE document_id = ?").bind(id).run();
    expect((await call(`/sign/${tokens.client}/document`)).status).toBe(410);
    const before = await detail(id);
    const row = async (sql: string) => (await env.DB.prepare(sql).bind(id).all()).results;
    const signersBefore = await row("SELECT id, state, signed_at, signature_key, consent_at, text_sha256, fields FROM signers WHERE document_id = ? ORDER BY id");

    const res = await regen(id, "client");
    expect(res.status).toBe(200);
    const b = (await res.json()) as { token: string };

    const after = await detail(id);
    expect(after.status).toBe("semnat");
    expect(after.documentSha256).toBe(before.documentSha256);
    expect(await row("SELECT id, state, signed_at, signature_key, consent_at, text_sha256, fields FROM signers WHERE document_id = ? ORDER BY id")).toEqual(signersBefore);
    expect((await call(`/sign/${b.token}`, { method: "POST", body: "{}" })).status).toBe(409);
    expect((await call(`/sign/${b.token}/document`)).status).toBe(200);
    expect((await call(`/sign/${tokens.client}/document`)).status).toBe(404);
  });

  it("409 for a signed signer while the document is partial", async () => {
    const { id, tokens } = await createSale();
    await sign(tokens.client, "client", person("Ion Popescu"));
    expect((await detail(id)).status).toBe("partial");
    expect((await regen(id, "client")).status).toBe(409);
  });

  it("409 for a signed signer of a cancelled document", async () => {
    const { id, tokens } = await createSale();
    await sign(tokens.client, "client", person("Ion Popescu"));
    await env.DB.prepare("UPDATE documents SET status = 'anulat' WHERE id = ?").bind(id).run();
    expect((await regen(id, "client")).status).toBe(409);
  });
});

describe("template version guard", () => {
  const stale = (id: string) =>
    env.DB.prepare("UPDATE documents SET template_version = 'rezervare_vanzare@0', document_sha256 = NULL WHERE id = ?")
      .bind(id)
      .run();

  it("POST /sign refuses with 409 versiune", async () => {
    const { id, tokens } = await createSale();
    await stale(id);
    const res = await sign(tokens.client, "client", person("Ion Popescu"));
    expect(res.status).toBe(409);
    expect(await code(res)).toBe("versiune");
    expect((await detail(id)).status).toBe("trimis");
    expect((await env.FILES.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(0);
  });

  it("does not compute or persist a hash for a document of another template version", async () => {
    const { id, tokens } = await createSale();
    await sign(tokens.client, "client", person("Ion Popescu"));
    await sign(tokens.proprietar, "proprietar", person("Maria Ionescu"));
    await stale(id);
    expect((await detail(id)).documentSha256).toBeNull();
    expect((await call(`/sign/${tokens.client}/document`)).status).toBe(409);
    expect(await env.DB.prepare("SELECT document_sha256 FROM documents WHERE id = ?").bind(id).first()).toEqual({
      document_sha256: null,
    });
  });
});

describe("a revoked link cannot sign", () => {
  it("the sign UPDATE is pinned to the token hash", async () => {
    const { id, tokens } = await createSale();
    const real = env.DB;
    let revoked = false;
    const racing = new Proxy(real, {
      get(t, prop) {
        if (prop === "batch") {
          return async (stmts: D1PreparedStatement[]) => {
            if (!revoked) {
              revoked = true;
              await t.prepare("UPDATE signers SET token_hash = 'revoked' WHERE document_id = ? AND role = 'client'").bind(id).run();
            }
            return t.batch(stmts);
          };
        }
        const v = Reflect.get(t, prop) as unknown;
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
    const f = person("Ion Popescu");
    const body = JSON.stringify({ fields: f, consent: true, signaturePng: png(), points: 40, textSha256: await hashFor("client", f) });
    const res = await worker.fetch(
      new Request(`https://api.test/sign/${tokens.client}`, { method: "POST", body, headers: { "Content-Type": "application/json" } }),
      { ...testEnv, DB: racing as D1Database },
    );
    expect(res.status).toBe(404);
    expect((await detail(id)).signers.find((s) => s.role === "client")!.state).toBe("unused");
    expect((await env.FILES.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(0);
  });
});

describe("contract_proprietar", () => {
  const pdf = new TextEncoder().encode("%PDF-1.4 contract bytes");
  const contractDeal = { fileSha256: "a".repeat(64), fileSize: String(pdf.byteLength) };
  const owner = person("Maria Ionescu");
  const agency = { nume: "Vlad Nedelcu" };

  async function createContract(upload = true): Promise<{ id: string; token: string }> {
    const res = await admin("POST", "/admin/documents", {
      kind: "contract_proprietar",
      propertyTitle: "Apartament 3 camere",
      deal: contractDeal,
    });
    const b = (await res.json()) as Created;
    if (upload) {
      const key = `contracts/${b.id}/original.pdf`;
      await env.FILES.put(key, pdf);
      await env.DB.prepare("UPDATE documents SET file_key = ? WHERE id = ?").bind(key, b.id).run();
    }
    return { id: b.id, token: b.links.find((l) => l.role === "proprietar")!.token };
  }
  const contractBody = async (role: "proprietar" | "agentie", fields: Record<string, string>) =>
    JSON.stringify({
      fields,
      consent: true,
      signaturePng: png(),
      points: 40,
      textSha256: await sha256Hex(
        canonicalText({ template: getTemplate("contract_proprietar"), deal: contractDeal, signers: { [role]: fields } as never }, role),
      ),
    });
  it("the owner's sign info names the property", async () => {
    const { token } = await createContract();
    const info = (await (await call(`/sign/${token}`)).json()) as { propertyTitle?: string };
    expect(info.propertyTitle).toBe("Apartament 3 camere");
  });
  const ownerSign = async (token: string) => call(`/sign/${token}`, { method: "POST", body: await contractBody("proprietar", owner) });
  const agencySign = async (id: string) =>
    call(`/admin/documents/${id}/sign`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: await contractBody("agentie", agency),
    });

  it("owner cannot sign a contract before the file is uploaded", async () => {
    const { id, token } = await createContract(false);
    expect(((await (await call(`/sign/${token}`)).json()) as { fileReady: boolean }).fileReady).toBe(false);
    const res = await ownerSign(token);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "fisier_lipsa", mesaj: "Contractul nu a fost încă încărcat." });
    expect((await env.FILES.list({ prefix: `signatures/${id}/` })).objects).toHaveLength(0);
    expect((await agencySign(id)).status).toBe(409);
  });

  it("agency signs from the admin", async () => {
    const { id, token } = await createContract();
    expect(((await (await call(`/sign/${token}`)).json()) as { fileReady: boolean }).fileReady).toBe(true);
    const res = await agencySign(id);
    expect(res.status).toBe(201);
    const d = await detail(id);
    expect(d.status).toBe("partial");
    const a = d.signers.find((s) => s.role === "agentie")!;
    expect(a.state).toBe("signed");
    expect(a.fields).toEqual(agency);
    expect(a.signatureKey).toMatch(new RegExp(`^signatures/${id}/agentie-`));
  });

  it("agency double sign stores one signature", async () => {
    const { id } = await createContract();
    const [a, b] = await Promise.all([agencySign(id), agencySign(id)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await code(a.status === 409 ? a : b)).toBe("deja_semnat");
    const objects = (await env.FILES.list({ prefix: `signatures/${id}/agentie-` })).objects;
    expect(objects).toHaveLength(1);
    expect(objects[0].key).toBe((await detail(id)).signers.find((s) => s.role === "agentie")!.signatureKey);
  });

  it("contract completes after both sign, in either order", async () => {
    const expected = await sha256Hex(
      canonicalText({ template: getTemplate("contract_proprietar"), deal: contractDeal, signers: { proprietar: owner, agentie: agency } as never }),
    );
    for (const ownerFirst of [true, false]) {
      const { id, token } = await createContract();
      const steps = ownerFirst ? [() => ownerSign(token), () => agencySign(id)] : [() => agencySign(id), () => ownerSign(token)];
      for (const step of steps) expect((await step()).status).toBe(201);
      const d = await detail(id);
      expect(d.status).toBe("semnat");
      expect(d.documentSha256).toBe(expected);
    }
  });

  it("serves the contract file to its signers only", async () => {
    const { token } = await createContract();
    const res = await call(`/sign/${token}/file`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toBe('inline; filename="contract.pdf"');
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(pdf);

    const sale = await createSale();
    const other = await call(`/sign/${sale.tokens.client}/file`);
    expect(other.status).toBe(404);
    expect(await code(other)).toBe("fisier_lipsa");
    const notUploaded = await createContract(false);
    expect(await code(await call(`/sign/${notUploaded.token}/file`))).toBe("fisier_lipsa");
  });

  it("cancelled document file is not served", async () => {
    const { id, token } = await createContract();
    expect((await admin("POST", `/admin/documents/${id}/cancel`)).status).toBe(200);
    const res = await call(`/sign/${token}/file`);
    expect(res.status).toBe(410);
    expect(await code(res)).toBe("document_anulat");
    const a = await agencySign(id);
    expect(a.status).toBe(410);
    expect(await code(a)).toBe("document_anulat");
  });
});

describe("contract_inchiriere", () => {
  const template = getTemplate("contract_inchiriere");
  const rent = { ...Object.fromEntries(template.dealKeys.map((k) => [k, `val-${k}`])), chirie: "800", durataLuni: "12", ziuaPlatii: "15", persoaneMax: "2", plataLaSemnare: "suma ".repeat(120).trim() };
  const create = (d: Record<string, string>) =>
    admin("POST", "/admin/documents", { kind: "contract_inchiriere", propertyTitle: "Garsonieră", deal: d });

  it("is signed by the owner and the tenant, and the hash covers both and the payment clause", async () => {
    const res = await create(rent);
    expect(res.status).toBe(201);
    const { id, links } = (await res.json()) as Created;
    expect(links.map((l) => l.role)).toEqual(["proprietar", "client"]);
    const signers: Record<string, Record<string, string>> = { proprietar: person("Maria Ionescu"), client: person("Ion Popescu") };
    for (const { role, token } of links) {
      const textSha256 = await sha256Hex(canonicalText({ template, deal: rent, signers: { [role]: signers[role] } as never }, role as "client"));
      expect((await sign(token, role as "client", signers[role], { textSha256 })).status).toBe(201);
    }
    const d = await detail(id);
    expect(d.status).toBe("semnat");
    expect(d.documentSha256).toBe(await sha256Hex(canonicalText({ template, deal: rent, signers: signers as never })));
  });

  it("is refused without the rent", async () => {
    expect((await create({ ...rent, chirie: "" })).status).toBe(400);
  });
});

describe("contract_reprezentare", () => {
  const template = getTemplate("contract_reprezentare");
  const repDeal = { ...Object.fromEntries(template.dealKeys.map((k) => [k, `val-${k}`])), comisionFix: "1500" };
  const agency = { nume: "Vlad Nedelcu" };
  const owner = person("Maria Ionescu", { acordDate: ACORD[0], acordPromovare: ACORD[0] });

  async function create(): Promise<{ id: string; token: string }> {
    const res = await admin("POST", "/admin/documents", { kind: "contract_reprezentare", propertyTitle: "Apartament 3 camere", deal: repDeal });
    expect(res.status).toBe(201);
    const b = (await res.json()) as Created;
    return { id: b.id, token: b.links[0].token };
  }
  const textHash = (signers: Record<string, Record<string, string>>, viewer?: "proprietar" | "agentie") =>
    sha256Hex(canonicalText({ template, deal: repDeal, signers: signers as never }, viewer));
  const body = async (role: "proprietar" | "agentie", fields: Record<string, string>) => ({
    fields,
    consent: true,
    signaturePng: png(),
    points: 40,
    textSha256: await textHash({ [role]: fields }, role),
  });
  const ownerSign = async (token: string, fields: Record<string, string> = owner) =>
    call(`/sign/${token}`, { method: "POST", body: JSON.stringify(await body("proprietar", fields)) });
  const agencySign = async (id: string) => admin("POST", `/admin/documents/${id}/sign`, await body("agentie", agency));

  it.each([
    ["the owner, then the agency", true],
    ["the agency, then the owner", false],
  ])("is completed by %s, and the hash covers both", async (_, ownerFirst) => {
    const { id, token } = await create();
    const steps = [() => ownerSign(token), () => agencySign(id)];
    if (!ownerFirst) steps.reverse();
    expect((await steps[0]()).status).toBe(201);
    expect((await detail(id)).status).toBe("partial");
    expect((await steps[1]()).status).toBe(201);
    const d = await detail(id);
    expect(d.status).toBe("semnat");
    expect(d.documentSha256).toBe(await textHash({ proprietar: owner, agentie: agency }));
    const download = await call(`/sign/${token}/document`);
    expect(download.status).toBe(200);
    expect(Object.keys(((await download.json()) as { signatures: object }).signatures).sort()).toEqual(["agentie", "proprietar"]);
  });

  it("needs no file: it is ready to sign and has none to serve", async () => {
    const { token } = await create();
    expect(((await (await call(`/sign/${token}`)).json()) as { fileReady: boolean }).fileReady).toBe(true);
    const file = await call(`/sign/${token}/file`);
    expect(file.status).toBe(404);
    expect(await code(file)).toBe("fisier_lipsa");
  });

  it("refuses the owner without a valid answer to both consent questions", async () => {
    const { id, token } = await create();
    for (const key of ["acordDate", "acordPromovare"]) {
      const missing: Record<string, string> = { ...owner };
      delete missing[key];
      for (const fields of [missing, { ...owner, [key]: "" }, { ...owner, [key]: "Poate" }]) {
        const res = await ownerSign(token, fields);
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({ mesaj: "Câmpurile semnatarului nu sunt valide." });
      }
    }
    expect((await detail(id)).status).toBe("trimis");
  });

  it("accepts an owner who answers no to both", async () => {
    const { id, token } = await create();
    const no = { ...owner, acordDate: ACORD[1], acordPromovare: ACORD[1] };
    expect((await ownerSign(token, no)).status).toBe(201);
    expect((await detail(id)).signers.find((s) => s.role === "proprietar")!.fields).toEqual(no);
  });
});

describe("oferta_cumparare", () => {
  const template = getTemplate("oferta_cumparare");
  const terms: Record<string, string> = {
    nume: "Ion Popescu", adresa: "Str. Florilor 1", pret: "120000", moneda: "EUR", modalitatePlata: "cash",
    imprumut: "", zileContract: "45", dataOferta: dataAzi(), bunuri: "", mentiuni: "", argumentare: "",
  };
  const create = async () => {
    const res = await admin("POST", "/admin/documents", { kind: "oferta_cumparare", propertyTitle: "Apartament 3 camere", deal: {} });
    expect(res.status).toBe(201);
    const b = (await res.json()) as Created;
    expect(b.links.map((l) => l.role)).toEqual(["client"]);
    return { id: b.id, token: b.links[0].token };
  };
  /** Hashes the parsed terms, as the page does. */
  const send = async (token: string, fields: Record<string, string>, signaturePng = png()) => {
    const p = signerFieldsSchema("oferta_cumparare", "client").safeParse(fields);
    const mine = p.success ? p.data : fields;
    const textSha256 = await sha256Hex(canonicalText({ template, deal: {}, signers: { client: mine } as never }, "client"));
    return call(`/sign/${token}`, { method: "POST", body: JSON.stringify({ fields: mine, consent: true, signaturePng, points: 40, textSha256 }) });
  };

  it("names the property, and the buyer's signature alone completes it with their terms", async () => {
    const { id, token } = await create();
    expect(await (await call(`/sign/${token}`)).json()).toMatchObject({ role: "client", propertyTitle: "Apartament 3 camere", deal: {} });
    const res = await send(token, terms);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, complete: true });
    const d = await detail(id);
    expect(d.status).toBe("semnat");
    expect(d.documentSha256).toBe(d.signers[0].textSha256);
    expect(d.signers[0].fields).toMatchObject({ pret: "120.000", imprumut: "nu este cazul" });
  });

  it("refuses an offer without a price or with an old date", async () => {
    const { token } = await create();
    expect((await send(token, { ...terms, pret: "" })).status).toBe(400);
    expect((await send(token, { ...terms, dataOferta: "01.01.2020" })).status).toBe(400);
  });

  it("fits the body limit with the longest terms and the largest signature", async () => {
    const { token } = await create();
    const long = "\u201E".repeat(1000); // 3 bytes each
    const fields = { ...terms, modalitatePlata: long, imprumut: long, bunuri: long, mentiuni: long, argumentare: long };
    expect((await send(token, fields, png(300 * 1024))).status).toBe(201);
  });
});
