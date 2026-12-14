/** Returns a safe browser-playable URL from persisted VoiceRecord metadata. */
export interface VoicePlaybackUrlConfig {
  readonly fileServerUrl?: string;
  readonly pollThemeBaseUrl?: string;
}

export function getVoicePlaybackUrl(
  file: Readonly<Record<string, unknown>>,
  config: VoicePlaybackUrlConfig = {},
): string | null {
  const candidate = file['addressUrl'] ?? file['address'];
  if (typeof candidate !== 'string') return null;

  let url = candidate.trim();
  if (!url) return null;

  // The legacy file URL pipe expands these server-provided URL placeholders.
  url = url
    .replaceAll('{FileServerUrl}', config.fileServerUrl ?? '')
    .replaceAll('{PollThemeBaseUrl}', config.pollThemeBaseUrl ?? '');
  if (!url || url.includes('{FileServerUrl}') || url.includes('{PollThemeBaseUrl}')) return null;

  if (url.includes('\\\\') || url.startsWith('//') ||
      Array.from(url).some(character => {
        const code = character.charCodeAt(0);
        return code < 32 || code === 127;
      })) return null;

  const lowerCaseUrl = url.toLowerCase();
  if (lowerCaseUrl.startsWith('https://') || lowerCaseUrl.startsWith('http://')) {
    try {
      const parsed = new URL(url);
      return parsed.hostname ? url : null;
    } catch {
      return null;
    }
  }

  // Relative API paths are valid; reject every other explicit URL scheme.
  const schemeSeparator = url.indexOf(':');
  const pathSeparator = url.search(/[/?#]/);
  if (schemeSeparator >= 0 && (pathSeparator < 0 || schemeSeparator < pathSeparator)) return null;

  return url;
}
