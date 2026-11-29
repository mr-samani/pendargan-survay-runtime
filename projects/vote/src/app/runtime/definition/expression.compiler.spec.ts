import type { FormulaEngineService } from 'ngx-exp-parser';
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
import { cleanUpLegacyFormula } from '../session/legacy-formula-normalizer';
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

describe('compileSurveyExpressions', () => {
  it('registers expressions and preserves target/action metadata and dependencies', () => {
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id,
      expression,
      isValid: true,
      isVolatile: expression.includes('NOW'),
      dependencies: new Set(
        expression.includes('customer.active')
          ? ['customer.active', 'total']
          : expression.includes('price')
            ? ['price', 'quantity']
            : ['fn:NOW'],
      ),
    }));
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;

    const result = compileSurveyExpressions(createDefinition(), engine);

    expect(result.isValid).toBe(true);
    expect(registerFormula).toHaveBeenCalledTimes(3);
    expect(registerFormula.mock.calls[0][1]).toBe(cleanUpLegacyFormula('customer.active && total > 0'));
    expect(registerFormula.mock.calls[2][1]).toBe(cleanUpLegacyFormula('price * quantity'));
    expect(result.expressions[0].expressionText).toBe(cleanUpLegacyFormula('customer.active && total > 0'));
    expect(result.globalVariables[0].expression).toBe(cleanUpLegacyFormula('price * quantity'));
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

  it('normalizes legacy syntax before registering both action and global-variable formulas', () => {
    const registerFormula = vi.fn((id: string, expression: string) => ({
      id, expression, isValid: true, isVolatile: false, dependencies: new Set<string>(),
    }));
    const engine = { registerFormula } as unknown as Pick<FormulaEngineService, 'registerFormula'>;
    const definition = compileSurveyDefinition(new GetAllFormDetailForViewOutputDto({
      formGuid: 'legacy-normalize',
      formExpressions: [new GetFormExpressionDto({
        uniqueId: 'legacy-action', expressionText: '@Q1.Number>=10&&@Q2.Number<20', isActive: true,
      })],
      formGlobalVariables: [new GetFormGlobalVariableDto({
        uniqueId: 'legacy-variable', title: 'Total', expression: '@Q1.Number+1', isActive: true,
      })],
    }));
    const result = compileSurveyExpressions(definition, engine);
    expect(registerFormula.mock.calls[0][1]).toBe(cleanUpLegacyFormula('@Q1.Number>=10&&@Q2.Number<20'));
    expect(registerFormula.mock.calls[1][1]).toBe(cleanUpLegacyFormula('@Q1.Number+1'));
    expect(result.expressions[0].expressionText).toBe(registerFormula.mock.calls[0][1]);
    expect(result.globalVariables[0].expression).toBe(registerFormula.mock.calls[1][1]);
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
