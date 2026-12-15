import { describe, expect, it } from "vitest";
import { FileMismatchError } from "../../lib/pdf/input";
import { pdfErrorMessage } from "./files";

describe("pdfErrorMessage", () => {
  it("hides pdf-lib English errors behind the generic Romanian text", () => {
    expect(pdfErrorMessage(new Error("Invalid PDF structure"))).toBe("Nu am putut crea PDF-ul. Încearcă din nou.");
  });
  it("keeps the message of a file mismatch", () => {
    const e = new FileMismatchError();
    expect(pdfErrorMessage(e)).toBe(e.message);
  });
});
