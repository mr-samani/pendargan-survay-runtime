import {
  FormQuestionTypesEnum,
  GetFormQuestionAnswerDto,
  VoterAnswerDetailDto,
  VoterFileDetailDto,
  VoterAndFormQuestionFilesLimitedDto,
} from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import type { SurveyQuestionDefinition } from '../definition/definition.types';
import { projectCanonicalAnswerToLegacy } from '../session/legacy-answer-state-projection';
import { restoreQuestionAnswer } from './question-answer-restorer';
import { serializeQuestionAnswer } from './question-answer-serializer';

function question(type: FormQuestionTypesEnum): SurveyQuestionDefinition {
  return {
    id: 'q',
    source: { uniqueId: 'q-db', dynamicDataUniqueId: 'dynamic-data', hasInitialValue: true, isEditableInitialValue: true },
    sourceId: 'q-db',
    uniqueIdPerForm: 'q-fid',
    questionType: type,
    isActive: true,
    isRequired: false,
    settings: null,
    options: [
      { id: 'a', sourceId: 'a-db', uniqueIdPerForm: 'a-fid', title: 'Alpha',
        source: { uniqueId: 'a-db', title: 'Alpha', hasDescriptiveAnswer: true }, settings: null },
      { id: 'b', sourceId: 'b-db', uniqueIdPerForm: 'b-fid', title: 'Beta',
        source: { uniqueId: 'b-db', title: 'Beta' }, settings: null },
    ],
  };
}
function saved(rows: Partial<VoterAnswerDetailDto>[], extra: Partial<GetFormQuestionAnswerDto> = {}) {
  return new GetFormQuestionAnswerDto({
    uniqueId: 'q-db',
    voterAnswerDetailDto: rows.map((row) => new VoterAnswerDetailDto(row)),
    ...extra,
  });
}

describe('restoreQuestionAnswer', () => {
  it('restores choice IDs and MultiSelect option descriptions', () => {
    const result = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.MultiSelect),
      saved([
        { questionOptionUniqueId: 'b-db', answerDescription: 'Beta note' },
        { questionOptionUniqueId: 'a-db', answerDescription: 'Alpha note' },
      ], { hasDescription: true }),
    );
    expect(result.answer.selectedOptionIds).toEqual(['b', 'a']);
    expect(result.answer.value).toMatchObject({
      descriptionAnswer: 'Beta note',
      optionDescriptions: { b: 'Beta note', a: 'Alpha note' },
    });
  });

  it('restores HasPriority order and scalar values', () => {
    const priority = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.HasPriority),
      saved([
        { questionOptionUniqueId: 'b-db', orderAnswer: 1 },
        { questionOptionUniqueId: 'a-db', orderAnswer: 2 },
      ]),
    );
    expect(priority.answer.value).toBe('b,a');
    expect(priority.answer.selectedOptionIds).toEqual(['b', 'a']);

    const scalar = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.Numeric),
      saved([{ answerDescription: '125' }]),
    );
    expect(scalar.answer.value).toBe('125');
    expect(scalar.shouldClearEditableInitialValue).toBe(true);
    expect(scalar.answer.shouldClearEditableInitialValue).toBe(true);
  });

  it('restores DynamicAnswer identity/title and SKU quantities', () => {
    const dynamic = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.DynamicAnswer),
      saved([{ dynamicDataRecordId: 15, answerTitle: 'Record', jsonValuesDictionary: { code: 'A1' } }]),
    );
    expect(dynamic.answer.value).toMatchObject({
      identificationCode: 15, answerTitle: 'Record', jsonValuesDictionary: { code: 'A1' },
    });

    const sku = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.SkuCount),
      saved([{ dynamicDataRecordId: 7, questionOptionUniqueId: 'a-db', answerTitle: 'Alpha', answerDescription: '3' }]),
    );
    expect(sku.answer.value).toMatchObject([{
      identificationCode: 7, questionOptionUniqueId: 'a-db', total: 3, quantity: 1,
    }]);
  });

  it('restores file details for uploads and voice recordings, plus Captcha/Payment validation values', () => {
    const file = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.FileUpload),
      saved([{
        files: [new VoterFileDetailDto({
          file: new VoterAndFormQuestionFilesLimitedDto({
            id: 8, uniqueId: 'file-guid', fileName: 'photo.png',
            size: 1024, extension: 'png', contentType: 'image/png', addressUrl: '/files/photo.png',
          }),
        })],
      }]),
    );
    expect(file.answer.value).toMatchObject([{
      fileId: 8, fileUniqueId: 'file-guid', name: 'photo.png', ext: 'png', progress: 100,
    }]);

    const voice = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.VoiceRecord),
      saved([{
        files: [new VoterFileDetailDto({
          file: new VoterAndFormQuestionFilesLimitedDto({
            id: 9, uniqueId: 'voice-guid', fileName: 'recording.ogg',
            size: 2048, extension: 'ogg', contentType: 'audio/ogg',
          }),
        })],
      }]),
    );
    expect(voice.answer.value).toMatchObject([{
      fileId: 9, fileUniqueId: 'voice-guid', name: 'recording.ogg', ext: 'ogg', progress: 100,
    }]);

    const webmVoice = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.VoiceRecord),
      saved([{
        files: [new VoterFileDetailDto({
          file: new VoterAndFormQuestionFilesLimitedDto({
            id: 10, uniqueId: 'voice-webm-guid', fileName: 'recording.webm',
            size: 4096, extension: 'webm', contentType: 'audio/webm',
          }),
        })],
      }]),
    );
    expect(webmVoice.answer.value).toMatchObject([{
      fileId: 10, fileUniqueId: 'voice-webm-guid', name: 'recording.webm',
      ext: 'webm', fileType: 'audio/webm',
    }]);
    const resubmitted = serializeQuestionAnswer(
      question(FormQuestionTypesEnum.VoiceRecord),
      webmVoice.answer,
    );
    expect(resubmitted[0].files?.[0]).toMatchObject({
      fileId: 10, fileUniqueId: 'voice-webm-guid', order: 0,
    });

    const captcha = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.Captcha),
      saved([{ answerDescription: 'captcha-key', validationGuid: 'captcha-guid' }]),
    );
    expect(captcha.answer.value).toMatchObject({
      validationKey: 'captcha-key', answer: 'captcha-guid',
    });
  });

  it('warns for missing option IDs and defers RetailAudit to its section-level adapter', () => {
    const choice = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.UniqueSelect),
      saved([{ questionOptionUniqueId: 'deleted-option' }]),
    );
    expect(choice.diagnostics[0].code).toBe('RESTORE_OPTION_NOT_IN_DEFINITION');

    const retail = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.RetailAudit),
      saved([{ dynamicDataRecordId: 12 }]),
    );
    expect(retail.diagnostics[0].code).toBe('RESTORE_RETAIL_AUDIT_REQUIRES_SECTION_CONTEXT');
  });

  it('restores Matrix cells from the generated DTO raw-JSON API shape', () => {
    const matrixQuestion = question(FormQuestionTypesEnum.Matrix_MultiNumeric);
    const apiPayload = GetFormQuestionAnswerDto.fromJS({
      uniqueId: 'q-db',
      questionType: FormQuestionTypesEnum.Matrix_MultiNumeric,
      voterAnswerDetailDto: [
        {
          id: 101,
          formQuestionUniqueId: 'q-db',
          questionOptionUniqueId: 'a-db',
          answerTitle: 'Row A',
          answerDescription: '12.5',
          orderAnswer: null,
          files: [],
          settings: {},
        },
        {
          id: 102,
          formQuestionUniqueId: 'q-db',
          questionOptionUniqueId: 'b-db',
          answerTitle: 'Row B',
          answerDescription: '',
          orderAnswer: null,
          files: [],
          settings: {},
        },
      ],
    });

    const restored = restoreQuestionAnswer(matrixQuestion, apiPayload);
    expect(restored.answer.value).toEqual({ a: '12.5' });
    expect(restored.answer.selectedOptionIds).toEqual(['a']);
    expect(projectCanonicalAnswerToLegacy(matrixQuestion, restored.answer).options).toMatchObject([
      { optionId: 'a', selected: true, answerDescription: '12.5' },
      { optionId: 'b', selected: false, answerDescription: '' },
    ]);
  });

  it('restores Matrix cell values from each option answerDescription without selecting empty cells', () => {
    for (const type of [
      FormQuestionTypesEnum.Matrix_MultiNumeric,
      FormQuestionTypesEnum.Matrix_MultiShortText,
    ]) {
      const matrixQuestion = question(type);
      const cellValue = type === FormQuestionTypesEnum.Matrix_MultiNumeric ? '12.5' : 'comment';
      const result = restoreQuestionAnswer(
        matrixQuestion,
        saved([
          { questionOptionUniqueId: 'a-db', answerDescription: cellValue },
          { questionOptionUniqueId: 'b-db', answerDescription: '' },
        ]),
      );
      expect(result.answer.selectedOptionIds).toEqual(['a']);
      expect(result.answer.value).toEqual({ a: cellValue });

      const legacyProjection = projectCanonicalAnswerToLegacy(matrixQuestion, result.answer);
      expect(legacyProjection.options).toMatchObject([
        { optionId: 'a', selected: true, answerDescription: cellValue },
        { optionId: 'b', selected: false, answerDescription: '' },
      ]);
    }
  });

  it('fails closed when the backend restores more than one value for a Matrix cell', () => {
    const restored = restoreQuestionAnswer(
      question(FormQuestionTypesEnum.Matrix_MultiNumeric),
      saved([
        { questionOptionUniqueId: 'a-db', answerDescription: '12.5' },
        { questionOptionUniqueId: 'a-db', answerDescription: '99' },
        { questionOptionUniqueId: 'b-db', answerDescription: '4' },
      ]),
    );

    expect(restored.answer.value).toEqual({ a: '12.5', b: '4' });
    expect(restored.answer.selectedOptionIds).toEqual(['a', 'b']);
    expect(restored.diagnostics).toContainEqual(expect.objectContaining({
      code: 'RESTORE_MATRIX_CELL_DUPLICATE',
      severity: 'error',
      path: 'q.a-db',
    }));
  });

});
