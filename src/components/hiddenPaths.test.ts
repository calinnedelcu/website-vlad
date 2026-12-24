import { describe, expect, it } from "vitest";
import { hidesSiteChrome, hidesStickyContact } from "./hiddenPaths";

describe("hidesStickyContact", () => {
  it("hides on the admin and signing pages", () => {
    for (const p of ["/admin", "/admin/", "/admin/nou/", "/semneaza", "/semneaza/"]) {
      expect(hidesStickyContact(p)).toBe(true);
    }
  });
  it("shows elsewhere, including look-alikes and a null pathname", () => {
    for (const p of ["/", "/proprietati/x/", "/contact/", "/administrare/", "/semneazalist/"]) {
      expect(hidesStickyContact(p)).toBe(false);
    }
    expect(hidesStickyContact(null)).toBe(false);
  });
});

describe("hidesSiteChrome", () => {
  it("hides the public header and footer only in the admin", () => {
    for (const p of ["/admin", "/admin/", "/admin/document/"]) expect(hidesSiteChrome(p)).toBe(true);
    for (const p of ["/", "/semneaza/", "/trimite-acte/", "/administrare/", null]) expect(hidesSiteChrome(p)).toBe(false);
  });
});
