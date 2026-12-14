import { describe, expect, it, vi } from 'vitest';
import type { SurveyDefinition, SurveyQuestionDefinition } from '../definition/definition.types';
import {
  FileUploadRuntime,
  type FileUploadCallbacks,
  type FileUploadTask,
  type FileUploadTransport,
  type TusFileUploadOptions,
} from './file-upload-runtime';
import { SurveyFileUploadCoordinator } from './survey-file-upload-coordinator';
import { RetailAuditFileUploadScope } from './retail-audit-file-upload-scope';

class FakeTransport implements FileUploadTransport {
  readonly calls: Array<{ callbacks: FileUploadCallbacks }> = [];
  createTask(_file: File, _options: TusFileUploadOptions, callbacks: FileUploadCallbacks): FileUploadTask {
    this.calls.push({ callbacks });
    return { start: vi.fn(), abort: vi.fn() };
  }
}

const question = {
  id: 'file-question',
  source: {
    fileUploadSettingDto: { extension: '.pdf', minSize: 0, maxSize: 100, maxFileCount: 3 },
    formQuestionFileUploadTokenDtos: [{ uniqueId: 'server-token' }],
  },
  sourceId: 'file-question-source',
  isActive: true,
  isRequired: false,
  options: [],
  settings: null,
} as unknown as SurveyQuestionDefinition;
const definition = {
  id: 'form',
  formGuid: 'form-guid',
  sections: [],
  questions: [question],
  expressions: [],
  globalVariables: [],
} as SurveyDefinition;
const context = { formGuid: 'form-guid', pollUniqueId: 'poll', formUniqueId: 'form', idCode: 1 };

function setup() {
  const transport = new FakeTransport();
  let nextId = 0;
  const runtime = new FileUploadRuntime(transport, {
    endpoint: '/FileStorage_CDN',
    createUploadId: () => 'upload-' + ++nextId,
  });
  const coordinator = new SurveyFileUploadCoordinator(definition, runtime, context);
  return { transport, coordinator };
}

describe('RetailAuditFileUploadScope', () => {
  it('projects completed uploads only into the owning product draft', () => {
    const { coordinator, transport } = setup();
    const firstChanges = vi.fn();
    const secondChanges = vi.fn();
    const first = new RetailAuditFileUploadScope(coordinator, 'product-1', firstChanges);
    const second = new RetailAuditFileUploadScope(coordinator, 'product-2', secondChanges);

    const firstUpload = first.upload('file-question', new File(['first'], 'first.pdf'));
    const secondUpload = second.upload('file-question', new File(['second'], 'second.pdf'));
    transport.calls[0].callbacks.onSuccess({ fileid: '11', fileidunique: 'file-first' });
    transport.calls[1].callbacks.onSuccess({ fileid: '22', fileidunique: 'file-second' });

    expect(first.getAnswer('file-question')).toMatchObject([{ fileUniqueId: 'file-first' }]);
    expect(second.getAnswer('file-question')).toMatchObject([{ fileUniqueId: 'file-second' }]);
    expect(firstChanges).toHaveBeenLastCalledWith('file-question', expect.arrayContaining([
      expect.objectContaining({ fileUniqueId: 'file-first' }),
    ]));
    expect(secondChanges).toHaveBeenLastCalledWith('file-question', expect.arrayContaining([
      expect.objectContaining({ fileUniqueId: 'file-second' }),
    ]));
    expect(first.getUploadStates('file-question').map(state => state.uploadId)).toEqual([firstUpload.uploadId]);
    expect(second.getUploadStates('file-question').map(state => state.uploadId)).toEqual([secondUpload.uploadId]);

    first.dispose();
    second.dispose();
    coordinator.dispose();
  });

  it('blocks product submission until every selected upload succeeds or is removed', () => {
    const { coordinator, transport } = setup();
    const scope = new RetailAuditFileUploadScope(coordinator, 'product-1', vi.fn());
    const upload = scope.upload('file-question', new File(['first'], 'first.pdf'));

    expect(scope.getSubmissionIssues()).toHaveLength(1);
    expect(() => scope.assertReadyForSubmission()).toThrow(/must finish successfully or be removed/);

    transport.calls[0].callbacks.onSuccess({ fileid: '11', fileidunique: 'file-first' });
    expect(scope.getSubmissionIssues()).toHaveLength(0);
    expect(() => scope.assertReadyForSubmission()).not.toThrow();

    expect(scope.remove(upload.uploadId)).toBe(true);
    expect(() => scope.assertReadyForSubmission()).not.toThrow();

    scope.dispose();
    coordinator.dispose();
  });

  it('does not allow one product scope to cancel or remove another product upload', () => {
    const { coordinator } = setup();
    const first = new RetailAuditFileUploadScope(coordinator, 'product-1', vi.fn());
    const second = new RetailAuditFileUploadScope(coordinator, 'product-2', vi.fn());
    const upload = first.upload('file-question', new File(['first'], 'first.pdf'));

    expect(second.cancel(upload.uploadId)).toBe(false);
    expect(second.remove(upload.uploadId)).toBe(false);
    expect(first.getUploadStates('file-question')).toHaveLength(1);

    first.dispose();
    second.dispose();
    coordinator.dispose();
  });

  it('removes a completed file from only its owning product answer', () => {
    const { coordinator, transport } = setup();
    const onChange = vi.fn();
    const scope = new RetailAuditFileUploadScope(coordinator, 'product-1', onChange);
    const upload = scope.upload('file-question', new File(['first'], 'first.pdf'));
    transport.calls[0].callbacks.onSuccess({ fileid: '11', fileidunique: 'file-first' });

    expect(scope.remove(upload.uploadId)).toBe(true);
    expect(scope.getAnswer('file-question')).toEqual([]);
    expect(onChange).toHaveBeenLastCalledWith('file-question', []);

    scope.dispose();
    coordinator.dispose();
  });

  it('unsubscribes on disposal and rejects subsequent scope operations', () => {
    const { coordinator } = setup();
    const scope = new RetailAuditFileUploadScope(coordinator, 'product-1', vi.fn());
    scope.dispose();
    expect(() => scope.getAnswer('file-question')).toThrow(/disposed/);
    coordinator.dispose();
  });

  it('requires a non-empty product identity', () => {
    const { coordinator } = setup();
    expect(() => new RetailAuditFileUploadScope(coordinator, ' ', vi.fn())).toThrow(/product instance ID/);
    coordinator.dispose();
  });
});
