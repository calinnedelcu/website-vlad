import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstile } from "../src/turnstile";

const reply = (body: unknown, status = 200) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.restoreAllMocks());

describe("verifyTurnstile", () => {
  it("is true only for success: true", async () => {
    reply({ success: true });
    expect(await verifyTurnstile("t", "203.0.113.1", "s")).toBe(true);
    reply({ success: false });
    expect(await verifyTurnstile("t", null, "s")).toBe(false);
  });

  it("posts secret, response and remoteip to siteverify with a timeout signal", async () => {
    const spy = reply({ success: true });
    await verifyTurnstile("tok", "203.0.113.1", "sec");
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const form = init.body as FormData;
    expect([form.get("secret"), form.get("response"), form.get("remoteip")]).toEqual(["sec", "tok", "203.0.113.1"]);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("fails closed on a non-OK status, bad JSON and a network error", async () => {
    reply({ success: true }, 500);
    expect(await verifyTurnstile("t", null, "s")).toBe(false);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("not json"));
    expect(await verifyTurnstile("t", null, "s")).toBe(false);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("network"));
    expect(await verifyTurnstile("t", null, "s")).toBe(false);
  });

  it("fails closed when the request times out", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    expect(await verifyTurnstile("t", null, "s")).toBe(false);
  });
});
