import { describe, expect, it } from 'vitest';
import type { SurveyDefinition } from '../definition/definition.types';
import type { EvaluatedDynamicFilterTemplate } from '../definition/full-evaluator';
import { resolveLegacyDynamicFilterTemplates } from './legacy-dynamic-filter';

const definition: SurveyDefinition = {
  id: 'survey',
  sections: [],
  questions: [{
    id: 'dynamic-question',
    uniqueIdPerForm: 'dynamic-fid',
    source: {},
    isActive: true,
    isRequired: false,
    options: [],
    settings: null,
  }],
  expressions: [],
  globalVariables: [{
    id: 'customer-variable',
    title: 'Customer',
    expression: '"Mina"',
    isActive: true,
    source: {},
  }],
};

const template: EvaluatedDynamicFilterTemplate = {
  expressionId: 'filter-expression',
  formulaId: 'survey::expression::filter-expression',
  targetKey: 'dynamic-fid',
  formQuestionUniqueId: 'owner-question',
  expressionText: 'Category eq @Qq1.Text and Owner eq [%Customer%]',
  dependencies: ['@Qq1.Text', '[%Customer%]'],
};

describe('resolveLegacyDynamicFilterTemplates', () => {
  it('replaces answer and global-variable references into a filter string without evaluating it', () => {
    const result = resolveLegacyDynamicFilterTemplates(
      definition,
      [template],
      { 'Qq1.Text': '"Sara"' },
      [{ id: 'customer-variable', value: 'Mina' }],
      [],
      definition.globalVariables,
    );

    expect(result.diagnostics).toEqual([]);
    expect(result.updates).toHaveLength(1);
    expect(result.updates[0]).toMatchObject({
      expressionId: 'filter-expression',
      questionId: 'dynamic-question',
    });
    expect(result.updates[0].value).toContain('Category eq "Sara"');
    expect(result.updates[0].value).toContain('Owner eq "Mina"');
  });

  it('replaces DynamicAnswer record placeholders without requiring whitespace tokenization', () => {
    const dynamicTemplate: EvaluatedDynamicFilterTemplate = {
      ...template,
      expressionText: 'Record eq {{Qq2.Record.Data.code}}',
      dependencies: ['{{Qq2.Record.Data.code}}'],
    };
    const result = resolveLegacyDynamicFilterTemplates(
      definition,
      [dynamicTemplate],
      { '{{Qq2.Record.Data.code}}': 'code.Value' },
      [],
      [],
      [],
    );

    expect(result.updates[0].value.trim()).toBe('Record eq code.Value');
    expect(result.diagnostics).toEqual([]);
  });

  it('uses false for a global variable whose legacy evaluation failed', () => {
    const result = resolveLegacyDynamicFilterTemplates(
      definition,
      [template],
      { 'Qq1.Text': '"Sara"' },
      [],
      [{
        formulaId: 'global-formula',
        kind: 'global-variable',
        sourceId: 'customer-variable',
        success: false,
        error: 'invalid expression',
        executionTime: 0,
      }],
      definition.globalVariables,
    );

    expect(result.updates[0].value).toContain('Owner eq false');
  });


  it('resolves query-string globals in dynamic filter templates after configured variables', () => {
    const queryTemplate: EvaluatedDynamicFilterTemplate = {
      ...template,
      expressionText: 'Campaign eq [%Campaign%]',
      dependencies: ['[%Campaign%]'],
    };
    const result = resolveLegacyDynamicFilterTemplates(
      definition,
      [queryTemplate],
      {},
      [],
      [],
      definition.globalVariables,
      [{ title: 'Campaign', result: 'spring' }],
    );

    expect(result.diagnostics).toEqual([]);
    expect(result.updates[0].value).toContain('Campaign eq "spring"');
  });

  it('preserves ambiguous target diagnostics when multiple questions share a target key', () => {
    const duplicateDefinition: SurveyDefinition = {
      ...definition,
      questions: [
        ...definition.questions,
        { ...definition.questions[0], id: 'duplicate-dynamic-question' },
      ],
    };
    const result = resolveLegacyDynamicFilterTemplates(
      duplicateDefinition, [template], {}, [], [], [],
    );

    expect(result.updates).toEqual([]);
    expect(result.diagnostics.map((item) => item.code)).toContain('DYNAMIC_FILTER_TARGET_AMBIGUOUS');
  });

  it('reports unresolved targets and missing answer references without guessing', () => {
    const result = resolveLegacyDynamicFilterTemplates(
      definition,
      [{ ...template, targetKey: 'unknown-fid' }],
      {},
      [],
      [],
      definition.globalVariables,
    );

    expect(result.updates).toEqual([]);
    expect(result.diagnostics[0].code).toBe('DYNAMIC_FILTER_TARGET_UNRESOLVED');
  });

  it('reports missing answer references while preserving the template update', () => {
    const result = resolveLegacyDynamicFilterTemplates(
      definition,
      [template],
      {},
      [],
      [],
      definition.globalVariables,
    );

    expect(result.updates).toHaveLength(1);
    expect(result.diagnostics.map((item) => item.code)).toContain('DYNAMIC_FILTER_REFERENCE_MISSING');
  });
});
