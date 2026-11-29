/** Resolve only web-safe redirect targets and preserve the original query string. */
export function resolveSubmitRedirectUrl(
  rawTarget: string | null | undefined,
  currentSearch: string,
  baseHref = 'https://survey.invalid/',
): string | undefined {
  const target = rawTarget?.trim();
  if (!target) return undefined;
  let candidate = target;
  if (!/^(?:https?:)?\/\//i.test(candidate) && !candidate.startsWith('/')) {
    candidate = '//' + candidate;
  }
  try {
    const url = new URL(candidate, baseHref);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    const incoming = new URLSearchParams(currentSearch.startsWith('?') ? currentSearch.slice(1) : currentSearch);
    for (const [key, value] of incoming) if (!url.searchParams.has(key)) url.searchParams.append(key, value);
    return url.href;
  } catch {
    return undefined;
  }
}
