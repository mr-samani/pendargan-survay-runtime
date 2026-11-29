import { describe, expect, it, vi } from 'vitest';
import { cleanupLegacyKBrowserVoiceAfterFinalSave } from './legacy-voice-cleanup';

describe('legacy KBrowser voice cleanup', () => {
  it('deletes the device recording only after an enabled, non-preview final save', () => {
    const deleteVoiceFromClient = vi.fn();
    expect(cleanupLegacyKBrowserVoiceAfterFinalSave({
      isRecordingEnabled: true,
      isPreviewMode: false,
      formGuid: 'form-guid',
      bridge: { deleteVoiceFromClient },
    })).toBe(true);
    expect(deleteVoiceFromClient).toHaveBeenCalledOnce();
    expect(deleteVoiceFromClient).toHaveBeenCalledWith('form-guid');
  });

  it.each([
    { isRecordingEnabled: false, isPreviewMode: false, formGuid: 'form-guid' },
    { isRecordingEnabled: true, isPreviewMode: true, formGuid: 'form-guid' },
    { isRecordingEnabled: true, isPreviewMode: false, formGuid: ' ' },
  ])('does not delete a recording when cleanup preconditions are not met', (options) => {
    const deleteVoiceFromClient = vi.fn();
    expect(cleanupLegacyKBrowserVoiceAfterFinalSave({
      ...options, bridge: { deleteVoiceFromClient },
    })).toBe(false);
    expect(deleteVoiceFromClient).not.toHaveBeenCalled();
  });

  it('does not turn an accepted submission into a failure when the device bridge throws', () => {
    expect(cleanupLegacyKBrowserVoiceAfterFinalSave({
      isRecordingEnabled: true,
      isPreviewMode: false,
      formGuid: 'form-guid',
      bridge: { deleteVoiceFromClient: () => { throw new Error('native bridge unavailable'); } },
    })).toBe(false);
  });

  it('does nothing when the host does not expose the KBrowser cleanup bridge', () => {
    expect(cleanupLegacyKBrowserVoiceAfterFinalSave({
      isRecordingEnabled: true, isPreviewMode: false, formGuid: 'form-guid',
    })).toBe(false);
  });
});
