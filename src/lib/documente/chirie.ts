const UNITS = ["", "unu", "doi", "trei", "patru", "cinci", "sase", "sapte", "opt", "noua", "zece", "unsprezece", "doisprezece", "treisprezece", "paisprezece", "cincisprezece", "saisprezece", "saptesprezece", "optsprezece", "nouasprezece"];
/** Feminine forms, for "mie/mii" and "suta/sute". */
const FEM: Record<number, string> = { 1: "una", 2: "doua", 12: "douasprezece" };

function under1000(n: number, fem: boolean): string {
  const unit = (k: number) => (fem && FEM[k]) || UNITS[k];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(h === 1 ? "una suta" : `${FEM[h] ?? UNITS[h]} sute`);
  if (rest >= 20) {
    const t = Math.floor(rest / 10);
    const tens = `${t === 6 ? "sai" : (FEM[t] ?? UNITS[t])}zeci`;
    parts.push(rest % 10 ? `${tens} si ${unit(rest % 10)}` : tens);
  } else if (rest) parts.push(unit(rest));
  return parts.join(" ");
}

/** 1 to 999999 in Romanian words, without diacritics and with "una mie", as in the agency's rental contract. */
export function inLitere(n: number): string {
  const k = Math.floor(n / 1000);
  const parts: string[] = [];
  if (k === 1) parts.push("una mie");
  else if (k) parts.push(`${under1000(k, true)}${k % 100 === 0 || k % 100 >= 20 ? " de mii" : " mii"}`);
  if (n % 1000) parts.push(under1000(n % 1000, false));
  return parts.join(" ");
}

/** Whole euros from 1 to 99999 ("800", "1.200", "1 200"); null for anything else. */
export function parseEuro(s: string): number | null {
  const t = s.trim();
  if (!/^(\d{1,5}|\d{1,2}[. ]\d{3})$/.test(t)) return null;
  return Number(t.replace(/[. ]/g, "")) || null;
}

/** "1.600" */
export const euro = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, ".");

/** The rent fields and clause 3.2 of the rental contract: first month, guarantee and, if chosen, the last month in advance. */
export function plataLaSemnare(o: { chirie: string; luniGarantie: number; ultimaLuna: boolean }): { total: number; deal: Record<"chirie" | "chirieLitere" | "plataLaSemnare", string> } | null {
  const chirie = parseEuro(o.chirie);
  if (chirie === null) return null;
  const garantie = chirie * o.luniGarantie;
  const total = chirie + garantie + (o.ultimaLuna ? chirie : 0);
  const luni = o.luniGarantie === 1 ? "unei luni" : `a ${o.luniGarantie} luni`;
  return {
    total,
    deal: {
      chirie: euro(chirie),
      chirieLitere: inLitere(chirie),
      plataLaSemnare:
        `suma de ${euro(chirie)} Euro, reprezentand chiria pentru prima luna, plus ${euro(garantie)} Euro, reprezentand garantia (echivalentul ${luni} de chirie)` +
        (o.ultimaLuna ? `, plus ${euro(chirie)} Euro, reprezentand chiria pentru ultima luna, platita in avans` : "") +
        `, respectiv un total de ${euro(total)} (${inLitere(total)}) Euro, plata fiind efectuata in Euro.` +
        (o.ultimaLuna ? " Suma platita in avans pentru ultima luna acopera chiria ultimei luni de contract si nu face parte din garantie." : ""),
    },
  };
}
