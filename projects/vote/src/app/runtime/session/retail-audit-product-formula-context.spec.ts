import { FormQuestionTypesEnum } from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import type { SurveyDefinition } from '../definition/definition.types';
import { createInitialAnswerState } from '../state/answer-state.reducer';
import { createSurveyLoopRuntime } from '../flow/loop-runtime';
import type { SurveyFormulaEvaluationContext } from './concrete-runtime-projector';
import { createRetailAuditProductFormulaContext } from './retail-audit-product-formula-context';

const definition: SurveyDefinition = {
  id: 'retail-formula', sections: [], questions: [
    {
      id: 'retail', sourceId: 'retail-db', uniqueIdPerForm: 'retail-fid',
      questionType: FormQuestionTypesEnum.RetailAudit,
      source: { uniqueId: 'retail-db', dynamicDataFields: [
        { nameSpace: 'price', isNumeric: true }, { nameSpace: 'name', isNumeric: false },
      ] },
      isActive: true, isRequired: false, options: [], settings: null,
    },
    {
      id: 'group', sourceId: 'group-db', uniqueIdPerForm: 'group-fid',
      questionType: FormQuestionTypesEnum.Group, parentUniqueId: 'retail-db',
      source: { uniqueId: 'group-db' }, isActive: true, isRequired: false, options: [], settings: null,
    },
    {
      id: 'child', sourceId: 'child-db', uniqueIdPerForm: 'child-fid',
      questionType: FormQuestionTypesEnum.Numeric, parentUniqueId: 'group-db',
      source: { uniqueId: 'child-db' }, isActive: true, isRequired: true, options: [], settings: null,
    },
    {
      id: 'choice', sourceId: 'choice-db', uniqueIdPerForm: 'choice-fid',
      questionType: FormQuestionTypesEnum.UniqueSelect, parentUniqueId: 'retail-db',
      source: { uniqueId: 'choice-db' }, isActive: true, isRequired: false,
      options: [{ id: 'yes', sourceId: 'yes-db', uniqueIdPerForm: 'yes-fid', source: {}, title: 'Yes', settings: null }],
      settings: null,
    },
    {
      id: 'unrelated', sourceId: 'unrelated-db', uniqueIdPerForm: 'unrelated-fid',
      questionType: FormQuestionTypesEnum.Numeric, source: { uniqueId: 'unrelated-db' },
      isActive: true, isRequired: false, options: [], settings: null,
    },
  ],
  expressions: [], globalVariables: [],
};
function context(): SurveyFormulaEvaluationContext {
  return {
    definition,
    graph: { surveyId: definition.id, nodes: [], edges: [], topologicalOrder: [], blockedNodeIds: [], cycleComponents: [], diagnostics: [], isValid: true },
    expressions: { surveyId: definition.id, expressions: [], globalVariables: [], diagnostics: [], isValid: true },
    answers: createInitialAnswerState(definition),
    loops: createSurveyLoopRuntime(definition),
    instanceId: 'root',
    loopVariables: Object.freeze({ shared: 'base' }),
  };
}
function withStaleChildAnswer(base: SurveyFormulaEvaluationContext): SurveyFormulaEvaluationContext {
  const current = base.answers.instances['root']!;
  return {
    ...base,
    answers: {
      ...base.answers,
      instances: {
        ...base.answers.instances,
        root: {
          ...current,
          child: { ...current['child']!, value: 777, selectedOptionIds: ['stale'] },
          unrelated: { ...current['unrelated']!, value: 444 },
        },
      },
    },
  };
}
describe('RetailAudit product formula context', () => {
  it('isolates product fields, variables and nested child answers', () => {
    const base = withStaleChildAnswer(context());
    const first = createRetailAuditProductFormulaContext(base, 'retail-fid', {
      identificationCode: 1,
      jsonValuesDictionary: { price: '12.5', name: 'Alpha' },
      retaliVariables: { discount: '2' },
    }, [{ questionId: 'group-fid', questionChilds: [{ questionId: 'child-fid', answer: 5 }] }]);
    const second = createRetailAuditProductFormulaContext(base, 'retail-db', {
      identificationCode: 2,
      jsonValuesDictionary: { price: '30', name: 'Beta' },
      retaliVariables: { discount: '4' },
    }, [{ questionId: 'group-fid', questionChilds: [{ questionId: 'child-fid', answer: 9 }] }]);
    expect(first.isValid && second.isValid).toBe(true);
    expect(first.context!.answers.instances['root']!['child']!.value).toBe(5);
    expect(second.context!.answers.instances['root']!['child']!.value).toBe(9);
    expect(first.context!.loopVariables).toMatchObject({
      discount: '2', 'Qretailfid.Data.price': '12.5',
    });
    expect(second.context!.loopVariables).toMatchObject({
      discount: '4', 'Qretailfid.Data.price': '30',
    });
    expect(first.context!.loopVariables).not.toHaveProperty('price');
    expect(first.context!.answers.instances['root']!['retail']!.value).toMatchObject({ identificationCode: 1 });
    expect(second.context!.answers.instances['root']!['retail']!.value).toMatchObject({ identificationCode: 2 });
    expect(base.answers.instances['root']!['child']!.value).toBe(777);
    expect(first.context!.answers.instances['root']!['unrelated']!.value).toBe(444);
  });
  it('resets a descendant omitted by the current product instead of reusing a sibling value', () => {
    const base = withStaleChildAnswer(context());
    const result = createRetailAuditProductFormulaContext(base, 'retail-db', { identificationCode: 1 }, []);
    expect(result.isValid).toBe(true);
    expect(result.context!.answers.instances['root']!['child']!.value).toBeNull();
    expect(result.context!.answers.instances['root']!['group']!.value).toBeNull();
  });
  it('normalizes selected options to canonical option IDs', () => {
    const result = createRetailAuditProductFormulaContext(context(), 'retail-fid', { identificationCode: 1 }, [
      { questionId: 'choice-fid', answer: 'yes-fid' },
    ]);
    expect(result.isValid).toBe(true);
    expect(result.context!.answers.instances['root']!['choice']!.selectedOptionIds).toEqual(['yes']);
  });
  it('keeps free-text and numeric child answers as scalar values instead of treating them as option IDs', () => {
    const result = createRetailAuditProductFormulaContext(context(), 'retail-fid', { identificationCode: 1 }, [
      { questionId: 'child-fid', answer: '12.75' },
    ]);
    expect(result.isValid).toBe(true);
    expect(result.context!.answers.instances['root']!['child']!.value).toBe('12.75');
    expect(result.context!.answers.instances['root']!['child']!.selectedOptionIds).toEqual([]);
  });
  it('rejects child answers that belong to another question', () => {
    const result = createRetailAuditProductFormulaContext(context(), 'retail-fid', { identificationCode: 1 }, [
      { questionId: 'unrelated-fid', answer: 2 },
    ]);
    expect(result.isValid).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('RETAIL_AUDIT_FORMULA_CHILD_OUTSIDE_PARENT');
  });
  it('rejects unknown child answers', () => {
    const result = createRetailAuditProductFormulaContext(context(), 'retail-fid', { identificationCode: 1 }, [
      { questionId: 'missing', answer: 'x' },
    ]);
    expect(result.isValid).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('RETAIL_AUDIT_FORMULA_CHILD_UNKNOWN');
  });
});
