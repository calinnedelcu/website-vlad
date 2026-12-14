import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function fakeStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe("api", () => {
  it("is unavailable without NEXT_PUBLIC_API_URL and fails with a typed error, not a throw at import", async () => {
    const api = await import("./api");
    expect(api.apiUrl).toBeNull();
    expect(api.apiAvailable()).toBe(false);
    await expect(api.getSign("x")).rejects.toMatchObject({ code: "indisponibil", status: 0 });
  });

  it("parses { error, mesaj } into ApiError and clears the admin token on 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev/");
    const storage = fakeStorage({ "vlad-admin-token": "tok" });
    vi.stubGlobal("localStorage", storage);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: "neautentificat", mesaj: "Autentificare necesară." }), { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await import("./api");
    await expect(api.listRequests()).rejects.toMatchObject({ status: 401, code: "neautentificat", mesaj: "Autentificare necesară." });
    expect(fetchMock).toHaveBeenCalledWith("https://w.example.workers.dev/admin/requests", expect.objectContaining({ headers: { Authorization: "Bearer tok" } }));
    expect(storage.getItem("vlad-admin-token")).toBeNull();
  });

  it("admin calls without a token do not hit the network", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    vi.stubGlobal("localStorage", fakeStorage());
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const api = await import("./api");
    await expect(api.listDocuments()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("login stores the token; 204 resolves to undefined; network failure is an ApiError", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://w.example.workers.dev");
    const storage = fakeStorage();
    vi.stubGlobal("localStorage", storage);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ token: "t1", expiresAt: "x" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockRejectedValueOnce(new TypeError("fail"));
    vi.stubGlobal("fetch", fetchMock);
    const api = await import("./api");
    await api.adminLogin("pw");
    expect(storage.getItem("vlad-admin-token")).toBe("t1");
    await expect(api.deleteDocument("a/b")).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe("https://w.example.workers.dev/admin/documents/a%2Fb");
    await expect(api.getSign("t")).rejects.toMatchObject({ code: "retea" });
  });
});
