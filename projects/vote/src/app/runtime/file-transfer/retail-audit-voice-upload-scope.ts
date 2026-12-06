import {
  BrowserVoiceRecorder,
  type RecordedAudioFile,
  type VoiceRecordingSnapshot,
} from './browser-voice-recorder';
import type { FileUploadState, FileUploadToken } from './file-upload-runtime';
import {
  SurveyFileUploadCoordinator,
  type VoiceFileSubmissionReference,
} from './survey-file-upload-coordinator';

/**
 * Product-local VoiceRecord lifecycle for RetailAudit.
 * The recorder is owned by this scope and is disposed with it.
 */
export class RetailAuditVoiceUploadScope {
  private readonly unsubscribe: () => void;
  private disposed = false;

  constructor(
    private readonly coordinator: SurveyFileUploadCoordinator,
    private readonly recorder: BrowserVoiceRecorder,
    readonly productInstanceId: string,
    private readonly onVoiceReferenceChange: (reference: VoiceFileSubmissionReference) => void,
  ) {
    if (!productInstanceId.trim()) {
      throw new Error('A RetailAudit product instance ID is required for voice isolation.');
    }
    this.unsubscribe = coordinator.subscribe(state => this.onUploadState(state));
  }

  getRecordingState(): VoiceRecordingSnapshot {
    this.assertActive();
    return this.recorder.getState();
  }

  getUploadStates(): readonly FileUploadState[] {
    this.assertActive();
    return this.coordinator.getVoiceStates(this.productInstanceId);
  }

  startRecording(): Promise<boolean> {
    this.assertActive();
    return this.recorder.start();
  }

  async stopAndUpload(
    fileName = 'recorded-voice',
    token?: FileUploadToken | null,
  ): Promise<FileUploadState> {
    this.assertActive();
    const recording: RecordedAudioFile = await this.recorder.stop(fileName);
    this.assertActive();
    return this.coordinator.uploadVoice(recording, token, this.productInstanceId);
  }

  cancelRecording(): boolean {
    this.assertActive();
    return this.recorder.cancel();
  }

  retry(uploadId: string): boolean {
    this.assertActive();
    return this.ownsUpload(uploadId) && this.coordinator.retry(uploadId);
  }

  cancelUpload(uploadId: string): boolean {
    this.assertActive();
    return this.ownsUpload(uploadId) && this.coordinator.cancel(uploadId);
  }

  getSubmissionReference(): VoiceFileSubmissionReference {
    this.assertActive();
    return this.coordinator.getVoiceSubmissionReference(this.productInstanceId);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.recorder.dispose();
  }

  private onUploadState(state: FileUploadState): void {
    if (this.disposed || state.status !== 'succeeded' || !this.ownsUpload(state.uploadId)) return;
    this.coordinator.retainLatestVoiceUpload(state.uploadId, this.productInstanceId);
    this.onVoiceReferenceChange(this.coordinator.getVoiceSubmissionReference(this.productInstanceId));
  }

  private ownsUpload(uploadId: string): boolean {
    return this.coordinator.getVoiceStates(this.productInstanceId)
      .some(state => state.uploadId === uploadId);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('The RetailAudit voice upload scope has been disposed.');
  }
}
