export interface LegacyKBrowserVoiceBridge {
  deleteVoiceFromClient?: (formGuid: string) => void;
}

export interface LegacyKBrowserVoiceCleanupOptions {
  readonly isRecordingEnabled: boolean;
  readonly isPreviewMode: boolean;
  readonly formGuid: string;
  readonly bridge?: LegacyKBrowserVoiceBridge | null;
}

/**
 * Mirrors the archived final-save cleanup. It is deliberately not called for
 * temporary or partial saves, because those flows continue the same recording.
 */
export function cleanupLegacyKBrowserVoiceAfterFinalSave(
  options: LegacyKBrowserVoiceCleanupOptions,
): boolean {
  if (!options.isRecordingEnabled || options.isPreviewMode || !options.formGuid.trim() ||
      typeof options.bridge?.deleteVoiceFromClient !== 'function') return false;
  try {
    options.bridge.deleteVoiceFromClient(options.formGuid);
    return true;
  } catch {
    // The server has already accepted the submission; device cleanup is best effort.
    return false;
  }
}
