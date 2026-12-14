import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";

const PASS = "pass-secret";
const FAIL = "fail-secret";

/** Stands in for Cloudflare's siteverify: success depends on the secret, no live call. Other fetches pass through. */
const realFetch = globalThis.fetch;
const siteverify = (mode: "secret" | "network-error" = "secret") =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (!String(input instanceof Request ? input.url : input).startsWith("https://challenges.cloudflare.com/")) {
      return realFetch(input, init);
    }
    if (mode === "network-error") throw new TypeError("network down");
    const secret = (init!.body as FormData).get("secret");
    return new Response(JSON.stringify({ success: secret === PASS }));
  });

const body = (over: Record<string, unknown> = {}) => ({
  kind: "vizionare",
  propertySlug: "apartament-2-camere",
  propertyTitle: "Apartament 2 camere",
  nume: "Ion Popescu",
  telefon: "+40 722 123 456",
  email: "ion@example.com",
  mesaj: "Aș dori o vizionare.",
  consent: true,
  turnstileToken: "token",
  website: "",
  ...over,
});

let ipCounter = 0;
const post = (payload: unknown, opts: { ip?: string; secret?: string } = {}) => {
  if (!vi.isMockFunction(globalThis.fetch)) siteverify();
  return worker.fetch(
    new Request("https://api.test/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": opts.ip ?? `203.0.113.${++ipCounter}` },
      body: JSON.stringify(payload),
    }),
    { ...env, TURNSTILE_SECRET: opts.secret ?? PASS },
  );
};

const count = async (table: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

afterEach(() => vi.restoreAllMocks());

describe("POST /requests", () => {
  it("stores a valid request and logs the event", async () => {
    const before = await count("requests");
    const res = await post(body(), { ip: "198.51.100.7" });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(await count("requests")).toBe(before + 1);
    const row = await env.DB.prepare("SELECT * FROM requests WHERE ip = ?").bind("198.51.100.7").first<Record<string, string>>();
    expect(row).toMatchObject({ status: "nou", kind: "vizionare", name: "Ion Popescu", property_slug: "apartament-2-camere" });
    expect(row!.consent_at).toBe(row!.created_at);
    const ev = await env.DB.prepare("SELECT type FROM events WHERE request_id = ?").bind(row!.id).all();
    expect(ev.results).toEqual([{ type: "request_received" }]);
  });

  it("rejects a failing Turnstile with 403 turnstile and stores nothing", async () => {
    const before = await count("requests");
    const res = await post(body(), { secret: FAIL });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe("turnstile");
    expect(await count("requests")).toBe(before);
  });

  it("fails closed with 403 turnstile when siteverify is unreachable", async () => {
    siteverify("network-error");
    const before = await count("requests");
    const res = await post(body());
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe("turnstile");
    expect(await count("requests")).toBe(before);
  });

  it("rejects a filled honeypot with 400", async () => {
    const before = await count("requests");
    const res = await post(body({ website: "http://spam.example" }));
    expect(res.status).toBe(400);
    expect(await count("requests")).toBe(before);
  });

  it("rejects invalid JSON and missing consent with 400", async () => {
    expect((await post(body({ consent: false }))).status).toBe(400);
    const bad = await worker.fetch(
      new Request("https://api.test/requests", { method: "POST", body: "{nope" }),
      { ...env, TURNSTILE_SECRET: PASS },
    );
    expect(bad.status).toBe(400);
  });

  it("answers 429 prea_multe on the 6th request from one IP within the hour", async () => {
    const ip = "198.51.100.99";
    for (let i = 0; i < 5; i++) expect((await post(body(), { ip })).status).toBe(201);
    const res = await post(body(), { ip });
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: string }).error).toBe("prea_multe");
  });

  it("only allows POST on /requests", async () => {
    const res = await worker.fetch(new Request("https://api.test/requests"), { ...env });
    expect(res.status).toBe(405);
  });
});
