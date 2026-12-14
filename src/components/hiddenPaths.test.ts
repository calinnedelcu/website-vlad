import { describe, expect, it } from "vitest";
import { hidesStickyContact } from "./hiddenPaths";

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
