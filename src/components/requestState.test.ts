import { describe, expect, it } from "vitest";
import { ApiError } from "../lib/api";
import { buildRequest, describeSubmitError, validateRequest, type FormValues } from "./requestState";

const ok: FormValues = {
  kind: "vizionare",
  nume: "Ion Popescu",
  telefon: "0722 123 456",
  email: "ion@example.com",
  mesaj: "",
  consent: true,
};

describe("validateRequest", () => {
  it("accepts a complete form once Turnstile has answered", () => {
    expect(validateRequest(ok, "tok")).toEqual({});
  });
  it("flags each bad field with a Romanian message", () => {
    const e = validateRequest({ ...ok, nume: "Io", telefon: "12", email: "x", consent: false }, "");
    expect(Object.keys(e).sort()).toEqual(["consent", "email", "nume", "telefon", "turnstile"]);
    expect(e.consent).toMatch(/acord/);
  });
  it("gives a visible, actionable message when the Turnstile token is missing, and none once it is there", () => {
    const e = validateRequest(ok, "");
    expect(Object.keys(e)).toEqual(["turnstile"]);
    expect(e.turnstile).toMatch(/Așteaptă.*apasă din nou/);
    expect(validateRequest(ok, "tok").turnstile).toBeUndefined();
  });
  it("accepts cedilla letters (normalized by the schema)", () => {
    expect(validateRequest({ ...ok, nume: "Ştefan Ţurcanu" }, "tok")).toEqual({});
  });
});

describe("buildRequest", () => {
  it("sends what a bot typed into the honeypot, so the Worker can refuse it", () => {
    expect(buildRequest(ok, "tok", { slug: "s", title: "T" }, "http://spam.example").website).toBe("http://spam.example");
  });
  it("always sends the empty honeypot, consent true and the token; drops an empty message", () => {
    const r = buildRequest(ok, "tok", { slug: "s", title: "T" });
    expect(r).toMatchObject({ website: "", consent: true, turnstileToken: "tok", propertySlug: "s", propertyTitle: "T" });
    expect("mesaj" in r).toBe(false);
    expect(buildRequest({ ...ok, mesaj: " salut " }, "tok", { slug: "s", title: "T" }).mesaj).toBe("salut");
  });
});

describe("describeSubmitError", () => {
  it("maps Worker codes", () => {
    expect(describeSubmitError(new ApiError(403, "turnstile", "x")).resetTurnstile).toBe(true);
    expect(describeSubmitError(new ApiError(403, "turnstile", "x")).message).toMatch(/anti-spam/);
    expect(describeSubmitError(new ApiError(429, "prea_multe", "x")).message).toMatch(/peste o oră/);
    expect(describeSubmitError(new ApiError(400, "invalid", "x")).message).toMatch(/Verifică/);
  });
  it("falls back to the generic message, and resets the widget (token is single use)", () => {
    const d = describeSubmitError(new Error("boom"));
    expect(d.message).toMatch(/Încearcă din nou/);
    expect(d.resetTurnstile).toBe(true);
  });
});
