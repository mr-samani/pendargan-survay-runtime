import { describe, expect, it } from 'vitest';
import { getVoicePlaybackUrl } from './voice-file-playback';

describe('getVoicePlaybackUrl', () => {
  it('returns an absolute HTTP(S) address from restored file metadata', () => {
    expect(getVoicePlaybackUrl({ addressUrl: 'https://files.example.test/voice.webm' }))
      .toBe('https://files.example.test/voice.webm');
    expect(getVoicePlaybackUrl({ address: 'http://files.example.test/voice.ogg' }))
      .toBe('http://files.example.test/voice.ogg');
  });

  it('supports relative API paths and trims whitespace', () => {
    expect(getVoicePlaybackUrl({ addressUrl: '  /api/files/voice/42  ' })).toBe('/api/files/voice/42');
    expect(getVoicePlaybackUrl({ addressUrl: 'media/voice/42' })).toBe('media/voice/42');
  });

  it('rejects empty, missing and executable or unsupported schemes', () => {
    expect(getVoicePlaybackUrl({})).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '  ' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: 'javascript:alert(1)' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: 'data:audio/webm;base64,AA==' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: 'blob:https://example.test/id' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '//external.example.test/file' })).toBeNull();
  });
});
