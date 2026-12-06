import type { FileUploadToken } from './file-upload-runtime';

export interface XamarinVoiceRecordInputDto {
  readonly voiceRecordTypeEnum: 51;
  readonly requestType: 1 | 2;
  readonly guid?: string;
  readonly fullFilePath: string;
  readonly fileSettingUniqueId?: string | null;
  readonly valueUniqueId?: string | null;
  readonly fileIdUnique?: string;
  readonly pollUniqueId?: string;
  readonly unexpectedlyClosedId?: string;
}

export interface XamarinVoiceRecordOutputDto {
  readonly recordingStatus?: number;
  readonly simpleResult: boolean;
  readonly guid?: string;
  readonly fullFilePath?: string;
  readonly fileIdUnique?: string;
}

export interface XamarinVoiceRecordEnvelope {
  readonly result: XamarinVoiceRecordOutputDto;
}

export interface XamarinVoiceHttpTransport {
  post(url: string, body: XamarinVoiceRecordInputDto): Promise<{ readonly result: XamarinVoiceRecordOutputDto }>;
}

export interface XamarinVoiceRecorderOptions {
  readonly hybridUrl: string;
  readonly startPath?: string;
  readonly stopPath?: string;
}

export interface XamarinVoiceRecordParameters {
  readonly formGuid?: string;
  readonly pollUniqueId?: string;
  readonly voiceRecordToken?: FileUploadToken | null;
  readonly unexpectedlyClosedId?: string;
}

export interface XamarinVoiceRecordResult {
  readonly audioBlob: '';
  readonly audioUrl: '';
  readonly base64data: '';
  readonly type: 2;
  readonly fileIdUnique?: string;
}

/**
 * Protocol adapter for the archived Xamarin/PWA voice endpoints.
 *
 * It deliberately does not upload audio through TUS: the native app owns the
 * recording file and returns only its server-side file identity.
 */
export class XamarinVoiceRecorder {
  private recordingState = false;
  private startOutput?: XamarinVoiceRecordOutputDto;
  private fileIdUnique?: string;
  private operation: 'idle' | 'starting' | 'recording' | 'stopping' = 'idle';
  private readonly baseUrl: string;
  private readonly startUrl: string;
  private readonly stopUrl: string;

  constructor(
    private readonly transport: XamarinVoiceHttpTransport,
    options: XamarinVoiceRecorderOptions,
  ) {
    this.baseUrl = options.hybridUrl.replace(/\/+$/, '');
    if (!this.baseUrl) throw new Error('A Xamarin hybridUrl is required.');
    this.startUrl = this.baseUrl + (options.startPath ?? '/api/pwa/StartVoiceRecorder');
    this.stopUrl = this.baseUrl + (options.stopPath ?? '/api/pwa/StopVoiceRecorder');
  }

  get recording(): boolean { return this.recordingState; }

  async start(params: XamarinVoiceRecordParameters): Promise<boolean> {
    if (this.operation !== 'idle') return false;
    if (!params.formGuid?.trim() || !params.pollUniqueId?.trim()) {
      throw new Error('formGuid and pollUniqueId are required to start native voice recording.');
    }
    this.operation = 'starting';
    try {
      const response = await this.transport.post(this.startUrl, {
        voiceRecordTypeEnum: 51,
        requestType: 1,
        guid: params.formGuid,
        fullFilePath: '',
        fileSettingUniqueId: params.voiceRecordToken?.fileSettingUniqueId,
        valueUniqueId: params.voiceRecordToken?.valueUniqueId,
        pollUniqueId: params.pollUniqueId,
        unexpectedlyClosedId: params.unexpectedlyClosedId,
      });
      const output = response?.result;
      if (!output || typeof output.simpleResult !== 'boolean') {
        throw new Error('The Xamarin start endpoint returned an invalid response.');
      }
      this.startOutput = output;
      this.fileIdUnique = output.fileIdUnique;
      this.recordingState = output.simpleResult;
      this.operation = output.simpleResult ? 'recording' : 'idle';
      return output.simpleResult;
    } catch (error) {
      this.recordingState = false;
      this.operation = 'idle';
      this.startOutput = undefined;
      this.fileIdUnique = undefined;
      throw error;
    }
  }

  async stop(params: XamarinVoiceRecordParameters): Promise<XamarinVoiceRecordResult> {
    if (this.operation !== 'recording' || !this.startOutput) {
      throw new Error('No active Xamarin voice recording exists.');
    }
    if (!params.formGuid?.trim() || !params.pollUniqueId?.trim()) {
      throw new Error('formGuid and pollUniqueId are required to stop native voice recording.');
    }
    this.operation = 'stopping';
    try {
      const response = await this.transport.post(this.stopUrl, {
        voiceRecordTypeEnum: 51,
        requestType: 2,
        guid: params.formGuid,
        fullFilePath: this.startOutput.fullFilePath ?? '',
        fileSettingUniqueId: params.voiceRecordToken?.fileSettingUniqueId,
        valueUniqueId: params.voiceRecordToken?.valueUniqueId,
        fileIdUnique: this.fileIdUnique,
        pollUniqueId: params.pollUniqueId,
      });
      const output = response?.result;
      if (!output || typeof output.simpleResult !== 'boolean') {
        throw new Error('The Xamarin stop endpoint returned an invalid response.');
      }
      const fileIdUnique = output.fileIdUnique ?? this.fileIdUnique;
      if (!fileIdUnique?.trim()) throw new Error('The Xamarin stop endpoint did not return fileIdUnique.');
      this.recordingState = false;
      this.operation = 'idle';
      this.startOutput = undefined;
      this.fileIdUnique = undefined;
      return Object.freeze({
        audioBlob: '',
        audioUrl: '',
        base64data: '',
        type: 2,
        ...(fileIdUnique ? { fileIdUnique } : {}),
      });
    } catch (error) {
      // The old implementation left the returned Promise pending on stop errors.
      // Reject deterministically so the caller can surface/retry the failure.
      this.recordingState = false;
      this.operation = 'idle';
      this.startOutput = undefined;
      this.fileIdUnique = undefined;
      throw error;
    }
  }
}
