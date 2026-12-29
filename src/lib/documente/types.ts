export type DocKind = "fisa_vizionare" | "rezervare_vanzare" | "rezervare_inchiriere" | "contract_inchiriere" | "contract_proprietar" | "contract_reprezentare" | "oferta_cumparare";

export type SignerRole = "client" | "proprietar" | "agentie";

/** Upper-case name of a role as printed in the document text and the PDF. */
export const ROLE_UPPER: Record<SignerRole, string> = { client: "CLIENT", proprietar: "PROPRIETAR", agentie: "AGENȚIE" };

export interface SignerFields {
  nume: string;
  dataNasterii?: string; // YYYY-MM-DD
  cnp?: string;
  actIdentitate?: string; // ID card or passport series and number
  cetatenie: string;
  domiciliu: string;
  telefon: string;
  email: string;
  sursa?: string;
  /** The owner's own answers to the two GDPR questions of the representation contract; one of `ACORD`. */
  acordDate?: string;
  acordPromovare?: string;
  /** The buyer's terms in the purchase offer. */
  adresa?: string;
  pret?: string;
  moneda?: string; // one of `MONEDE`
  modalitatePlata?: string;
  imprumut?: string;
  zileContract?: string;
  dataOferta?: string; // DD.MM.YYYY
  bunuri?: string;
  mentiuni?: string;
  argumentare?: string;
}

/** The two possible answers to a consent question, as printed in the document. */
export const ACORD = ["Da, sunt de acord", "Nu, nu sunt de acord"] as const;

export const MONEDE = ["EUR", "RON", "USD"] as const;

/** Keys per kind are listed in each template's `dealKeys`. */
export type DealFields = Record<string, string>;

/** `text` contains placeholders `{deal.<key>}` and `{signer.<key>}`. */
export type Block =
  | { t: "heading" | "para"; text: string }
  | { t: "signer"; role: SignerRole; text: string };

export interface Template {
  kind: DocKind;
  version: string; // e.g. "rezervare_vanzare@1"
  title: string;
  roles: SignerRole[];
  dealKeys: string[];
  signerKeys: (keyof SignerFields)[];
  /** Keys for a role when they differ from `signerKeys`. */
  roleKeys?: Partial<Record<SignerRole, (keyof SignerFields)[]>>;
  blocks: Block[];
}

export interface DocData {
  template: Template;
  deal: DealFields;
  signers: Partial<Record<SignerRole, SignerFields>>;
}
