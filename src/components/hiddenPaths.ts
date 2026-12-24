/** Administrarea are antetul ei; antetul și subsolul public nu apar acolo. */
export const hidesSiteChrome = (pathname: string | null): boolean => !!pathname && /^\/admin(\/|$)/.test(pathname);

/** Paginile fără bara de contact lipită jos: administrarea și semnarea au propriile butoane jos. */
export function hidesStickyContact(pathname: string | null): boolean {
  if (!pathname) return false;
  return /^\/(admin|semneaza)(\/|$)/.test(pathname);
}
