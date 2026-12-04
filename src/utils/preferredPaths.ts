// These tool routes share a JPEG encoder and differ in the requested filename
// extension. Keep both routes functional; only the search-facing URL is shared.
const SEARCH_ALIASES: ReadonlyMap<string, string> = new Map([
  ['/png-to-jpeg', '/png-to-jpg'],
  ['/avif-to-jpeg', '/avif-to-jpg'],
]);

export function getPreferredSearchPath(path: string): string {
  return SEARCH_ALIASES.get(path) ?? path;
}
