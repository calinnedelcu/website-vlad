import { describe, expect, it } from "vitest";
import { ApiError, type SignedDocument } from "../../lib/api";
import { describeError, stateOfInfo, toDocData, toEvidence } from "./state";

const err = (status: number, code: string) => new ApiError(status, code, "x");

describe("describeError", () => {
  it("gives each dead-link state its own message", () => {
    const m = ["link_invalid", "link_expirat", "document_anulat", "deja_semnat"].map(
      (c) => describeError(err(400, c)).message,
    );
    expect(new Set(m).size).toBe(4);
    expect(describeError(err(404, "link_invalid")).message).toBe("Linkul nu e valid. Cere-i lui Vlad unul nou.");
    expect(describeError(err(404, "link_invalid")).terminal).toBe("invalid");
    expect(describeError(err(410, "link_expirat")).terminal).toBe("expired");
    expect(describeError(err(410, "document_anulat")).terminal).toBe("cancelled");
    expect(describeError(err(409, "deja_semnat")).terminal).toBe("signed");
  });

  it("keeps the form open for recoverable errors", () => {
    for (const c of ["text_diferit", "semnatura_goala", "semnatura_prea_mare", "incomplet", "eroare"]) {
      const d = describeError(err(409, c));
      expect(d.terminal).toBeUndefined();
      expect(d.message.length).toBeGreaterThan(10);
    }
  });

  it("passes the network message through", () => {
    expect(describeError(new ApiError(0, "retea", "Nu ne-am putut conecta.")).message).toBe("Nu ne-am putut conecta.");
  });

  it("never leaks a raw error", () => {
    expect(describeError(new Error("boom")).message).toBe("A apărut o eroare. Încearcă din nou.");
  });
});

describe("stateOfInfo", () => {
  const base = { role: "client", kind: "fisa_vizionare", templateVersion: "v", deal: {}, fields: {}, otherSigned: false };
  it("maps the flags of GET /sign/:token", () => {
    expect(stateOfInfo({ ...base, complete: false, signed: false } as never)).toBe("form");
    expect(stateOfInfo({ ...base, complete: false, signed: true } as never)).toBe("waiting");
    expect(stateOfInfo({ ...base, complete: true, signed: true } as never)).toBe("complete");
  });
});

const doc: SignedDocument = {
  documentId: "d1",
  kind: "rezervare_vanzare",
  templateVersion: "rezervare_vanzare@1",
  deal: { pret: "100" },
  signers: [
    { role: "client", fields: { nume: "Ana Pop" }, signedAt: "2026-12-12T10:00:00.000Z", ip: null, telefon: "0711111111" },
    { role: "proprietar", fields: { nume: "Ion Rus" }, signedAt: "2026-12-12T11:00:00.000Z", ip: "1.2.3.4", telefon: "0722222222" },
  ],
  documentSha256: "abc",
  signatures: {},
};

describe("toEvidence", () => {
  it("maps a missing ip to 'necunoscut' and copies the rest", () => {
    expect(toEvidence(doc)).toEqual({
      documentId: "d1",
      documentSha256: "abc",
      signers: [
        { role: "client", nume: "Ana Pop", signedAt: "2026-12-12T10:00:00.000Z", telefon: "0711111111", ip: "necunoscut" },
        { role: "proprietar", nume: "Ion Rus", signedAt: "2026-12-12T11:00:00.000Z", telefon: "0722222222", ip: "1.2.3.4" },
      ],
    });
  });
});

describe("toDocData", () => {
  it("builds the template data from deal and every signer's fields", () => {
    const d = toDocData(doc);
    expect(d.template.kind).toBe("rezervare_vanzare");
    expect(d.deal).toEqual({ pret: "100" });
    expect(d.signers.client?.nume).toBe("Ana Pop");
    expect(d.signers.proprietar?.nume).toBe("Ion Rus");
  });
});
