import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SignatureLines } from "./SignatureLines";

describe("SignatureLines", () => {
  const html = renderToStaticMarkup(
    createElement(SignatureLines, { signers: [{ role: "proprietar", state: "signed" }, { role: "agentie", state: "unused" }] }),
  );
  it("inks only the signed line", () => {
    expect(html.match(/<path/g)).toHaveLength(1);
    expect(html.match(/border-dashed/g)).toHaveLength(1);
  });
  it("says the state in words too, and calls the agency Tu", () => {
    expect(html).toContain("Proprietar<span class=\"sr-only\">: a semnat</span>");
    expect(html).toContain("Tu<span class=\"sr-only\">: nu a semnat</span>");
  });
});
