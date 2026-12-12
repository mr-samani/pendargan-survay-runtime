import { FormulaEngineService } from 'ngx-exp-parser';
import { TestBed } from '@angular/core/testing';
import {
  ExpressionActionsEnum,
  ExpressionTargetsEnum,
  FormExpressionTypeEnum,
  GetAllFormDetailForViewOutputDto,
  GetFormExpressionDto,
  GetFormGlobalVariableDto,
  GetFormQuestionQuestionOptionDto,
} from '@service-proxies/models';
import { describe, expect, it, vi } from 'vitest';
import { compileSurveyDefinition } from './definition.compiler';
import { compileSurveyExpressions } from './expression.compiler';
import type { SurveyDefinitionCompilation } from './definition.types';

function createDefinition(): SurveyDefinitionCompilation {
  return compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
    formGuid: 'survey-a',
    formExpressions: [
      new GetFormExpressionDto({
        uniqueId: 'show-question',
        expressionText: 'customer.active && total > 0',
        actionType: ExpressionActionsEnum.Show,
        targetType: ExpressionTargetsEnum.Question,
        targetKey: 'question-a',
        formExpressionType: FormExpressionTypeEnum.InsideForm,
        isActive: true,
      }),
      new GetFormExpressionDto({
        uniqueId: 'hide-option',
        expressionText: 'NOW() > 0',
        actionType: ExpressionActionsEnum.Hide,
        targetType: ExpressionTargetsEnum.Answer,
        targetKey: 'option-a',
        formExpressionType: FormExpressionTypeEnum.InsideForm,
        isActive: false,
      }),
    ],
    formGlobalVariables: [
      new GetFormGlobalVariableDto({
        uniqueId: 'total-variable',
        title: 'Total',
        expression: 'price * quantity',
        isActive: true,
      }),
    ],
  }));
}

type FormulaRegistrarForTest = Pick<FormulaEngineService, 'registerFormula'> &
  Partial<Pick<FormulaEngineService, 'registerFunction'>>;

describe('compileSurveyExpressions', () => {
  it('registers expressions and preserves target/action metadata and dependencies', () => {
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: true,
      isVolatile: expression.includes('NOW'),
      dependencies: new Set(
        expression === 'customer.active && total > 0'
          ? ['customer.active', 'total']
          : expression === 'price * quantity'
            ? ['price', 'quantity']
            : ['fn:NOW'],
      ),
    }));
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;

    const result = compileSurveyExpressions(createDefinition(), engine);

    expect(result.isValid).toBe(true);
    expect(registerFormula).toHaveBeenCalledTimes(3);
    expect(result.expressions[0]).toMatchObject({
      id: 'show-question',
      actionType: ExpressionActionsEnum.Show,
      targetType: ExpressionTargetsEnum.Question,
      targetKey: 'question-a',
      isCompiled: true,
      dependencies: ['customer.active', 'total'],
    });
    expect(result.expressions[1]).toMatchObject({
      isActive: false,
      isVolatile: true,
      dependencies: ['fn:NOW'],
    });
    expect(result.globalVariables[0]).toMatchObject({
      id: 'total-variable',
      formulaId: 'survey-a::global-variable::total-variable',
      dependencies: ['price', 'quantity'],
    });
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.expressions[0].dependencies)).toBe(true);
  });

  it('registers legacy custom functions once before compiling formulas', () => {
    const registered = new Map<string, (args: unknown[]) => unknown>();
    const registerFunction = vi.fn((name: string, fn: (args: never[]) => unknown) => {
      registered.set(name.toLowerCase(), fn as (args: unknown[]) => unknown);
    });
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id, expression, isValid: true, isVolatile: false, dependencies: new Set<string>(),
    }));
    const engine = { registerFormula, registerFunction } as unknown as FormulaRegistrarForTest;

    compileSurveyExpressions(createDefinition(), engine);
    compileSurveyExpressions(createDefinition(), engine);

    expect(registerFunction).toHaveBeenCalledTimes(5);
    expect([...registered.keys()]).toEqual([
      'random', 'endswith', 'startswith', 'contains', 'avgweakdata',
    ]);
    expect(registered.get('endswith')!(['pendargan', 'gan'])).toBe(true);
    expect(registered.get('startswith')!(['pendargan', 'pen'])).toBe(true);
    expect(registered.get('contains')!(['pendargan', 'dar'])).toBe(true);
    expect(registered.get('avgweakdata')!([1, 2, 1, 6, 2])).toBe(4.67);
    expect(registered.get('random')!([10, 'stable-key'])).toBeGreaterThanOrEqual(0);
    expect(registerFormula).toHaveBeenCalledTimes(6);
  });

  it('evaluates archived custom functions through the actual FormulaEngineService parser', () => {
    TestBed.configureTestingModule({ providers: [FormulaEngineService] });
    const engine = TestBed.inject(FormulaEngineService);

    const result = compileSurveyExpressions(createDefinition(), engine);

    expect(result.isValid).toBe(true);
    expect(engine.eval('endsWith("pendargan", "gan")')).toBe(true);
    expect(engine.eval('startsWith("pendargan", "pen")')).toBe(true);
    expect(engine.eval('contains("pendargan", "dar")')).toBe(true);
    expect(engine.eval('avgWeakData(1, 2, 1, 6, 2)')).toBe(4.67);
    expect(engine.eval('random(10, "repeatable-key")')).toBe(
      engine.eval('random(100, "repeatable-key")'),
    );
  });

  it('evaluates safe legacy Math calls, nested properties and logical operators through the runtime parser', () => {
    TestBed.configureTestingModule({ providers: [FormulaEngineService] });
    const engine = TestBed.inject(FormulaEngineService);
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'safe-legacy-parser',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'safe-legacy-expression',
          expressionText: 'customer.profile.active && !customer.disabled && Math.random(10, "stable-key") === random(100, "stable-key") && total >= 2',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          targetKey: 'question-a',
          isActive: true,
        }),
      ],
    }));

    const compilation = compileSurveyExpressions(definition, engine);
    expect(compilation.isValid).toBe(true);
    expect(compilation.expressions[0].evaluationExpressionText).toBe(
      'customer.profile.active && ! customer.disabled && random ( 10, "stable-key" ) === random ( 100, "stable-key" ) && total >= 2',
    );

    const evaluation = engine.evaluateExpression(
      compilation.expressions[0].evaluationExpressionText!,
      {
        customer: { profile: { active: true }, disabled: false },
        total: 2,
      },
    );

    expect(evaluation.success, evaluation.error).toBe(true);
    expect(evaluation.value).toBe(true);
  });

  it('keeps Vote formula comparisons strictly typed', () => {
    TestBed.configureTestingModule({ providers: [FormulaEngineService] });
    const engine = TestBed.inject(FormulaEngineService);

    expect(engine.eval('1 === 1')).toBe(true);
    expect(engine.eval('1 === "1"')).toBe(false);
    expect(engine.eval('1 !== "1"')).toBe(true);
    expect(engine.eval('true === 1')).toBe(false);
    expect(engine.eval('true !== 1')).toBe(true);
  });
 
  it('normalizes archived equality syntax to strict operators before parser registration', () => {
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id, expression, isValid: true, isVolatile: false, dependencies: new Set<string>(),
    }));
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'strict-legacy-equality',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'legacy-equality',
          expressionText: '1 == "1" && true != 1 && total >= 2 && total <= 5',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          targetKey: 'question-a',
          formExpressionType: FormExpressionTypeEnum.InsideForm,
          isActive: true,
        }),
      ],
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueId: 'legacy-variable-equality',
          title: 'isSame',
          expression: 'value = "1"',
          isActive: true,
        }),
      ],
    }));

    const result = compileSurveyExpressions(definition, engine);

    expect(result.isValid).toBe(true);
    expect(registerFormula).toHaveBeenNthCalledWith(
      1,
      'strict-legacy-equality::expression::legacy-equality',
      '1 === "1" && true !== 1 && total >= 2 && total <= 5',
    );
    expect(registerFormula).toHaveBeenNthCalledWith(
      2,
      'strict-legacy-equality::global-variable::legacy-variable-equality',
      'value === "1"',
    );
    expect(result.expressions[0].expressionText)
      .toBe('1 == "1" && true != 1 && total >= 2 && total <= 5');
  });


  it('applies the archived cleanup pass before token dependency compilation', () => {
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: true,
      isVolatile: false,
      dependencies: new Set(
        expression.includes('@Qquestionfid.Text') ? ['@Qquestionfid.Text'] : [],
      ),
    }));
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'archived-cleanup-before-compile',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'compact-expression',
          expressionText: '@Qquestionfid.Text=="hello"&&total>=2',
          actionType: ExpressionActionsEnum.Show,
          targetType: ExpressionTargetsEnum.Question,
          targetKey: 'question-a',
          isActive: true,
        }),
        new GetFormExpressionDto({
          uniqueId: 'dynamic-filter',
          expressionText: 'Category eq @Qquestionfid.Text',
          targetType: ExpressionTargetsEnum.FilterDynamicAnswer,
          targetKey: 'question-b',
          isActive: true,
        }),
      ],
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueId: 'compact-variable',
          title: 'Compact',
          expression: '@Qquestionfid.Number+1',
          isActive: true,
        }),
      ],
    }));

    const result = compileSurveyExpressions(definition, {
      registerFormula,
    } as unknown as Pick<FormulaEngineService, 'registerFormula'>);

    expect(result.isValid).toBe(true);
    expect(result.expressions[0].evaluationExpressionText)
      .toBe('@Qquestionfid.Text === "hello" && total >= 2');
    expect(result.expressions[1].evaluationExpressionText)
      .toBe('Category eq @Qquestionfid.Text');
    expect(result.globalVariables[0].evaluationExpression)
      .toBe('@Qquestionfid.Number + 1');
    expect(result.expressions[0].dependencies).toContain('@Qquestionfid.Text');
    expect(registerFormula).toHaveBeenCalledTimes(2);
  });


  it('excludes archived generated dynamic-answer initial-value variables from formula evaluation', () => {
    const registerFormula = vi.fn();
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'generated-dynamic-answer-variable',
      formGlobalVariables: [
        new GetFormGlobalVariableDto({
          uniqueId: 'generated-initial-value',
          title: 'system_initialvalue_dynamicanswer_question123',
          expression: '1 + 1',
          isActive: true,
        }),
      ],
    }));

    const result = compileSurveyExpressions(definition, {
      registerFormula,
    } as unknown as Pick<FormulaEngineService, 'registerFormula'>);

    expect(result.isValid).toBe(true);
    expect(result.globalVariables[0]).toMatchObject({
      isActive: false,
      isCompiled: false,
      isValid: true,
    });
    expect(registerFormula).not.toHaveBeenCalled();
  });

  it('reports invalid active expressions as errors and inactive ones as warnings', () => {
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: false,
      error: 'Unexpected token',
      dependencies: new Set<string>(),
    }));
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;

    const result = compileSurveyExpressions(createDefinition(), engine);

    expect(result.isValid).toBe(false);
    expect(result.diagnostics.filter((item) => item.code === 'EXPRESSION_PARSE_FAILED')).toEqual([
      expect.objectContaining({ severity: 'error', path: 'formExpressions[0]' }),
      expect.objectContaining({ severity: 'warning', path: 'formExpressions[1]' }),
      expect.objectContaining({ severity: 'error', path: 'formGlobalVariables[0]' }),
    ]);
  });

  it('keeps dynamic-answer filters as text templates and extracts legacy references without parser registration', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'filter-template-survey',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'dynamic-filter',
          expressionText: "Category eq @Qq1.Text and Owner eq [%Customer%] and Record eq {{Qq2.Record.Data.code}}",
          targetType: ExpressionTargetsEnum.FilterDynamicAnswer,
          isActive: true,
        }),
      ],
    }));
    const registerFormula = vi.fn();
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;

    const result = compileSurveyExpressions(definition, engine);

    expect(result.isValid).toBe(true);
    expect(registerFormula).not.toHaveBeenCalled();
    expect(result.expressions[0]).toMatchObject({
      id: 'dynamic-filter',
      isDynamicFilterTemplate: true,
      isCompiled: true,
      dependencies: ['@Qq1.Text', '[%Customer%]', '{{Qq2.Record.Data.code}}'],
    });
  });

  it('does not register formulas when the definition has structural errors', () => {
    const invalid = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'invalid',
      formQuestions: [
        new GetFormQuestionQuestionOptionDto({ uniqueIdPerForm: 'q1' }),
      ],
    }));
    const registerFormula = vi.fn();
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;

    const result = compileSurveyExpressions(invalid, engine);

    expect(result.isValid).toBe(false);
    expect(registerFormula).not.toHaveBeenCalled();
    expect(result.expressions).toHaveLength(0);
  });

  it('does not register an empty inactive expression', () => {
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'survey-empty',
      formExpressions: [
        new GetFormExpressionDto({
          uniqueId: 'disabled-expression',
          expressionText: '',
          isActive: false,
        }),
      ],
    }));
    const registerFormula = vi.fn();
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;

    const result = compileSurveyExpressions(definition, engine);

    expect(result.isValid).toBe(true);
    expect(registerFormula).not.toHaveBeenCalled();
    expect(result.expressions[0]).toMatchObject({
      isCompiled: false,
      isValid: true,
      formulaId: undefined,
    });
  });
});
