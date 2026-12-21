import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES, type CollectionDetail, type CollectionSummary, type UploadInfo } from "../../src/lib/colectare";
import { sha256Hex } from "../../src/lib/documente/canonical";
import worker from "../src/index";

const PASSWORD = "test-password-not-a-real-one-0123456789";
const PDF = new TextEncoder().encode("%PDF-1.4 act");
let testEnv: typeof env;
let admin: string;

const call = (method: string, path: string, opts: { token?: string; json?: unknown; bytes?: Uint8Array; headers?: Record<string, string> } = {}) => {
  const headers = new Headers({ "CF-Connecting-IP": "192.0.2.77", ...opts.headers });
  if (opts.token) headers.set("Authorization", `Bearer ${opts.token}`);
  if (opts.bytes && !headers.has("Content-Length")) headers.set("Content-Length", String(opts.bytes.byteLength));
  const body = opts.bytes ?? (opts.json === undefined ? undefined : JSON.stringify(opts.json));
  return worker.fetch(new Request(`https://api.test${path}`, { method, headers, body: body as BodyInit | undefined }), testEnv);
};
const body = async <T>(res: Response) => (await res.json()) as T;
const code = async (res: Response) => [res.status, (await body<{ error: string }>(res)).error];

beforeAll(async () => {
  testEnv = { ...env, ADMIN_PASSWORD_SHA256: await sha256Hex(PASSWORD) };
  admin = (await body<{ token: string }>(await call("POST", "/admin/login", { json: { password: PASSWORD } }))).token;
});

type Created = { id: string; token: string; expiresAt: string };
const create = async (extra: Record<string, unknown> = {}) => {
  const res = await call("POST", "/admin/collections", {
    token: admin,
    json: { propertySlug: "apt-2", propertyTitle: "Apartament 2 camere", personName: "Maria", phone: "0733000111", items: ["Act de proprietate", "Extras"], ...extra },
  });
  expect(res.status).toBe(201);
  return body<Created>(res);
};
const upload = (token: string, bytes: Uint8Array = PDF, item: number | string = 0, headers = {}) =>
  call("POST", `/upload/${token}/files?item=${item}`, { bytes, headers });
const detail = async (id: string) => body<CollectionDetail>(await call("GET", `/admin/collections/${id}`, { token: admin }));
const keys = async (id: string) => (await env.FILES.list({ prefix: `uploads/${id}/` })).objects.map((o) => o.key);

describe("collections: admin", () => {
  it("needs a session on every route", async () => {
    for (const [m, p] of [
      ["GET", ""], ["POST", ""], ["GET", "/x"], ["DELETE", "/x"], ["POST", "/x/regenerate"], ["GET", "/x/files/y"], ["DELETE", "/x/files/y"],
    ]) {
      expect((await call(m, `/admin/collections${p}`)).status, `${m} ${p}`).toBe(401);
    }
  });

  it("refuses a request without papers, with too many, or without a property", async () => {
    for (const json of [
      { propertyTitle: "A", items: [] },
      { propertyTitle: "A", items: Array.from({ length: 21 }, (_, i) => `Act ${i}`) },
      { propertyTitle: "", items: ["Act"] },
    ]) {
      expect((await call("POST", "/admin/collections", { token: admin, json })).status).toBe(400);
    }
  });

  it("keeps each paper once, also when two names differ only in spacing", async () => {
    const c = await create({ items: ["Act", " Act ", "Extras"] });
    expect((await detail(c.id)).items).toEqual(["Act", "Extras"]);
  });

  it("stores only the token's hash and lists how many papers arrived", async () => {
    const c = await create();
    const row = await env.DB.prepare("SELECT * FROM collections WHERE id = ?1").bind(c.id).first();
    expect(JSON.stringify(row)).not.toContain(c.token);
    await upload(c.token);
    await upload(c.token);
    const { collections } = await body<{ collections: CollectionSummary[] }>(await call("GET", "/admin/collections", { token: admin }));
    expect(collections.find((x) => x.id === c.id)).toMatchObject({ propertyTitle: "Apartament 2 camere", personName: "Maria", received: 1 });
  });

  it("a new link cancels the old one", async () => {
    const c = await create();
    const again = await body<Created>(await call("POST", `/admin/collections/${c.id}/regenerate`, { token: admin }));
    expect(await code(await call("GET", `/upload/${c.token}`))).toEqual([404, "link_invalid"]);
    expect((await call("GET", `/upload/${again.token}`)).status).toBe(200);
  });

  it("serves a file only as an attachment, with the sniffed type", async () => {
    const c = await create();
    const { id } = await body<{ id: string }>(await upload(c.token, PDF, 0, { "Content-Type": "text/html" }));
    const res = await call("GET", `/admin/collections/${c.id}/files/${id}`, { token: admin });
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toBe("attachment");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF);
    const other = await create();
    expect((await call("GET", `/admin/collections/${other.id}/files/${id}`, { token: admin })).status).toBe(404);
  });

  it("deletes a request with its files and rows, and can be repeated", async () => {
    const c = await create();
    await upload(c.token);
    expect(await keys(c.id)).toHaveLength(1);
    for (let i = 0; i < 2; i++) expect((await call("DELETE", `/admin/collections/${c.id}`, { token: admin })).status).toBe(204);
    expect(await keys(c.id)).toEqual([]);
    expect(await env.DB.prepare("SELECT 1 FROM collection_files WHERE collection_id = ?1").bind(c.id).first()).toBeNull();
    expect((await call("GET", `/upload/${c.token}`)).status).toBe(404);
    expect(await env.DB.prepare("SELECT 1 FROM events WHERE type = 'deleted' AND meta LIKE ?1").bind(`%${c.id}%`).first()).not.toBeNull();
  });
});

describe("collections: link", () => {
  it("shows the property, the papers and what arrived, but no name or phone", async () => {
    const c = await create();
    await upload(c.token, PDF, 1);
    const res = await call("GET", `/upload/${c.token}`);
    const text = await res.text();
    const info = JSON.parse(text) as UploadInfo;
    expect(info).toMatchObject({ propertyTitle: "Apartament 2 camere", items: ["Act de proprietate", "Extras"], files: [{ item: 1, type: "application/pdf", size: PDF.byteLength }] });
    expect(text).not.toMatch(/Maria|0733/);
  });

  it("refuses unknown and expired links", async () => {
    expect(await code(await call("GET", `/upload/${"a".repeat(43)}`))).toEqual([404, "link_invalid"]);
    const c = await create();
    await env.DB.prepare("UPDATE collections SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = ?1").bind(c.id).run();
    expect(await code(await call("GET", `/upload/${c.token}`))).toEqual([410, "link_expirat"]);
    expect(await code(await upload(c.token))).toEqual([410, "link_expirat"]);
  });

  it("refuses other file types, a missing length, an oversized file and a paper that is not on the list", async () => {
    const c = await create();
    expect(await code(await upload(c.token, new TextEncoder().encode("<html>"), 0, { "Content-Type": "application/pdf" }))).toEqual([400, "tip_nepermis"]);
    expect((await upload(c.token, PDF, 0, { "Content-Length": "" })).status).toBe(411);
    expect(await code(await upload(c.token, PDF, 0, { "Content-Length": String(MAX_FILE_BYTES + 1) }))).toEqual([413, "prea_mare"]);
    for (const item of [2, -1, "x", "", "0.5"]) expect((await upload(c.token, PDF, item)).status, String(item)).toBe(400);
    expect(await keys(c.id)).toEqual([]);
  });

  it("counts the real bytes, not the declared length", async () => {
    const c = await create();
    const big = new Uint8Array(MAX_FILE_BYTES + 1);
    big.set(PDF);
    expect(await code(await upload(c.token, big, 0, { "Content-Length": "100" }))).toEqual([413, "prea_mare"]);
    expect(await keys(c.id)).toEqual([]);
  });

  it("stops at the file count and total size and leaves no stray object", async () => {
    const fill = (id: string, n: number, size: number) =>
      env.DB.batch(
        Array.from({ length: n }, (_, i) =>
          env.DB.prepare("INSERT INTO collection_files (id, collection_id, item, type, size, uploaded_at) VALUES (?1, ?2, 0, 'application/pdf', ?3, '2026-01-01')").bind(`${id}-${i}`, id, size),
        ),
      );
    const a = await create();
    await fill(a.id, MAX_FILES - 1, 1);
    const both = await Promise.all([upload(a.token), upload(a.token)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await keys(a.id)).toHaveLength(1);
    const b = await create();
    await fill(b.id, 1, MAX_TOTAL_BYTES);
    expect(await code(await upload(b.token))).toEqual([409, "limita"]);
    expect(await keys(b.id)).toEqual([]);
  });

  it("removes a file sent by mistake, only through its own link", async () => {
    const c = await create();
    const other = await create();
    const { id } = await body<{ id: string }>(await upload(c.token));
    expect((await call("DELETE", `/upload/${other.token}/files/${id}`)).status).toBe(404);
    expect(await keys(c.id)).toHaveLength(1);
    expect((await call("DELETE", `/upload/${c.token}/files/${id}`)).status).toBe(204);
    expect(await keys(c.id)).toEqual([]);
    expect((await detail(c.id)).files).toEqual([]);
  });

  it("never gives a file back through the link", async () => {
    const c = await create();
    const { id } = await body<{ id: string }>(await upload(c.token));
    expect((await call("GET", `/upload/${c.token}/files/${id}`)).status).toBe(405);
  });

  it("limits uploads per hour", async () => {
    const c = await create();
    await env.DB.prepare("INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 100)")
      .bind(`upload:${c.id}`, Math.floor(Date.now() / 3600_000) * 3600)
      .run();
    expect(await code(await upload(c.token))).toEqual([429, "prea_multe"]);
  });
});
