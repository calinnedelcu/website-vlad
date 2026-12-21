import { describe, expect, it } from "vitest";
import { downloadName, parseItems, sniffType, type CollectedFile } from "./colectare";

describe("colectare", () => {
  it("knows PDF, JPEG and PNG by their first bytes and nothing else", () => {
    expect(sniffType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffType(new Uint8Array())).toBeNull();
  });

  it("reads one paper per line", () => {
    expect(parseItems(" Act de  proprietate \n\nExtras\r\nExtras\n")).toEqual(["Act de proprietate", "Extras"]);
  });

  it("names a download after its paper, numbered, without characters Windows refuses", () => {
    const f = (id: string, item: number): CollectedFile => ({ id, item, type: "image/jpeg", size: 1, uploadedAt: "" });
    const files = [f("a", 0), f("b", 1), f("c", 0)];
    expect(downloadName(["Act", "CI / pașaport"], files, files[2])).toBe("Act 2.jpg");
    expect(downloadName(["Act", "CI / pașaport"], files, files[1])).toBe("CI - pașaport 1.jpg");
  });
});
