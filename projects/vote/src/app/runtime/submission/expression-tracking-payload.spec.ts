import {
  ExpressionActionsEnum, ExpressionTargetsEnum, FormExpressionTypeEnum,
} from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import type { SurveyDefinition } from '../definition/definition.types';
import type { SurveyFullEvaluationResult } from '../definition/full-evaluator';
import { buildExpressionTrackingPayload } from './expression-tracking-payload';

const definition: SurveyDefinition = {
  id: 'tracking', sections: [], questions: [], globalVariables: [],
  expressions: [
    {
      id: 'hide-id', sourceId: 'hide-source',
      source: { expressionReplacedText: 'answer > 1' },
      expressionText: 'Q1 > 1', targetType: ExpressionTargetsEnum.Question,
      targetKey: 'question-1', actionType: ExpressionActionsEnum.Hide,
      formExpressionType: FormExpressionTypeEnum.InsideForm, isActive: true,
    },
    {
      id: 'unsupported', source: {}, expressionText: 'true',
      targetType: ExpressionTargetsEnum.Question, targetKey: 'question-2',
      actionType: ExpressionActionsEnum.MakeRequired,
      formExpressionType: FormExpressionTypeEnum.InsideForm, isActive: true,
    },
  ],
};
const evaluation = {
  surveyId: 'tracking', formulaResults: [], globalVariableValues: [], diagnostics: [], isValid: true,
  proposedActions: [
    {
      expressionId: 'hide-id', formulaId: 'hide-id',
      actionType: ExpressionActionsEnum.Hide, targetType: ExpressionTargetsEnum.Question,
      targetKey: 'question-1', formExpressionType: FormExpressionTypeEnum.InsideForm,
      value: true, conditionMet: true,
    },
    {
      expressionId: 'unsupported', formulaId: 'unsupported',
      actionType: ExpressionActionsEnum.MakeRequired, targetType: ExpressionTargetsEnum.Question,
      targetKey: 'question-2', formExpressionType: FormExpressionTypeEnum.InsideForm,
      value: true, conditionMet: true,
    },
  ],
} as unknown as SurveyFullEvaluationResult;
const metadata = {
  formGuid: 'form-guid', pollUniqueId: 'poll-id', formUniqueId: 'form-id',
  tenantId: 42, identificationCode: 1234, voterSequantialUniqueId: 'voter-id',
  trackingCode: 'tracking-code',
};

describe('ExpressionTracker payload', () => {
  it('serializes only the archived tracked actions and preserves the expression replacement', () => {
    expect(buildExpressionTrackingPayload(definition, evaluation, metadata)).toEqual({
      formReservedGuid: 'form-guid',
      trackExpressionDetails: [{
        expressionUniqueId: 'hide-source',
        targetKey: 'question-1',
        targetType: ExpressionTargetsEnum.Question,
        actionType: ExpressionActionsEnum.Hide,
        expressionText: 'Q1 > 1',
        expressionResult: 'true',
        expressionReplacedText: 'answer > 1',
      }],
      identificationCode: 1234,
      dynamicDataCode: undefined,
      pollUniqueId: 'poll-id',
      formUniqueId: 'form-id',
      userUniqueId: undefined,
      voterSequantialUniqueId: 'voter-id',
      trackingCode: 'tracking-code',
      tenantId: 42,
    });
  });

  it('does not send an empty tracking payload or incomplete poll metadata', () => {
    expect(buildExpressionTrackingPayload(definition, {
      ...evaluation, proposedActions: [],
    } as unknown as SurveyFullEvaluationResult, metadata)).toBeUndefined();
    expect(buildExpressionTrackingPayload(definition, evaluation, {
      ...metadata, tenantId: Number.NaN,
    })).toBeUndefined();
  });
});
