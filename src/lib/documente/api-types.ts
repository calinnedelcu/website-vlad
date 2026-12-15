import type { DocKind, SignerRole } from "./types";

export type RequestKind = "vizionare" | "rezervare";
export type RequestStatus = "nou" | "preluat" | "respins";
export type DocStatus = "trimis" | "partial" | "semnat" | "anulat";
export type SignerState = "unused" | "signed";
export type EventType =
  | "request_received"
  | "created"
  | "link_opened"
  | "signed"
  | "cancelled"
  | "link_regenerated"
  | "deleted"
  | "request_updated"
  | "file_uploaded";

export interface RequestRow {
  id: string;
  createdAt: string;
  propertySlug: string;
  propertyTitle: string;
  kind: RequestKind;
  name: string;
  phone: string;
  email: string;
  message: string | null;
  consentAt: string;
  status: RequestStatus;
  documentId: string | null;
}

export interface DocSummary {
  id: string;
  kind: DocKind;
  status: DocStatus;
  propertySlug: string | null;
  propertyTitle: string;
  createdAt: string;
  clientName: string | null;
  signers: { role: SignerRole; state: SignerState }[];
}

export interface DocSigner {
  id: string;
  role: SignerRole;
  state: SignerState;
  expiresAt: string;
  fields: Record<string, string>;
  consentAt: string | null;
  signedAt: string | null;
  signatureKey: string | null;
  ip: string | null;
  userAgent: string | null;
  textSha256: string | null;
}

export interface DocEvent {
  id: number;
  type: EventType;
  at: string;
  signerId: string | null;
  meta: Record<string, unknown> | null;
}

export interface DocDetail {
  documentId: string;
  kind: DocKind;
  status: DocStatus;
  requestId: string | null;
  propertySlug: string | null;
  propertyTitle: string;
  dealFields: Record<string, string>;
  templateVersion: string;
  documentSha256: string | null;
  createdAt: string;
  cancelledAt: string | null;
  /** The contract's PDF is in R2 (`file_key` set); false for the other kinds. */
  fileUploaded: boolean;
  signers: DocSigner[];
  events: DocEvent[];
}
