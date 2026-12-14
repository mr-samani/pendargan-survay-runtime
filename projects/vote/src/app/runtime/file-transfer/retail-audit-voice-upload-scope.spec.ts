import { describe, expect, it, vi } from 'vitest';
import type { SurveyDefinition, SurveyQuestionDefinition } from '../definition/definition.types';
import {
  BrowserVoiceRecorder,
  type MediaRecorderFactory,
  type MediaRecorderLike,
  type MediaStreamLike,
} from './browser-voice-recorder';
import {
  FileUploadRuntime,
  type FileUploadState,
  type FileUploadCallbacks,
  type FileUploadTask,
  type FileUploadTransport,
  type TusFileUploadOptions,
} from './file-upload-runtime';
import { SurveyFileUploadCoordinator } from './survey-file-upload-coordinator';
import { RetailAuditVoiceUploadScope, isVoiceQuestionReadyForSave } from './retail-audit-voice-upload-scope';

class FakeTransport implements FileUploadTransport {
  readonly calls: Array<{ callbacks: FileUploadCallbacks }> = [];
  createTask(_file: File, _options: TusFileUploadOptions, callbacks: FileUploadCallbacks): FileUploadTask {
    this.calls.push({ callbacks });
    return { start: vi.fn(), abort: vi.fn() };
  }
}

function createRecorder(): BrowserVoiceRecorder {
  let recorderState = 'inactive';
  const recorder: MediaRecorderLike = {
    get state() { return recorderState; },
    ondataavailable: null,
    onstop: null,
    onerror: null,
    start() { recorderState = 'recording'; },
    stop() {
      recorderState = 'inactive';
      this.ondataavailable?.({ data: new Blob(['voice'], { type: 'audio/ogg' }) });
      this.onstop?.();
    },
  };
  const factory: MediaRecorderFactory = {
    isTypeSupported: () => true,
    create: () => recorder,
  };
  const stream: MediaStreamLike = { getTracks: () => [{ stop: vi.fn() }] };
  return new BrowserVoiceRecorder({
    getUserMedia: async () => stream,
  }, factory, () => 1000);
}

const definition = {
  id: 'form',
  formGuid: 'form-guid',
  sections: [],
  questions: [],
  expressions: [],
  globalVariables: [],
} as unknown as SurveyDefinition;
const context = { formGuid: 'form-guid', pollUniqueId: 'poll', formUniqueId: 'form', idCode: 1 };

function setup() {
  const transport = new FakeTransport();
  let nextId = 0;
  const runtime = new FileUploadRuntime(transport, {
    endpoint: '/FileStorage_CDN',
    createUploadId: () => 'voice-' + ++nextId,
  });
  const coordinator = new SurveyFileUploadCoordinator(definition, runtime, context);
  return { transport, coordinator };
}

describe('RetailAuditVoiceUploadScope', () => {
  it('records and submits voice independently for each RetailAudit product', async () => {
    const { coordinator, transport } = setup();
    const firstReference = vi.fn();
    const secondReference = vi.fn();
    const first = new RetailAuditVoiceUploadScope(coordinator, createRecorder(), 'product-1', firstReference);
    const second = new RetailAuditVoiceUploadScope(coordinator, createRecorder(), 'product-2', secondReference);

    expect(await first.startRecording()).toBe(true);
    expect(await second.startRecording()).toBe(true);
    const firstUpload = await first.stopAndUpload('first-recording', { uniqueId: 'token-1' });
    const secondUpload = await second.stopAndUpload('second-recording', { uniqueId: 'token-2' });
    transport.calls[0].callbacks.onSuccess({ fileid: '31', fileidunique: 'voice-first' });
    transport.calls[1].callbacks.onSuccess({ fileid: '32', fileidunique: 'voice-second' });

    expect(first.getUploadStates().map(state => state.uploadId)).toEqual([firstUpload.uploadId]);
    expect(second.getUploadStates().map(state => state.uploadId)).toEqual([secondUpload.uploadId]);
    expect(first.getSubmissionReference()).toEqual({ fileId: 31, fileUniqueId: 'voice-first' });
    expect(second.getSubmissionReference()).toEqual({ fileId: 32, fileUniqueId: 'voice-second' });
    expect(firstReference).toHaveBeenLastCalledWith({ fileId: 31, fileUniqueId: 'voice-first' });
    expect(secondReference).toHaveBeenLastCalledWith({ fileId: 32, fileUniqueId: 'voice-second' });

    first.dispose();
    second.dispose();
    coordinator.dispose();
  });

  it('blocks submission while recording or uploading and allows explicit removal of cancelled uploads', async () => {
    const { coordinator } = setup();
    const onReference = vi.fn();
    const scope = new RetailAuditVoiceUploadScope(coordinator, createRecorder(), 'product-1', onReference);

    await scope.startRecording();
    expect(() => scope.assertReadyForSubmission()).toThrow(/active voice recording/);
    expect(scope.cancelRecording()).toBe(true);

    await scope.startRecording();
    const upload = await scope.stopAndUpload();
    expect(() => scope.getSubmissionReference()).toThrow(/finish successfully or be removed/);
    expect(scope.getSubmissionIssues()).toHaveLength(1);
    expect(() => scope.assertReadyForSubmission()).toThrow(/must finish successfully/);

    expect(scope.cancelUpload(upload.uploadId)).toBe(true);
    expect(scope.getSubmissionIssues()).toHaveLength(1);
    expect(scope.removeUpload(upload.uploadId)).toBe(true);
    expect(scope.getSubmissionIssues()).toHaveLength(0);
    expect(onReference).toHaveBeenLastCalledWith(null);

    scope.dispose();
    coordinator.dispose();
  });

  it('removes failed voice uploads and clears a previously published reference', async () => {
    const { coordinator, transport } = setup();
    const onReference = vi.fn();
    const scope = new RetailAuditVoiceUploadScope(coordinator, createRecorder(), 'product-1', onReference);

    await scope.startRecording();
    const upload = await scope.stopAndUpload();
    transport.calls[0].callbacks.onSuccess({ fileid: '41', fileidunique: 'voice-complete' });
    expect(scope.getSubmissionReference()).toEqual({ fileId: 41, fileUniqueId: 'voice-complete' });

    await scope.startRecording();
    const failedUpload = await scope.stopAndUpload();
    transport.calls[1].callbacks.onError(new Error('network failure'));
    expect(scope.getSubmissionIssues()).toHaveLength(1);
    expect(scope.removeUpload(failedUpload.uploadId)).toBe(true);
    expect(scope.getSubmissionIssues()).toHaveLength(0);
    expect(scope.getSubmissionReference()).toEqual({ fileId: 41, fileUniqueId: 'voice-complete' });

    expect(scope.removeUpload(upload.uploadId)).toBe(true);
    expect(onReference).toHaveBeenLastCalledWith(null);
    expect(() => scope.getSubmissionReference()).toThrow(/Exactly one completed/);

    scope.dispose();
    coordinator.dispose();
  });

  it('does not allow a product to retry or cancel another product recording', async () => {
    const { coordinator } = setup();
    const first = new RetailAuditVoiceUploadScope(coordinator, createRecorder(), 'product-1', vi.fn());
    const second = new RetailAuditVoiceUploadScope(coordinator, createRecorder(), 'product-2', vi.fn());
    await first.startRecording();
    const upload = await first.stopAndUpload();

    expect(second.retry(upload.uploadId)).toBe(false);
    expect(second.cancelUpload(upload.uploadId)).toBe(false);

    first.dispose();
    second.dispose();
    coordinator.dispose();
  });

  it('keeps RetailAudit save disabled while voice recording or upload is unfinished', async () => {
    const ready = (status: string, uploads: Array<{ status: string }> = []) =>
      isVoiceQuestionReadyForSave(
        { status, durationMs: 0 } as unknown as VoiceRecordingSnapshot,
        uploads as unknown as FileUploadState[],
      );

    expect(ready('idle')).toBe(true);
    expect(ready('recorded')).toBe(true);
    expect(ready('requesting-permission')).toBe(false);
    expect(ready('recording')).toBe(false);
    expect(ready('stopping')).toBe(false);
    expect(ready('idle', [{ status: 'uploading' }])).toBe(false);
    expect(ready('idle', [{ status: 'retrying' }])).toBe(false);
    expect(ready('idle', [{ status: 'failed' }])).toBe(false);
    expect(ready('idle', [{ status: 'cancelled' }])).toBe(false);
    expect(ready('idle', [{ status: 'succeeded' }])).toBe(true);
  });
});
