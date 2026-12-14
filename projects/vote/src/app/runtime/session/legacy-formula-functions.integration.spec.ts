import { TestBed } from '@angular/core/testing';
import { FormulaEngineService } from 'ngx-exp-parser';
import {
  GetAllFormDetailForViewOutputDto,
  GetFormGlobalVariableDto,
} from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import { buildSurveyDependencyGraph } from '../definition/dependency-graph';
import { compileSurveyDefinition } from '../definition/definition.compiler';
import { compileSurveyExpressions } from '../definition/expression.compiler';
import { createSurveyLoopRuntime } from '../flow/loop-runtime';
import { createSurveyFormulaEvaluator } from './concrete-runtime-projector';
import { createInitialAnswerState } from '../state/answer-state.reducer';

describe('legacy formula functions through the production evaluator', () => {
  it('registers and executes every archived custom function in a compiled survey formula', () => {
    TestBed.configureTestingModule({ providers: [FormulaEngineService] });
    const engine = TestBed.inject(FormulaEngineService);
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'legacy-functions-production-evaluator',
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueId: 'custom-functions',
          uniqueIdPerForm: 'custom-functions',
          title: 'CustomFunctionsWork',
          expression: [
            'endsWith("pendargan", "gan")',
            'startsWith("pendargan", "pen")',
            'contains("pendargan", "dar")',
            'avgWeakData(1, 2, 1, 6, 2) === 4.67',
            'avgWeakData(0, 5, -2, 9, 1) === 1',
            'avgWeakData(1, \\"2\\", \\"3\\") === 2',
            'random(10, "stable-key") === random(100, "stable-key")',
          ].join(' && '),
          isActive: true,
        }),
      ],
    }));

    const expressions = compileSurveyExpressions(definition, engine);
    expect(expressions.isValid, JSON.stringify(expressions.diagnostics)).toBe(true);
    const graph = buildSurveyDependencyGraph(definition, expressions);
    expect(graph.isValid, JSON.stringify(graph.diagnostics)).toBe(true);

    const answers = createInitialAnswerState(definition.definition);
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

    expect(result.isValid, JSON.stringify(result.diagnostics)).toBe(true);
    expect(result.globalVariableValues).toEqual([
      { id: 'custom-functions', value: true },
    ]);
    expect(result.formulaResults).toHaveLength(1);
    expect(result.formulaResults[0]).toMatchObject({
      kind: 'global-variable',
      sourceId: 'custom-functions',
      success: true,
      value: true,
    });
  });
});
