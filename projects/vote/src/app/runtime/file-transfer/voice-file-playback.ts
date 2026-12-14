/** Returns a safe browser-playable URL from persisted VoiceRecord metadata. */
export function getVoicePlaybackUrl(file: Readonly<Record<string, unknown>>): string | null {
  const candidate = file['addressUrl'] ?? file['address'];
  if (typeof candidate !== 'string') return null;
  const url = candidate.trim();
  if (!url || /^(?:javascript|data|vbscript):/i.test(url) || url.startsWith('\\\\')) return null;
  // Absolute HTTP(S) URLs and ordinary relative API paths are supported.
  if (/^https?:\\/\\//i.test(url)) return url;
  if (/^[a-z][a-z\\d+.-]*:/i.test(url) || url.startsWith('//')) return null;
  return url;
}
