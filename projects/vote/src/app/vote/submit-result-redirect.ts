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

/** Resolves legacy [%VariableTitle%] tokens before navigating away from the survey. */
export function interpolateSubmitRedirectTemplate(
  template: string | null | undefined,
  variables: readonly { readonly id: string; readonly title: string; readonly isActive: boolean }[],
  values: readonly { readonly id: string; readonly value: unknown }[],
): string {
  if (!template) return '';
  const valuesById = new Map(values.map(item => [item.id, item.value]));
  let result = template;
  for (const variable of variables) {
    if (!variable.isActive || !variable.title) continue;
    const token = '[%' + variable.title + '%]';
    if (!result.includes(token)) continue;
    const value = valuesById.get(variable.id);
    const text = value === null || value === undefined ? '' :
      typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
        ? String(value) : '';
    result = result.split(token).join(text);
  }
  return result;
}
