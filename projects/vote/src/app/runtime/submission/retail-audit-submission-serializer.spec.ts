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
});
