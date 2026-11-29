import {
  ExpressionActionsEnum,
  ExpressionTargetsEnum,
  FormExpressionTypeEnum,
} from '@service-proxies/models';
import type { SurveyDefinition } from '../definition/definition.types';
import type { FormulaExecutionResult } from '../definition/full-evaluator';

export interface PollQuotaOptionProjection {
  readonly questionId: string;
  readonly optionId: string;
  readonly disabled: boolean;
  readonly fullQuota: boolean;
  readonly remainedPercent?: number;
  readonly remainedCount: number;
}

export interface PollQuotaDeselection {
  readonly questionId: string;
  readonly optionId: string;
}

export interface PollQuotaProjection {
  readonly options: readonly PollQuotaOptionProjection[];
  readonly deselections: readonly PollQuotaDeselection[];
}

/**
 * Reproduces the archived PollQuota ordering and aggregation contract.
 * Only successful strict-boolean formula results participate. The archived
 * UI sorted false results before true results, aggregated reachMaxCount and
 * minimum remainedCount by targetKey, then applied each formula's own
 * remainedPercent to its target option.
 */
export function projectPollQuota(
  definition: SurveyDefinition,
  formulaResults: readonly FormulaExecutionResult[],
  selectedOptionIdsByQuestion: Readonly<Record<string, readonly string[]>> = Object.freeze({}),
): PollQuotaProjection {
  const resultBySourceId = new Map(
    formulaResults.filter((item) => item.kind === 'expression')
      .map((item) => [item.sourceId, item] as const),
  );

  const evaluated = definition.expressions
    .filter((expression) =>
      expression.isActive &&
      expression.formExpressionType === FormExpressionTypeEnum.PollQuota &&
      expression.actionType === ExpressionActionsEnum.Hide &&
      expression.targetType === ExpressionTargetsEnum.Answer &&
      !!expression.targetKey,
    )
    .map((expression) => ({
      expression,
      result: resultBySourceId.get(expression.id),
    }))
    .filter((item): item is typeof item & { result: FormulaExecutionResult & { value: boolean } } =>
      item.result?.success === true && typeof item.result.value === 'boolean',
    )
    .sort((left, right) => Number(left.result.value) - Number(right.result.value));

  const options = new Map<string, PollQuotaOptionProjection>();
  const deselections = new Map<string, PollQuotaDeselection>();

  for (const item of evaluated) {
    const expression = item.expression;
    const question = definition.questions.find((candidate) =>
      candidate.sourceId === expression.formQuestionUniqueId ||
      candidate.id === expression.formQuestionUniqueId ||
      candidate.uniqueIdPerForm === expression.formQuestionUniqueId,
    );
    if (!question || !expression.targetKey) continue;

    const option = question.options.find((candidate) =>
      candidate.uniqueIdPerForm === expression.targetKey ||
      candidate.sourceId === expression.targetKey ||
      candidate.id === expression.targetKey,
    );
    if (!option) continue;

    // The legacy aggregation grouped by targetKey only (not by question ID).
    const activeTrue = evaluated.filter((candidate) =>
      candidate.expression.targetKey === expression.targetKey && candidate.result.value === true,
    );
    const reachMaxCount = activeTrue.some((candidate) =>
      candidate.expression.reachMaxCount === true,
    );
    const remainingValues = activeTrue
      .map((candidate) => candidate.expression.remainedCount)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const remainedCount = remainingValues.length ? Math.min(...remainingValues) : -1;
    const key = question.id + '\u0000' + option.id;

    options.set(key, Object.freeze({
      questionId: question.id,
      optionId: option.id,
      disabled: reachMaxCount,
      fullQuota: reachMaxCount,
      remainedPercent: expression.remainedPercent ?? undefined,
      remainedCount,
    }));

    if (item.result.value === true && reachMaxCount &&
        (selectedOptionIdsByQuestion[question.id] ?? []).includes(option.id)) {
      deselections.set(key, Object.freeze({ questionId: question.id, optionId: option.id }));
    }
  }

  return Object.freeze({
    options: Object.freeze([...options.values()]),
    deselections: Object.freeze([...deselections.values()]),
  });
}
