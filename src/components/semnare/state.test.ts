import { describe, expect, it } from "vitest";
import { ApiError, type SignedDocument } from "../../lib/api";
import { signerFieldsSchema } from "../../lib/documente/schema";
import {
  describeError,
  fieldErrors,
  isTransient,
  signatureProblem,
  nextTransient,
  stateOfInfo,
  submitHint,
  submitOutcome,
  toDocData,
  toEvidence,
} from "./state";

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

describe("submitOutcome", () => {
  it("a first-attempt 409 deja_semnat is the terminal 'signed' state, not a success", () => {
    const o = submitOutcome(err(409, "deja_semnat"), false);
    expect(o.kind).toBe("terminal");
    if (o.kind === "terminal") expect(o.terminal).toBe("signed");
  });

  it("after a transient failure, 409 deja_semnat means our signature was stored: success", () => {
    expect(submitOutcome(err(409, "deja_semnat"), true).kind).toBe("success");
  });

  it("other dead links stay terminal and recoverable errors stay on the form", () => {
    expect(submitOutcome(err(410, "link_expirat"), true).kind).toBe("terminal");
    expect(submitOutcome(err(409, "text_diferit"), false).kind).toBe("message");
  });

  it("the transient flag resets on a 4xx, so a later first-attempt deja_semnat is terminal", () => {
    let flag = nextTransient(false, err(0, "retea")); // POST lost
    expect(flag).toBe(true);
    flag = nextTransient(flag, err(500, "eroare")); // retry also transient
    expect(flag).toBe(true);
    flag = nextTransient(flag, err(409, "text_diferit")); // retry got a 4xx: first POST was not stored
    expect(flag).toBe(false);
    expect(submitOutcome(err(409, "deja_semnat"), flag).kind).toBe("terminal");
  });

  it("isTransient: network error and 5xx only", () => {
    expect(isTransient(err(0, "retea"))).toBe(true);
    expect(isTransient(err(500, "eroare"))).toBe(true);
    expect(isTransient(err(409, "deja_semnat"))).toBe(false);
    expect(isTransient(new Error("x"))).toBe(false);
  });
});

describe("fieldErrors", () => {
  const schema = signerFieldsSchema("rezervare_vanzare");
  const ok = { nume: "Ana Pop", dataNasterii: "1990-05-17", cetatenie: "română", domiciliu: "Str. A 1", telefon: "0712345678", email: "a@b.ro" };
  const errorsOf = (v: Record<string, string>) => {
    const r = schema.safeParse(v);
    return r.success ? {} : fieldErrors(r.error.issues);
  };

  it("is empty for valid data", () => {
    expect(errorsOf(ok)).toEqual({});
  });

  it("maps each failing field to its own Romanian message", () => {
    const e = errorsOf({ ...ok, nume: "Al", telefon: "12", email: "x", dataNasterii: "2020-01-01", cetatenie: "" });
    expect(Object.keys(e).sort()).toEqual(["cetatenie", "dataNasterii", "email", "nume", "telefon"]);
    expect(e.nume).toMatch(/3 caractere/);
    expect(e.telefon).toMatch(/Telefon/);
    expect(e.dataNasterii).toMatch(/18/);
  });
});

describe("signature feedback", () => {
  const png = "data:image/png;base64,QUJD";
  it("tells too short from too large, and says nothing for an empty canvas", () => {
    expect(signatureProblem(0, null)).toBeNull();
    expect(signatureProblem(3, png)).toMatch(/prea scurtă/);
    expect(signatureProblem(30, "data:image/png;base64," + "A".repeat(500_000))).toMatch(/prea mare/);
    expect(signatureProblem(30, png)).toBeNull();
  });

  it("submitHint names the first thing that is missing", () => {
    const base = { invalidField: null, consent: true, points: 30, png };
    expect(submitHint({ ...base, invalidField: "Telefon" })).toBe("Corectează câmpul: Telefon.");
    expect(submitHint({ ...base, consent: false })).toMatch(/acord/);
    expect(submitHint({ ...base, points: 0, png: null })).toMatch(/Semnează/);
    expect(submitHint(base)).toBeNull();
  });
});
