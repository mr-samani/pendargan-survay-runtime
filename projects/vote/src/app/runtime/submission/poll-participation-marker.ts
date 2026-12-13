export interface PollParticipationStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const POLL_PARTICIPATION_STORAGE_KEY = '_ga2';

/**
 * Mirrors the archived once-per-browser participation marker.
 * Storage failures are intentionally non-fatal: the backend save is authoritative.
 */
export function markPollParticipation(
  storage: PollParticipationStorage | null | undefined,
  pollUniqueId: string | null | undefined,
): boolean {
  if (!storage || !pollUniqueId?.trim()) return false;
  try {
    const raw = storage.getItem(POLL_PARTICIPATION_STORAGE_KEY);
    let pollIds: unknown;
    try {
      pollIds = raw ? JSON.parse(raw) : [];
    } catch {
      pollIds = [];
    }
    const ids = Array.isArray(pollIds)
      ? pollIds.filter((value): value is string => typeof value === 'string')
      : [];
    if (!ids.includes(pollUniqueId)) ids.push(pollUniqueId);
    storage.setItem(POLL_PARTICIPATION_STORAGE_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}
