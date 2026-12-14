/** Paginile fără bara de contact lipită jos: administrarea și semnarea au propriile butoane jos. */
export function hidesStickyContact(pathname: string | null): boolean {
  if (!pathname) return false;
  return /^\/(admin|semneaza)(\/|$)/.test(pathname);
}
