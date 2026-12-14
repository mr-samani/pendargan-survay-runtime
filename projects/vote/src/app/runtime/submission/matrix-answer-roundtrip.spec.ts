import {
  FormQuestionTypesEnum,
  GetFormQuestionAnswerDto,
} from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import type { SurveyQuestionDefinition } from '../definition/definition.types';
import type { QuestionAnswerState } from '../state/answer-state.types';
import { restoreQuestionAnswer } from './question-answer-restorer';
import { serializeQuestionAnswer } from './question-answer-serializer';

function matrixQuestion(type: FormQuestionTypesEnum): SurveyQuestionDefinition {
  return {
    id: 'matrix-q',
    source: { uniqueId: 'matrix-q-db' },
    sourceId: 'matrix-q-db',
    uniqueIdPerForm: 'matrix-q-form',
    questionType: type,
    isActive: true,
    isRequired: false,
    settings: null,
    options: [
      {
        id: 'row-a',
        sourceId: 'row-a-db',
        uniqueIdPerForm: 'row-a-form',
        title: 'Row A',
        source: { uniqueId: 'row-a-db', title: 'Row A' },
        settings: null,
      },
      {
        id: 'row-b',
        sourceId: 'row-b-db',
        uniqueIdPerForm: 'row-b-form',
        title: 'Row B',
        source: { uniqueId: 'row-b-db', title: 'Row B' },
        settings: null,
      },
    ],
  };
}

function answer(
  value: Record<string, string>,
  selectedOptionIds: string[],
): QuestionAnswerState {
  return {
    questionId: 'matrix-q',
    value,
    selectedOptionIds,
    isDirty: true,
    updatedAtRevision: 1,
  };
}

describe('Matrix answer API round-trip', () => {
  it.each([
    [FormQuestionTypesEnum.Matrix_MultiNumeric, { 'row-a': '0', 'row-b': '12.50' }],
    [FormQuestionTypesEnum.Matrix_MultiShortText, { 'row-a': 'first cell', 'row-b': 'second cell' }],
  ] as const)(
    'preserves %s cell values and backend option identities through serialize/restore',
    (type, values) => {
      const question = matrixQuestion(type);
      const selectedOptionIds = Object.keys(values);
      const serialized = serializeQuestionAnswer(
        question,
        answer(values, selectedOptionIds),
      );

      const wireRows = JSON.parse(JSON.stringify(serialized));
      expect(wireRows).toMatchObject([
        {
          formQuestionUniqueId: 'matrix-q-db',
          questionOptionUniqueId: 'row-a-db',
          answerTitle: 'Row A',
          answerDescription: values['row-a'],
        },
        {
          formQuestionUniqueId: 'matrix-q-db',
          questionOptionUniqueId: 'row-b-db',
          answerTitle: 'Row B',
          answerDescription: values['row-b'],
        },
      ]);

      const apiDto = GetFormQuestionAnswerDto.fromJS({
        uniqueId: 'matrix-q-db',
        voterAnswerDetailDto: wireRows,
      });
      const restored = restoreQuestionAnswer(question, apiDto);

      expect(restored.diagnostics).toEqual([]);
      expect(restored.answer.selectedOptionIds).toEqual(selectedOptionIds);
      expect(restored.answer.value).toEqual(values);
      expect(restored.answer.isDirty).toBe(false);
    },
  );

  it('does not emit blank Matrix cells and keeps numeric zero as a real answer', () => {
    const question = matrixQuestion(FormQuestionTypesEnum.Matrix_MultiNumeric);
    const serialized = serializeQuestionAnswer(
      question,
      answer({ 'row-a': '0', 'row-b': '' }, ['row-a']),
    );

    expect(serialized).toHaveLength(1);
    expect(serialized[0].questionOptionUniqueId).toBe('row-a-db');
    expect(serialized[0].answerDescription).toBe('0');

    const restored = restoreQuestionAnswer(
      question,
      GetFormQuestionAnswerDto.fromJS({
        uniqueId: 'matrix-q-db',
        voterAnswerDetailDto: JSON.parse(JSON.stringify(serialized)),
      }),
    );
    expect(restored.answer.value).toEqual({ 'row-a': '0' });
    expect(restored.answer.selectedOptionIds).toEqual(['row-a']);
  });
});
