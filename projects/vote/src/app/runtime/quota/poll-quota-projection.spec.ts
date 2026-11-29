import {
  ExpressionActionsEnum,
  ExpressionTargetsEnum,
  FormExpressionTypeEnum,
} from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import { projectPollQuota } from './poll-quota-projection';
import type { SurveyDefinition } from '../definition/definition.types';
import type { FormulaExecutionResult } from '../definition/full-evaluator';

function fixture(): SurveyDefinition {
  const question = {
    id: 'question-1', sourceId: 'question-source', uniqueIdPerForm: 'question-form',
    source: {}, isActive: true, isRequired: false, settings: null, options: [
      { id: 'option-1', sourceId: 'option-source', uniqueIdPerForm: 'option-form', source: {}, settings: null },
    ],
  };
  const makeExpression = (id: string, reachMaxCount: boolean, remainedPercent: number, remainedCount: number) => ({
    id, source: {}, expressionText: 'true', isActive: true,
    formExpressionType: FormExpressionTypeEnum.PollQuota,
    actionType: ExpressionActionsEnum.Hide, targetType: ExpressionTargetsEnum.Answer,
    formQuestionUniqueId: 'question-source', targetKey: 'option-form',
    reachMaxCount, remainedPercent, remainedCount,
  });
  return {
    id: 'survey', sections: [], globalVariables: [],
    questions: [question],
    expressions: [
      makeExpression('quota-false', true, 25, 8),
      makeExpression('quota-true', true, 10, 3),
    ],
  } as SurveyDefinition;
}

function result(sourceId: string, value: unknown, success = true): FormulaExecutionResult {
  return {
    formulaId: sourceId, kind: 'expression', sourceId, success,
    value: value as FormulaExecutionResult['value'], executionTime: 0,
  };
}

describe('projectPollQuota', () => {
  it('disables and deselects a selected option when an active quota reaches its maximum', () => {
    const projection = projectPollQuota(fixture(), [
      result('quota-false', false),
      result('quota-true', true),
    ], { 'question-1': ['option-1'] });

    expect(projection.options).toEqual([{
      questionId: 'question-1', optionId: 'option-1', disabled: true,
      fullQuota: true, remainedPercent: 10, remainedCount: 3,
    }]);
    expect(projection.deselections).toEqual([{ questionId: 'question-1', optionId: 'option-1' }]);
  });

  it('does not disable or deselect when quota formulas are false', () => {
    const projection = projectPollQuota(fixture(), [
      result('quota-false', false),
      result('quota-true', false),
    ], { 'question-1': ['option-1'] });

    expect(projection.options.at(-1)?.disabled).toBe(false);
    expect(projection.options.at(-1)?.fullQuota).toBe(false);
    expect(projection.deselections).toEqual([]);
  });

  it('fails closed for failed and non-boolean formula results', () => {
    const projection = projectPollQuota(fixture(), [
      result('quota-false', true, false),
      result('quota-true', 'true'),
    ], { 'question-1': ['option-1'] });

    expect(projection.options).toEqual([]);
    expect(projection.deselections).toEqual([]);
  });

  it('uses the minimum remaining count across true formulas sharing a target key', () => {
    const definition = fixture();
    const second = {
      ...definition.expressions[1], id: 'quota-third', remainedCount: 2, remainedPercent: 5,
    };
    const projection = projectPollQuota({
      ...definition, expressions: [...definition.expressions, second],
    } as SurveyDefinition, [
      result('quota-false', false), result('quota-true', true), result('quota-third', true),
    ]);

    expect(projection.options.at(-1)?.remainedCount).toBe(2);
    expect(projection.options.at(-1)?.remainedPercent).toBe(5);
  });
});
