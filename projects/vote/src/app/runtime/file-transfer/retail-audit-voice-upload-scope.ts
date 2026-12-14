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
    private readonly onVoiceReferenceChange: (reference: VoiceFileSubmissionReference | null) => void,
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

  subscribeRecording(listener: (state: VoiceRecordingSnapshot) => void): () => void {
    this.assertActive();
    return this.recorder.subscribe(listener);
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

  /** Removes a failed, cancelled or completed upload from this product only. */
  removeUpload(uploadId: string): boolean {
    this.assertActive();
    if (!this.ownsUpload(uploadId) || !this.coordinator.remove(uploadId)) return false;
    this.publishCurrentReference();
    return true;
  }

  getSubmissionIssues() {
    this.assertActive();
    const ownedIds = new Set(this.getUploadStates().map(state => state.uploadId));
    return Object.freeze(this.coordinator.getSubmissionIssues().filter(issue => ownedIds.has(issue.uploadId)));
  }

  /** Prevents saving while the microphone or any selected voice upload is unfinished. */
  assertReadyForSubmission(): void {
    this.assertActive();
    const status = this.recorder.getState().status;
    if (status === 'requesting-permission' || status === 'recording' || status === 'stopping') {
      throw new Error('Stop or cancel the active voice recording before submission.');
    }
    const issues = this.getSubmissionIssues();
    if (issues.length > 0) {
      throw new Error('Voice uploads must finish successfully or be removed before submission.');
    }
  }

  getSubmissionReference(): VoiceFileSubmissionReference {
    this.assertReadyForSubmission();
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
    this.publishCurrentReference();
  }

  private publishCurrentReference(): void {
    try {
      this.onVoiceReferenceChange(this.coordinator.getVoiceSubmissionReference(this.productInstanceId));
    } catch {
      this.onVoiceReferenceChange(null);
    }
  }

  private ownsUpload(uploadId: string): boolean {
    return this.coordinator.getVoiceStates(this.productInstanceId)
      .some(state => state.uploadId === uploadId);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('The RetailAudit voice upload scope has been disposed.');
  }
}

/** Pure readiness projection used by the RetailAudit save button and tested independently. */
export function isVoiceQuestionReadyForSave(
  recording: VoiceRecordingSnapshot | undefined,
  uploads: readonly FileUploadState[],
): boolean {
  if (recording && ['requesting-permission', 'recording', 'stopping'].includes(recording.status)) return false;
  return uploads.every(upload => upload.status === 'succeeded');
}
