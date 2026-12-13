import { describe, expect, it } from 'vitest';
import { FormQuestionTypesEnum } from '@service-proxies/models';
import type { SurveyDefinition, SurveyQuestionDefinition } from '../definition/definition.types';
import type { QuestionAnswerState } from '../state/answer-state.types';
import { serializeRetailAuditRows } from './retail-audit-submission-serializer';

describe('RetailAudit submission serialization', () => {
  it('serializes static SkuCount child rows with backend option IDs and totals', () => {
    const retail: SurveyQuestionDefinition = {
      id: 'retail', source: { uniqueId: 'retail-db' }, sourceId: 'retail-db',
      uniqueIdPerForm: 'retail-ref', questionType: FormQuestionTypesEnum.RetailAudit,
      formSectionUniqueId: 'section-ref', isActive: true, isRequired: false,
      options: [], settings: null,
    };
    const sku: SurveyQuestionDefinition = {
      id: 'sku-child', source: { uniqueId: 'sku-child-db' }, sourceId: 'sku-child-db',
      uniqueIdPerForm: 'sku-child-ref', questionType: FormQuestionTypesEnum.SkuCount,
      formSectionUniqueId: 'section-ref', parentUniqueId: 'retail-db',
      isActive: true, isRequired: true, options: [], settings: null,
    };
    const definition: SurveyDefinition = {
      id: 'retail-sku-submit', sections: [], questions: [retail, sku],
      expressions: [], globalVariables: [],
    };
    const answer: QuestionAnswerState = {
      questionId: 'retail',
      value: [{
        identificationCode: 101,
        answerTitle: 'Product A',
        formValid: true,
        retaliVariables: {},
        questionChilds: [{
          questionId: 'sku-child-db',
          questionType: FormQuestionTypesEnum.SkuCount,
          answer: [{
            identificationCode: 'sku-option-db',
            questionOptionUniqueId: 'sku-option-db',
            answerTitle: 'Units',
            quantity: 1,
            total: 4,
            history: [],
            answerTitleLower: '',
            answerTitleLowerNoSpace: '',
            dynamicDataUniqueId: '',
            jsonValuesDictionary: {},
            questionChilds: [],
            retaliVariables: {},
          }],
          selectedOptionIds: [],
          isRequired: true,
          isActive: true,
          dontShow: false,
          endForm: false,
          questionChilds: [],
        }],
      }],
      selectedOptionIds: [],
      isDirty: false,
      updatedAtRevision: 1,
    };
    const result = serializeRetailAuditRows(retail, answer, definition, false);
    expect(result.repeatSections).toHaveLength(1);
    expect(result.repeatSections[0].voterAnswerDetails).toMatchObject([
      {
        formQuestionUniqueId: 'retail-db',
        dynamicDataRecordId: 101,
        answerTitle: 'Product A',
      },
      {
        formQuestionUniqueId: 'sku-child-db',
        dynamicDataRecordId: 101,
        questionOptionUniqueId: 'sku-option-db',
        answerTitle: 'Units',
        answerDescription: '4',
      },
    ]);
  });

  it('flattens nested Group and Matrix containers in source order and excludes hidden descendants', () => {
    const retail: SurveyQuestionDefinition = {
      id: 'retail', source: { uniqueId: 'retail-db' }, sourceId: 'retail-db',
      uniqueIdPerForm: 'retail-ref', questionType: FormQuestionTypesEnum.RetailAudit,
      formSectionUniqueId: 'section-ref', isActive: true, isRequired: false,
      options: [], settings: null,
    };
    const childA: SurveyQuestionDefinition = {
      id: 'child-a', source: { uniqueId: 'child-a-db' }, sourceId: 'child-a-db',
      uniqueIdPerForm: 'child-a-ref', questionType: FormQuestionTypesEnum.ShortText,
      formSectionUniqueId: 'section-ref', parentUniqueId: 'retail-db',
      isActive: true, isRequired: false, options: [], settings: null,
    };
    const childB: SurveyQuestionDefinition = {
      id: 'child-b', source: { uniqueId: 'child-b-db' }, sourceId: 'child-b-db',
      uniqueIdPerForm: 'child-b-ref', questionType: FormQuestionTypesEnum.Numeric,
      formSectionUniqueId: 'section-ref', parentUniqueId: 'retail-db',
      isActive: true, isRequired: false, options: [], settings: null,
    };
    const definition: SurveyDefinition = {
      id: 'retail-nested-submit', sections: [], questions: [retail, childA, childB],
      expressions: [], globalVariables: [],
    };
    const answer: QuestionAnswerState = {
      questionId: 'retail',
      value: [{
        identificationCode: 101,
        answerTitle: 'Product A',
        formValid: true,
        retaliVariables: {},
        questionChilds: [{
          questionId: 'group-db',
          questionType: FormQuestionTypesEnum.Group,
          isActive: true,
          questionChilds: [
            {
              questionId: 'child-a-db', questionType: FormQuestionTypesEnum.ShortText,
              answer: 'first', selectedOptionIds: [], isActive: true,
            },
            {
              questionId: 'matrix-db', questionType: FormQuestionTypesEnum.Matrix,
              isActive: true,
              questionChilds: [{
                questionId: 'child-b-db', questionType: FormQuestionTypesEnum.Numeric,
                answer: 42, selectedOptionIds: [], isActive: true,
              }],
            },
          ],
        }, {
          questionId: 'hidden-group-db',
          questionType: FormQuestionTypesEnum.Group,
          isActive: true,
          dontShow: true,
          questionChilds: [{
            questionId: 'hidden-child-db', questionType: FormQuestionTypesEnum.ShortText,
            answer: 'must not submit', selectedOptionIds: [], isActive: true,
          }],
        }],
      }],
      selectedOptionIds: [],
      isDirty: false,
      updatedAtRevision: 1,
    };

    const result = serializeRetailAuditRows(retail, answer, definition, false);

    expect(result.repeatSections[0].voterAnswerDetails).toMatchObject([
      { formQuestionUniqueId: 'retail-db', dynamicDataRecordId: 101, answerTitle: 'Product A' },
      { formQuestionUniqueId: 'child-a-db', dynamicDataRecordId: 101, answerDescription: 'first' },
      { formQuestionUniqueId: 'child-b-db', dynamicDataRecordId: 101, answerDescription: '42' },
    ]);
    expect(result.repeatSections[0].voterAnswerDetails).toHaveLength(3);
  });

  it('fails closed when a restored RetailAudit child is absent from the compiled definition', () => {
    const retail: SurveyQuestionDefinition = {
      id: 'retail', source: { uniqueId: 'retail-db' }, sourceId: 'retail-db',
      uniqueIdPerForm: 'retail-ref', questionType: FormQuestionTypesEnum.RetailAudit,
      formSectionUniqueId: 'section-ref', isActive: true, isRequired: false,
      options: [], settings: null,
    };
    const definition: SurveyDefinition = {
      id: 'retail-unknown-child', sections: [], questions: [retail],
      expressions: [], globalVariables: [],
    };
    const answer: QuestionAnswerState = {
      questionId: 'retail',
      value: [{
        identificationCode: 101,
        answerTitle: 'Product A',
        formValid: true,
        questionChilds: [{
          questionId: 'not-in-definition',
          questionType: FormQuestionTypesEnum.ShortText,
          answer: 'unknown',
          selectedOptionIds: [],
        }],
      }],
      selectedOptionIds: [],
      isDirty: false,
      updatedAtRevision: 1,
    };

    expect(() => serializeRetailAuditRows(retail, answer, definition, false)).toThrowError(
      expect.objectContaining({
        code: 'RETAIL_AUDIT_CHILD_NOT_IN_DEFINITION',
        path: 'retail.value[0].questionChilds[0]',
      }),
    );
  });

});
