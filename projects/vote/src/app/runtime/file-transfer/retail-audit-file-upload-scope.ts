import type { AnswerValue } from '../state/answer-state.types';
import {
  removeFileAnswer,
  type FileAnswerValue,
} from './file-upload-answer.adapter';
import {
  SurveyFileUploadCoordinator,
  FileUploadSubmissionBlockedError,
  type FileUploadSubmissionIssue,
} from './survey-file-upload-coordinator';
import type { FileUploadState } from './file-upload-runtime';

/**
 * Product-local facade over the survey upload coordinator.
 *
 * The coordinator owns transport and upload lifecycle; this scope owns the
 * RetailAudit product boundary. Every operation is keyed by the product ID
 * passed as answerInstanceId, and completed files are projected only into
 * this product's draft through onAnswerChange.
 */
export class RetailAuditFileUploadScope {
  private readonly answers = new Map<string, AnswerValue>();
  private readonly observedQuestions = new Set<string>();
  private readonly appliedUploads = new Set<string>();
  private readonly unsubscribe: () => void;
  private disposed = false;

  constructor(
    private readonly coordinator: SurveyFileUploadCoordinator,
    readonly productInstanceId: string,
    private readonly onAnswerChange: (questionId: string, answer: readonly FileAnswerValue[]) => void,
  ) {
    if (!productInstanceId.trim()) {
      throw new Error('A RetailAudit product instance ID is required for file isolation.');
    }
    this.unsubscribe = coordinator.subscribe((state) => this.onUploadState(state));
  }

  setInitialAnswer(questionId: string, answer: AnswerValue): void {
    this.setAnswer(questionId, answer);
  }

  /** Keeps the coordinator's validation/counting snapshot aligned with draft edits. */
  setAnswer(questionId: string, answer: AnswerValue): void {
    this.assertActive();
    this.observedQuestions.add(questionId);
    this.answers.set(questionId, answer);
  }

  getAnswer(questionId: string): AnswerValue {
    this.assertActive();
    return this.answers.get(questionId) ?? null;
  }

  getUploadStates(questionId: string): readonly FileUploadState[] {
    this.assertActive();
    this.observedQuestions.add(questionId);
    return this.coordinator.getQuestionStates(questionId, this.productInstanceId);
  }

  upload(questionId: string, file: File): FileUploadState {
    this.assertActive();
    this.observedQuestions.add(questionId);
    return this.coordinator.upload(
      questionId,
      file,
      this.answers.get(questionId) ?? null,
      this.productInstanceId,
    );
  }

  retry(uploadId: string): boolean {
    this.assertActive();
    return this.ownsUpload(uploadId) && this.coordinator.retry(uploadId);
  }

  cancel(uploadId: string): boolean {
    this.assertActive();
    return this.ownsUpload(uploadId) && this.coordinator.cancel(uploadId);
  }

  remove(uploadId: string): boolean {
    this.assertActive();
    const state = this.findOwnedUpload(uploadId);
    const questionId = state ? this.findQuestionId(uploadId) : undefined;
    if (!state || !this.coordinator.remove(uploadId)) return false;

    if (questionId && state.result?.fileUniqueId) {
      const next = removeFileAnswer(this.answers.get(questionId) ?? null, state.result.fileUniqueId);
      this.answers.set(questionId, next as AnswerValue);
      this.onAnswerChange(questionId, next as readonly FileAnswerValue[]);
    }
    this.appliedUploads.delete(uploadId);
    return true;
  }

  getSubmissionIssues(): readonly FileUploadSubmissionIssue[] {
    this.assertActive();
    const ownedIds = new Set<string>();
    for (const questionId of this.observedQuestions) {
      for (const state of this.coordinator.getQuestionStates(questionId, this.productInstanceId)) {
        ownedIds.add(state.uploadId);
      }
    }
    return Object.freeze(this.coordinator.getSubmissionIssues().filter(issue => ownedIds.has(issue.uploadId)));
  }

  /** Fail closed when this product still has a selected upload in progress or failed. */
  assertReadyForSubmission(): void {
    const issues = this.getSubmissionIssues();
    if (issues.length > 0) throw new FileUploadSubmissionBlockedError(issues);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.answers.clear();
    this.observedQuestions.clear();
    this.appliedUploads.clear();
  }

  private onUploadState(state: FileUploadState): void {
    if (this.disposed || this.appliedUploads.has(state.uploadId) || state.status !== 'succeeded') return;
    const questionId = this.findQuestionId(state.uploadId);
    if (!questionId) return;
    const answer = this.coordinator.buildAnswer(
      questionId,
      this.answers.get(questionId) ?? null,
      this.productInstanceId,
    );
    this.answers.set(questionId, answer as AnswerValue);
    this.appliedUploads.add(state.uploadId);
    this.onAnswerChange(questionId, answer);
  }

  private ownsUpload(uploadId: string): boolean {
    return !!this.findOwnedUpload(uploadId);
  }

  private findOwnedUpload(uploadId: string): FileUploadState | undefined {
    for (const questionId of this.observedQuestions) {
      const state = this.coordinator.getQuestionStates(questionId, this.productInstanceId)
        .find(item => item.uploadId === uploadId);
      if (state) return state;
    }
    return undefined;
  }

  private findQuestionId(uploadId: string): string | undefined {
    for (const questionId of this.observedQuestions) {
      if (this.coordinator.getQuestionStates(questionId, this.productInstanceId)
        .some(state => state.uploadId === uploadId)) return questionId;
    }
    return undefined;
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('The RetailAudit file upload scope has been disposed.');
  }
}
