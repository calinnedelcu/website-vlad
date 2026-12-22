import { describe, expect, it } from "vitest";
import { ApiError } from "../../lib/api";
import { ACORD } from "../../lib/documente";
import { signerFieldsSchema } from "../../lib/documente/schema";
import { VERSION_MESSAGE } from "../../lib/pdf/input";
import {
  describeError,
  fieldErrors,
  isTransient,
  signatureProblem,
  nextTransient,
  stateOfInfo,
  submitHint,
  submitOutcome,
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

  it("explains an outdated document version instead of a generic error", () => {
    const d = describeError(err(409, "versiune"));
    expect(d.message).toBe(VERSION_MESSAGE);
    expect(d.terminal).toBe("invalid");
  });

  it("fisier_lipsa is shown and retryable", () => {
    const d = describeError(err(409, "fisier_lipsa"));
    expect(d.message).toBe("Contractul nu a fost încă încărcat. Încearcă mai târziu.");
    expect(d.terminal).toBeUndefined();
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
  const ok = { nume: "Ana Pop", cnp: "2981231400231", actIdentitate: "RX 123456", cetatenie: "română", domiciliu: "Str. A 1", telefon: "0712345678", email: "a@b.ro" };
  const errorsOf = (v: Record<string, string>) => {
    const r = schema.safeParse(v);
    return r.success ? {} : fieldErrors(r.error.issues);
  };

  it("is empty for valid data", () => {
    expect(errorsOf(ok)).toEqual({});
  });

  it("asks for an answer to each GDPR question; a \"Nu\" is an answer", () => {
    const owner = signerFieldsSchema("contract_reprezentare", "proprietar");
    const none = owner.safeParse({ ...ok, acordDate: "", acordPromovare: "" });
    expect(none.success ? {} : fieldErrors(none.error.issues)).toEqual({ acordDate: "Alege da sau nu.", acordPromovare: "Alege da sau nu." });
    expect(owner.safeParse({ ...ok, acordDate: ACORD[1], acordPromovare: ACORD[1] }).success).toBe(true);
  });

  it("maps each failing field to its own Romanian message", () => {
    const e = errorsOf({ ...ok, nume: "Al", telefon: "12", email: "x", cnp: "123", actIdentitate: "!", cetatenie: "" });
    expect(Object.keys(e).sort()).toEqual(["actIdentitate", "cetatenie", "cnp", "email", "nume", "telefon"]);
    expect(e.nume).toMatch(/3 caractere/);
    expect(e.telefon).toMatch(/Telefon/);
    expect(e.cnp).toMatch(/CNP/);
    expect(e.actIdentitate).toMatch(/seria/);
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

  it("submitHint asks to confirm reading the contract first", () => {
    const base = { invalidField: "Telefon", consent: false, points: 0, png: null };
    expect(submitHint({ ...base, readContract: false })).toBe("Bifează „Am citit contractul”.");
    expect(submitHint({ ...base, readContract: true })).toBe("Corectează câmpul: Telefon.");
    expect(submitHint(base)).toBe("Corectează câmpul: Telefon.");
  });
});
