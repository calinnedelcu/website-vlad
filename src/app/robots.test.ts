import { describe, expect, it } from "vitest";
import robots from "./robots";

describe("robots", () => {
  it("disallows /admin/, /semneaza/ and /trimite-acte/ and still allows the rest", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules : [r.rules];
    const all = rules.flatMap((x) => [x.disallow ?? []].flat());
    expect(all).toEqual(expect.arrayContaining(["/admin/", "/semneaza/", "/trimite-acte/"]));
    expect(rules.some((x) => x.userAgent === "*" && x.allow === "/")).toBe(true);
  });

  it("points to the sitemap", () => {
    expect(robots().sitemap).toBe("https://vlad-nedelcu.ro/sitemap.xml");
  });
});
