// Where to go after logging in. "next" comes from the address, so anyone can
// write it: it is followed only to a page of this app, and otherwise ignored.
export function nextPath(
  next: string | null,
  origin = window.location.origin,
): string {
  if (!next?.startsWith("/")) return "/";

  // "//host" and "/\host" name other sites, and browsers drop tabs and newlines
  // on the way. So judge what the address resolves to, not how it is spelled.
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return "/"; // Such as "//[", which is no address at all.
  }
  if (url.origin !== origin) return "/";
  const { pathname, search, hash } = url;

  // "/.//host" resolves to the path "//host", which would be another site again.
  // /api is the API, not a page, and /login would only ask again.
  if (/^\/(\/|api(\/|$)|login(\/|$))/.test(pathname)) return "/";

  return pathname + search + hash;
}
