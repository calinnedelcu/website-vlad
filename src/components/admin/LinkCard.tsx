import type { DocKind, SignerRole } from "../../lib/documente";
import { ShareLink } from "./ShareLink";
import { ROLE_LABEL } from "./state";
import { signerUrl, whatsappMessage } from "./whatsapp";

/** One signer's link. */
export function LinkCard({
  kind,
  role,
  token,
  expiresAt,
  phone,
  download = false,
}: {
  kind: DocKind;
  role: SignerRole;
  token: string;
  expiresAt: string;
  phone?: string;
  /** The signer already signed: the link only downloads the finished copy. */
  download?: boolean;
}) {
  const url = signerUrl(token, kind);
  return <ShareLink label={ROLE_LABEL[role]} url={url} message={whatsappMessage(kind, url, download)} expiresAt={expiresAt} phone={phone} />;
}
