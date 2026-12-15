import { rezervareVanzare } from "./rezervare-vanzare";
import type { Template } from "../types";

export const contractProprietar: Template = {
  kind: "contract_proprietar",
  version: "contract_proprietar@1",
  title: "CONTRACT ÎNTRE AGENȚIE ȘI PROPRIETAR",
  roles: ["proprietar", "agentie"],
  dealKeys: ["fileSha256", "fileSize"],
  signerKeys: rezervareVanzare.signerKeys,
  roleKeys: { agentie: ["nume"] },
  blocks: [
    { t: "heading", text: "CONTRACT ÎNTRE AGENȚIE ȘI PROPRIETAR" },
    {
      t: "para",
      text: "Contractul semnat este fișierul PDF atașat, cu amprenta SHA-256 {deal.fileSha256}, de {deal.fileSize} octeți. Prin semnare, părțile confirmă că au citit integral acest fișier și sunt de acord cu el.",
    },
    {
      t: "signer",
      role: "proprietar",
      text: "PROPRIETAR: Dl./Dna. {signer.nume}, CNP {signer.cnp}, act de identitate {signer.actIdentitate}, cetățean {signer.cetatenie}, domiciliat/ă în {signer.domiciliu}, telefon {signer.telefon}, email {signer.email}.",
    },
    {
      t: "signer",
      role: "agentie",
      text: "AGENȚIE: SC TRIMBITASU COMEDY ESTATE SRL (Trîmbițașu Estate), reprezentată de {signer.nume}.",
    },
  ],
};
