import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { metadata } from "./page";

it("the papers link has its own WhatsApp card and stays out of search", () => {
  expect(metadata.openGraph!.title).toBe("Trimite documentele");
  expect(metadata.openGraph!.images).toEqual([expect.objectContaining({ url: "/og-trimite-acte.jpg" })]);
  expect(existsSync("public/og-trimite-acte.jpg")).toBe(true);
  expect(metadata.robots).toEqual({ index: false, follow: false });
});
