import { ExpressionActionsEnum, type ExpressionTargetsEnum } from '@service-proxies/models';
import type { SurveyDefinition } from '../definition/definition.types';
import type { SurveyFullEvaluationResult } from '../definition/full-evaluator';

export interface ExpressionTrackingMetadata {
  readonly formGuid: string;
  readonly pollUniqueId: string;
  readonly formUniqueId: string;
  readonly tenantId: number;
  readonly identificationCode?: number;
  readonly userUniqueId?: string;
  readonly voterSequantialUniqueId?: string;
  readonly trackingCode?: string | null;
}
export interface ExpressionTrackingDetail {
  readonly expressionUniqueId: string;
  readonly targetKey?: string | null;
  readonly targetType: ExpressionTargetsEnum;
  readonly actionType: ExpressionActionsEnum;
  readonly expressionText: string;
  readonly expressionResult: string;
  readonly expressionReplacedText?: string;
}
export interface ExpressionTrackingPayload {
  readonly formReservedGuid: string;
  readonly trackExpressionDetails: readonly ExpressionTrackingDetail[];
  readonly identificationCode?: number;
  readonly dynamicDataCode?: string;
  readonly pollUniqueId: string;
  readonly formUniqueId: string;
  readonly userUniqueId?: string;
  readonly voterSequantialUniqueId?: string;
  readonly trackingCode?: string | null;
  readonly tenantId: number;
}

const TRACKED_ACTIONS = new Set<ExpressionActionsEnum>([
  ExpressionActionsEnum.Hide,
  ExpressionActionsEnum.Show,
  ExpressionActionsEnum.EndForm,
  ExpressionActionsEnum.SubmitForm,
  ExpressionActionsEnum.SetValid,
  ExpressionActionsEnum.SetInvalid,
]);

/** Builds the exact legacy ExpressionTracker payload from the canonical evaluation snapshot. */
export function buildExpressionTrackingPayload(
  definition: SurveyDefinition,
  evaluation: SurveyFullEvaluationResult,
  metadata: ExpressionTrackingMetadata,
): ExpressionTrackingPayload | undefined {
  if (!metadata.formGuid.trim() || !metadata.pollUniqueId.trim() ||
      !metadata.formUniqueId.trim() || !Number.isFinite(metadata.tenantId)) return undefined;

  const details: ExpressionTrackingDetail[] = [];
  for (const action of evaluation.proposedActions) {
    if (!action.actionType || !TRACKED_ACTIONS.has(action.actionType) || !action.targetType) continue;
    const expression = definition.expressions.find(item =>
      item.id === action.expressionId || item.sourceId === action.expressionId ||
      item.id === action.formulaId || item.sourceId === action.formulaId,
    );
    if (!expression) continue;
    const replacedText = expression.source['expressionReplacedText'];
    details.push(Object.freeze({
      expressionUniqueId: expression.sourceId ?? expression.id,
      targetKey: action.targetKey ?? expression.targetKey,
      targetType: action.targetType,
      actionType: action.actionType,
      expressionText: expression.expressionText,
      expressionResult: serializeExpressionResult(action.value),
      ...(typeof replacedText === 'string' ? { expressionReplacedText: replacedText } : {}),
    }));
  }
  if (details.length === 0) return undefined;

  return Object.freeze({
    formReservedGuid: metadata.formGuid,
    trackExpressionDetails: Object.freeze(details),
    identificationCode: metadata.identificationCode,
    dynamicDataCode: undefined,
    pollUniqueId: metadata.pollUniqueId,
    formUniqueId: metadata.formUniqueId,
    userUniqueId: metadata.userUniqueId,
    voterSequantialUniqueId: metadata.voterSequantialUniqueId,
    trackingCode: metadata.trackingCode,
    tenantId: metadata.tenantId,
  });
}

function serializeExpressionResult(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
}
