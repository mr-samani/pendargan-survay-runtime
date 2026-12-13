import type { FormulaEngineService } from 'ngx-exp-parser';
import type { SurveyDependencyGraph } from '../definition/dependency-graph';
import type { SurveyDefinition, DefinitionDiagnostic } from '../definition/definition.types';
import type { SurveyExpressionCompilation } from '../definition/expression.compiler';
import { evaluateSurveyFully, type SurveyFullEvaluationResult } from '../definition/full-evaluator';
import { applySurveyActionTransaction, type ActionConflictPolicy } from '../actions/action-transaction';
import { resolveSurveyVisibility, type SurveyVisibilityResult } from '../visibility/visibility-engine';
import { validateSurveyAnswers, type SurveyValidationOptions } from '../validation/validation-engine';
import { buildSurveyFlow, type SurveyFlowMode } from '../flow/flow-engine';
import type { SurveyLoopRuntimeSnapshot } from '../flow/loop-runtime';
import { applyAnswerCommands } from '../state/answer-state.reducer';
import type { AnswerStateSnapshot } from '../state/answer-state.types';
import { createLegacyQuestionVariableIndex } from './legacy-question-variable-index';
import {
  createLegacyFormulaAnswerStates,
  replaceLegacyFormulaPipeline,
  splitLegacyFormulaVariables,
  type LegacyFormulaEnvironment,
  type LegacyFormulaVisibility,
} from './legacy-formula-compatibility';
import { resolveLegacyDynamicFilterTemplates, type LegacyDynamicFilterUpdate } from './legacy-dynamic-filter';
import { buildLegacyQuestionExecutionPlan, flattenLegacyQuestionExecutionPlan, type LegacyQuestionExecutionPlan } from './legacy-question-execution-plan';
import {
  applyLegacyGlobalVariableEffectBatchToState,
  buildLegacyGlobalVariableEffectBatch,
  EMPTY_LEGACY_GLOBAL_VARIABLE_RUNTIME_STATE,
  mergeLegacyGlobalVariableEffectBatches,
  type LegacyGlobalVariableRuntimeState,
} from './legacy-global-variable-dispatcher';
import type { SurveyRuntimeSessionProjection, SurveyRuntimeSessionProjector } from './runtime-session';

export interface SurveyFormulaEvaluationContext {
  readonly definition: SurveyDefinition;
  readonly graph: SurveyDependencyGraph;
  readonly expressions: SurveyExpressionCompilation;
  readonly answers: AnswerStateSnapshot;
  readonly loops: SurveyLoopRuntimeSnapshot;
  readonly instanceId: string;
  readonly loopVariables: Readonly<Record<string, string>>;
  readonly executionPlan?: LegacyQuestionExecutionPlan;
  /** Visibility produced by the previous action pass for legacy answer-state tokens. */
  readonly legacyFormulaVisibility?: LegacyFormulaVisibility;
}
export type SurveyFormulaEvaluator = (context: SurveyFormulaEvaluationContext) => SurveyFullEvaluationResult;
export type SurveyFormulaScopeFactory = (context: SurveyFormulaEvaluationContext) => object;

/** Binds the standard full evaluator to an engine and an application-owned answer scope factory. */
export function createSurveyFormulaEvaluator(
  engine: Pick<FormulaEngineService, 'evaluateExpression' | 'setVariable' | 'deleteVariable' | 'variables'>,
  createScope: SurveyFormulaScopeFactory,
  createLegacyEnvironment?: (context: SurveyFormulaEvaluationContext) => LegacyFormulaEnvironment,
): SurveyFormulaEvaluator {
  let cachedPlan: LegacyQuestionExecutionPlan | undefined;
  let cachedNodeIds: readonly string[] | undefined;
  return (context) => {
    const plan = context.executionPlan;
    let executionNodeIds: readonly string[] | undefined;
    if (plan?.surveyId === context.definition.id) {
      if (plan !== cachedPlan) {
        cachedPlan = plan;
        cachedNodeIds = flattenLegacyQuestionExecutionPlan(plan);
      }
      executionNodeIds = cachedNodeIds;
    }

    // Legacy formulas reference flat answer tokens such as @Q123.Text and
    // [%Amount%]. Project those tokens from the same immutable answer instance
    // before evaluation; modern namespaced scope expressions pass through intact.
    const legacyEnvironment = createLegacyEnvironment?.(context) ?? {};
    const legacyAnswerStates = createLegacyFormulaAnswerStates(context, {
      ...legacyEnvironment,
      visibility: context.legacyFormulaVisibility,
    }).answerStates;
    const externalGlobalVariables = legacyEnvironment.globalVariables ?? [];
    const availableExternalVariableTokens = new Set(
      externalGlobalVariables.map((variable) => '[%' + variable.title + '%]'),
    );
    const compatibilityEngine = {
      evaluateExpression: (expression: string, scope: object) => {
        const variables = splitLegacyFormulaVariables(expression);
        const globalVariables = [
          ...context.expressions.globalVariables
            .filter((variable) => variable.isActive)
            .map((variable) => ({
            title: variable.title,
            result: engine.variables().get(variable.title)?.value ?? null,
          })),
          ...externalGlobalVariables,
        ];
        const resolved = replaceLegacyFormulaPipeline(
          expression, variables, legacyAnswerStates, globalVariables,
        );
        return engine.evaluateExpression(resolved.formula, scope);
      },
      setVariable: engine.setVariable.bind(engine),
      deleteVariable: engine.deleteVariable.bind(engine),
      variables: engine.variables.bind(engine),
    };

    const evaluation = evaluateSurveyFully(
      context.graph, context.expressions, compatibilityEngine, createScope(context), executionNodeIds,
      availableExternalVariableTokens,
    );
    return externalGlobalVariables.length
      ? Object.freeze({
          ...evaluation,
          externalGlobalVariables: Object.freeze([...externalGlobalVariables]),
        })
      : evaluation;
  };
}

export interface ConcreteSurveyRuntimeProjectorOptions {
  readonly evaluate: SurveyFormulaEvaluator;
  readonly mode?: SurveyFlowMode;
  readonly maxActionPasses?: number;
  readonly conflictPolicy?: ActionConflictPolicy;
  readonly validation?: SurveyValidationOptions;
}
export interface ConcreteSurveyRuntimeProjection extends SurveyRuntimeSessionProjection {
  readonly answerState: AnswerStateSnapshot;
  readonly diagnostics: readonly DefinitionDiagnostic[];
  readonly isStable: boolean;
  readonly legacyExecutionPlan?: LegacyQuestionExecutionPlan;
  readonly dynamicFilterUpdates: readonly LegacyDynamicFilterUpdate[];
}

/**
 * Coordinates formula evaluation and pure runtime projections.
 * The formula evaluator is injected so the application controls parser scope creation;
 * action reconciliation and bounded fixed-point iteration remain owned here.
 */
export class ConcreteSurveyRuntimeProjector implements SurveyRuntimeSessionProjector {
  private readonly maxActionPasses: number;
  private readonly mode: SurveyFlowMode;
  private cachedDefinition?: SurveyDefinition;
  private questionVariableIndex?: ReturnType<typeof createLegacyQuestionVariableIndex>;
  private legacyExecutionPlan?: LegacyQuestionExecutionPlan;

  constructor(
    private readonly graph: SurveyDependencyGraph,
    private readonly expressions: SurveyExpressionCompilation,
    private readonly options: ConcreteSurveyRuntimeProjectorOptions,
  ) {
    this.maxActionPasses = options.maxActionPasses ?? 8;
    this.mode = options.mode ?? 'section';
    if (!Number.isInteger(this.maxActionPasses) || this.maxActionPasses < 1 || this.maxActionPasses > 64) {
      throw new RangeError('maxActionPasses must be an integer between 1 and 64.');
    }
  }

  project(
    definition: SurveyDefinition,
    initialAnswers: AnswerStateSnapshot,
    loops: SurveyLoopRuntimeSnapshot,
    activeInstanceId: string,
    previousGlobalVariableValues: Readonly<Record<string, unknown>> = Object.freeze({}),
    previousLegacyRuntimeState: LegacyGlobalVariableRuntimeState = EMPTY_LEGACY_GLOBAL_VARIABLE_RUNTIME_STATE,
  ): ConcreteSurveyRuntimeProjection {
    // Definition, dependency graph and expressions are immutable for a runtime
    // survey session. Cache their derived indexes across every answer projection.
    if (this.cachedDefinition !== definition) {
      this.cachedDefinition = definition;
      this.questionVariableIndex = createLegacyQuestionVariableIndex(definition);
      this.legacyExecutionPlan = buildLegacyQuestionExecutionPlan(definition, this.expressions, this.graph);
    }

    if (this.graph.surveyId !== definition.id || this.expressions.surveyId !== definition.id ||
        initialAnswers.surveyId !== definition.id || loops.surveyId !== definition.id) {
      return this.failure(definition, initialAnswers, activeInstanceId, 'PROJECTOR_SURVEY_MISMATCH',
        'Definition, graph, expression compilation, answers, and loops must belong to the same survey.');
    }
    if (!initialAnswers.instances[activeInstanceId]) {
      return this.failure(definition, initialAnswers, activeInstanceId, 'PROJECTOR_INSTANCE_UNKNOWN',
        'The active answer instance does not exist.');
    }
    if (!this.graph.isValid || !this.expressions.isValid) {
      return this.failure(definition, initialAnswers, activeInstanceId, 'PROJECTOR_DEFINITION_INVALID',
        'The dependency graph or expression compilation contains errors.');
    }

    let answers = initialAnswers;
    let knownGlobalVariableValues: Readonly<Record<string, unknown>> = previousGlobalVariableValues;
    let legacyRuntimeState = previousLegacyRuntimeState;
    const legacyEffectBatches = [] as ReturnType<typeof buildLegacyGlobalVariableEffectBatch>[];
    const activeQuestionIds = new Set(Object.keys(initialAnswers.instances[activeInstanceId]));
    const activeLoop = findActiveLoop(loops, activeInstanceId);
    const seenStates = new Set<string>();
    let legacyFormulaVisibility: LegacyFormulaVisibility | undefined;
    for (let pass = 0; pass < this.maxActionPasses; pass++) {
      const signature = answerStateSignature(answers, activeInstanceId);
      if (seenStates.has(signature)) {
        return this.failure(definition, answers, activeInstanceId, 'ACTION_RECALCULATION_CYCLE',
          'Answer-changing actions returned to a previously observed answer state.');
      }
      seenStates.add(signature);

      let evaluation: SurveyFullEvaluationResult;
      try {
        evaluation = this.options.evaluate({
          definition, graph: this.graph, expressions: this.expressions, answers, loops,
          instanceId: activeInstanceId,
          loopVariables: activeLoop?.variables ?? Object.freeze({}),
          executionPlan: this.legacyExecutionPlan!,
          legacyFormulaVisibility,
        });
      } catch (error) {
        return this.failure(definition, answers, activeInstanceId, 'FORMULA_EVALUATOR_THROWN',
          error instanceof Error ? error.message : 'The formula evaluator threw an unknown error.');
      }
      if (evaluation.surveyId !== definition.id) {
        return this.failure(definition, answers, activeInstanceId, 'PROJECTOR_EVALUATION_SURVEY_MISMATCH',
          'The formula evaluator returned a result for a different survey.');
      }

      if (!evaluation.isValid) {
        const errors = evaluation.diagnostics.filter((item) => item.severity === 'error');
        return this.failureWithDiagnostics(definition, answers, activeInstanceId, errors.length ? errors : [{
          code: 'FORMULA_EVALUATION_INVALID', severity: 'error', path: activeInstanceId,
          message: 'Formula evaluation reported an invalid result.',
        }]);
      }

      const globalVariableBatch = buildLegacyGlobalVariableEffectBatch(
        definition,
        this.questionVariableIndex!,
        evaluation.globalVariableValues,
        knownGlobalVariableValues,
        activeInstanceId,
        false,
        activeQuestionIds,
        legacyRuntimeState,
      );
      legacyEffectBatches.push(globalVariableBatch);
      legacyRuntimeState = applyLegacyGlobalVariableEffectBatchToState(
        legacyRuntimeState, globalVariableBatch,
      );
      knownGlobalVariableValues = toGlobalVariableValueRecord(evaluation);

      if (globalVariableBatch.answerCommands.length) {
        const globalAnswerResult = applyAnswerCommands(
          definition, answers, globalVariableBatch.answerCommands,
        );
        if (!globalAnswerResult.applied) {
          return this.failureWithDiagnostics(definition, answers, activeInstanceId,
            globalAnswerResult.diagnostics.map((item) => ({
              code: item.code, severity: item.severity, path: item.path, message: item.message,
            })));
        }
        if (globalAnswerResult.changedAnswers.length) {
          answers = globalAnswerResult.state;
          continue;
        }
      }

      const transaction = applySurveyActionTransaction(
        definition, answers, activeInstanceId, evaluation.proposedActions,
        { conflictPolicy: this.options.conflictPolicy ?? 'reject' },
      );
      const nextVisibility = resolveSurveyVisibility(definition, this.expressions, evaluation);
      if (!transaction.answerResult.applied) {
        return this.failureWithDiagnostics(definition, answers, activeInstanceId,
          transaction.resolution.diagnostics.map((item) => ({
            code: item.code, severity: item.severity, path: item.path, message: item.message,
          })));
      }
      if (transaction.answerResult.changedAnswers.length) {
        legacyFormulaVisibility = toLegacyFormulaVisibility(nextVisibility);
        answers = transaction.answerResult.state;
        continue;
      }

      const visibility = nextVisibility;
      const dynamicFilterResolution = evaluation.dynamicFilterTemplates?.length
        ? resolveLegacyDynamicFilterTemplates(
          definition,
          evaluation.dynamicFilterTemplates,
          createLegacyFormulaAnswerStates({
            definition,
            graph: this.graph,
            expressions: this.expressions,
            answers,
            loops,
            instanceId: activeInstanceId,
            loopVariables: activeLoop?.variables ?? Object.freeze({}),
          }, {
            visibility: {
              questionVisibility: Object.fromEntries(visibility.questions
                .filter((item) => typeof item.isVisible === 'boolean')
                .map((item) => [item.questionId, item.isVisible as boolean])),
              optionVisibility: Object.fromEntries(visibility.questions.flatMap((item) =>
                item.options.filter((option) => typeof option.isVisible === 'boolean')
                  .map((option) => [option.optionId, option.isVisible as boolean]))),
            },
          }).answerStates,
          evaluation.globalVariableValues,
          evaluation.formulaResults,
          definition.globalVariables,
          evaluation.externalGlobalVariables,
        )
        : { updates: Object.freeze([]), diagnostics: Object.freeze([]) };
      const validation = validateSurveyAnswers(
        definition, answers, visibility, activeInstanceId, this.options.validation,
      );
      const flow = buildSurveyFlow(definition, visibility, { mode: this.mode, loopRuntime: loops });
      const diagnostics: DefinitionDiagnostic[] = [
        ...evaluation.diagnostics, ...visibility.diagnostics,
        ...this.legacyExecutionPlan!.diagnostics.map((item) => ({
          code: item.code, severity: 'warning' as const, path: item.path, message: item.message,
        })),
        ...dynamicFilterResolution.diagnostics.map((item) => ({
          code: item.code, severity: 'warning' as const, path: item.path, message: item.message,
        })),
        ...visibility.unhandledActions.map((item) => ({
          code: 'RUNTIME_ACTION_UNHANDLED', severity: 'warning' as const, path: item.expressionId,
          message: 'This action type or target is not handled by the current runtime projector.',
        })),
        ...flow.diagnostics.map((item) => ({
          code: item.code, severity: item.severity, path: item.path, message: item.message,
        })),
      ];
      return Object.freeze({
        surveyId: definition.id, answerState: answers, evaluation, visibility, validation, flow,
        diagnostics: Object.freeze([
          ...diagnostics.map((item) => Object.freeze({ ...item })),
          ...this.questionVariableIndex!.diagnostics.map((item) => Object.freeze({
            code: item.code, severity: 'warning' as const, path: item.path, message: item.message,
          })),
        ]),
        legacyRuntimeState,
        legacyGlobalVariableEffects: mergeLegacyGlobalVariableEffectBatches(legacyEffectBatches),
        legacyExecutionPlan: this.legacyExecutionPlan,
        dynamicFilterUpdates: dynamicFilterResolution.updates,
        isStable: true,
      });
    }
    return this.failure(definition, answers, activeInstanceId, 'ACTION_RECALCULATION_LIMIT',
      'Answer-changing actions did not reach a stable state within ' + this.maxActionPasses + ' passes.');
  }

  private failure(
    definition: SurveyDefinition, answers: AnswerStateSnapshot, instanceId: string, code: string, message: string,
  ): ConcreteSurveyRuntimeProjection {
    return this.failureWithDiagnostics(definition, answers, instanceId, [{
      code, severity: 'error', path: instanceId, message,
    }]);
  }

  private failureWithDiagnostics(
    definition: SurveyDefinition, answers: AnswerStateSnapshot, instanceId: string,
    diagnostics: readonly DefinitionDiagnostic[],
  ): ConcreteSurveyRuntimeProjection {
    const evaluation: SurveyFullEvaluationResult = Object.freeze({
      surveyId: definition.id, formulaResults: Object.freeze([]), globalVariableValues: Object.freeze([]),
      proposedActions: Object.freeze([]), diagnostics: Object.freeze([...diagnostics]), isValid: false,
    });
    const visibility = resolveSurveyVisibility(definition, this.expressions, evaluation);
    const validation = validateSurveyAnswers(definition, answers, visibility, instanceId);
    const flow = buildSurveyFlow(definition, visibility, { mode: this.mode });
    return Object.freeze({
      surveyId: definition.id, answerState: answers, evaluation, visibility, validation, flow,
      diagnostics: Object.freeze(diagnostics.map((item) => Object.freeze({ ...item }))),
      isStable: false,
      legacyExecutionPlan: this.legacyExecutionPlan,
      dynamicFilterUpdates: Object.freeze([]),
    });
  }
}



function toLegacyFormulaVisibility(visibility: SurveyVisibilityResult): LegacyFormulaVisibility {
  const questionVisibility: Record<string, boolean> = Object.create(null);
  const optionVisibility: Record<string, boolean> = Object.create(null);
  for (const question of visibility.questions) {
    if (typeof question.isVisible === 'boolean') {
      questionVisibility[question.questionId] = question.isVisible;
    }
    for (const option of question.options) {
      if (typeof option.isVisible === 'boolean') {
        optionVisibility[option.optionId] = option.isVisible;
      }
    }
  }
  return Object.freeze({
    questionVisibility: Object.freeze(questionVisibility),
    optionVisibility: Object.freeze(optionVisibility),
  });
}

function toGlobalVariableValueRecord(
  evaluation: SurveyFullEvaluationResult,
): Readonly<Record<string, unknown>> {
  const values: Record<string, unknown> = Object.create(null);
  for (const item of evaluation.globalVariableValues) values[item.id] = item.value;
  return Object.freeze(values);
}

function findActiveLoop(
  loops: SurveyLoopRuntimeSnapshot, instanceId: string,
): { readonly variables: Readonly<Record<string, string>> } | undefined {
  for (const section of Object.values(loops.sections)) {
    const iteration = section.iterations.find((item) =>
      item.answerInstanceId === instanceId && item.iterationIndex === section.currentIterationIndex);
    if (iteration) return iteration;
  }
  return undefined;
}
function answerStateSignature(state: AnswerStateSnapshot, instanceId: string): string {
  const instance = state.instances[instanceId] ?? {};
  return JSON.stringify(Object.keys(instance).sort().map((questionId) => {
    const answer = instance[questionId];
    return [questionId, answer.value, [...answer.selectedOptionIds]];
  }));
}
