import { describe, expect, it, vi } from 'vitest';
import { XamarinVoiceRecorder, type XamarinVoiceHttpTransport, type XamarinVoiceRecordInputDto, type XamarinVoiceRecordOutputDto } from './xamarin-voice-recorder';

function setup() {
  const calls: Array<{ url: string; body: unknown }> = [];
  const post = vi.fn(async (url: string, body: XamarinVoiceRecordInputDto) => {
    calls.push({ url, body });
    const result = url.endsWith('/StartVoiceRecorder')
      ? { simpleResult: true, fullFilePath: '/device/voice.ogg', fileIdUnique: 'native-file-id' }
      : { simpleResult: true, fileIdUnique: 'native-file-id-final' };
    return { result: result as XamarinVoiceRecordOutputDto };
  });
  const transport: XamarinVoiceHttpTransport = { post };
  const recorder = new XamarinVoiceRecorder(transport, { hybridUrl: 'https://hybrid.example/' });
  return { recorder, calls, post };
}
const params = {
  formGuid: 'form-guid',
  pollUniqueId: 'poll-id',
  voiceRecordToken: {
    uniqueId: 'tus-token',
    fileSettingUniqueId: 'file-setting-id',
    valueUniqueId: 'value-id',
    id: 91,
  },
  unexpectedlyClosedId: 'closed-id',
};

describe('XamarinVoiceRecorder', () => {
  it('sends the archived native start DTO and retains the device file identity', async () => {
    const { recorder, calls } = setup();
    expect(await recorder.start(params)).toBe(true);
    expect(recorder.recording).toBe(true);
    expect(calls).toEqual([{
      url: 'https://hybrid.example/api/pwa/StartVoiceRecorder',
      body: {
        voiceRecordTypeEnum: 51, requestType: 1, guid: 'form-guid', fullFilePath: '',
        fileSettingUniqueId: 'file-setting-id', valueUniqueId: 'value-id',
        pollUniqueId: 'poll-id', unexpectedlyClosedId: 'closed-id',
      },
    }]);
  });

  it('stops with the path and file identity returned by start without TUS upload', async () => {
    const { recorder, calls } = setup();
    await recorder.start(params);
    const result = await recorder.stop(params);
    expect(calls[1]).toEqual({
      url: 'https://hybrid.example/api/pwa/StopVoiceRecorder',
      body: {
        voiceRecordTypeEnum: 51, requestType: 2, guid: 'form-guid',
        fullFilePath: '/device/voice.ogg',
        fileSettingUniqueId: 'file-setting-id', valueUniqueId: 'value-id',
        fileIdUnique: 'native-file-id', pollUniqueId: 'poll-id',
      },
    });
    expect(result).toEqual({
      audioBlob: '', audioUrl: '', base64data: '', type: 2,
      fileIdUnique: 'native-file-id-final',
    });
    expect(recorder.recording).toBe(false);
  });

  it('rejects a failed stop request instead of leaving its promise pending', async () => {
    const { recorder, post } = setup();
    await recorder.start(params);
    post.mockRejectedValueOnce(new Error('native endpoint unavailable'));
    await expect(recorder.stop(params)).rejects.toThrow('native endpoint unavailable');
    expect(recorder.recording).toBe(false);
    await expect(recorder.stop(params)).rejects.toThrow('No active Xamarin voice recording exists.');
  });

  it('rejects a stop response that does not identify the saved native file', async () => {
    const post = vi.fn()
      .mockResolvedValueOnce({ result: { simpleResult: true, fullFilePath: '/device/voice.ogg' } })
      .mockResolvedValueOnce({ result: { simpleResult: true } });
    const recorder = new XamarinVoiceRecorder({ post }, { hybridUrl: 'https://hybrid.example' });
    await recorder.start(params);
    await expect(recorder.stop(params)).rejects.toThrow('did not return fileIdUnique');
    expect(recorder.recording).toBe(false);
  });

  it('does not start twice while a native recording is active', async () => {
    const { recorder, post } = setup();
    await recorder.start(params);
    expect(await recorder.start(params)).toBe(false);
    expect(post).toHaveBeenCalledOnce();
  });

  it('validates required survey identifiers before calling the host', async () => {
    const { recorder, post } = setup();
    await expect(recorder.start({ formGuid: ' ', pollUniqueId: 'poll-id' }))
      .rejects.toThrow('formGuid and pollUniqueId are required');
    expect(post).not.toHaveBeenCalled();
  });

  it('returns false when the native host declines to start recording', async () => {
    const post = vi.fn(async (_url: string, _body: XamarinVoiceRecordInputDto) => ({ result: { simpleResult: false } as XamarinVoiceRecordOutputDto }));
    const recorder = new XamarinVoiceRecorder({ post }, { hybridUrl: 'https://hybrid.example' });
    expect(await recorder.start(params)).toBe(false);
    expect(recorder.recording).toBe(false);
  });
});
