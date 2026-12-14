import { Component, Injector, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { AppConsts } from '../../../core/models/app-consts';
import type { Subscription } from 'rxjs';
import { FormQuestionTypesEnum } from '@service-proxies/models';
import { QuestionBase } from '../shared/question.base';
import { QuestionSharedModule } from '../shared/shared.module';
import { RetailAuditCaptchaChild } from './retail-audit-captcha-child';
import type { QuestionModel } from '../models/question';
import type { AnswerValue } from '../../runtime/state/answer-state.types';
import type { SurveyDefinition, SurveyQuestionDefinition } from '../../runtime/definition/definition.types';
import { SurveyFileTransferHost, type SurveyFileTransferSession } from '../../runtime/file-transfer/survey-file-transfer-host';
import { RetailAuditFileUploadScope } from '../../runtime/file-transfer/retail-audit-file-upload-scope';
import { RetailAuditVoiceUploadScope, isVoiceQuestionReadyForSave } from '../../runtime/file-transfer/retail-audit-voice-upload-scope';
import type { FileUploadState, FileUploadToken } from '../../runtime/file-transfer/file-upload-runtime';
import type { VoiceRecordingSnapshot } from '../../runtime/file-transfer/browser-voice-recorder';
import { getVoicePlaybackUrl } from '../../runtime/file-transfer/voice-file-playback';
import { DynamicDataHttpLoader, type DynamicDataOption } from '../../runtime/data/dynamic-data-http-loader';
import { DynamicDataRendererController, type DynamicDataRendererSnapshot } from '../../runtime/data/dynamic-data-renderer-controller';
import type { DynamicSkuItemState, RetailAuditItemState } from '../../runtime/data/dynamic-data-question-runtime';
import { createRetailAuditProductFormulaContext, type RetailAuditFormulaChildAnswer } from '../../runtime/session/retail-audit-product-formula-context';
import { resolveSurveyVisibility } from '../../runtime/visibility/visibility-engine';
import { resolveLegacyGlobalVariableText } from '../../runtime/session/legacy-global-variable-text';
import { DynamicDataRefreshCoordinator } from '../../runtime/data/dynamic-data-refresh-coordinator';
import { projectSurveyChartRows, readSurveyChartSettings, type SurveyChartRow } from '../Chart/chart-data';
import { parseSurveyLocationAnswer, serializeSurveyLocationAnswer, type SurveyLocationCoordinates } from '../Location/location-answer';
import { buildMatrixDynamicLayout, projectVisibleMatrixDynamicLayout } from '../MatrixDynamic/matrix-dynamic-layout';
import {
  buildRetailAuditChildTree, flattenRetailAuditChildRows, getRetailAuditPersistedVariables, getRetailAuditRatingGlyph, isRetailAuditRatingStepFilled, isRetailAuditChildChoice,
  isRetailAuditChildEditorSupported, isRetailAuditChildTreeStructurallyValid, isRetailAuditChildInputType, isRetailAuditChildLongText, isRetailAuditChildLocation,
  isRetailAuditChildSkuCount, getRetailAuditSkuCountRows, isRetailAuditChildDynamicSkuCount,
  getRetailAuditDynamicSkuRows, isRetailAuditChildChart, isRetailAuditChildDynamicAnswer, isRetailAuditChildHtmlFrame, isRetailAuditChildRecordsOtherForms, isRetailAuditChildCaptcha, updateRetailAuditSkuCountRows,
  isRetailAuditChildMultiChoice, isRetailAuditChildPriority, updateRetailAuditChildAnswer, validateRetailAuditChildTree,
  type RetailAuditChildNode,
  type RetailAuditChildFormulaProjection,
} from './retail-audit-child-state';

type RetailAuditQuestionModel = QuestionModel & {
  answer?: readonly RetailAuditItemState[] | null;
  selectedList?: readonly RetailAuditItemState[];
};

@Component({
  selector: 'question-retail-audit',
  imports: [QuestionSharedModule, RetailAuditCaptchaChild],
  templateUrl: './RetailAudit.html',
  styleUrl: './RetailAudit.scss',
})
export class RetailAudit extends QuestionBase implements OnInit, OnDestroy {
  private readonly loader = inject(DynamicDataHttpLoader);
  private readonly refreshCoordinator = inject(DynamicDataRefreshCoordinator);
  private readonly fileTransferHost = inject(SurveyFileTransferHost);
  private fileTransferSession?: SurveyFileTransferSession;
  private fileUploadScope?: RetailAuditFileUploadScope;
  private readonly voiceUploadScopes = new Map<string, RetailAuditVoiceUploadScope>();
  private readonly voiceRecordingSubscriptions = new Map<string, () => void>();
  private fileUploadSubscription?: () => void;
  private fileUploadInitialization = 0;
  private readonly injector = inject(Injector);
  private controller?: DynamicDataRendererController;
  private snapshotSubscription?: Subscription;
  private controllerInstanceId?: string;
  private lastFieldFilter = '';
  private readonly controllerVersion = signal(0);
  private editorDraftValue: readonly RetailAuditChildNode[] | null = null;
  private readonly dynamicSkuControllers = new Map<string, DynamicDataRendererController>();
  private readonly dynamicAnswerControllers = new Map<string, DynamicDataRendererController>();
  private readonly dynamicAnswerSubscriptions = new Map<string, Subscription>();
  private readonly dynamicAnswerFilters = new Map<string, string>();
  private readonly dynamicSkuSubscriptions = new Map<string, Subscription>();
  private readonly dynamicSkuFilters = new Map<string, string>();
  private readonly dynamicSkuSecondaryFilters = new Map<string, string>();
  private readonly chartControllers = new Map<string, DynamicDataRendererController>();
  private readonly chartSubscriptions = new Map<string, Subscription>();
  private readonly chartFilters = new Map<string, string>();
  private readonly locationRequestTokens = new Map<string, symbol>();

  readonly snapshot = signal<DynamicDataRendererSnapshot | null>(null);
  readonly searchText = signal('');
  readonly configurationError = signal<string | null>(null);
  readonly activeEditor = signal<{ readonly itemId: string; readonly title: string } | null>(null);
  readonly editorDraft = signal<readonly RetailAuditChildNode[] | null>(null);
  readonly editorFormulaProjection = signal<RetailAuditChildFormulaProjection | null>(null);
  readonly dynamicSkuSnapshots = signal<Readonly<Record<string, DynamicDataRendererSnapshot>>>({});
  readonly dynamicSkuSearchValues = signal<Readonly<Record<string, string>>>({});
  readonly dynamicAnswerSnapshots = signal<Readonly<Record<string, DynamicDataRendererSnapshot>>>({});
  readonly dynamicAnswerSearchValues = signal<Readonly<Record<string, string>>>({});
  readonly chartRowsByQuestion = signal<Readonly<Record<string, readonly SurveyChartRow[]>>>({});
  readonly chartLoadingByQuestion = signal<Readonly<Record<string, boolean>>>({});
  readonly chartErrorsByQuestion = signal<Readonly<Record<string, string | null>>>({});
  readonly locationDrafts = signal<Readonly<Record<string, SurveyLocationCoordinates>>>({});
  readonly locationErrors = signal<Readonly<Record<string, string | null>>>({});
  readonly locationBusyIds = signal<ReadonlySet<string>>(new Set());
  readonly fileUploadStates = signal<Readonly<Record<string, readonly FileUploadState[]>>>({});
  readonly fileUploadError = signal<string | null>(null);
  readonly fileTransferReady = signal(true);
  readonly voiceRecordingStates = signal<Readonly<Record<string, VoiceRecordingSnapshot>>>({});
  readonly voiceUploadStates = signal<Readonly<Record<string, readonly FileUploadState[]>>>({});

  readonly editorRows = computed(() => flattenRetailAuditChildRows(this.editorDraft() ?? []));
  readonly editorCanSave = computed(() => isRetailAuditChildTreeStructurallyValid(this.editorDraft() ?? []) &&
    this.editorRows().every((row) => isRetailAuditChildEditorSupported(row.node)) &&
    !this.editorFormulaProjection()?.diagnostics?.some(item => item.severity === 'error') &&
    this.fileTransferReady() &&
    Object.values(this.fileUploadStates()).every(states => states.every(state => state.status === 'succeeded')) &&
    Object.entries(this.voiceUploadStates()).every(([questionId, states]) =>
      isVoiceQuestionReadyForSave(this.voiceRecordingStates()[questionId], states)));
  readonly formQuestionTypes = FormQuestionTypesEnum;

  private readonly filterEffect = effect(() => {
    const question = this.question();
    const instanceId = this.vote.activeRuntimeAnswerInstanceId();
    const fieldFilter = question.effectiveFieldValueFilter();
    question.runtimeEffectRevision();
    this.controllerVersion();
    for (const childQuestion of this.vote.questions) childQuestion.runtimeEndForm();
    const activeEditor = this.activeEditor();
    if (!this.controller) return;
    if (instanceId !== this.controllerInstanceId) {
      this.cancelEditor();
      this.bindController(question, instanceId);
      return;
    }
    if (fieldFilter !== this.lastFieldFilter) {
      this.lastFieldFilter = fieldFilter;
      this.controller.refreshFilter(fieldFilter);
    }
    if (activeEditor && this.editorDraftValue) {
      for (const row of flattenRetailAuditChildRows(this.editorDraftValue)) {
        const childQuestion = this.findChildQuestion(row.node);
        if (isRetailAuditChildDynamicAnswer(row.node)) {
          const filter = childQuestion?.effectiveFieldValueFilter() ?? '';
          if (filter !== this.dynamicAnswerFilters.get(row.node.questionId)) {
            this.dynamicAnswerFilters.set(row.node.questionId, filter);
            this.dynamicAnswerControllers.get(row.node.questionId)?.refreshFilter(filter);
          }
          continue;
        }
        if (isRetailAuditChildChart(row.node)) {
          const chartFilter = childQuestion?.effectiveFieldValueFilter() ?? '';
          if (chartFilter !== this.chartFilters.get(row.node.questionId)) {
            this.chartFilters.set(row.node.questionId, chartFilter);
            this.chartControllers.get(row.node.questionId)?.refreshFilter(chartFilter);
          }
          continue;
        }
        if (!isRetailAuditChildDynamicSkuCount(row.node)) continue;
        const filter = childQuestion?.effectiveFieldValueFilter() ?? '';
        if (filter !== this.dynamicSkuFilters.get(row.node.questionId)) {
          this.dynamicSkuFilters.set(row.node.questionId, filter);
          this.dynamicSkuControllers.get(row.node.questionId)?.refreshFilter(filter);
        }
        if (childQuestion?.dontShowAllWithoutSearch === true) {
          const secondaryFilter = childQuestion.effectiveSecondaryFieldValueFilter();
          if (secondaryFilter !== this.dynamicSkuSecondaryFilters.get(row.node.questionId)) {
            this.dynamicSkuSecondaryFilters.set(row.node.questionId, secondaryFilter);
            this.dynamicSkuControllers.get(row.node.questionId)?.refreshSecondaryFilter(secondaryFilter);
          }
        }
      }
      const product = this.snapshot()?.selectedRetailAuditItems.find(item => item.retailAuditItemId === activeEditor.itemId);
      const formula = product ? this.projectProductFormula(question, product, this.editorDraftValue) : undefined;
      this.editorFormulaProjection.set(formula ?? null);
      this.editorDraftValue = buildRetailAuditChildTree(question, this.vote.questions, this.editorDraftValue, formula);
      this.editorDraft.set(this.editorDraftValue);
    }
  }, { injector: this.injector });

  ngOnInit(): void {
    this.bindController(this.question(), this.vote.activeRuntimeAnswerInstanceId());
  }
  ngOnDestroy(): void {
    this.snapshotSubscription?.unsubscribe();
    this.disposeDynamicSkuChildren();
    this.disposeFileUploads();
    this.locationRequestTokens.clear();
    this.filterEffect.destroy();
  }
  search(value: string): void {
    if (this.disabled()) return;
    this.searchText.set(value);
    this.controller?.search(value, this.question().effectiveFieldValueFilter());
  }
  add(option: DynamicDataOption): void {
    if (this.disabled()) return;
    this.controller?.addRetailAuditProduct(option);
    this.searchText.set('');
  }
  canSelect(option: DynamicDataOption): boolean {
    const selected = this.snapshot()?.selectedRetailAuditItems ?? [];
    return this.question().settings?.['canSelectDuplicateItems'] === true ||
      !selected.some((item) => String(item.identificationCode) === String(option.identificationCode));
  }
  remove(item: RetailAuditItemState): void {
    if (this.disabled()) return;
    this.controller?.removeRetailAuditProduct(item.retailAuditItemId);
    if (this.activeEditor()?.itemId === item.retailAuditItemId) this.cancelEditor();
  }
  openEditor(item: RetailAuditItemState): void {
    if (this.disabled()) return;
    const question = this.question();
    const formula = this.projectProductFormula(question, item, item.questionChilds);
    const children = buildRetailAuditChildTree(question, this.vote.questions, item.questionChilds, formula);
    this.editorFormulaProjection.set(formula ?? null);
    this.activeEditor.set({ itemId: item.retailAuditItemId, title: item.answerTitle ?? '' });
    this.editorDraftValue = children;
    this.editorDraft.set(children);
    this.bindDynamicSkuChildren(children);
    this.bindDynamicAnswerChildren(children);
    this.bindChartChildren(children);
    this.initializeLocationDrafts(children);
    void this.initializeFileUploads(children);
  }
  cancelEditor(): void {
    this.disposeFileUploads();
    this.disposeDynamicSkuChildren();
    this.activeEditor.set(null);
    this.editorDraftValue = null;
    this.editorDraft.set(null);
    this.editorFormulaProjection.set(null);
    this.locationDrafts.set({});
    this.locationErrors.set({});
    this.locationBusyIds.set(new Set());
    this.locationRequestTokens.clear();
  }
  isFileUpload(node: RetailAuditChildNode): boolean { return node.questionType === FormQuestionTypesEnum.FileUpload; }
  isVoiceRecord(node: RetailAuditChildNode): boolean { return node.questionType === FormQuestionTypesEnum.VoiceRecord; }
  voiceRecordingState(node: RetailAuditChildNode): VoiceRecordingSnapshot | undefined { return this.voiceRecordingStates()[node.questionId]; }
  voiceStates(node: RetailAuditChildNode): readonly FileUploadState[] { return this.voiceUploadStates()[node.questionId] ?? []; }
  voiceSavedFiles(node: RetailAuditChildNode): readonly Record<string, unknown>[] {
    return Array.isArray(node.answer)
      ? node.answer.filter((item): item is Record<string, unknown> =>
          !!item && typeof item === 'object' && !Array.isArray(item))
      : [];
  }
  voiceFileUniqueId(file: Readonly<Record<string, unknown>>): string {
    return typeof file['fileUniqueId'] === 'string' ? file['fileUniqueId'] : '';
  }
  voicePlaybackUrl(file: Readonly<Record<string, unknown>>): string | null {
    return getVoicePlaybackUrl(file, {
      fileServerUrl: AppConsts.fileServerUrl,
      pollThemeBaseUrl: AppConsts.pollThemeBaseUrl,
    });
  }
  removeSavedVoiceFile(questionId: string, fileUniqueId: string): void {
    if (this.disabled() || !fileUniqueId) return;
    const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
    if (!node || !Array.isArray(node.answer)) return;
    const next = node.answer.filter(item =>
      !item || typeof item !== 'object' || Array.isArray(item) ||
      (item as Record<string, unknown>)['fileUniqueId'] !== fileUniqueId);
    const activeUpload = this.voiceUploadScopes.get(questionId)?.getUploadStates()
      .find(state => state.result?.fileUniqueId === fileUniqueId);
    if (activeUpload) this.voiceUploadScopes.get(questionId)?.removeUpload(activeUpload.uploadId);
    this.updateDraft(questionId, next as AnswerValue, []);
  }
  async startVoiceRecording(questionId: string): Promise<void> {
    if (this.disabled()) return;
    const scope = this.voiceUploadScopes.get(questionId);
    if (!scope) { this.fileUploadError.set('Voice recording is not initialized for this question.'); return; }
    const started = await scope.startRecording();
    if (!started) this.fileUploadError.set('Microphone access was denied or recording is not supported.');
    else this.fileUploadError.set(null);
    this.refreshVoiceStates();
  }
  async stopVoiceRecording(questionId: string): Promise<void> {
    if (this.disabled()) return;
    const scope = this.voiceUploadScopes.get(questionId);
    const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
    if (!scope || !node) return;
    try {
      const model = this.findChildQuestion(node);
      const raw = model as unknown as Record<string, unknown> | undefined;
      const tokens = raw?.['formQuestionFileUploadTokenDtos'];
      const tokenValue = Array.isArray(tokens) ? tokens[0] : undefined;
      const uniqueId = tokenValue && typeof tokenValue === 'object' ? (tokenValue as Record<string, unknown>)['uniqueId'] : undefined;
      const token: FileUploadToken | undefined = typeof uniqueId === 'string' && uniqueId ? { uniqueId } : undefined;
      await scope.stopAndUpload('recorded-voice', token);
      this.fileUploadError.set(null);
    } catch (error) {
      this.fileUploadError.set(error instanceof Error ? error.message : 'The voice recording could not be uploaded.');
    }
    this.refreshVoiceStates();
  }
  cancelVoiceRecording(questionId: string): void {
    this.voiceUploadScopes.get(questionId)?.cancelRecording();
    this.refreshVoiceStates();
  }
  retryVoiceUpload(questionId: string, uploadId: string): void {
    this.voiceUploadScopes.get(questionId)?.retry(uploadId);
    this.refreshVoiceStates();
  }
  cancelVoiceUpload(questionId: string, uploadId: string): void {
    this.voiceUploadScopes.get(questionId)?.cancelUpload(uploadId);
    this.refreshVoiceStates();
  }
  removeVoiceUpload(questionId: string, uploadId: string): void {
    this.voiceUploadScopes.get(questionId)?.removeUpload(uploadId);
    this.refreshVoiceStates();
  }
  fileUploadScopeAvailable(): boolean { return !!this.fileUploadScope; }
  fileUniqueId(file: Readonly<Record<string, unknown>>): string { return typeof file['fileUniqueId'] === 'string' ? file['fileUniqueId'] : ''; }
  fileAnswerFiles(node: RetailAuditChildNode): readonly Record<string, unknown>[] {
    return Array.isArray(node.answer) ? node.answer.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item)) : [];
  }
  fileStates(node: RetailAuditChildNode): readonly FileUploadState[] { return this.fileUploadStates()[node.questionId] ?? []; }
  async selectFile(questionId: string, file: File | null): Promise<void> {
    if (!file || this.disabled()) return;
    if (!this.fileUploadScope) { this.fileUploadError.set('File upload is not available for this form.'); return; }
    try { this.fileUploadScope.upload(questionId, file); this.refreshFileUploadStates(); this.fileUploadError.set(null); }
    catch (error) { this.fileUploadError.set(error instanceof Error ? error.message : 'The selected file could not be uploaded.'); }
  }
  retryFileUpload(uploadId: string): void { if (!this.disabled()) { this.fileUploadScope?.retry(uploadId); this.refreshFileUploadStates(); } }
  cancelFileUpload(uploadId: string): void { if (!this.disabled()) { this.fileUploadScope?.cancel(uploadId); this.refreshFileUploadStates(); } }
  removeFileUpload(uploadId: string): void { if (!this.disabled()) { this.fileUploadScope?.remove(uploadId); this.refreshFileUploadStates(); } }
  removeExistingFile(questionId: string, fileUniqueId: string): void {
    if (this.disabled()) return;
    const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
    if (!node || !Array.isArray(node.answer)) return;
    const next = node.answer.filter(item => !item || typeof item !== 'object' || Array.isArray(item) || (item as Record<string, unknown>)['fileUniqueId'] !== fileUniqueId);
    this.fileUploadScope?.setAnswer(questionId, next as AnswerValue);
    this.updateDraft(questionId, next as AnswerValue, []);
  }
  private async initializeFileUploads(nodes: readonly RetailAuditChildNode[]): Promise<void> {
    const childNodes = flattenRetailAuditChildRows(nodes).map(row => row.node);
    const questions = childNodes.filter(node => this.isFileUpload(node));
    const voiceQuestions = childNodes.filter(node => this.isVoiceRecord(node));
    if (!questions.length && !voiceQuestions.length) { this.fileTransferReady.set(true); return; }
    this.fileTransferReady.set(false);
    if (!this.fileTransferHost.isAvailable) { this.fileUploadError.set('File upload is not configured for this form.'); return; }
    const initialization = ++this.fileUploadInitialization; const editor = this.activeEditor(); if (!editor) return;
    try {
      const definitionQuestions: SurveyQuestionDefinition[] = questions.map(node => {
        const model = this.findChildQuestion(node); if (!model) throw new Error('A file-upload question definition could not be found.');
        return Object.freeze({ id: node.questionId, sourceId: model.uniqueId ?? undefined, uniqueIdPerForm: model.uniqueIdPerForm ?? undefined, source: model as unknown as Readonly<Record<string, unknown>>, questionType: model.questionType, parentUniqueId: model.parentUniqueId, isActive: model.isActive !== false, isRequired: model.isRequired === true, settings: model.settings ?? null, options: Object.freeze([]) });
      });
      const definition: SurveyDefinition = Object.freeze({ id: this.vote.formUniqueId || this.vote.formGuid, formGuid: this.vote.formGuid, sections: Object.freeze([]), questions: Object.freeze(definitionQuestions), expressions: Object.freeze([]), globalVariables: Object.freeze([]) });
      const session = await this.fileTransferHost.createSession(definition, { formGuid: this.vote.formGuid, pollUniqueId: this.vote.pollUniqueId, idCode: this.vote.identificationCode, formUniqueId: this.vote.formUniqueId });
      if (initialization !== this.fileUploadInitialization || this.activeEditor()?.itemId !== editor.itemId) { session.coordinator.dispose(); return; }
      this.fileTransferSession = session;
      this.fileUploadScope = new RetailAuditFileUploadScope(session.coordinator, editor.itemId, (questionId, answer) => this.updateDraft(questionId, answer as unknown as AnswerValue, []));
      for (const node of questions) this.fileUploadScope.setInitialAnswer(node.questionId, node.answer);
      for (const node of voiceQuestions) {
        const voiceScope = new RetailAuditVoiceUploadScope(
          session.coordinator,
          this.fileTransferHost.createBrowserVoiceRecorder(),
          editor.itemId + ':' + node.questionId,
          reference => this.updateDraft(node.questionId, (reference ? [reference] : []) as unknown as AnswerValue, []),
        );
        this.voiceUploadScopes.set(node.questionId, voiceScope);
        this.voiceRecordingSubscriptions.set(node.questionId, voiceScope.subscribeRecording(state => {
          this.voiceRecordingStates.update(current => Object.freeze({ ...current, [node.questionId]: state }));
        }));
      }
      this.fileUploadSubscription = session.runtime.subscribe(() => {
        this.refreshFileUploadStates();
        this.refreshVoiceStates();
      });
      this.refreshFileUploadStates(); this.refreshVoiceStates(); this.fileUploadError.set(null);
      this.fileTransferReady.set(true);
    } catch (error) {
      if (initialization === this.fileUploadInitialization) {
        // Initialization can fail after the session and some per-question recorders
        // have been created (for example, when MediaRecorder is unavailable).
        // Tear down the partial graph so the editor cannot expose enabled controls
        // backed by missing scopes or retain microphone/upload resources.
        this.disposeFileUploads();
        this.fileTransferReady.set(false);
        this.fileUploadError.set(error instanceof Error ? error.message : 'File upload could not be initialized.');
      }
    }
  }
  private refreshFileUploadStates(): void {
    const scope = this.fileUploadScope; if (!scope) { this.fileUploadStates.set({}); return; }
    const states: Record<string, readonly FileUploadState[]> = {};
    for (const row of this.editorRows()) if (this.isFileUpload(row.node)) states[row.node.questionId] = scope.getUploadStates(row.node.questionId);
    this.fileUploadStates.set(Object.freeze(states));
  }
  private refreshVoiceStates(): void {
    const recording: Record<string, VoiceRecordingSnapshot> = {};
    const uploads: Record<string, readonly FileUploadState[]> = {};
    for (const [questionId, scope] of this.voiceUploadScopes) {
      recording[questionId] = scope.getRecordingState();
      uploads[questionId] = scope.getUploadStates();
    }
    this.voiceRecordingStates.set(Object.freeze(recording));
    this.voiceUploadStates.set(Object.freeze(uploads));
  }
  private disposeFileUploads(): void {
    this.fileUploadInitialization++; this.fileUploadSubscription?.(); this.fileUploadSubscription = undefined;
    for (const unsubscribe of this.voiceRecordingSubscriptions.values()) unsubscribe();
    this.voiceRecordingSubscriptions.clear();
    for (const scope of this.voiceUploadScopes.values()) scope.dispose();
    this.voiceUploadScopes.clear();
    this.voiceRecordingStates.set({});
    this.voiceUploadStates.set({});
    this.fileUploadScope?.dispose(); this.fileUploadScope = undefined; this.fileTransferSession?.coordinator.dispose(); this.fileTransferSession = undefined;
    this.fileUploadStates.set({}); this.fileUploadError.set(null); this.fileTransferReady.set(true);
  }
  updateText(questionId: string, value: string): void {
    const node = this.editorRows().find((row) => row.node.questionId === questionId)?.node;
    if (!node) return;
    const numeric = [FormQuestionTypesEnum.Numeric, FormQuestionTypesEnum.Point,
      FormQuestionTypesEnum.Point_NumericScale, FormQuestionTypesEnum.NPS,
      FormQuestionTypesEnum.Rating, FormQuestionTypesEnum.Matrix_MultiNumeric]
      .includes(node.questionType as FormQuestionTypesEnum);
    const answer: AnswerValue = numeric
      ? (value.trim() === '' ? '' : Number.isFinite(Number(value)) ? Number(value) : '')
      : value;
    this.updateDraft(questionId, answer, []);
  }
  updateSingleChoice(questionId: string, optionId: string): void {
    this.updateDraft(questionId, optionId || null, optionId ? [optionId] : []);
  }
  toggleMultiChoice(questionId: string, optionId: string, checked: boolean): void {
    const node = this.editorRows().find((row) => row.node.questionId === questionId)?.node;
    if (!node) return;
    const selected = new Set(node.selectedOptionIds);
    if (checked) selected.add(optionId); else selected.delete(optionId);
    const ids = node.options.filter((option) => selected.has(option.id)).map((option) => option.id);
    this.updateDraft(questionId, ids.join(','), ids);
  }
  isOptionSelected(node: RetailAuditChildNode, optionId: string): boolean {
    return node.selectedOptionIds.includes(optionId);
  }
  saveEditor(): void {
    const editor = this.activeEditor();
    const draft = this.editorDraft();
    if (!editor || !draft || !this.controller || !this.fileTransferReady() || !this.editorCanSave()) return;
    const uploadIssues = this.fileUploadScope?.getSubmissionIssues() ?? [];
    if (uploadIssues.length > 0) {
      this.fileUploadError.set('Wait for file uploads to finish or remove incomplete uploads.');
      return;
    }
    try {
      for (const scope of this.voiceUploadScopes.values()) scope.assertReadyForSubmission();
    } catch (error) {
      this.fileUploadError.set(error instanceof Error ? error.message : 'Voice uploads are not ready.');
      return;
    }
    const current = this.snapshot()?.selectedRetailAuditItems.find((item) =>
      item.retailAuditItemId === editor.itemId);
    if (!current) return;
    this.controller.updateRetailAuditProductAnswers(
      editor.itemId, draft as unknown as readonly unknown[],
      getRetailAuditPersistedVariables(current.retaliVariables, this.editorFormulaProjection()),
      validateRetailAuditChildTree(draft),
    );
    this.cancelEditor();
  }
  isMatrix(node: RetailAuditChildNode): boolean {
    return node.questionType === FormQuestionTypesEnum.Matrix;
  }
  isMatrixDynamic(node: RetailAuditChildNode): boolean {
    return node.questionType === FormQuestionTypesEnum.Matrix_Dynamic;
  }
  isMatrixCell(node: RetailAuditChildNode): boolean {
    return this.editorRows().some(row =>
      (row.node.questionType === FormQuestionTypesEnum.Matrix ||
        row.node.questionType === FormQuestionTypesEnum.Matrix_Dynamic) &&
      row.node.questionChilds.some(child => child.questionId === node.questionId));
  }
  matrixRows(node: RetailAuditChildNode): readonly RetailAuditChildNode[] {
    return node.questionChilds.filter(child =>
      child.isActive && child.isVisible && !child.dontShow && !child.endForm);
  }
  matrixColumns(node: RetailAuditChildNode): readonly RetailAuditChildNode['options'][number][] {
    return node.questionChilds[0]?.options ?? [];
  }
  matrixColumnVisible(node: RetailAuditChildNode, columnIndex: number): boolean {
    return node.questionChilds.some(child =>
      child.isActive && child.isVisible && !child.dontShow && !child.endForm &&
      child.options[columnIndex]?.visible === true);
  }
  matrixRowOptions(node: RetailAuditChildNode): readonly RetailAuditChildNode['options'][number][] {
    return node.options;
  }
  matrixGroupColumns(node: RetailAuditChildNode, side: 0 | 1): readonly RetailAuditChildNode['options'][number][] {
    return this.matrixGroups(node)[0]?.[side]?.options ?? [];
  }
  matrixGroupColumnVisible(node: RetailAuditChildNode, side: 0 | 1, columnIndex: number): boolean {
    return this.matrixGroups(node).some(group => group[side]?.options[columnIndex]?.visible === true);
  }
  matrixGroupColumnCount(node: RetailAuditChildNode, side: 0 | 1): number {
    return this.matrixGroupColumns(node, side).filter((_option, index) =>
      this.matrixGroupColumnVisible(node, side, index)).length;
  }
  matrixGroups(node: RetailAuditChildNode): readonly (readonly RetailAuditChildNode[])[] {
    const rows = node.questionChilds;
    const width = node.matrixParts === 2 ? 2 : 1;
    const groups: RetailAuditChildNode[][] = [];
    for (let index = 0; index + width <= rows.length; index += width) {
      const group = rows.slice(index, index + width);
      const first = group[0];
      if (first?.isActive && first.isVisible && !first.dontShow && !first.endForm) {
        groups.push(group);
      }
    }
    return groups;
  }
  matrixGroupTitle(group: readonly RetailAuditChildNode[]): string {
    return group.map(node => node.title).filter(Boolean).join(' / ');
  }
  matrixCellOption(node: RetailAuditChildNode, columnIndex: number): RetailAuditChildNode['options'][number] | undefined {
    return node.options[columnIndex];
  }
  matrixDynamicVisibleLayout(node: RetailAuditChildNode) {
    return projectVisibleMatrixDynamicLayout(this.matrixDynamicLayout(node), child =>
      child.isActive && child.isVisible && !child.dontShow && !child.endForm);
  }
  matrixDynamicLayout(node: RetailAuditChildNode) {
    return buildMatrixDynamicLayout(node.questionChilds.map(child => ({
      ...child,
      uniqueId: child.sourceId,
      uniqueIdPerForm: child.questionId,
    })), node.matrixParts);
  }
  isContainer(node: RetailAuditChildNode): boolean {
    return node.questionType === FormQuestionTypesEnum.Group ||
      node.questionType === FormQuestionTypesEnum.Matrix ||
      node.questionType === FormQuestionTypesEnum.Matrix_Dynamic;
  }
  isChoice(node: RetailAuditChildNode): boolean { return isRetailAuditChildChoice(node); }
  hasImageOptions(node: RetailAuditChildNode): boolean {
    return node.options.some(option => !!option.imageUrl);
  }
  toggleImageChoice(questionId: string, optionId: string, multiple: boolean): void {
    if (multiple) {
      const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
      if (!node) return;
      this.toggleMultiChoice(questionId, optionId, !node.selectedOptionIds.includes(optionId));
      return;
    }
    this.updateSingleChoice(questionId, optionId);
  }
  isMultiChoice(node: RetailAuditChildNode): boolean { return isRetailAuditChildMultiChoice(node); }
  isPriority(node: RetailAuditChildNode): boolean { return isRetailAuditChildPriority(node); }
  priorityIndex(node: RetailAuditChildNode, optionId: string): number {
    return node.selectedOptionIds.indexOf(optionId);
  }
  togglePriorityOption(questionId: string, optionId: string, checked: boolean): void {
    const node = this.editorRows().find((row) => row.node.questionId === questionId)?.node;
    if (!node) return;
    const selected = [...node.selectedOptionIds];
    const existing = selected.indexOf(optionId);
    if (checked && existing < 0) {
      if (selected.length >= (node.maximumAnswer ?? node.options.length)) return;
      selected.push(optionId);
    } else if (!checked && existing >= 0) {
      selected.splice(existing, 1);
    }
    this.updateDraft(questionId, selected.join(','), selected);
  }
  movePriorityOption(questionId: string, optionId: string, offset: -1 | 1): void {
    const node = this.editorRows().find((row) => row.node.questionId === questionId)?.node;
    if (!node) return;
    const selected = [...node.selectedOptionIds];
    const index = selected.indexOf(optionId);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= selected.length) return;
    [selected[index], selected[target]] = [selected[target], selected[index]];
    this.updateDraft(questionId, selected.join(','), selected);
  }
  isLongText(node: RetailAuditChildNode): boolean { return isRetailAuditChildLongText(node); }
  isLocation(node: RetailAuditChildNode): boolean { return isRetailAuditChildLocation(node); }
  locationValue(questionId: string, key: keyof SurveyLocationCoordinates): string {
    const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
    const value = (this.locationDrafts()[questionId] ?? parseSurveyLocationAnswer(node?.answer))?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  }
  locationError(questionId: string): string | null {
    return this.locationErrors()[questionId] ?? null;
  }
  locationBusy(questionId: string): boolean {
    return this.locationBusyIds().has(questionId);
  }
  updateLocationCoordinate(questionId: string, key: keyof SurveyLocationCoordinates, raw: string): void {
    if (this.disabled()) return;
    const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
    if (!node) return;
    const current = this.locationDrafts()[questionId] ??
      parseSurveyLocationAnswer(node.answer) ?? { latitude: Number.NaN, longitude: Number.NaN, zoom: 18 };
    const parsed = raw.trim() === '' ? Number.NaN : Number(raw);
    const next = Object.freeze({ ...current, [key]: parsed }) as SurveyLocationCoordinates;
    this.locationDrafts.update(values => ({ ...values, [questionId]: next }));
    this.locationErrors.update(values => ({ ...values, [questionId]: null }));
    this.publishLocationDraft(questionId, next);
  }
  useCurrentLocation(questionId: string): void {
    if (this.disabled() || this.locationBusy(questionId)) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.locationErrors.update(values => ({ ...values, [questionId]: 'Geolocation is not available in this browser.' }));
      return;
    }
    const requestToken = Symbol(questionId);
    this.locationRequestTokens.set(questionId, requestToken);
    this.locationBusyIds.update(values => new Set(values).add(questionId));
    this.locationErrors.update(values => ({ ...values, [questionId]: null }));
    navigator.geolocation.getCurrentPosition(
      position => {
        if (this.locationRequestTokens.get(questionId) !== requestToken) return;
        this.locationRequestTokens.delete(questionId);
        const current = this.locationDrafts()[questionId] ?? { latitude: Number.NaN, longitude: Number.NaN, zoom: 18 };
        const next = Object.freeze({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          zoom: Number.isFinite(current.zoom) ? current.zoom : 18,
        });
        this.locationDrafts.update(values => ({ ...values, [questionId]: next }));
        this.publishLocationDraft(questionId, next);
        this.locationBusyIds.update(values => {
          const nextIds = new Set(values);
          nextIds.delete(questionId);
          return nextIds;
        });
      },
      error => {
        if (this.locationRequestTokens.get(questionId) !== requestToken) return;
        this.locationRequestTokens.delete(questionId);
        this.locationBusyIds.update(values => {
          const nextIds = new Set(values);
          nextIds.delete(questionId);
          return nextIds;
        });
        const message = error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied.'
          : error.code === error.TIMEOUT
            ? 'Getting your location timed out. Try again.'
            : 'Your location could not be determined.';
        this.locationErrors.update(values => ({ ...values, [questionId]: message }));
      },
      { enableHighAccuracy: AppConsts.enableHighAccuracyGPS === true, timeout: 15000, maximumAge: 60000 },
    );
  }
  private initializeLocationDrafts(nodes: readonly RetailAuditChildNode[]): void {
    const values: Record<string, SurveyLocationCoordinates> = {};
    for (const row of flattenRetailAuditChildRows(nodes)) {
      if (isRetailAuditChildLocation(row.node)) {
        values[row.node.questionId] = parseSurveyLocationAnswer(row.node.answer) ??
          Object.freeze({ latitude: Number.NaN, longitude: Number.NaN, zoom: 18 });
      }
    }
    this.locationDrafts.set(values);
    this.locationErrors.set({});
    this.locationBusyIds.set(new Set());
    this.locationRequestTokens.clear();
  }
  private publishLocationDraft(questionId: string, value: SurveyLocationCoordinates): void {
    this.updateDraft(questionId, serializeSurveyLocationAnswer(value), []);
  }

  isSkuCount(node: RetailAuditChildNode): boolean { return isRetailAuditChildSkuCount(node); }
  skuCountRows(node: RetailAuditChildNode) { return getRetailAuditSkuCountRows(node); }

  isDynamicSkuCount(node: RetailAuditChildNode): boolean { return isRetailAuditChildDynamicSkuCount(node); }

  isDynamicAnswer(node: RetailAuditChildNode): boolean { return isRetailAuditChildDynamicAnswer(node); }
  isHtmlFrame(node: RetailAuditChildNode): boolean { return isRetailAuditChildHtmlFrame(node); }
  isRecordsOtherForms(node: RetailAuditChildNode): boolean { return isRetailAuditChildRecordsOtherForms(node); }
  isCaptcha(node: RetailAuditChildNode): boolean { return isRetailAuditChildCaptcha(node); }
  onCaptchaValidated(node: RetailAuditChildNode, answer: Readonly<Record<string, string>> | null): void {
    if (this.disabled()) return;
    this.updateDraft(node.questionId, answer, []);
  }
  selectRecordsOtherForms(node: RetailAuditChildNode, optionId: string): void {
    if (this.disabled()) return;
    const option = node.options.find(item => item.id === optionId && item.visible);
    if (!option) {
      this.updateDraft(node.questionId, null, []);
      return;
    }
    const identificationCode = option.identificationCode ?? option.id;
    this.updateDraft(node.questionId, {
      identificationCode,
      id: identificationCode,
      answerTitle: option.title,
      jsonValuesDictionary: { ...(option.jsonValuesDictionary ?? {}) },
    }, [option.id]);
  }
  isChart(node: RetailAuditChildNode): boolean { return isRetailAuditChildChart(node); }
  chartRows(questionId: string): readonly SurveyChartRow[] {
    return this.chartRowsByQuestion()[questionId] ?? [];
  }
  chartLoading(questionId: string): boolean {
    return this.chartLoadingByQuestion()[questionId] === true;
  }
  chartError(questionId: string): string | null {
    return this.chartErrorsByQuestion()[questionId] ?? null;
  }
  private bindChartChildren(nodes: readonly RetailAuditChildNode[]): void {
    for (const row of flattenRetailAuditChildRows(nodes)) {
      const node = row.node;
      if (!isRetailAuditChildChart(node)) continue;
      const question = this.findChildQuestion(node);
      const registration = question
        ? this.refreshCoordinator.registerQuestion(question, this.vote.formGuid ?? '')
        : undefined;
      if (!question || !registration || registration.mode !== 'chart') {
        this.chartErrorsByQuestion.update(current => ({
          ...current, [node.questionId]: 'Chart configuration is incomplete.',
        }));
        continue;
      }
      const instanceId = this.vote.activeRuntimeAnswerInstanceId();
      const filter = question.effectiveFieldValueFilter();
      const controller = new DynamicDataRendererController(
        this.loader, this.refreshCoordinator,
        { instanceId, registration, initialFieldValueFilter: filter },
        () => undefined,
      );
      this.chartControllers.set(node.questionId, controller);
      this.chartFilters.set(node.questionId, filter);
      const subscription = controller.snapshot$.subscribe(state => {
        this.chartRowsByQuestion.update(current => ({
          ...current,
          [node.questionId]: projectSurveyChartRows(
            state.options,
            String(question.settings?.['chartCategoryColumn'] ?? ''),
            readSurveyChartSettings(question.settings?.['chartSetting']),
          ),
        }));
        this.chartLoadingByQuestion.update(current => ({
          ...current, [node.questionId]: state.loading,
        }));
        this.chartErrorsByQuestion.update(current => ({
          ...current,
          [node.questionId]: state.error
            ? (state.error instanceof Error ? state.error.message : 'Chart data could not be loaded.')
            : null,
        }));
      });
      this.chartSubscriptions.set(node.questionId, subscription);
      controller.initialize();
    }
  }
  dynamicAnswerSnapshot(questionId: string): DynamicDataRendererSnapshot | undefined {
    return this.dynamicAnswerSnapshots()[questionId];
  }
  dynamicAnswerSearchValue(questionId: string): string {
    return this.dynamicAnswerSearchValues()[questionId] ?? '';
  }
  searchDynamicAnswer(node: RetailAuditChildNode, value: string): void {
    if (this.disabled()) return;
    this.dynamicAnswerSearchValues.update(current => ({ ...current, [node.questionId]: value }));
    this.dynamicAnswerControllers.get(node.questionId)?.search(value,
      this.findChildQuestion(node)?.effectiveFieldValueFilter() ?? '');
  }
  selectDynamicAnswer(node: RetailAuditChildNode, option: DynamicDataOption): void {
    if (this.disabled()) return;
    this.dynamicAnswerControllers.get(node.questionId)?.selectAnswer(option);
  }
  clearDynamicAnswer(node: RetailAuditChildNode): void {
    if (this.disabled() || node.isRequired) return;
    this.dynamicAnswerControllers.get(node.questionId)?.clearAnswer();
  }
  dynamicSkuSnapshot(questionId: string): DynamicDataRendererSnapshot | undefined {
    return this.dynamicSkuSnapshots()[questionId];
  }
  dynamicSkuSearchValue(questionId: string): string {
    return this.dynamicSkuSearchValues()[questionId] ?? '';
  }
  isDynamicSkuSelected(snapshot: DynamicDataRendererSnapshot, id: string | number): boolean {
    return snapshot.selectedSkus.some(sku => String(sku.identificationCode) === String(id));
  }
  searchDynamicSku(node: RetailAuditChildNode, value: string): void {
    if (this.disabled()) return;
    this.dynamicSkuSearchValues.update(current => ({ ...current, [node.questionId]: value }));
    this.dynamicSkuControllers.get(node.questionId)?.search(value,
      this.findChildQuestion(node)?.effectiveFieldValueFilter() ?? '');
  }
  addDynamicSku(node: RetailAuditChildNode, option: DynamicDataOption): void {
    if (this.disabled()) return;
    this.dynamicSkuControllers.get(node.questionId)?.addSku(option);
  }
  removeDynamicSku(node: RetailAuditChildNode, id: string | number): void {
    if (this.disabled()) return;
    this.dynamicSkuControllers.get(node.questionId)?.removeSku(id);
  }
  setDynamicSkuTotal(node: RetailAuditChildNode, id: string | number, raw: string): void {
    const total = raw.trim() === '' ? null : Number(raw);
    if (total !== null && (!Number.isFinite(total) || total < 0)) return;
    this.dynamicSkuControllers.get(node.questionId)?.setSkuTotal(id, total);
  }
  setDynamicSkuQuantity(node: RetailAuditChildNode, id: string | number, raw: string): void {
    const quantity = Number(raw);
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    this.dynamicSkuControllers.get(node.questionId)?.setSkuQuantity(id, quantity);
  }
  adjustDynamicSku(node: RetailAuditChildNode, id: string | number, direction: -1 | 1): void {
    const controller = this.dynamicSkuControllers.get(node.questionId);
    if (!controller) return;
    if (direction > 0) controller.incrementSku(id);
    else controller.decrementSku(id);
  }
  private findChildQuestion(node: RetailAuditChildNode): QuestionModel | undefined {
    return this.vote.questions.find(question =>
      question.uniqueIdPerForm === node.questionId || question.uniqueId === node.sourceId);
  }
  private bindDynamicAnswerChildren(nodes: readonly RetailAuditChildNode[]): void {
    for (const node of flattenRetailAuditChildRows(nodes).map(row => row.node)) {
      if (!isRetailAuditChildDynamicAnswer(node)) continue;
      const question = this.findChildQuestion(node);
      const registration = question
        ? this.refreshCoordinator.registerQuestion(question, this.vote.formGuid ?? '')
        : undefined;
      if (!question || !registration || registration.mode !== 'autocomplete') continue;
      const raw = node.answer && typeof node.answer === 'object' && !Array.isArray(node.answer)
        ? node.answer as Record<string, unknown> : undefined;
      const initialAnswer: DynamicDataOption | undefined = raw &&
        (typeof raw['identificationCode'] === 'string' || typeof raw['identificationCode'] === 'number')
        ? {
            dynamicDataUniqueId: node.dynamicDataUniqueId ?? registration.dynamicDataUniqueId,
            identificationCode: raw['identificationCode'],
            answerTitle: typeof raw['answerTitle'] === 'string' ? raw['answerTitle'] : '',
            ordering: typeof raw['ordering'] === 'number' ? raw['ordering'] : 0,
            jsonValuesDictionary: raw['jsonValuesDictionary'] && typeof raw['jsonValuesDictionary'] === 'object'
              ? raw['jsonValuesDictionary'] as Readonly<Record<string, string>> : {},
          } : undefined;
      const controller = new DynamicDataRendererController(this.loader, this.refreshCoordinator, {
        instanceId: this.vote.activeRuntimeAnswerInstanceId(),
        registration,
        initialAnswer,
        autoSelectFirstOption: question.settings?.['autoSelectFirstOption'] === true,
        checkDuplicateOptionInSectionLoop: question.settings?.['checkDuplicateOptionInSectionLoop'] === true,
        initialFieldValueFilter: question.effectiveFieldValueFilter(),
      }, result => {
        const answer = result as DynamicDataOption | undefined;
        this.updateDraft(node.questionId, answer ? {
          identificationCode: answer.identificationCode,
          id: answer.identificationCode,
          answerTitle: answer.answerTitle ?? '',
          jsonValuesDictionary: { ...(answer.jsonValuesDictionary ?? {}) },
        } as unknown as AnswerValue : null, []);
      });
      this.dynamicAnswerControllers.set(node.questionId, controller);
      this.dynamicAnswerFilters.set(node.questionId, question.effectiveFieldValueFilter());
      const subscription = controller.snapshot$.subscribe(state => {
        this.dynamicAnswerSnapshots.update(current => ({ ...current, [node.questionId]: state }));
      });
      this.dynamicAnswerSubscriptions.set(node.questionId, subscription);
      controller.initialize();
    }
  }
  private bindDynamicSkuChildren(nodes: readonly RetailAuditChildNode[]): void {
    this.disposeDynamicSkuChildren();
    const instanceId = this.vote.activeRuntimeAnswerInstanceId();
    for (const node of flattenRetailAuditChildRows(nodes).map(row => row.node)) {
      if (!isRetailAuditChildDynamicSkuCount(node)) continue;
      const question = this.findChildQuestion(node);
      const registration = question
        ? this.refreshCoordinator.registerQuestion(question, this.vote.formGuid ?? '')
        : undefined;
      if (!question || !registration || registration.mode !== 'sku-initial-list') continue;
      const initialRows = getRetailAuditDynamicSkuRows(node);
      const controller = new DynamicDataRendererController(this.loader, this.refreshCoordinator, {
        instanceId,
        registration,
        initialSkuAnswers: initialRows,
        showAdvanceButtons: question.settings?.['skuAdvanceButtons'] === true,
        initialFieldValueFilter: question.effectiveFieldValueFilter(),
        initialSecondaryFieldValueFilter: question.dontShowAllWithoutSearch === true
          ? question.effectiveSecondaryFieldValueFilter() : '',
      }, answer => this.updateDraft(node.questionId, answer as readonly DynamicSkuItemState[] as unknown as AnswerValue, []));
      this.dynamicSkuControllers.set(node.questionId, controller);
      this.dynamicSkuFilters.set(node.questionId, question.effectiveFieldValueFilter());
      this.dynamicSkuSecondaryFilters.set(node.questionId,
        question.dontShowAllWithoutSearch === true ? question.effectiveSecondaryFieldValueFilter() : '');
      const subscription = controller.snapshot$.subscribe(state => {
        this.dynamicSkuSnapshots.update(current => ({ ...current, [node.questionId]: state }));
      });
      this.dynamicSkuSubscriptions.set(node.questionId, subscription);
      controller.initialize();
    }
  }
  private disposeDynamicSkuChildren(): void {
    for (const subscription of this.dynamicAnswerSubscriptions.values()) subscription.unsubscribe();
    this.dynamicAnswerSubscriptions.clear();
    this.dynamicAnswerControllers.clear();
    this.dynamicAnswerFilters.clear();
    this.dynamicAnswerSnapshots.set({});
    this.dynamicAnswerSearchValues.set({});
    for (const subscription of this.dynamicSkuSubscriptions.values()) subscription.unsubscribe();
    this.dynamicSkuSubscriptions.clear();
    this.dynamicSkuControllers.clear();
    this.dynamicSkuFilters.clear();
    this.dynamicSkuSecondaryFilters.clear();
    this.dynamicSkuSnapshots.set({});
    this.dynamicSkuSearchValues.set({});
    for (const subscription of this.chartSubscriptions.values()) subscription.unsubscribe();
    this.chartSubscriptions.clear();
    this.chartControllers.clear();
    this.chartFilters.clear();
    this.chartRowsByQuestion.set({});
    this.chartLoadingByQuestion.set({});
    this.chartErrorsByQuestion.set({});
  }
  updateSkuCountTotal(questionId: string, optionId: string, raw: string): void {
    const node = this.editorRows().find((row) => row.node.questionId === questionId)?.node;
    if (!node) return;
    const total = raw.trim() === '' ? null : Number.isFinite(Number(raw)) ? Number(raw) : null;
    this.updateDraft(questionId, updateRetailAuditSkuCountRows(node, optionId, total) as unknown as AnswerValue, []);
  }
  updateSkuCountQuantity(questionId: string, optionId: string, raw: string): void {
    const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
    if (!node) return;
    const quantity = Number(raw);
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    const rows = this.skuCountRows(node).map(row => row.questionOptionUniqueId === optionId
      ? { ...row, quantity }
      : row);
    this.updateDraft(questionId, rows as unknown as AnswerValue, []);
  }
  adjustSkuCountTotal(questionId: string, optionId: string, direction: -1 | 1): void {
    const node = this.editorRows().find(row => row.node.questionId === questionId)?.node;
    if (!node) return;
    const rows = this.skuCountRows(node).map(row => {
      if (row.questionOptionUniqueId !== optionId) return row;
      const quantity = Number.isFinite(row.quantity) && row.quantity > 0 ? row.quantity : 1;
      const current = Number.isFinite(Number(row.total)) ? Number(row.total) : 0;
      const total = Math.max(0, current + direction * quantity);
      return {
        ...row,
        total,
        quantity: 1,
        history: [...row.history, direction * quantity],
      };
    });
    this.updateDraft(questionId, rows as unknown as AnswerValue, []);
  }
  isRetailAuditEditorSupported(node: RetailAuditChildNode): boolean { return isRetailAuditChildEditorSupported(node); }
  inputType(node: RetailAuditChildNode): string { return isRetailAuditChildInputType(node); }
  isPointSlider(node: RetailAuditChildNode): boolean {
    return node.questionType === FormQuestionTypesEnum.Point;
  }
  isPointScale(node: RetailAuditChildNode): boolean {
    return node.questionType === FormQuestionTypesEnum.Point_NumericScale ||
      node.questionType === FormQuestionTypesEnum.NPS;
  }
  isRating(node: RetailAuditChildNode): boolean {
    return node.questionType === FormQuestionTypesEnum.Rating;
  }
  isEmoji(node: RetailAuditChildNode): boolean {
    return node.questionType === FormQuestionTypesEnum.Emoji;
  }
  scaleSteps(node: RetailAuditChildNode): readonly number[] {
    return node.questionType === FormQuestionTypesEnum.NPS
      ? this.buildSteps(node, 0, 10)
      : this.buildSteps(node, 1, 5);
  }
  ratingSteps(node: RetailAuditChildNode): readonly number[] {
    return this.buildSteps(node, 0, 100);
  }
  ratingGlyph(node: RetailAuditChildNode): string { return getRetailAuditRatingGlyph(node); }
  isRatingStepFilled(node: RetailAuditChildNode, step: number): boolean {
    return isRetailAuditRatingStepFilled(node, step);
  }
  numericValue(node: RetailAuditChildNode): number {
    const value = Number(node.answer);
    return Number.isFinite(value) ? value : (node.minimumAnswer ?? 0);
  }
  isValueSelected(node: RetailAuditChildNode, value: number): boolean {
    return node.answer !== null && node.answer !== '' && Number(node.answer) === value;
  }
  setScaleValue(questionId: string, value: number): void {
    this.updateDraft(questionId, value, []);
  }
  clearChildValue(questionId: string): void {
    this.updateDraft(questionId, null, []);
  }
  private buildSteps(node: RetailAuditChildNode, fallbackMin: number, fallbackMax: number, fallbackStep?: number): readonly number[] {
    const minimum = node.minimumAnswer ?? fallbackMin;
    const maximum = node.maximumAnswer ?? fallbackMax;
    const step = fallbackStep ?? node.decimalStep;
    if (maximum < minimum || step <= 0) return [];
    const count = Math.floor((maximum - minimum) / step) + 1;
    if (!Number.isSafeInteger(count) || count > 500) return [];
    return Object.freeze(Array.from({ length: count }, (_, index) =>
      Number((minimum + index * step).toFixed(8)),
    ));
  }

  private updateDraft(questionId: string, answer: AnswerValue, selectedOptionIds: readonly string[]): void {
    const draft = this.editorDraftValue;
    if (draft) {
      const updated = updateRetailAuditChildAnswer(draft, questionId, answer, selectedOptionIds);
      const editor = this.activeEditor();
      const product = editor ? this.snapshot()?.selectedRetailAuditItems.find(item => item.retailAuditItemId === editor.itemId) : undefined;
      const formula = product ? this.projectProductFormula(this.question(), product, updated) : undefined;
      this.editorFormulaProjection.set(formula ?? null);
      this.editorDraftValue = buildRetailAuditChildTree(this.question(), this.vote.questions, updated, formula);
      this.editorDraft.set(this.editorDraftValue);
    }
  }
  private projectProductFormula(
    question: QuestionModel,
    product: RetailAuditItemState,
    children: readonly unknown[],
  ): RetailAuditChildFormulaProjection | undefined {
    const base = this.vote.retailAuditFormulaContextFactory?.();
    if (!base) return undefined;
    const built = createRetailAuditProductFormulaContext(
      base,
      question.uniqueIdPerForm ?? question.uniqueId ?? '',
      product,
      children as readonly RetailAuditFormulaChildAnswer[],
    );
    if (!built.isValid || !built.context) {
      return Object.freeze({
        questionVisibility: Object.freeze({}),
        optionVisibility: Object.freeze({}),
        questionTitles: Object.freeze({}),
        optionTitles: Object.freeze({}),
        retaliVariables: Object.freeze({ ...(product.retaliVariables ?? {}) }),
        diagnostics: built.diagnostics.map(item => ({ ...item, severity: 'error' as const })),
      });
    }
    const evaluation = this.vote.retailAuditFormulaEvaluator?.(built.context);
    if (!evaluation) return undefined;
    const visibility = resolveSurveyVisibility(base.definition, base.expressions, evaluation);
    const qv: Record<string, boolean> = Object.create(null);
    const ov: Record<string, boolean> = Object.create(null);
    const qt: Record<string, string> = Object.create(null);
    const ot: Record<string, string> = Object.create(null);
    const values: Record<string, unknown> = Object.create(null);
    const variables: Record<string, string> = { ...(product.retaliVariables ?? {}) };
    const descendants = new Set<string>();
    const parent = base.definition.questions.find(item =>
      item.questionType === FormQuestionTypesEnum.RetailAudit &&
      (item.uniqueIdPerForm === (question.uniqueIdPerForm ?? '') || item.sourceId === question.uniqueId),
    );
    if (parent) {
      const refs = new Set<string>([parent.id, parent.sourceId, parent.uniqueIdPerForm].filter((value): value is string => !!value));
      let changed = true;
      while (changed) {
        changed = false;
        for (const child of base.definition.questions) {
          if (descendants.has(child.id) || !child.parentUniqueId || !refs.has(child.parentUniqueId)) continue;
          descendants.add(child.id);
          for (const value of [child.id, child.sourceId, child.uniqueIdPerForm]) if (value) refs.add(value);
          changed = true;
        }
      }
    }
    for (const item of evaluation.globalVariableValues) {
      values[item.id] = item.value;
      const definitionVariable = base.definition.globalVariables.find(variable => variable.id === item.id);
      if (definitionVariable && definitionVariable.formQuestionUniqueId &&
          descendants.has(definitionVariable.formQuestionUniqueId)) {
        variables[definitionVariable.title] = item.value == null ? '' : String(item.value);
      }
    }
    const assign = (
      target: Record<string, boolean | string>,
      keys: readonly (string | undefined)[],
      value: boolean | string,
    ) => { for (const key of keys) if (key) target[key] = value; };
    for (const item of base.definition.questions) {
      const result = visibility.questions.find(value => value.questionId === item.id);
      assign(qv, [item.id, item.sourceId, item.uniqueIdPerForm,
        typeof item.source['uniqueId'] === 'string' ? item.source['uniqueId'] : undefined],
      result?.isVisible === true);
      const title = resolveLegacyGlobalVariableText(item.title, base.definition.globalVariables, values);
      if (title !== null) assign(qt, [item.id, item.sourceId, item.uniqueIdPerForm], title);
      for (const option of item.options) {
        const optionResult = result?.options.find(value => value.optionId === option.id);
        assign(ov, [option.id, option.sourceId, option.uniqueIdPerForm], optionResult?.isVisible === true);
        const optionTitle = resolveLegacyGlobalVariableText(option.title, base.definition.globalVariables, values);
        if (optionTitle !== null) assign(ot, [option.id, option.sourceId, option.uniqueIdPerForm], optionTitle);
      }
    }
    const diagnostics = [...evaluation.diagnostics, ...visibility.diagnostics].map(item => ({
      code: item.code,
      path: item.path,
      message: item.message,
      severity: item.severity,
    }));
    return Object.freeze({
      questionVisibility: Object.freeze(qv),
      optionVisibility: Object.freeze(ov),
      questionTitles: Object.freeze(qt),
      optionTitles: Object.freeze(ot),
      retaliVariables: Object.freeze(variables),
      diagnostics: Object.freeze(diagnostics),
    });
  }

  private bindController(question: QuestionModel, instanceId: string): void {
    this.snapshotSubscription?.unsubscribe();
    this.snapshot.set(null);
    this.controllerInstanceId = instanceId;
    this.lastFieldFilter = question.effectiveFieldValueFilter();
    const registration = this.refreshCoordinator.registerQuestion(question, this.vote.formGuid ?? '');
    if (!registration || registration.mode !== 'retail-audit-autocomplete') {
      this.configurationError.set('RetailAudit configuration is incomplete (question ID, data source, or form GUID).');
      this.controller = undefined;
      this.controllerVersion.update((value) => value + 1);
      return;
    }
    const model = question as RetailAuditQuestionModel;
    const initialRows = Array.isArray(model.answer) ? model.answer :
      Array.isArray(model.selectedList) ? model.selectedList : [];
    this.configurationError.set(null);
    this.controller = new DynamicDataRendererController(this.loader, this.refreshCoordinator, {
      instanceId, registration, initialRetailAuditAnswers: initialRows,
      allowDuplicateRetailAuditItems: question.settings?.['canSelectDuplicateItems'] === true,
      retailAuditRequired: question.isRequired === true,
      mandatoryCompletionAllRecords: question.settings?.['mandatoryCompletionAllRecords'] === true,
      initialFieldValueFilter: this.lastFieldFilter,
    }, (answer) => this.acceptAnswer(question, answer as readonly RetailAuditItemState[]));
    this.snapshotSubscription = this.controller.snapshot$.subscribe((state) => {
      this.snapshot.set(state);
      question.invalid.set(state.retailAuditValidation.isValid === false);
      this.syncLegacyFormulaState(question, state);
    });
    this.controller.initialize();
    this.controllerVersion.update((value) => value + 1);
  }
  private acceptAnswer(question: QuestionModel, answer: readonly RetailAuditItemState[]): void {
    const model = question as RetailAuditQuestionModel;
    const frozen = Object.freeze(answer.map((item) => Object.freeze({
      ...item, questionChilds: Object.freeze([...item.questionChilds]),
      retaliVariables: Object.freeze({ ...item.retaliVariables }),
    })));
    model.answer = frozen;
    model.selectedList = frozen;
    this.publishRuntimeAnswerChange({
      kind: 'question-value', questionRef: question.uniqueIdPerForm ?? question.uniqueId ?? '',
      value: JSON.parse(JSON.stringify(frozen)) as AnswerValue,
    });
    question.invalid.set(this.snapshot()?.retailAuditValidation.isValid === false);
  }
  private syncLegacyFormulaState(question: QuestionModel, state: DynamicDataRendererSnapshot): void {
    const key = '@Q' + question.fid;
    const formQuestion = this.vote.form[key] ?? (this.vote.form[key] = {});
    formQuestion.answer = state.selectedRetailAuditItems.map((item) => item.identificationCode);
    formQuestion.AnswerTitle = state.selectedRetailAuditItems.map((item) => item.answerTitle ?? '');
    formQuestion.Data ??= {};
    for (const field of question.dynamicDataFields ?? []) {
      const name = field.nameSpace;
      if (!name) continue;
      formQuestion.Data[name] = state.selectedRetailAuditItems.map((item) =>
        item.jsonValuesDictionary?.[name] ?? null);
    }
    formQuestion.Data.TotalAnswers = state.totalCount;
    formQuestion.selectableItemCount = state.totalCount;
  }
}
