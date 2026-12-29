import type {
  DocDetail,
  DocStatus,
  DocSummary,
  RequestKind,
  RequestRow,
  RequestStatus,
  SignerState,
} from "./documente/api-types";
import type { CollectedFile, CollectionDetail, CollectionSummary, UploadInfo } from "./colectare";
import type { DocKind, SignerRole } from "./documente";

const raw = process.env.NEXT_PUBLIC_API_URL;
/** Worker base URL without trailing slash; null when the site is built without an API (forks, PR checks). */
export const apiUrl: string | null = raw ? raw.replace(/\/+$/, "") : null;
export const apiAvailable = (): boolean => apiUrl !== null;

export const TOKEN_KEY = "vlad-admin-token";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly mesaj: string,
  ) {
    super(mesaj);
    this.name = "ApiError";
  }
}

const storage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // blocked storage (private mode, policy)
  }
};
export const getAdminToken = (): string | null => storage()?.getItem(TOKEN_KEY) ?? null;
export const clearAdminToken = (): void => storage()?.removeItem(TOKEN_KEY);

interface Opts {
  method?: string;
  body?: unknown;
  /** Sent as is, with this Content-Type (instead of JSON). */
  raw?: { bytes: Uint8Array; contentType: string };
  admin?: boolean;
}

async function send(path: string, { method = "GET", body, raw, admin }: Opts): Promise<Response> {
  if (apiUrl === null) throw new ApiError(0, "indisponibil", "Serviciul nu este disponibil.");
  const headers: Record<string, string> = {};
  if (admin) {
    const token = getAdminToken();
    if (!token) throw new ApiError(401, "neautentificat", "Autentificare necesară.");
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (raw) headers["Content-Type"] = raw.contentType;
  let res: Response;
  try {
    res = await fetch(`${apiUrl}${path}`, {
      method,
      headers,
      body: raw ? (raw.bytes as BodyInit) : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "retea", "Nu ne-am putut conecta. Verifică conexiunea și încearcă din nou.");
  }
  if (!res.ok) {
    if (admin && res.status === 401) clearAdminToken();
    let code = "eroare";
    let mesaj = "A apărut o eroare. Încearcă din nou.";
    try {
      const j = (await res.json()) as { error?: unknown; mesaj?: unknown };
      if (typeof j.error === "string") code = j.error;
      if (typeof j.mesaj === "string") mesaj = j.mesaj;
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(res.status, code, mesaj);
  }
  return res;
}

async function call<T>(path: string, opts: Opts = {}): Promise<T> {
  const res = await send(path, opts);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const enc = encodeURIComponent;

// ---- Public: request form -------------------------------------------------

export interface RequestInput {
  kind: RequestKind;
  propertySlug: string;
  propertyTitle: string;
  nume: string;
  telefon: string;
  email: string;
  mesaj?: string;
  consent: true;
  turnstileToken: string;
  /** Honeypot: always "" from a human; the Worker rejects anything else. */
  website: string;
}
export const createRequest = (input: RequestInput) => call<{ ok: true }>("/requests", { method: "POST", body: input });

// ---- Admin ----------------------------------------------------------------

export async function adminLogin(password: string): Promise<{ token: string; expiresAt: string }> {
  const r = await call<{ token: string; expiresAt: string }>("/admin/login", { method: "POST", body: { password } });
  storage()?.setItem(TOKEN_KEY, r.token);
  return r;
}

/** Ends the session on the server (best effort) and always forgets the token locally. */
export async function adminLogout(): Promise<void> {
  try {
    if (getAdminToken()) await call<{ ok: true }>("/admin/logout", { method: "POST", admin: true });
  } finally {
    clearAdminToken();
  }
}

export const listRequests = () =>
  call<{ requests: RequestRow[] }>("/admin/requests", { admin: true }).then((r) => r.requests);
export const patchRequest = (id: string, status: RequestStatus) =>
  call<{ ok: true }>(`/admin/requests/${enc(id)}`, { method: "PATCH", body: { status }, admin: true });
export const deleteRequest = (id: string) => call<void>(`/admin/requests/${enc(id)}`, { method: "DELETE", admin: true });

export interface CreateDocumentInput {
  kind: DocKind;
  requestId?: string;
  propertySlug?: string;
  propertyTitle: string;
  deal: Record<string, string>;
  prefill?: Partial<Record<SignerRole, Record<string, string>>>;
}
export interface SignerLink {
  role: SignerRole;
  token: string;
  expiresAt: string;
}
export const createDocument = (input: CreateDocumentInput) =>
  call<{ id: string; links: SignerLink[] }>("/admin/documents", { method: "POST", body: input, admin: true });
export const listDocuments = (kind?: DocKind) =>
  call<{ documents: DocSummary[] }>(`/admin/documents${kind ? `?kind=${enc(kind)}` : ""}`, { admin: true }).then(
    (r) => r.documents,
  );
export const getDocument = (id: string) => call<DocDetail>(`/admin/documents/${enc(id)}`, { admin: true });
export const cancelDocument = (id: string) =>
  call<{ ok: true }>(`/admin/documents/${enc(id)}/cancel`, { method: "POST", admin: true });
export const deleteDocument = (id: string) => call<void>(`/admin/documents/${enc(id)}`, { method: "DELETE", admin: true });
export const regenerateLink = (id: string, role: SignerRole) =>
  call<SignerLink>(`/admin/documents/${enc(id)}/signers/${enc(role)}/regenerate`, { method: "POST", admin: true });

/** Uploads the owner contract PDF; the Worker checks it against the hash stored with the document. */
export const uploadContractFile = (id: string, bytes: Uint8Array) =>
  send(`/admin/documents/${enc(id)}/file`, {
    method: "PUT",
    raw: { bytes, contentType: "application/pdf" },
    admin: true,
  }).then(() => undefined);

/** The agency's signature, given from the admin; same body as a signer's. */
export const signAsAgency = (id: string, body: SignBody) =>
  call<{ ok: true; complete: boolean }>(`/admin/documents/${enc(id)}/sign`, { method: "POST", body, admin: true });

/** A stored signature PNG (`DocSigner.signatureKey`). */
export async function getSignatureFile(key: string): Promise<Uint8Array> {
  const res = await send(`/admin/files/${enc(key)}`, { admin: true });
  return new Uint8Array(await res.arrayBuffer());
}

// ---- Requests for papers -----------------------------------------------------

export interface CollectionLink {
  id: string;
  token: string;
  expiresAt: string;
}
export interface CreateCollectionInput {
  propertySlug?: string;
  propertyTitle: string;
  personName?: string;
  phone?: string;
  items: string[];
}
export const createCollection = (input: CreateCollectionInput) =>
  call<CollectionLink>("/admin/collections", { method: "POST", body: input, admin: true });
export const listCollections = () =>
  call<{ collections: CollectionSummary[] }>("/admin/collections", { admin: true }).then((r) => r.collections);
export const getCollection = (id: string) => call<CollectionDetail>(`/admin/collections/${enc(id)}`, { admin: true });
export const regenerateCollection = (id: string) =>
  call<CollectionLink>(`/admin/collections/${enc(id)}/regenerate`, { method: "POST", admin: true });
export const deleteCollection = (id: string) => call<void>(`/admin/collections/${enc(id)}`, { method: "DELETE", admin: true });
export async function getCollectedFile(id: string, fileId: string): Promise<Uint8Array> {
  const res = await send(`/admin/collections/${enc(id)}/files/${enc(fileId)}`, { admin: true });
  return new Uint8Array(await res.arrayBuffer());
}
export const deleteCollectedFile = (id: string, fileId: string) =>
  call<void>(`/admin/collections/${enc(id)}/files/${enc(fileId)}`, { method: "DELETE", admin: true });

/** The owner's side: the token from the link stands in for a login. */
export const getUpload = (token: string) => call<UploadInfo>(`/upload/${enc(token)}`);
export const sendUpload = (token: string, item: number, bytes: Uint8Array, contentType: string) =>
  call<CollectedFile>(`/upload/${enc(token)}/files?item=${item}`, { method: "POST", raw: { bytes, contentType } });
export const removeUpload = (token: string, fileId: string) =>
  call<void>(`/upload/${enc(token)}/files/${enc(fileId)}`, { method: "DELETE" });

// ---- Signer (token in the path) -------------------------------------------

export interface SignInfo {
  role: SignerRole;
  kind: DocKind;
  templateVersion: string;
  deal: Record<string, string>;
  fields: Record<string, string>;
  otherSigned: boolean;
  complete: boolean;
  signed: boolean;
  /** False only for a contract whose file is not uploaded yet. */
  fileReady: boolean;
  /** Sent only for the owner contract and the purchase offer, whose pages name the property. */
  propertyTitle?: string;
}
export interface SignBody {
  fields: Record<string, string>;
  consent: true;
  signaturePng: string; // data:image/png;base64,...
  points: number;
  textSha256: string;
}
/** The document at any stage; until everyone signed, other parties appear only by name and signing time. */
export interface SignedDocument {
  documentId: string;
  kind: DocKind;
  templateVersion: string;
  status: DocStatus;
  /** The caller's own role. */
  role: SignerRole;
  deal: Record<string, string>;
  signers: {
    role: SignerRole;
    state: SignerState;
    fields: Record<string, string>;
    signedAt: string | null;
    ip: string | null;
    telefon?: string;
  }[];
  documentSha256: string | null;
  /** base64 PNG per role */
  signatures: Partial<Record<SignerRole, string>>;
}

export const getSign = (token: string) => call<SignInfo>(`/sign/${enc(token)}`);
export const postSign = (token: string, body: SignBody) =>
  call<{ ok: true; complete: boolean }>(`/sign/${enc(token)}`, { method: "POST", body });
export const getSignedDocument = (token: string) => call<SignedDocument>(`/sign/${enc(token)}/document`);

/** The uploaded contract PDF, to open in the browser. */
export const contractFileUrl = (token: string): string => `${apiUrl ?? ""}/sign/${enc(token)}/file`;
export async function getContractFile(token: string): Promise<Uint8Array> {
  const res = await send(`/sign/${enc(token)}/file`, {});
  return new Uint8Array(await res.arrayBuffer());
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
