export type DocKind = "fisa_vizionare" | "rezervare_vanzare" | "rezervare_inchiriere";

export type SignerRole = "client" | "proprietar";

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
}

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
  blocks: Block[];
}

export interface DocData {
  template: Template;
  deal: DealFields;
  signers: Partial<Record<SignerRole, SignerFields>>;
}
