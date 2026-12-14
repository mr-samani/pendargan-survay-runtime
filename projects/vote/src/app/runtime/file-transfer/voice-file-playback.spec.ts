import { describe, expect, it } from 'vitest';
import { getVoicePlaybackUrl } from './voice-file-playback';

describe('getVoicePlaybackUrl', () => {
  it('returns absolute HTTP(S) addresses from restored file metadata', () => {
    expect(getVoicePlaybackUrl({ addressUrl: 'https://files.example.test/voice.webm' }))
      .toBe('https://files.example.test/voice.webm');
    expect(getVoicePlaybackUrl({ address: 'http://files.example.test/voice.ogg' }))
      .toBe('http://files.example.test/voice.ogg');
    expect(getVoicePlaybackUrl({ addressUrl: 'HTTPS://files.example.test/voice.webm' }))
      .toBe('HTTPS://files.example.test/voice.webm');
  });

  it('expands the legacy file-server URL placeholders from application configuration', () => {
    expect(getVoicePlaybackUrl(
      { addressUrl: '{FileServerUrl}/uploads/voice.webm' },
      { fileServerUrl: 'https://cdn.example.test' },
    )).toBe('https://cdn.example.test/uploads/voice.webm');
    expect(getVoicePlaybackUrl(
      { address: '{PollThemeBaseUrl}/media/voice.ogg' },
      { pollThemeBaseUrl: '/tenant-theme' },
    )).toBe('/tenant-theme/media/voice.ogg');
    expect(getVoicePlaybackUrl({ addressUrl: '{FileServerUrl}/voice.webm' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '{FileServerUrl}/voice.webm' }, { fileServerUrl: '  ' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '{PollThemeBaseUrl}/voice.webm' })).toBeNull();
    expect(getVoicePlaybackUrl(
      { addressUrl: '{FileServerUrl}/voice.webm' },
      { fileServerUrl: 'javascript:alert(1)' },
    )).toBeNull();
  });

  it('supports relative API paths and trims whitespace', () => {
    expect(getVoicePlaybackUrl({ addressUrl: '  /api/files/voice/42  ' })).toBe('/api/files/voice/42');
    expect(getVoicePlaybackUrl({ addressUrl: 'media/voice/42' })).toBe('media/voice/42');
  });

  it('rejects missing, empty, executable and unsupported URL schemes', () => {
    expect(getVoicePlaybackUrl({})).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '  ' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: 'javascript:alert(1)' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: 'data:audio/webm;base64,AA==' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: 'blob:https://example.test/id' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '//external.example.test/file' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: 'https://' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '\\external.example.test\\voice.ogg' })).toBeNull();
    expect(getVoicePlaybackUrl({ addressUrl: '\\\\external.example.test\\voice.ogg' })).toBeNull();
  });
});
