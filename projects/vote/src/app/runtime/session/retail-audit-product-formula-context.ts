import { FormQuestionTypesEnum } from '@service-proxies/models';
import type { SurveyFormulaEvaluationContext } from './concrete-runtime-projector';
import type { AnswerStateSnapshot, AnswerValue, QuestionAnswerState } from '../state/answer-state.types';
import type { SurveyQuestionDefinition } from '../definition/definition.types';

export interface RetailAuditFormulaProduct {
  readonly identificationCode: string | number;
  readonly answerTitle?: string;
  readonly jsonValuesDictionary?: Readonly<Record<string, unknown>>;
  readonly retaliVariables?: Readonly<Record<string, string>>;
}
export interface RetailAuditFormulaChildAnswer {
  readonly questionId?: string;
  readonly uniqueId?: string;
  readonly uniqueIdPerForm?: string;
  readonly answer?: unknown;
  readonly selectedOptionIds?: readonly string[];
  readonly questionChilds?: readonly RetailAuditFormulaChildAnswer[];
}
export interface RetailAuditFormulaDiagnostic {
  readonly code: string;
  readonly path: string;
  readonly message: string;
}
export type RetailAuditFormulaContextBase = Omit<SurveyFormulaEvaluationContext, 'loopVariables'>;
export interface RetailAuditFormulaContextResult {
  readonly context?: SurveyFormulaEvaluationContext;
  readonly diagnostics: readonly RetailAuditFormulaDiagnostic[];
  readonly isValid: boolean;
}

/**
 * Builds a product-local formula context. Every descendant answer is reset before
 * this product's saved children are overlaid, so a sibling product or the live form
 * can never leak a value into this product's formula evaluation.
 */
export function createRetailAuditProductFormulaContext(
  base: RetailAuditFormulaContextBase,
  parentRef: string,
  product: RetailAuditFormulaProduct,
  children: readonly RetailAuditFormulaChildAnswer[],
): RetailAuditFormulaContextResult {
  const source = base.answers.instances[base.instanceId];
  if (!source) return fail('RETAIL_AUDIT_FORMULA_INSTANCE_MISSING', base.instanceId, 'Active answer instance is missing.');

  const parents = base.definition.questions.filter(question => matches(question, parentRef));
  if (parents.length !== 1 || parents[0]!.questionType !== FormQuestionTypesEnum.RetailAudit) {
    return fail(
      parents.length > 1 ? 'RETAIL_AUDIT_FORMULA_PARENT_AMBIGUOUS' : 'RETAIL_AUDIT_FORMULA_PARENT_INVALID',
      parentRef,
      'RetailAudit parent must resolve to exactly one question.',
    );
  }

  const parent = parents[0]!;
  const descendants = collectDescendants(base.definition.questions, parent);
  const next: Record<string, QuestionAnswerState> = { ...source };
  const diagnostics: RetailAuditFormulaDiagnostic[] = [];
  const variables: Record<string, string> = Object.assign(
    Object.create(null),
    findActiveLoopVariables(base),
    product.retaliVariables ?? {},
  );
  const fields: Record<string, string | number | null> = Object.create(null);
  const fid = compactFid(parent.uniqueIdPerForm ?? parent.sourceId ?? parent.id);

  if (!fid) return fail('RETAIL_AUDIT_FORMULA_PARENT_FID_MISSING', parent.id, 'RetailAudit parent has no formula identifier.');

  for (const questionId of descendants) {
    const previous = next[questionId];
    if (!previous) {
      diagnostics.push({
        code: 'RETAIL_AUDIT_FORMULA_CHILD_STATE_MISSING',
        path: questionId,
        message: 'A descendant question has no state in the active answer instance.',
      });
      continue;
    }
    next[questionId] = Object.freeze({
      ...previous,
      value: null,
      selectedOptionIds: Object.freeze([]),
      isDirty: false,
    });
  }

  for (const [name, raw] of Object.entries(product.jsonValuesDictionary ?? {})) {
    const field = readDynamicField(parent, name);
    if (!field) continue;
    const value = field.numeric ? numberOrNull(raw) : raw == null ? '' : String(raw);
    fields[name] = value;
    // Archived RetailAudit child dialogs exposed only Q{fid}.Data.{namespace}.
    // Do not publish bare field names: two dynamic sources may share a namespace.
    variables['Q' + fid + '.Data.' + name] = value == null ? '' : String(value);
  }

  const parentState = next[parent.id];
  if (!parentState) return fail('RETAIL_AUDIT_FORMULA_PARENT_STATE_MISSING', parent.id, 'RetailAudit parent answer state is missing.');
  next[parent.id] = Object.freeze({
    ...parentState,
    value: Object.freeze({
      identificationCode: product.identificationCode,
      answerTitle: product.answerTitle ?? '',
      jsonValuesDictionary: Object.freeze(fields),
      retaliVariables: Object.freeze({ ...(product.retaliVariables ?? {}) }),
    }),
  });

  const seen = new Set<string>();
  const visit = (items: readonly RetailAuditFormulaChildAnswer[]): void => {
    for (const child of items) {
      const reference = child.questionId ?? child.uniqueIdPerForm ?? child.uniqueId;
      if (!reference) {
        diagnostics.push({
          code: 'RETAIL_AUDIT_FORMULA_CHILD_REFERENCE_MISSING',
          path: parent.id,
          message: 'Child answer has no question reference.',
        });
        continue;
      }
      const matchesForChild = base.definition.questions.filter(question => matches(question, reference));
      if (matchesForChild.length !== 1) {
        diagnostics.push({
          code: matchesForChild.length ? 'RETAIL_AUDIT_FORMULA_CHILD_AMBIGUOUS' : 'RETAIL_AUDIT_FORMULA_CHILD_UNKNOWN',
          path: parent.id + '.' + reference,
          message: 'Child answer must resolve to exactly one question.',
        });
        continue;
      }
      const question = matchesForChild[0]!;
      if (!descendants.has(question.id)) {
        diagnostics.push({
          code: 'RETAIL_AUDIT_FORMULA_CHILD_OUTSIDE_PARENT',
          path: question.id,
          message: 'Child answer does not belong to this RetailAudit question.',
        });
        continue;
      }
      if (seen.has(question.id)) {
        diagnostics.push({ code: 'RETAIL_AUDIT_FORMULA_CHILD_DUPLICATE', path: question.id, message: 'Duplicate product child answer.' });
        continue;
      }
      seen.add(question.id);
      const previous = next[question.id];
      if (!previous) {
        diagnostics.push({ code: 'RETAIL_AUDIT_FORMULA_CHILD_STATE_MISSING', path: question.id, message: 'Child answer state is missing.' });
        continue;
      }

      const selected: string[] = [];
      const optionRefs = isOptionQuestionType(question.questionType) ? readOptionReferences(child) : [];
      for (const optionRef of optionRefs) {
        const optionMatches = question.options.filter(option =>
          option.id === optionRef || option.sourceId === optionRef || option.uniqueIdPerForm === optionRef,
        );
        if (optionMatches.length !== 1) {
          diagnostics.push({
            code: optionMatches.length ? 'RETAIL_AUDIT_FORMULA_OPTION_AMBIGUOUS' : 'RETAIL_AUDIT_FORMULA_OPTION_UNKNOWN',
            path: question.id + '.options.' + optionRef,
            message: 'Selected option must resolve to exactly one option in the child question.',
          });
          continue;
        }
        selected.push(optionMatches[0]!.id);
      }
      next[question.id] = Object.freeze({
        ...previous,
        value: toAnswerValue(child.answer),
        selectedOptionIds: Object.freeze(selected),
      });
      if (child.questionChilds?.length) visit(child.questionChilds);
    }
  };

  visit(children);
  if (diagnostics.length) return Object.freeze({
    diagnostics: Object.freeze(diagnostics.map(item => Object.freeze(item))),
    isValid: false,
  });

  const answers: AnswerStateSnapshot = Object.freeze({
    ...base.answers,
    instances: Object.freeze({
      ...base.answers.instances,
      [base.instanceId]: Object.freeze(next),
    }),
  });
  const context: SurveyFormulaEvaluationContext = Object.freeze({
    ...base,
    answers,
    loopVariables: Object.freeze(variables),
  });
  return Object.freeze({ context, diagnostics: Object.freeze([]), isValid: true });
}

function collectDescendants(
  questions: readonly SurveyQuestionDefinition[],
  parent: SurveyQuestionDefinition,
): ReadonlySet<string> {
  const references = new Set<string>();
  addReferences(references, parent);
  const descendants = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const question of questions) {
      if (descendants.has(question.id) || !question.parentUniqueId || !references.has(question.parentUniqueId)) continue;
      descendants.add(question.id);
      addReferences(references, question);
      changed = true;
    }
  }
  return descendants;
}
function addReferences(target: Set<string>, question: SurveyQuestionDefinition): void {
  for (const value of [question.id, question.sourceId, question.uniqueIdPerForm, question.source['uniqueId']]) {
    if (typeof value === 'string' && value) target.add(value);
  }
}
function findActiveLoop(context: RetailAuditFormulaContextBase): { readonly variables: Readonly<Record<string, string>> } | undefined {
  for (const section of Object.values(context.loops.sections)) {
    const iteration = section.iterations.find(item => item.answerInstanceId === context.instanceId);
    if (iteration) return iteration;
  }
  return undefined;
}
function findActiveLoopVariables(context: RetailAuditFormulaContextBase): Readonly<Record<string, string>> {
  return findActiveLoop(context)?.variables ?? Object.freeze({});
}
function matches(question: SurveyQuestionDefinition, reference: string): boolean {
  return question.id === reference || question.sourceId === reference ||
    question.uniqueIdPerForm === reference || question.source['uniqueId'] === reference;
}
function compactFid(value: string): string { return value.replace(/-/g, ''); }
function readDynamicField(question: SurveyQuestionDefinition, name: string): { readonly numeric: boolean } | undefined {
  const fields = question.source['dynamicDataFields'];
  if (!Array.isArray(fields)) return undefined;
  const matchesForName = fields.filter(item =>
    !!item && typeof item === 'object' && (item as Record<string, unknown>)['nameSpace'] === name,
  );
  return matchesForName.length === 1
    ? { numeric: (matchesForName[0] as Record<string, unknown>)['isNumeric'] === true }
    : undefined;
}
function isOptionQuestionType(type: FormQuestionTypesEnum | undefined): boolean {
  switch (type) {
    case FormQuestionTypesEnum.UniqueSelect:
    case FormQuestionTypesEnum.Dropdown:
    case FormQuestionTypesEnum.MultiSelect:
    case FormQuestionTypesEnum.Matrix_Radio:
    case FormQuestionTypesEnum.Matrix_Checkbox:
    case FormQuestionTypesEnum.Emoji:
    case FormQuestionTypesEnum.HasPriority:
    case FormQuestionTypesEnum.UniqueSelectWithImageOptions:
    case FormQuestionTypesEnum.MultiSelectWithImageOptions:
      return true;
    default:
      return false;
  }
}
function readOptionReferences(child: RetailAuditFormulaChildAnswer): readonly string[] {
  if (child.selectedOptionIds) return child.selectedOptionIds;
  if (typeof child.answer === 'string') return child.answer.split(/،|,/).map(value => value.trim()).filter(Boolean);
  if (Array.isArray(child.answer)) return child.answer.filter((value): value is string => typeof value === 'string');
  return [];
}
function numberOrNull(value: unknown): number | null {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function toAnswerValue(value: unknown): AnswerValue {
  if (value == null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map(toAnswerValue);
  if (typeof value === 'object') return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, toAnswerValue(item)]),
  );
  return String(value);
}
function fail(code: string, path: string, message: string): RetailAuditFormulaContextResult {
  return Object.freeze({
    diagnostics: Object.freeze([Object.freeze({ code, path, message })]),
    isValid: false,
  });
}
