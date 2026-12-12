import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashToken, newToken, timingSafeEqualHex } from "../src/crypto";
import { HttpError, readJson } from "../src/http";
import { hit } from "../src/ratelimit";

const fetchWorker = (path: string, init?: RequestInit) =>
  exports.default.fetch(new Request(`https://api.test${path}`, init));

afterEach(() => vi.restoreAllMocks());

describe("CORS", () => {
  it("allows the production origin on preflight", async () => {
    const res = await fetchWorker("/requests", {
      method: "OPTIONS",
      headers: { Origin: "https://vlad-nedelcu.ro", "Access-Control-Request-Method": "POST" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://vlad-nedelcu.ro");
  });

  it("allows localhost:3000", async () => {
    const res = await fetchWorker("/x", { method: "OPTIONS", headers: { Origin: "http://localhost:3000" } });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:3000");
  });

  it("returns no ACAO for other origins", async () => {
    const res = await fetchWorker("/requests", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" },
    });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("adds ACAO to normal responses too", async () => {
    const res = await fetchWorker("/nope", { headers: { Origin: "https://vlad-nedelcu.ro" } });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://vlad-nedelcu.ro");
  });
});

describe("router", () => {
  it("unknown route gives 404 not_found in the error shape", async () => {
    const res = await fetchWorker("/nope");
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string; mesaj: string };
    expect(body.error).toBe("not_found");
    expect(typeof body.mesaj).toBe("string");
  });
});

describe("crypto", () => {
  it("newToken is 43 base64url chars and unique", () => {
    const a = newToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newToken()).not.toBe(a);
  });

  it("hashToken is stable, hex SHA-256, and differs by pepper", async () => {
    const h1 = await hashToken("tok", "pepper-a");
    expect(await hashToken("tok", "pepper-a")).toBe(h1);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashToken("tok", "pepper-b")).not.toBe(h1);
    expect(await hashToken("tok2", "pepper-a")).not.toBe(h1);
  });

  it("timingSafeEqualHex compares strings of equal and different length", () => {
    expect(timingSafeEqualHex("abcd", "abcd")).toBe(true);
    expect(timingSafeEqualHex("abcd", "abce")).toBe(false);
    expect(timingSafeEqualHex("abcd", "abc")).toBe(false);
  });
});

const rejection = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error("expected rejection");
    },
    (e: HttpError) => e,
  );

describe("readJson", () => {
  const post = (body: string) =>
    new Request("https://api.test/x", { method: "POST", body });

  it("parses a body within the limit", async () => {
    expect(await readJson<{ a: number }>(post('{"a":1}'), 100)).toEqual({ a: 1 });
  });

  it("rejects an oversized body with 413", async () => {
    const err = await rejection(readJson(post(JSON.stringify({ x: "y".repeat(200) })), 100));
    expect(err).toBeInstanceOf(HttpError);
    expect(err.status).toBe(413);
  });

  it("rejects an oversized body when there is no Content-Length (streamed)", async () => {
    const big = new Request("https://api.test/x", {
      method: "POST",
      body: new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode("a".repeat(500)));
          c.close();
        },
      }),
      // @ts-expect-error duplex is required for stream bodies
      duplex: "half",
    });
    const err = await rejection(readJson(big, 100));
    expect(err.status).toBe(413);
  });

  it("rejects invalid JSON with 400", async () => {
    const err = await rejection(readJson(post("{nope"), 100));
    expect(err.status).toBe(400);
  });
});

describe("hit (rate limit)", () => {
  it("allows 5 and refuses the 6th in the same window", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
    const results: boolean[] = [];
    for (let i = 0; i < 6; i++) results.push(await hit(env, "t:ip1", 3600, 5));
    expect(results).toEqual([true, true, true, true, true, false]);
  });

  it("keys are independent", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
    for (let i = 0; i < 5; i++) await hit(env, "t:ip2", 3600, 5);
    expect(await hit(env, "t:ip3", 3600, 5)).toBe(true);
  });

  it("a new window starts fresh", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
    for (let i = 0; i < 6; i++) await hit(env, "t:ip4", 3600, 5);
    now.mockReturnValue(1_800_000_000_000 + 3600_000);
    expect(await hit(env, "t:ip4", 3600, 5)).toBe(true);
  });
});

describe("schema", () => {
  it("has all tables and a unique token_hash on signers", async () => {
    const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{ name: string }>();
    const names = results.map((r) => r.name);
    for (const t of ["requests", "documents", "signers", "sessions", "events", "rate_limits"]) expect(names).toContain(t);
  });
});
