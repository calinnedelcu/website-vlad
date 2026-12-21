import type { CollectionLink } from "../../lib/api";
import { ShareLink } from "./ShareLink";
import { uploadMessage, uploadUrl } from "./whatsapp";

export function CollectionLinkCard({ link, phone }: { link: CollectionLink; phone?: string }) {
  const url = uploadUrl(link.token);
  return <ShareLink label="Link pentru documente" url={url} message={uploadMessage(url)} expiresAt={link.expiresAt} phone={phone} />;
}
