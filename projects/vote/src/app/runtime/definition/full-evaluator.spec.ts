import { FormulaEngineService } from 'ngx-exp-parser';
import type { FormulaValue } from 'ngx-exp-parser';
import {
  ExpressionActionsEnum,
  ExpressionTargetsEnum,
  GetAllFormDetailForViewOutputDto,
  GetFormExpressionDto,
  GetFormGlobalVariableDto,
  GetFormQuestionQuestionOptionDto,
  GetQuestionOptionDto,
  FormQuestionTypesEnum,
} from '@service-proxies/models';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compileSurveyDefinition } from './definition.compiler';
import { buildSurveyDependencyGraph } from './dependency-graph';
import { compileSurveyExpressions } from './expression.compiler';
import { evaluateSurveyFully } from './full-evaluator';
import { createSurveyFormulaEvaluator } from '../session/concrete-runtime-projector';
import { createInitialAnswerState } from '../state/answer-state.reducer';
import { createSurveyLoopRuntime } from '../flow/loop-runtime';

function createRuntime(
  evaluate: (expression: string, variables: Map<string, { value: FormulaValue }>) => FormulaValue,
) {
  const variables = new Map<string, { name: string; value: FormulaValue; formulaId?: string }>();
  const evaluateExpression = vi.fn((expression: string) => ({
    success: true,
    value: evaluate(expression, variables),
    executionTime: 0.25,
  }));
  const setVariable = vi.fn((name: string, value: FormulaValue) => {
    variables.set(name, { name, value, formulaId: variables.get(name)?.formulaId });
  });
  const deleteVariable = vi.fn((name: string) => variables.delete(name));
  const engine = {
    evaluateExpression,
    setVariable,
    deleteVariable,
    variables: () => variables,
  } as unknown as Pick<
    FormulaEngineService,
    'evaluateExpression' | 'setVariable' | 'deleteVariable' | 'variables'
  >;
  return { engine, variables, evaluateExpression, setVariable, deleteVariable };
}

function createCompiledSurvey() {
  const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
    formGuid: 'evaluation-survey',
    formExpressions: [
      new GetFormExpressionDto({
        uniqueId: 'condition-expression',
        expressionText: 'condition-source',
        actionType: ExpressionActionsEnum.Show,
        targetType: ExpressionTargetsEnum.Question,
        targetKey: 'question-target',
        isActive: true,
      }),
    ],
    formGlobalVariables: [
      new GetFormGlobalVariableDto({
        uniqueIdPerForm: 'a',
        title: 'A',
        expression: 'variable-a-source',
        isActive: true,
      }),
      new GetFormGlobalVariableDto({
        uniqueIdPerForm: 'b',
        title: 'B',
        expression: 'variable-b-source',
        isActive: true,
      }),
    ],
  }));

  const registerFormula = vi.fn((id: string, expression: string) => ({
    id,
    expression,
    isValid: true,
    dependencies: new Set(
      expression === 'variable-b-source'
        ? ['[%a%]']
        : expression === 'condition-source'
          ? ['[%b%]']
          : [],
    ),
  }));
  const registrar = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;
  const expressions = compileSurveyExpressions(definition, registrar);
  const graph = buildSurveyDependencyGraph(definition, expressions);
  return { definition, expressions, graph };
}

describe('evaluateSurveyFully', () => {
  it('evaluates global variables in dependency order and returns actions without applying them', () => {
    const { expressions, graph } = createCompiledSurvey();
    const runtime = createRuntime((expression, variables) => {
      if (expression === 'variable-a-source') return 10;
      if (expression === 'variable-b-source') return Number(variables.get('a')?.value) + 5;
      if (expression === 'condition-source') return variables.get('b')?.value === 15;
      return null;
    });
    runtime.variables.set('a', { name: 'a', value: 999 });
    runtime.variables.set('b', { name: 'b', value: 888 });
    const scope = { untouched: true };

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, scope);

    expect(result.isValid).toBe(true);
    expect(result.globalVariableValues).toEqual([
      { id: 'a', value: 10 },
      { id: 'b', value: 15 },
    ]);
    expect(result.proposedActions).toHaveLength(1);
    expect(result.proposedActions[0]).toMatchObject({
      expressionId: 'condition-expression',
      actionType: ExpressionActionsEnum.Show,
      targetType: ExpressionTargetsEnum.Question,
      targetKey: 'question-target',
      value: true,
      conditionMet: true,
    });
    expect(runtime.evaluateExpression.mock.calls.map(([expression]) => expression)).toEqual([
      'variable-a-source',
      'variable-b-source',
      'condition-source',
    ]);
    expect(runtime.variables.get('a')?.value).toBe(999);
    expect(runtime.variables.get('b')?.value).toBe(888);
    expect(scope.untouched).toBe(true);
    expect(Object.isFrozen(result)).toBe(true);
  });

  it('executes repeated question-walk formula nodes in supplied dependency-aware order', () => {
    const { expressions, graph } = createCompiledSurvey();
    const runtime = createRuntime((expression, variables) => {
      if (expression === 'variable-a-source') return 10;
      if (expression === 'variable-b-source') return Number(variables.get('a')?.value) + 5;
      if (expression === 'condition-source') return variables.get('b')?.value === 15;
      return null;
    });
    const schedule = [
      'formula:evaluation-survey::global-variable::a',
      'formula:evaluation-survey::global-variable::b',
      'formula:evaluation-survey::expression::condition-expression',
      'formula:evaluation-survey::global-variable::b',
      'formula:evaluation-survey::expression::condition-expression',
    ];

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, {}, schedule);

    expect(runtime.evaluateExpression.mock.calls.map(([expression]) => expression)).toEqual([
      'variable-a-source',
      'variable-b-source',
      'condition-source',
      'variable-b-source',
      'condition-source',
    ]);
    expect(result.globalVariableValues).toEqual([
      { id: 'a', value: 10 },
      { id: 'b', value: 15 },
    ]);
    expect(result.formulaResults).toHaveLength(3);
    expect(result.proposedActions).toHaveLength(1);
  });

  it('evaluates the strict-normalized formula text rather than the archived loose source', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'strict-evaluator-survey',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'strict-evaluator-expression',
          expressionText: '1 == "1"',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          targetKey: 'question-target',
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id, expression, isValid: true, isVolatile: false, dependencies: new Set<string>(),
    }));
    const expressions = compileSurveyExpressions(definition, {
      registerFormula,
    } as unknown as Pick<FormulaEngineService, 'registerFormula'>);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    const runtime = createRuntime((expression) => expression === '1 === "1"');

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, {});

    expect(expressions.expressions[0].expressionText).toBe('1 == "1"');
    expect(expressions.expressions[0].evaluationExpressionText).toBe('1 === "1"');
    expect(runtime.evaluateExpression).toHaveBeenCalledWith('1 === "1"', {});
    expect(result.formulaResults[0].value).toBe(true);
  });

  it('resolves archived question and global-variable tokens through the production evaluator adapter', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'legacy-formula-evaluator-survey',
      formQuestions: [
        new GetFormQuestionQuestionOptionDto({
          uniqueIdPerForm: 'question-fid',
          questionType: FormQuestionTypesEnum.ShortText,
          isActive: true,
        }),
      ],
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'legacy-token-expression',
          expressionText: '@Qquestionfid.Text == "hello" && [%Amount%] > 1',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          targetKey: 'question-fid',
          isActive: true,
        }),
      ],
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueId: 'amount-variable',
          title: 'Amount',
          expression: '1 + 1',
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: true,
      isVolatile: false,
      dependencies: new Set(
        expression.includes('@Qquestionfid.Text')
          ? ['@Qquestionfid.Text', '[%Amount%]']
          : [],
      ),
    }));
    const expressions = compileSurveyExpressions(definition, {
      registerFormula,
    } as unknown as Pick<FormulaEngineService, 'registerFormula'>);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    const initial = createInitialAnswerState(definition.definition);
    const root = initial.instances['root'];
    const answers = Object.freeze({
      ...initial,
      instances: Object.freeze({
        ...initial.instances,
        root: Object.freeze({
          ...root,
          'question-fid': Object.freeze({
            ...root['question-fid'],
            value: 'hello',
          }),
        }),
      }),
    });
    const variables = new Map<string, { name: string; value: FormulaValue }>();
    const evaluateExpression = vi.fn((expression: string, _scope: object) => ({
      success: true,
      value: expression === '1 + 1'
        ? 2
        : expression.replace(/\s+/g, ' ').trim() === '"hello" === "hello" && 2 > 1',
      executionTime: 0.1,
    }));
    const setVariable = vi.fn((name: string, value: FormulaValue) => {
      variables.set(name, { name, value });
    });
    const deleteVariable = vi.fn((name: string) => variables.delete(name));
    const engine = {
      evaluateExpression,
      setVariable,
      deleteVariable,
      variables: () => variables,
    } as unknown as Pick<
      FormulaEngineService,
      'evaluateExpression' | 'setVariable' | 'deleteVariable' | 'variables'
    >;
    const evaluate = createSurveyFormulaEvaluator(engine, () => ({}));

    const result = evaluate({
      definition: definition.definition,
      graph,
      expressions,
      answers,
      loops: createSurveyLoopRuntime(definition.definition),
      instanceId: 'root',
      loopVariables: Object.freeze({}),
    });

    expect(result.isValid).toBe(true);
    expect(evaluateExpression).toHaveBeenNthCalledWith(1, '1 + 1', {});
    expect(evaluateExpression.mock.calls[1][0].replace(/\s+/g, ' ').trim())
      .toBe('"hello" === "hello" && 2 > 1');
    expect(evaluateExpression.mock.calls[1][1]).toEqual({});
    expect(result.globalVariableValues).toEqual([{ id: 'amount-variable', value: 2 }]);
    expect(result.proposedActions[0].conditionMet).toBe(true);
  });


  it('substitutes demographic, system and region values through the production formula evaluator', () => {
    const source = '@Demography.Data.age > 18 && @System.city == "Tehran" && @Region.UniqueId != ""';
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'legacy-host-environment-survey',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'host-environment-expression',
          expressionText: source,
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          targetKey: 'question-target',
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: true,
      isVolatile: false,
      dependencies: new Set([
        '@Demography.Data.age',
        '@System.city',
        '@Region.UniqueId',
      ]),
    }));
    const expressions = compileSurveyExpressions(definition, {
      registerFormula,
    } as unknown as Pick<FormulaEngineService, 'registerFormula'>);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    const evaluateExpression = vi.fn((expression: string, _scope: object) => ({
      success: true,
      value: expression.trim() === '25 > 18 && "Tehran" === "Tehran" && "a1b2" !== ""',
      executionTime: 0.1,
    }));
    const variables = new Map<string, { name: string; value: FormulaValue }>();
    const engine = {
      evaluateExpression,
      setVariable: (name: string, value: FormulaValue) => variables.set(name, { name, value }),
      deleteVariable: (name: string) => variables.delete(name),
      variables: () => variables,
    } as unknown as Pick<
      FormulaEngineService,
      'evaluateExpression' | 'setVariable' | 'deleteVariable' | 'variables'
    >;
    const evaluate = createSurveyFormulaEvaluator(
      engine,
      () => ({}),
      () => ({
        lastRegionChildId: 'a1-b2',
        demographyFields: [{ namespace: 'age', value: 25, isNumeric: true }],
        systemFields: [{ namespace: 'city', value: 'Tehran', isNumeric: false }],
      }),
    );
    const initial = createInitialAnswerState(definition.definition);

    const result = evaluate({
      definition: definition.definition,
      graph,
      expressions,
      answers: initial,
      loops: createSurveyLoopRuntime(definition.definition),
      instanceId: 'root',
      loopVariables: Object.freeze({}),
    });

    expect(result.isValid).toBe(true);
    expect(evaluateExpression.mock.calls[0][0].trim())
      .toBe('25 > 18 && "Tehran" === "Tehran" && "a1b2" !== ""');
    expect(evaluateExpression.mock.calls[0][1]).toEqual({});
    expect(result.proposedActions[0].conditionMet).toBe(true);
  });


  it('resolves explicitly supplied query-string globals without treating them as missing dependencies', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'query-global-variable-survey',
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueId: 'inactive-campaign',
          title: 'Campaign',
          expression: '"inactive"',
          isActive: false,
        }),
      ],
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'query-variable-expression',
          expressionText: '[%Campaign%] == "spring"',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          targetKey: 'question-target',
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: true,
      isVolatile: false,
      dependencies: new Set(['[%Campaign%]']),
    }));
    const expressions = compileSurveyExpressions(definition, {
      registerFormula,
    } as unknown as Pick<FormulaEngineService, 'registerFormula'>);
    const graph = buildSurveyDependencyGraph(definition, expressions, ['Campaign']);
    const evaluateExpression = vi.fn((expression: string, _scope: object) => ({
      success: true,
      value: expression.trim() === '"spring" === "spring"',
      executionTime: 0.1,
    }));
    const variables = new Map<string, { name: string; value: FormulaValue }>();
    const engine = {
      evaluateExpression,
      setVariable: (name: string, value: FormulaValue) => variables.set(name, { name, value }),
      deleteVariable: (name: string) => variables.delete(name),
      variables: () => variables,
    } as unknown as Pick<
      FormulaEngineService,
      'evaluateExpression' | 'setVariable' | 'deleteVariable' | 'variables'
    >;
    const evaluate = createSurveyFormulaEvaluator(
      engine,
      () => ({}),
      () => ({
        globalVariables: [{ title: 'Campaign', result: 'spring' }],
      }),
    );
    const initial = createInitialAnswerState(definition.definition);

    const result = evaluate({
      definition: definition.definition,
      graph,
      expressions,
      answers: initial,
      loops: createSurveyLoopRuntime(definition.definition),
      instanceId: 'root',
      loopVariables: Object.freeze({}),
    });

    expect(result.isValid).toBe(true);
    expect(evaluateExpression.mock.calls[0][0].trim()).toBe('"spring" === "spring"');
    expect(result.proposedActions[0].conditionMet).toBe(true);
  });

  it('does not coerce non-boolean action formula results to true', () => {
    const { expressions, graph } = createCompiledSurvey();
    const runtime = createRuntime((expression) => expression === 'condition-source' ? 1 : 10);

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, {});

    expect(result.isValid).toBe(true);
    expect(result.proposedActions).toHaveLength(1);
    expect(result.proposedActions[0]).toMatchObject({ value: 1, conditionMet: false });
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: 'FORMULA_ACTION_RESULT_NOT_BOOLEAN',
      severity: 'warning',
    }));
  });
  it('returns dynamic-answer filter templates without evaluating them as boolean actions', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'filter-evaluation-survey',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'filter-expression',
          expressionText: 'Category eq @Qq1.Text',
          targetType: ExpressionTargetsEnum.FilterDynamicAnswer,
          targetKey: 'dynamic-question-fid',
          formQuestionUniqueId: 'owner-question-id',
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn();
    const expressions = compileSurveyExpressions(definition, {
      registerFormula,
    } as unknown as Pick<FormulaEngineService, 'registerFormula'>);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    const runtime = createRuntime(() => {
      throw new Error('Filter templates must not reach the expression evaluator.');
    });

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, {});

    expect(result.isValid).toBe(true);
    expect(registerFormula).not.toHaveBeenCalled();
    expect(runtime.evaluateExpression).not.toHaveBeenCalled();
    expect(result.proposedActions).toEqual([]);
    expect(result.dynamicFilterTemplates).toEqual([expect.objectContaining({
      expressionId: 'filter-expression',
      targetKey: 'dynamic-question-fid',
      formQuestionUniqueId: 'owner-question-id',
      expressionText: 'Category eq @Qq1.Text',
      dependencies: ['@Qq1.Text'],
    })]);
  });

  it('blocks formulas that depend on a failed global variable', () => {
    const { expressions, graph } = createCompiledSurvey();
    const runtime = createRuntime((expression) => {
      if (expression === 'variable-a-source') return null;
      return 1;
    });
    runtime.evaluateExpression.mockImplementation((expression: string) => ({
      success: expression !== 'variable-a-source',
      value: expression === 'variable-a-source' ? null : 1,
      error: expression === 'variable-a-source' ? 'bad formula' : undefined,
      executionTime: 1,
    }));

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, {});

    expect(result.isValid).toBe(false);
    expect(runtime.evaluateExpression).toHaveBeenCalledTimes(1);
    expect(result.diagnostics.map((item) => item.code)).toContain('FORMULA_EVALUATION_FAILED');
    expect(result.diagnostics.map((item) => item.code)).toContain('FORMULA_DEPENDENCY_UNAVAILABLE');
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('evaluates legacy question references with the installed FormulaEngineService', () => {
    TestBed.configureTestingModule({});
    const engine = TestBed.inject(FormulaEngineService);
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'real-engine-survey',
      formQuestions: [
        new GetFormQuestionQuestionOptionDto({
          uniqueId: 'question-db-id',
          uniqueIdPerForm: 'q-1',
          questionType: FormQuestionTypesEnum.UniqueSelect,
          isActive: true,
          questionOptions: [
            new GetQuestionOptionDto({
              uniqueId: 'option-db-id',
              uniqueIdPerForm: 'a-1',
            }),
          ],
        }),
      ],
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'real-expression',
          expressionText: '@Qq1.Aa1 && [%threshold%] > 3',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          formQuestionUniqueId: 'question-db-id',
          isActive: true,
        }),
      ],
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueIdPerForm: 'threshold',
          title: 'Threshold',
          expression: '5',
          isActive: true,
        }),
      ],
    }));
    const expressions = compileSurveyExpressions(definition, engine);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    const scope = engine.createReactiveModel({
      '@Qq1': { Aa1: true },
    });

    const result = evaluateSurveyFully(graph, expressions, engine, scope);

    expect(result.isValid).toBe(true);
    expect(result.globalVariableValues).toEqual([{ id: 'threshold', value: 5 }]);
    expect(result.proposedActions).toHaveLength(1);
    expect(result.proposedActions[0].conditionMet).toBe(true);
    expect(engine.variables().get('threshold')?.value).toBe(null);
  });

  it('does not evaluate any formula when the dependency graph contains a cycle', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'cycle',
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueIdPerForm: 'a',
          title: 'A',
          expression: 'a-source',
          isActive: true,
        }),
        new GetFormGlobalVariableDto({
          uniqueIdPerForm: 'b',
          title: 'B',
          expression: 'b-source',
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: true,
      dependencies: new Set(expression === 'a-source' ? ['[%b%]'] : ['[%a%]']),
    }));
    const registrar = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;
    const expressions = compileSurveyExpressions(definition, registrar);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    const runtime = createRuntime(() => 1);

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, {});

    expect(result.isValid).toBe(false);
    expect(runtime.evaluateExpression).not.toHaveBeenCalled();
  });
  it('evaluates a global-variable reference using its legacy display title case-insensitively', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'title-alias-survey',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'title-alias-expression',
          expressionText: '[%CUSTOMER NAME%] === "Sara"',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          isActive: true,
        }),
      ],
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueId: 'customer-db-id',
          uniqueIdPerForm: 'customer-variable-id',
          title: 'Customer Name',
          expression: '"Sara"',
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id, expression, isValid: true,
      dependencies: new Set(expression.includes('CUSTOMER NAME') ? ['[%CUSTOMER NAME%]'] : []),
    }));
    const registrar = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;
    const expressions = compileSurveyExpressions(definition, registrar);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    const runtime = createRuntime((expression, variables) =>
      expression === '"Sara"' ? 'Sara' : variables.get('customer name')?.value === 'Sara',
    );

    const result = evaluateSurveyFully(graph, expressions, runtime.engine, {});

    expect(result.isValid).toBe(true);
    expect(result.globalVariableValues).toEqual([{ id: 'customer-variable-id', value: 'Sara' }]);
    expect(result.proposedActions[0]?.conditionMet).toBe(true);
    expect(runtime.evaluateExpression.mock.calls.map(([expression]) => expression)).toEqual([
      '"Sara"',
      '[%CUSTOMER NAME%] === "Sara"',
    ]);
  });

});
