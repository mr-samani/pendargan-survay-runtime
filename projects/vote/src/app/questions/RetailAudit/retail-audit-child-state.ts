import { FormQuestionTypesEnum } from '@service-proxies/models';
import type { QuestionModel } from '../models/question';
import type { AnswerValue } from '../../runtime/state/answer-state.types';
import { validateScalarAnswer } from '../../runtime/validation/scalar-answer-rules';
import { parseSurveyLocationAnswer } from '../Location/location-answer';
import { buildMatrixDynamicLayout } from '../MatrixDynamic/matrix-dynamic-layout';
import { validateDynamicSkuSelection, type DynamicSkuItemState } from '../../runtime/data/dynamic-data-question-runtime';

export interface RetailAuditChildOption {
  readonly id: string;
  readonly title: string;
  readonly visible: boolean;
  readonly imageUrl?: string;
  readonly sourceId?: string;
  readonly identificationCode?: string | number;
  readonly dynamicDataUniqueId?: string;
  readonly jsonValuesDictionary?: Readonly<Record<string, string>>;
}
export interface RetailAuditChildNode {
  readonly questionId: string;
  readonly sourceId?: string;
  readonly parentUniqueId?: string | null;
  readonly title: string;
  readonly description?: string;
  readonly questionType?: FormQuestionTypesEnum;
  readonly matrixParts?: number | null;
  readonly dynamicDataUniqueId?: string | null;
  readonly isRequired: boolean;
  readonly minimumAnswer?: number;
  readonly maximumAnswer?: number;
  readonly decimalStep: number;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly isActive: boolean;
  readonly isVisible: boolean;
  readonly dontShow: boolean;
  readonly endForm: boolean;
  readonly answer: AnswerValue;
  readonly selectedOptionIds: readonly string[];
  readonly options: readonly RetailAuditChildOption[];
  readonly questionChilds: readonly RetailAuditChildNode[];
}
export interface RetailAuditChildFormulaProjection { readonly questionVisibility?: Readonly<Record<string, boolean>>; readonly optionVisibility?: Readonly<Record<string, boolean>>; readonly questionTitles?: Readonly<Record<string, string>>; readonly optionTitles?: Readonly<Record<string, string>>; readonly retaliVariables?: Readonly<Record<string, string>>; readonly diagnostics?: readonly { readonly code: string; readonly path: string; readonly message: string; readonly severity?: 'error' | 'warning' }[]; }

/** Prefer freshly evaluated product-local variables; retain restored values if no formula projection exists. */
export function getRetailAuditPersistedVariables(
  current: Readonly<Record<string, string>>,
  projection?: RetailAuditChildFormulaProjection | null,
): Readonly<Record<string, string>> {
  return projection?.retaliVariables ?? current;
}

export interface RetailAuditChildRow {
  readonly node: RetailAuditChildNode;
  readonly depth: number;
}

const CONTAINER_TYPES = new Set<FormQuestionTypesEnum>([
  FormQuestionTypesEnum.Group, FormQuestionTypesEnum.Matrix, FormQuestionTypesEnum.Matrix_Dynamic,
]);
const MULTI_CHOICE_TYPES = new Set<FormQuestionTypesEnum>([
  FormQuestionTypesEnum.MultiSelect, FormQuestionTypesEnum.MultiSelectWithImageOptions,
  FormQuestionTypesEnum.Matrix_Checkbox, FormQuestionTypesEnum.HasPriority,
]);
const CHOICE_TYPES = new Set<FormQuestionTypesEnum>([
  ...MULTI_CHOICE_TYPES, FormQuestionTypesEnum.UniqueSelect,
  FormQuestionTypesEnum.UniqueSelectWithImageOptions, FormQuestionTypesEnum.Dropdown,
  FormQuestionTypesEnum.Matrix_Radio, FormQuestionTypesEnum.Emoji,
]);
const SCALAR_TYPES = new Set<FormQuestionTypesEnum>([
  FormQuestionTypesEnum.ShortText, FormQuestionTypesEnum.LongText,
  FormQuestionTypesEnum.CustomMaskShortText, FormQuestionTypesEnum.Numeric,
  FormQuestionTypesEnum.Point, FormQuestionTypesEnum.Point_NumericScale,
  FormQuestionTypesEnum.NPS, FormQuestionTypesEnum.Rating,
  FormQuestionTypesEnum.Date, FormQuestionTypesEnum.Time, FormQuestionTypesEnum.Email,
  FormQuestionTypesEnum.Phone, FormQuestionTypesEnum.Mobile, FormQuestionTypesEnum.NationalCode,
  FormQuestionTypesEnum.PostalCode, FormQuestionTypesEnum.Matrix_MultiNumeric,
  FormQuestionTypesEnum.Matrix_MultiShortText,
]);

export function buildRetailAuditChildTree(
  parent: QuestionModel,
  allQuestions: readonly QuestionModel[],
  saved: readonly unknown[] = [],
  formulaProjection?: RetailAuditChildFormulaProjection,
): readonly RetailAuditChildNode[] {
  const parentRefs = new Set([parent.uniqueId, parent.uniqueIdPerForm].filter(isString));
  const build = (
    question: QuestionModel,
    savedCandidates: readonly Record<string, unknown>[],
    ancestors: ReadonlySet<string>,
  ): RetailAuditChildNode | undefined => {
    const id = question.uniqueIdPerForm ?? question.uniqueId;
    if (!id || ancestors.has(id)) return undefined;
    const nextAncestors = new Set(ancestors).add(id);
    const prior = savedCandidates.find((item) => matchesQuestion(item, question));
    const rawAnswer = prior?.['answer'] ?? null;
    const nestedSaved = Array.isArray(prior?.['questionChilds'])
      ? prior['questionChilds'].map(asRecord).filter(isRecord)
      : [];
    const children = CONTAINER_TYPES.has(question.questionType as FormQuestionTypesEnum)
      ? allQuestions
          .filter((candidate) => candidate.parentUniqueId === question.uniqueId ||
            candidate.parentUniqueId === question.uniqueIdPerForm)
          .map((candidate) => build(candidate, nestedSaved, nextAncestors))
          .filter((item): item is RetailAuditChildNode => item !== undefined)
      : [];
    const runtimeVisibility = question.runtimeVisibility?.();
    const formulaVisible = projected(formulaProjection?.questionVisibility, question.uniqueIdPerForm, question.uniqueId);
    const isVisible = formulaVisible ?? (runtimeVisibility === undefined ? (question.canShow?.() ?? true) === true : runtimeVisibility);
    return Object.freeze({
      questionId: id,
      sourceId: question.uniqueId ?? undefined,
      parentUniqueId: question.parentUniqueId,
      title: projectedText(formulaProjection?.questionTitles, question.uniqueIdPerForm, question.uniqueId) ?? question.effectiveTitle?.() ?? question.title ?? '',
      description: question.description ?? '',
      questionType: question.questionType,
      matrixParts: question.matrixParts,
      dynamicDataUniqueId: question.dynamicDataUniqueId,
      isRequired: question.isRequired === true,
      minimumAnswer: toOptionalFiniteNumber(question.minimumAnswer) ?? defaultMinimum(question.questionType),
      maximumAnswer: toOptionalFiniteNumber(question.maximumAnswer) ?? defaultMaximum(question.questionType),
      decimalStep: positiveStep(question.decimalStep),
      settings: Object.freeze({ ...(question.settings ?? {}) }),
      isActive: question.isActive !== false,
      isVisible,
      dontShow: prior?.['dontShow'] === true,
      endForm: prior?.['endForm'] === true || question.runtimeEndForm?.() === true,
      answer: toAnswerValue(rawAnswer),
      selectedOptionIds: Object.freeze(readSelectedOptions(prior, rawAnswer, question)),
      options: Object.freeze((question.questionType === FormQuestionTypesEnum.RecordsOtherForms
        ? (question.initialDynamicDataAnswer ?? []).map((option) => ({
            id: String(option.identificationCode ?? ''),
            title: option.answerTitle ?? String(option.identificationCode ?? ''),
            visible: true,
            identificationCode: option.identificationCode,
            dynamicDataUniqueId: option.dynamicDataUniqueId ?? question.dynamicDataUniqueId ?? '',
            jsonValuesDictionary: Object.freeze({ ...(option.jsonValuesDictionary ?? {}) }),
          }))
        : (question.questionOptions ?? []).map((option) => ({
            id: option.uniqueIdPerForm ?? option.uniqueId ?? '',
            title: projectedText(formulaProjection?.optionTitles, option.uniqueIdPerForm, option.uniqueId) ?? option.title ?? '',
            visible: projected(formulaProjection?.optionVisibility, option.uniqueIdPerForm, option.uniqueId) ?? (option.runtimeVisibility ?? (option.canShow !== false && option.dontShow !== true)),
            imageUrl: typeof option.settings?.['imageUrl'] === 'string' && option.settings['imageUrl'].trim()
              ? option.settings['imageUrl'] as string : undefined,
            sourceId: option.uniqueId ?? undefined,
          }))).map(option => Object.freeze(option))
        .filter((option) => option.id.length > 0)),
      questionChilds: Object.freeze(children),
    });
  };
  const savedNodes = saved.map(asRecord).filter(isRecord);
  return Object.freeze(allQuestions
    .filter((question) => parentRefs.has(question.parentUniqueId ?? ''))
    .map((question) => build(question, savedNodes, new Set()))
    .filter((item): item is RetailAuditChildNode => item !== undefined));
}

export function flattenRetailAuditChildRows(nodes: readonly RetailAuditChildNode[]): readonly RetailAuditChildRow[] {
  const rows: RetailAuditChildRow[] = [];
  const visit = (items: readonly RetailAuditChildNode[], depth: number): void => {
    for (const node of items) {
      if (node.isActive && node.isVisible && !node.dontShow && !node.endForm) {
        rows.push(Object.freeze({ node, depth }));
        visit(node.questionChilds, depth + 1);
      }
    }
  };
  visit(nodes, 0);
  return Object.freeze(rows);
}

export function updateRetailAuditChildAnswer(
  nodes: readonly RetailAuditChildNode[], questionId: string, answer: AnswerValue,
  selectedOptionIds: readonly string[] = [],
): readonly RetailAuditChildNode[] {
  let changed = false;
  const next = nodes.map((node) => {
    if (node.questionId === questionId) {
      changed = true;
      return Object.freeze({ ...node, answer, selectedOptionIds: Object.freeze([...selectedOptionIds]) });
    }
    if (node.questionChilds.length) {
      const children = updateRetailAuditChildAnswer(node.questionChilds, questionId, answer, selectedOptionIds);
      if (children !== node.questionChilds) {
        changed = true;
        return Object.freeze({ ...node, questionChilds: children });
      }
    }
    return node;
  });
  return changed ? Object.freeze(next) : nodes;
}

export function getRetailAuditRatingGlyph(node: RetailAuditChildNode): '★' | '👍' | '♥' {
  const type = Number(node.settings['ratingQuestionType'] ?? 0);
  return type === 1 ? '👍' : type === 2 ? '♥' : '★';
}
export function isRetailAuditRatingStepFilled(node: RetailAuditChildNode, step: number): boolean {
  const answer = Number(node.answer);
  return node.answer !== null && node.answer !== '' && Number.isFinite(answer) && answer >= step;
}

export function isRetailAuditChildEditorSupported(node: RetailAuditChildNode): boolean {
  return CONTAINER_TYPES.has(node.questionType as FormQuestionTypesEnum) ||
    CHOICE_TYPES.has(node.questionType as FormQuestionTypesEnum) ||
    node.questionType === FormQuestionTypesEnum.SkuCount ||
    node.questionType === FormQuestionTypesEnum.SkuCount_Dynamic ||
    node.questionType === FormQuestionTypesEnum.DynamicAnswer ||
    node.questionType === FormQuestionTypesEnum.HtmlFrame ||
    node.questionType === FormQuestionTypesEnum.RecordsOtherForms ||
    node.questionType === FormQuestionTypesEnum.Captcha ||
    node.questionType === FormQuestionTypesEnum.Chart ||
    node.questionType === FormQuestionTypesEnum.Location ||
    SCALAR_TYPES.has(node.questionType as FormQuestionTypesEnum);
}
export function isRetailAuditChildChoice(node: RetailAuditChildNode): boolean {
  return CHOICE_TYPES.has(node.questionType as FormQuestionTypesEnum);
}
export function isRetailAuditChildMultiChoice(node: RetailAuditChildNode): boolean {
  return MULTI_CHOICE_TYPES.has(node.questionType as FormQuestionTypesEnum);
}
export interface RetailAuditSkuCountRow {
  readonly identificationCode: string;
  readonly ordering: number;
  readonly questionOptionUniqueId: string;
  readonly answerTitle: string;
  readonly quantity: number;
  readonly total: number | null;
  readonly history: readonly number[];
  readonly answerTitleLower: string;
  readonly answerTitleLowerNoSpace: string;
  readonly dynamicDataUniqueId: string;
  readonly jsonValuesDictionary: Readonly<Record<string, unknown>>;
  readonly questionChilds: readonly unknown[];
  readonly retaliVariables: Readonly<Record<string, string>>;
}

export function isRetailAuditChildSkuCount(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.SkuCount;
}

export function isRetailAuditChildDynamicSkuCount(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.SkuCount_Dynamic;
}

export function isRetailAuditChildChart(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.Chart;
}

export function isRetailAuditChildDynamicAnswer(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.DynamicAnswer;
}

export function isRetailAuditChildHtmlFrame(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.HtmlFrame;
}

export function isRetailAuditChildRecordsOtherForms(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.RecordsOtherForms;
}

export function isRetailAuditChildCaptcha(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.Captcha;
}

export function getRetailAuditDynamicSkuRows(node: RetailAuditChildNode): readonly DynamicSkuItemState[] {
  if (!Array.isArray(node.answer)) return Object.freeze([]);
  return Object.freeze(node.answer.filter(isRecord).map(item => {
    const quantity = Number(item['quantity']);
    const total = item['total'] === null || item['total'] === undefined || item['total'] === ''
      ? null : Number(item['total']);
    const history = Array.isArray(item['history'])
      ? item['history'].filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      : [];
    return Object.freeze({
      ...cloneFrozenJson(item),
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      total: total !== null && Number.isFinite(total) ? total : null,
      history: Object.freeze(history),
      dynamicDataUniqueId: node.dynamicDataUniqueId ?? '',
    }) as unknown as DynamicSkuItemState;
  }));
}

/** Mirrors the archived SkuCount initialization without mutating the child definition. */
export function getRetailAuditSkuCountRows(node: RetailAuditChildNode): readonly RetailAuditSkuCountRow[] {
  if (Array.isArray(node.answer)) {
    return Object.freeze(node.answer.filter(isRecord).map((item) => {
      const row = cloneFrozenJson(item);
      const quantity = Number(row['quantity']);
      const history = Array.isArray(row['history'])
        ? row['history'].filter((value): value is number =>
          typeof value === 'number' && Number.isFinite(value))
        : [];
      return Object.freeze({
        ...row,
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
        history: Object.freeze(history),
      }) as unknown as RetailAuditSkuCountRow;
    }));
  }
  const advanced = node.settings['skuAdvanceButtons'] === true;
  return Object.freeze(node.options.map((option) => Object.freeze({
    identificationCode: option.sourceId ?? option.id,
    ordering: 0,
    questionOptionUniqueId: option.sourceId ?? option.id,
    answerTitle: option.title,
    quantity: 1,
    total: advanced ? 0 : null,
    history: Object.freeze([]),
    answerTitleLower: '',
    answerTitleLowerNoSpace: '',
    dynamicDataUniqueId: '',
    jsonValuesDictionary: Object.freeze({}),
    questionChilds: Object.freeze([]),
    retaliVariables: Object.freeze({}),
  })));
}

function cloneFrozenJson<T>(value: T): T {
  if (Array.isArray(value)) {
    return Object.freeze(value.map(item => cloneFrozenJson(item))) as T;
  }
  if (value !== null && typeof value === 'object') {
    const copy = Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [key, cloneFrozenJson(item)],
    ));
    return Object.freeze(copy) as T;
  }
  return value;
}

export function updateRetailAuditSkuCountRows(
  node: RetailAuditChildNode,
  optionId: string,
  total: number | null,
): readonly RetailAuditSkuCountRow[] {
  return Object.freeze(getRetailAuditSkuCountRows(node).map((row) =>
    row.questionOptionUniqueId === optionId
      ? Object.freeze({ ...row, total })
      : row,
  ));
}

export function isRetailAuditChildLocation(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.Location;
}
export function isRetailAuditChildPriority(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.HasPriority;
}
export function isRetailAuditChildLongText(node: RetailAuditChildNode): boolean {
  return node.questionType === FormQuestionTypesEnum.LongText;
}
export function isRetailAuditChildInputType(node: RetailAuditChildNode): 'number' | 'date' | 'time' | 'email' | 'tel' | 'text' {
  switch (node.questionType) {
    case FormQuestionTypesEnum.Numeric:
    case FormQuestionTypesEnum.Matrix_MultiNumeric: return 'number';
    case FormQuestionTypesEnum.Date: return 'date';
    case FormQuestionTypesEnum.Time: return 'time';
    case FormQuestionTypesEnum.Email: return 'email';
    case FormQuestionTypesEnum.Phone:
    case FormQuestionTypesEnum.Mobile: return 'tel';
    default: return 'text';
  }
}

/** Reject malformed static/dynamic matrix definitions before their cells can be edited or saved. */
export function isRetailAuditChildTreeStructurallyValid(nodes: readonly RetailAuditChildNode[]): boolean {
  const visit = (node: RetailAuditChildNode): boolean => {
    if (node.questionType === FormQuestionTypesEnum.Matrix_Dynamic) {
      const layout = buildMatrixDynamicLayout(node.questionChilds.map(child => ({
        uniqueId: child.sourceId,
        uniqueIdPerForm: child.questionId,
        title: child.title,
      })), node.matrixParts);
      if (!layout.isValid) return false;
    }
    if (node.questionType === FormQuestionTypesEnum.Matrix) {
      const width = node.matrixParts === 2 ? 2 : 1;
      const children = node.questionChilds;
      if (children.length < width || children.length % width !== 0) return false;
      if (children.some(child =>
        child.questionType !== FormQuestionTypesEnum.Matrix_Radio &&
        child.questionType !== FormQuestionTypesEnum.Matrix_Checkbox)) return false;
      const columnCounts = Array.from({ length: width }, (_, side) =>
        children[side]?.options.length ?? -1);
      for (let index = 0; index < children.length; index++) {
        const child = children[index];
        const side = index % width;
        if (child.options.length !== columnCounts[side]) return false;
        const ids = child.options.map(option => option.id);
        if (ids.some(id => !id) || new Set(ids).size !== ids.length) return false;
      }
    }
    return node.questionChilds.every(visit);
  };
  return nodes.every(visit);
}

/** undefined preserves the legacy state for a product on which no child answer was entered. */
export function validateRetailAuditChildTree(nodes: readonly RetailAuditChildNode[]): boolean | undefined {
  if (!isRetailAuditChildTreeStructurallyValid(nodes)) return false;
  if (!nodes.some(hasAnyAnswer)) {
    const hasRequiredLeaf = nodes.some(hasRequiredLeafQuestion);
    return hasRequiredLeaf && nodes.every(isNodeValid) ? true : undefined;
  }
  return nodes.every(isNodeValid);
}
function isNodeValid(node: RetailAuditChildNode): boolean {
  if (!node.isActive || !node.isVisible || node.dontShow || node.endForm ||
      node.questionType === FormQuestionTypesEnum.Chart ||
      node.questionType === FormQuestionTypesEnum.HtmlFrame) return true;
  if (!node.questionChilds.every(isNodeValid)) return false;
  if (node.questionType === FormQuestionTypesEnum.Matrix_Dynamic) {
    const layout = buildMatrixDynamicLayout(node.questionChilds.map(child => ({
      uniqueId: child.sourceId,
      uniqueIdPerForm: child.questionId,
      title: child.title,
    })), node.matrixParts);
    if (!layout.isValid) return false;
  }
  if (node.questionChilds.length > 0 || CONTAINER_TYPES.has(node.questionType as FormQuestionTypesEnum)) return true;
  if (node.questionType === FormQuestionTypesEnum.Captcha) {
    if (isEmpty(node.answer)) return !node.isRequired;
    if (node.answer === null || typeof node.answer !== 'object' || Array.isArray(node.answer)) return false;
    const captcha = node.answer as Readonly<Record<string, unknown>>;
    return typeof captcha['answer'] === 'string' && captcha['answer'].trim().length > 0 &&
      typeof captcha['validationKey'] === 'string' && captcha['validationKey'].trim().length > 0;
  }
  if (node.questionType === FormQuestionTypesEnum.Location) {
    return isEmpty(node.answer) ? !node.isRequired : parseSurveyLocationAnswer(node.answer) !== null;
  }
  if (node.questionType === FormQuestionTypesEnum.DynamicAnswer ||
      node.questionType === FormQuestionTypesEnum.RecordsOtherForms) {
    if (isEmpty(node.answer)) return !node.isRequired;
    if (node.answer === null || typeof node.answer !== 'object' || Array.isArray(node.answer)) return false;
    const selected = node.answer as Readonly<Record<string, unknown>>;
    const identificationCode = selected['identificationCode'] ?? selected['id'];
    return (typeof identificationCode === 'string' && identificationCode.length > 0) ||
      (typeof identificationCode === 'number' && Number.isFinite(identificationCode));
  }
  if (node.questionType === FormQuestionTypesEnum.SkuCount_Dynamic) {
    if (isEmpty(node.answer)) return !node.isRequired;
    if (!Array.isArray(node.answer) || node.answer.some(item => !isRecord(item))) return false;
    const rows = getRetailAuditDynamicSkuRows(node);
    const validation = validateDynamicSkuSelection(rows, node.isRequired);
    return validation === null;
  }
  if (node.questionType === FormQuestionTypesEnum.SkuCount) {
    if (isEmpty(node.answer)) return !node.isRequired;
    if (!Array.isArray(node.answer)) return false;

    const rows = node.answer.filter(isRecord);
    if (rows.length !== node.answer.length) return false;

    // Static SkuCount rows are definition-backed. Reject stale/forged option IDs
    // and duplicate rows rather than accepting an answer the editor cannot render.
    const allowedOptionIds = new Set(node.options.flatMap(option =>
      [option.id, option.sourceId].filter((id): id is string => !!id),
    ));
    const seenOptionIds = new Set<string>();
    for (const row of rows) {
      const optionId = row['questionOptionUniqueId'];
      if (typeof optionId !== 'string' || !optionId ||
          (allowedOptionIds.size > 0 && !allowedOptionIds.has(optionId)) ||
          seenOptionIds.has(optionId)) return false;
      seenOptionIds.add(optionId);

      const value = row['total'];
      if (value === null || value === undefined || value === '') return false;
      const numeric = Number(value);
      if (!Number.isFinite(numeric) || numeric < 0) return false;
    }
    return !node.isRequired || rows.length > 0;
  }
  if (isRetailAuditChildChoice(node)) {
    const selectedAreUnique = new Set(node.selectedOptionIds).size === node.selectedOptionIds.length;
    const selectedAreValid = selectedAreUnique && node.selectedOptionIds.every((id) =>
      node.options.some((option) => option.id === id && option.visible));
    const priorityWithinMaximum = node.questionType !== FormQuestionTypesEnum.HasPriority ||
      node.selectedOptionIds.length <= (node.maximumAnswer ?? node.options.length);
    return selectedAreValid && priorityWithinMaximum && (!node.isRequired || node.selectedOptionIds.length > 0);
  }
  if (SCALAR_TYPES.has(node.questionType as FormQuestionTypesEnum)) {
    const settings = node.settings;
    return validateScalarAnswer(node.questionType, node.answer, {
      required: node.isRequired,
      minimum: node.minimumAnswer,
      maximum: node.maximumAnswer,
      pattern: typeof settings['maskRegEx'] === 'string' ? settings['maskRegEx'] : null,
      isDecimal: settings['isDecimal'] === true,
      maxDecimalDigit: typeof settings['maxDecimalDigit'] === 'number' ||
        typeof settings['maxDecimalDigit'] === 'string' ? settings['maxDecimalDigit'] : null,
      minimumDate: typeof settings['minDate'] === 'string' ? settings['minDate'] : null,
      maximumDate: typeof settings['maxDate'] === 'string' ? settings['maxDate'] : null,
    }) === null;
  }
  return !node.isRequired || !isEmpty(node.answer);
}
function hasRequiredLeafQuestion(node: RetailAuditChildNode): boolean {
  if (!node.isActive || !node.isVisible || node.dontShow || node.endForm ||
      node.questionType === FormQuestionTypesEnum.Chart ||
      node.questionType === FormQuestionTypesEnum.HtmlFrame) return false;
  if (CONTAINER_TYPES.has(node.questionType as FormQuestionTypesEnum)) {
    return node.questionChilds.some(hasRequiredLeafQuestion);
  }
  return node.isRequired;
}
function hasAnyAnswer(node: RetailAuditChildNode): boolean {
  return !isEmpty(node.answer) || node.selectedOptionIds.length > 0 || node.questionChilds.some(hasAnyAnswer);
}
function readSelectedOptions(
  saved: Record<string, unknown> | undefined, answer: unknown, question: QuestionModel,
): string[] {
  if (Array.isArray(saved?.['selectedOptionIds'])) {
    return saved['selectedOptionIds'].filter((id): id is string => typeof id === 'string');
  }
  if (question.questionType === FormQuestionTypesEnum.RecordsOtherForms && answer !== null &&
      typeof answer === 'object' && !Array.isArray(answer)) {
    const identificationCode = (answer as Record<string, unknown>)['identificationCode'];
    if (typeof identificationCode === 'string' || typeof identificationCode === 'number') {
      return [String(identificationCode)];
    }
  }
  if (typeof answer !== 'string') return [];
  const answerIds = answer.split(/،|,/).map((id) => id.trim()).filter(Boolean);
  if (question.questionType === FormQuestionTypesEnum.HasPriority) {
    const canonicalById = new Map<string, string>();
    for (const option of question.questionOptions ?? []) {
      const canonical = option.uniqueIdPerForm ?? option.uniqueId ?? '';
      if (!canonical) continue;
      if (option.uniqueId) canonicalById.set(option.uniqueId, canonical);
      if (option.uniqueIdPerForm) canonicalById.set(option.uniqueIdPerForm, canonical);
    }
    return answerIds.map((id) => canonicalById.get(id)).filter((id): id is string => !!id);
  }
  const ids = new Set(answerIds);
  return (question.questionOptions ?? [])
    .filter((option) => ids.has(option.uniqueId ?? '') || ids.has(option.uniqueIdPerForm ?? ''))
    .map((option) => option.uniqueIdPerForm ?? option.uniqueId ?? '').filter(Boolean);
}
function matchesQuestion(saved: Record<string, unknown>, question: QuestionModel): boolean {
  const id = saved['questionId'] ?? saved['uniqueIdPerForm'] ?? saved['uniqueId'];
  return id === question.uniqueId || id === question.uniqueIdPerForm;
}
function projected(source: Readonly<Record<string, boolean>> | undefined, ...keys: (string | undefined)[]): boolean | undefined { for (const key of keys) if (key && Object.prototype.hasOwnProperty.call(source ?? {}, key)) return source![key]; return undefined; }
function projectedText(source: Readonly<Record<string, string>> | undefined, ...keys: (string | undefined)[]): string | undefined { for (const key of keys) if (key && Object.prototype.hasOwnProperty.call(source ?? {}, key)) return source![key]; return undefined; }
function defaultMinimum(type: FormQuestionTypesEnum | undefined): number | undefined {
  if (type === FormQuestionTypesEnum.Point) return 0;
  if (type === FormQuestionTypesEnum.Point_NumericScale) return 1;
  if (type === FormQuestionTypesEnum.Rating) return 0;
  if (type === FormQuestionTypesEnum.NPS) return 0;
  return undefined;
}
function defaultMaximum(type: FormQuestionTypesEnum | undefined): number | undefined {
  if (type === FormQuestionTypesEnum.Point) return 100;
  if (type === FormQuestionTypesEnum.Point_NumericScale) return 5;
  if (type === FormQuestionTypesEnum.Rating) return 100;
  if (type === FormQuestionTypesEnum.NPS) return 10;
  return undefined;
}
function positiveStep(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}
function toOptionalFiniteNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
function isEmpty(value: AnswerValue): boolean {
  return value === null || value === '' || value === 'null' || value === 'undefined' ||
    (Array.isArray(value) && value.length === 0);
}
function toAnswerValue(value: unknown): AnswerValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map(toAnswerValue);
  if (typeof value === 'object') return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, toAnswerValue(item)]),
  );
  return String(value);
}
function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}
function isRecord(value: Record<string, unknown> | undefined): value is Record<string, unknown> {
  return value !== undefined;
}
function isString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}
