import { FormQuestionTypesEnum, GetFormQuestionAnswerDto, VoterAnswerDetailDto } from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import type { SurveyFormulaEvaluationContext } from './concrete-runtime-projector';
import type { SurveyDefinition, SurveyQuestionDefinition, SurveyOptionDefinition } from '../definition/definition.types';
import { createInitialAnswerState } from '../state/answer-state.reducer';
import { restoreQuestionAnswer } from '../submission/question-answer-restorer';
import {
  createLegacyFormulaAnswerStates,
  replaceLegacyFormulaPipeline,
  replaceLegacyGlobalVariables,
  splitLegacyFormulaVariables,
} from './legacy-formula-compatibility';

function option(id: string, point = 0, title = id): SurveyOptionDefinition {
  return {
    id, uniqueIdPerForm: id + '-fid', sourceId: id + '-source', title, point,
    source: {}, settings: null,
  };
}
function question(
  id: string,
  questionType: FormQuestionTypesEnum,
  options: readonly SurveyOptionDefinition[] = [],
  source: Record<string, unknown> = {},
): SurveyQuestionDefinition {
  return {
    id, uniqueIdPerForm: id + '-fid', questionType, options, source,
    isActive: true, isRequired: false, settings: null,
  };
}
function makeContext(
  questions: readonly SurveyQuestionDefinition[],
  answers: Readonly<Record<string, { value?: any; selectedOptionIds?: readonly string[] }>> = {},
): SurveyFormulaEvaluationContext {
  const definition: SurveyDefinition = {
    id: 'legacy-formula-test',
    sections: [],
    questions,
    expressions: [],
    globalVariables: [],
  };
  const initial = createInitialAnswerState(definition);
  const instance = { ...initial.instances['root'] };
  for (const item of questions) {
    const supplied = answers[item.id] ?? {};
    instance[item.id] = Object.freeze({
      ...instance[item.id],
      value: supplied.value ?? null,
      selectedOptionIds: Object.freeze([...(supplied.selectedOptionIds ?? [])]),
    });
  }
  const answerState = Object.freeze({
    ...initial,
    instances: Object.freeze({ root: Object.freeze(instance) }),
  });
  return {
    definition,
    answers: answerState,
    instanceId: 'root',
    loopVariables: Object.freeze({}),
  } as unknown as SurveyFormulaEvaluationContext;
}

describe('legacy formula compatibility adapter', () => {
  it('projects single-choice flags, visible option counts, title, points and weighted points', () => {
    const q = question('single', FormQuestionTypesEnum.UniqueSelect, [
      option('opt-a', 3, 'Alpha'), option('opt-b', 7, 'Beta'), option('opt-c', 11, 'Hidden'),
    ], { grade: 2 });
    const context = makeContext([q], { single: { selectedOptionIds: ['opt-b'] } });
    const result = createLegacyFormulaAnswerStates(context, {
      visibility: { optionVisibility: { 'opt-c': false } },
    });
    expect(result.answerStates).toMatchObject({
      'Qsinglefid.Aoptafid': false,
      'Qsinglefid.Aoptbfid': true,
      'Qsinglefid.Aoptcfid': false,
      'Qsinglefid.AnswerTitle': '"Beta"',
      'Qsinglefid.Point': 7,
      'Qsinglefid.PointWeigth': 14,
      'Qsinglefid.SelectedCount': 1,
      'Qsinglefid.AnswersCount': 2,
    });
  });

  it('projects multi-select aggregates and suppresses selected flags for hidden questions', () => {
    const q = question('multi', FormQuestionTypesEnum.MultiSelect, [
      option('a', 2, 'A'), option('b', 5, 'B'),
    ], { grade: 3 });
    const context = makeContext([q], { multi: { selectedOptionIds: ['a', 'b'] } });
    const visible = createLegacyFormulaAnswerStates(context);
    expect(visible.answerStates['Qmultifid.AnswerTitle']).toBe('"A, B"');
    expect(visible.answerStates['Qmultifid.Point']).toBe(7);
    expect(visible.answerStates['Qmultifid.PointWeigth']).toBe(21);
    const hidden = createLegacyFormulaAnswerStates(context, {
      visibility: { questionVisibility: { multi: false } },
    });
    expect(hidden.answerStates['Qmultifid.Aafid']).toBe(false);
    expect(hidden.answerStates['Qmultifid.SelectedCount']).toBe(0);
    expect(hidden.answerStates['Qmultifid.AnswersCount']).toBe(2);
  });

  it('projects scalar text and numeric tokens with the archived hidden-question defaults', () => {
    const text = question('text', FormQuestionTypesEnum.ShortText);
    const numeric = question('number', FormQuestionTypesEnum.Numeric);
    const context = makeContext([text, numeric], {
      text: { value: 'hello' }, number: { value: 42 },
    });
    const visible = createLegacyFormulaAnswerStates(context);
    expect(visible.answerStates['Qtextfid.Text']).toBe('"hello"');
    expect(visible.answerStates['Qnumberfid.Number']).toBe(42);
    const hidden = createLegacyFormulaAnswerStates(context, {
      visibility: { questionVisibility: { text: false, number: false } },
    });
    expect(hidden.answerStates['Qtextfid.Text']).toBe('""');
    expect(hidden.answerStates['Qnumberfid.Number']).toBe(0);
    expect(hidden.answerStates['Qnumberfid.AnswerTitle']).toBe('""');
  });

  it('projects matrix numeric and text cells and emits null for empty cells', () => {
    const numeric = question('matrix-n', FormQuestionTypesEnum.Matrix_MultiNumeric, [
      option('row-a'), option('row-b'),
    ]);
    const text = question('matrix-t', FormQuestionTypesEnum.Matrix_MultiShortText, [
      option('row-c'),
    ]);
    const context = makeContext([numeric, text], {
      'matrix-n': { value: { 'row-a': '12.5', 'row-b': '' } },
      'matrix-t': { value: { 'row-c': 'comment' } },
    });
    const result = createLegacyFormulaAnswerStates(context);
    expect(result.answerStates['Qmatrixnfid.Arowafid.Number']).toBe(12.5);
    expect(result.answerStates['Qmatrixnfid.Arowbfid.Number']).toBeNull();
    expect(result.answerStates['Qmatrixtfid.Arowcfid.Text']).toBe('comment');
  });

  it('projects SKU sums and dynamic-answer filter placeholders', () => {
    const sku = question('sku', FormQuestionTypesEnum.SkuCount);
    const dynamic = question('dynamic', FormQuestionTypesEnum.DynamicAnswer, [], {
      dynamicDataFields: [{ nameSpace: 'price' }, { nameSpace: 'category' }],
    });
    const context = makeContext([sku, dynamic], {
      sku: { value: [{ total: '2' }, { total: 3 }] },
    });
    const result = createLegacyFormulaAnswerStates(context);
    expect(result.answerStates['Qskufid.Sum']).toBe(5);
    expect(result.answerStates['{{Qdynamicfid.Record.Data.price}}']).toBe('price.Value');
    expect(result.answerStates['{{Qdynamicfid.Record.Data.category}}']).toBe('category.Value');
  });

  it('projects RecordsOtherForms fields according to each field numeric flag', () => {
    const q = question('records', FormQuestionTypesEnum.RecordsOtherForms, [], {
      dynamicDataFields: [
        { nameSpace: 'age', isNumeric: true },
        { nameSpace: 'displayName', isNumeric: false },
        { nameSpace: 'emptyName', isNumeric: false },
      ],
    });
    const context = makeContext([q], {
      records: { value: { jsonValuesDictionary: { age: '34', displayName: 'Sam', emptyName: null } } },
    });
    const result = createLegacyFormulaAnswerStates(context);
    expect(result.answerStates['Qrecordsfid.Data.age']).toBe(34);
    expect(result.answerStates['Qrecordsfid.Data.displayName']).toBe('"Sam"');
    expect(result.answerStates['Qrecordsfid.Data.emptyName']).toBe('"null"');
  });

  it('projects region, demographic and system fields without mutating canonical answers', () => {
    const q = question('text', FormQuestionTypesEnum.ShortText);
    const context = makeContext([q], { text: { value: 'unchanged' } });
    const result = createLegacyFormulaAnswerStates(context, {
      lastRegionChildId: 'a1-b2',
      demographyFields: [{ namespace: 'age', value: '28', isNumeric: true }],
      systemFields: [{ namespace: 'city', value: 'Tehran', isNumeric: false }],
    });
    expect(result.answerStates['Region.UniqueId']).toBe('"a1b2"');
    expect(result.answerStates['Demography.Data.age']).toBe(28);
    expect(result.answerStates['System.city']).toBe('"Tehran"');
    expect(context.answers.instances['root']['text'].value).toBe('unchanged');
  });

  it('replaces global variables before answer variables and reports missing tokens', () => {
    const states = Object.freeze({ 'Qx.Text': '"answer"' });
    const formula = ' [%Amount%] > 10 && @Qx.Text == "answer" && @Missing > 0 ';
    const result = replaceLegacyFormulaPipeline(
      formula,
      ['[%Amount%]', 'Qx.Text', 'Missing'],
      states,
      [{ title: 'amount', result: 20 }],
    );
    expect(result.formula).toContain('20');
    expect(result.formula).toContain('"answer"');
    expect(result.formula).toContain('null');
    expect(result.missingVariables).toEqual(['Missing']);
  });

  it('retains the legacy # dependency-token normalization edge case', () => {
    expect(splitLegacyFormulaVariables('#Qx.Text @Qy.Text')).toEqual(['Qx.Text', 'Qy.Text']);
    const result = replaceLegacyFormulaPipeline('#Qx.Text == "x"', ['Qx.Text'], {
      'Qx.Text': '"x"',
    });
    expect(result.formula).toContain('#Qx.Text');
  });
  it('projects Point, Rating and NPS values independently of text/numeric answer tokens', () => {
    const point = question('point', FormQuestionTypesEnum.Point);
    const rating = question('rating', FormQuestionTypesEnum.Rating);
    const nps = question('nps', FormQuestionTypesEnum.NPS);
    const context = makeContext([point, rating, nps], {
      point: { value: 0 }, rating: { value: '4' }, nps: { value: 9 },
    });
    const result = createLegacyFormulaAnswerStates(context);
    expect(result.answerStates['Qpointfid.Point']).toBe(0);
    expect(result.answerStates['Qratingfid.Point']).toBe(4);
    expect(result.answerStates['Qnpsfid.Point']).toBe(9);
  });

  it('projects Point_NumericScale and Captcha legacy defaults', () => {
    const scale = question('scale', FormQuestionTypesEnum.Point_NumericScale);
    const captcha = question('captcha', FormQuestionTypesEnum.Captcha);
    const context = makeContext([scale, captcha], { scale: { value: 6 } });
    const result = createLegacyFormulaAnswerStates(context, {
      visibility: { questionVisibility: { scale: false } },
    });
    expect(result.answerStates['Qscalefid.Number']).toBe(0);
    expect(result.answerStates['Qscalefid.AnswerTitle']).toBe('""');
    expect(result.answerStates['Qcaptchafid.Valid']).toBe(false);
  });

  it('does not manufacture matrix cell tokens for hidden questions or hidden options', () => {
    const q = question('matrix', FormQuestionTypesEnum.Matrix_MultiNumeric, [
      option('row-a'), option('row-b'),
    ]);
    const context = makeContext([q], {
      matrix: { value: { 'row-a': '10', 'row-b': '20' } },
    });
    const hiddenQuestion = createLegacyFormulaAnswerStates(context, {
      visibility: { questionVisibility: { matrix: false } },
    });
    expect(hiddenQuestion.answerStates['Qmatrixfid.Arowafid.Number']).toBeUndefined();
    const hiddenOption = createLegacyFormulaAnswerStates(context, {
      visibility: { optionVisibility: { 'row-b': false } },
    });
    expect(hiddenOption.answerStates['Qmatrixfid.Arowafid.Number']).toBe(10);
    expect(hiddenOption.answerStates['Qmatrixfid.Arowbfid.Number']).toBeUndefined();
  });

  it('uses the same dynamic placeholder contract for RetailAudit, SkuCount_Dynamic and Chart', () => {
    const retail = question('retail', FormQuestionTypesEnum.RetailAudit, [], {
      dynamicDataFields: [{ nameSpace: 'storeId' }],
    });
    const dynamicSku = question('dynamic-sku', FormQuestionTypesEnum.SkuCount_Dynamic, [], {
      dynamicDataFields: [{ nameSpace: 'productCode' }],
    });
    const chart = question('chart', FormQuestionTypesEnum.Chart, [], {
      dynamicDataFields: [{ nameSpace: 'metric' }],
    });
    const result = createLegacyFormulaAnswerStates(makeContext([retail, dynamicSku, chart]));
    expect(result.answerStates['{{Qretailfid.Record.Data.storeId}}']).toBe('storeId.Value');
    expect(result.answerStates['{{Qdynamicskufid.Record.Data.productCode}}']).toBe('productCode.Value');
    expect(result.answerStates['{{Qchartfid.Record.Data.metric}}']).toBe('metric.Value');
  });


  it('projects matrix formula tokens from the same per-option values produced by backend restore', () => {
    const matrix = question('matrix', FormQuestionTypesEnum.Matrix_MultiNumeric, [
      option('row-a', 0, 'Row A'), option('row-b', 0, 'Row B'),
    ]);
    const restored = restoreQuestionAnswer(
      matrix,
      new GetFormQuestionAnswerDto({
        uniqueId: 'matrix-source',
        voterAnswerDetailDto: [
          new VoterAnswerDetailDto({ questionOptionUniqueId: 'row-a-source', answerDescription: '15.25' }),
          new VoterAnswerDetailDto({ questionOptionUniqueId: 'row-b-source', answerDescription: '' }),
        ],
      }),
    );
    const context = makeContext([matrix], {
      matrix: {
        value: restored.answer.value,
        selectedOptionIds: restored.answer.selectedOptionIds,
      },
    });
    const projection = createLegacyFormulaAnswerStates(context);
    expect(restored.answer.selectedOptionIds).toEqual(['row-a']);
    expect(projection.answerStates['Qmatrixfid.Arowafid.Number']).toBe(15.25);
    expect(projection.answerStates['Qmatrixfid.Arowbfid.Number']).toBeNull();
  });

  it('preserves the archived space-split dependency list without deduplicating tokens', () => {
    expect(splitLegacyFormulaVariables('  @Qx.Text #Qx.Text [%Amount%] {{Qy.Record.Data.code}} @Qx.Text  '))
      .toEqual(['Qx.Text', 'Qx.Text', '[%Amount%]', '{{Qy.Record.Data.code}}', 'Qx.Text']);
  });

  it('replaces every exact-case answer marker and leaves differently-cased markers untouched', () => {
    const result = replaceLegacyFormulaPipeline(
      '@Qx.Text == "first" || @Qx.Text == "second" || @qx.text == "third"',
      ['Qx.Text', 'qx.text'],
      { 'Qx.Text': '"answer"', 'qx.text': '"lower"' },
    );
    expect(result.formula).toContain('"answer" == "first"');
    expect(result.formula).toContain('"answer" == "second"');
    expect(result.formula).toContain('"lower" == "third"');
    expect(result.missingVariables).toEqual([]);
  });

  it('replaces a missing answer marker with null only when the marker is present', () => {
    const result = replaceLegacyFormulaPipeline(
      '@Missing > 0 && true',
      ['Missing', 'NotReferenced'],
      {},
    );
    expect(result.formula.trim()).toBe('null > 0 && true');
    expect(result.missingVariables).toEqual(['Missing']);
  });

  it('retains the archived answer-token replacement inside quoted text when space-delimited', () => {
    const result = replaceLegacyFormulaPipeline(
      '"literal @Qx.Text token" == "literal @Qx.Text token"',
      ['Qx.Text'],
      { 'Qx.Text': '"answer"' },
    );
    expect(result.formula).toContain('"literal "answer" token"');
  });

});
  it('inserts answer-state string fragments without quoting them a second time', () => {
    const result = replaceLegacyFormulaPipeline(
      '@Qtext.Text == "hello"',
      ['Qtext.Text'],
      { 'Qtext.Text': '"hello"' },
    );
    expect(result.formula.trim()).toBe('"hello" == "hello"');
  });





describe('archived answer token replacement contract', () => {
  it('replaces wrapped global and dynamic-data answer tokens across tabs and newlines', () => {
    const result = replaceLegacyFormulaPipeline(
      '[%Amount%]\t+\n{{Qx.Record.Data.code}}',
      ['[%Amount%]', '{{Qx.Record.Data.code}}'],
      {
        '[%Amount%]': 12,
        '{{Qx.Record.Data.code}}': '"SKU-42"',
      },
    );

    expect(result.formula).toBe(' 12 + "SKU-42" ');
    expect(result.missingVariables).toEqual([]);
  });

  it('preserves replacement fragments containing JavaScript replacement metacharacters', () => {
    const result = replaceLegacyFormulaPipeline(
      '@Qx.Text == "price"',
      ['Qx.Text'],
      { 'Qx.Text': '"price $& 10"' },
    );

    // The archived helper passed a replacement string to String.replace, where
    // $& expands to the matched token. The runtime deliberately uses a callback
    // replacement so answer text remains data rather than replacement syntax.
    expect(result.formula.trim()).toBe('"price $& 10" == "price"');
  });
});

describe('legacy global-variable token replacement', () => {
  it('replaces matching tokens outside string literals case-insensitively', () => {
    const formula = " [%Amount%] > 10 && 'keep [%amount%] literal' == 'keep [%amount%] literal' && [%AMOUNT%] < 50 ";
    const result = replaceLegacyGlobalVariables(formula, [{ title: 'amount', result: 20 }]);
    expect(result).toContain('20 > 10');
    expect(result).toContain("'keep [%amount%] literal'");
    expect(result).toContain('20 < 50');
  });

  it('does not treat escaped quotes as the end of a string literal', () => {
    const formula = String.raw`'escaped \' [%amount%]' == 'escaped \' [%amount%]'`;
    const result = replaceLegacyGlobalVariables(formula, [{ title: 'amount', result: 7 }]);
    expect(result).toBe(formula);
  });

  it('replaces a token surrounded by arbitrary whitespace without changing following operators', () => {
    const result = replaceLegacyGlobalVariables(
      'left\t[%amount%]\n+ right',
      [{ title: 'amount', result: 4 }],
    );
    expect(result).toContain('4');
    expect(result).toContain('+ right');
  });
});


describe('legacy formula question-type coverage', () => {
  it('does not invent answer tokens for question types absent from the archived generator switch', () => {
    const types = [
      FormQuestionTypesEnum.FileUpload,
      FormQuestionTypesEnum.HtmlFrame,
      FormQuestionTypesEnum.Matrix_Dynamic,
      FormQuestionTypesEnum.OpenPopUpSection,
      FormQuestionTypesEnum.Location,
      FormQuestionTypesEnum.VoiceRecord,
      FormQuestionTypesEnum.Payment,
      FormQuestionTypesEnum.Group,
    ];
    const questions = types.map((type, index) => question('unsupported-' + index, type));
    const projection = createLegacyFormulaAnswerStates(makeContext(questions));

    expect(Object.keys(projection.answerStates)).toEqual(['Region.UniqueId']);
    expect(projection.diagnostics).toEqual([]);
  });
});


describe('archived formula token family coverage', () => {
  it('covers every choice and scalar question type handled by the archived generator', () => {
    const singleChoiceTypes = [
      FormQuestionTypesEnum.UniqueSelect,
      FormQuestionTypesEnum.Dropdown,
      FormQuestionTypesEnum.Matrix,
      FormQuestionTypesEnum.Matrix_Radio,
      FormQuestionTypesEnum.Emoji,
      FormQuestionTypesEnum.UniqueSelectWithImageOptions,
    ];
    for (const [index, type] of singleChoiceTypes.entries()) {
      const q = question('single-' + index, type, [option('selected', 3, 'Selected')], { grade: 2 });
      const projection = createLegacyFormulaAnswerStates(makeContext([q], {
        [q.id]: { selectedOptionIds: ['selected'] },
      }));
      const fid = ('single-' + index + '-fid').replace(/-/g, '');
      expect(projection.answerStates['Q' + fid + '.Aselectedfid']).toBe(true);
      expect(projection.answerStates['Q' + fid + '.AnswerTitle']).toBe('"Selected"');
      expect(projection.answerStates['Q' + fid + '.PointWeigth']).toBe(6);
    }

    const multipleChoiceTypes = [
      FormQuestionTypesEnum.HasPriority,
      FormQuestionTypesEnum.MultiSelect,
      FormQuestionTypesEnum.MultiSelectWithImageOptions,
      FormQuestionTypesEnum.Matrix_Checkbox,
    ];
    for (const [index, type] of multipleChoiceTypes.entries()) {
      const q = question('multi-' + index, type, [
        option('first', 2, 'First'), option('second', 4, 'Second'),
      ], { grade: 3 });
      const projection = createLegacyFormulaAnswerStates(makeContext([q], {
        [q.id]: { selectedOptionIds: ['first', 'second'] },
      }));
      const fid = ('multi-' + index + '-fid').replace(/-/g, '');
      expect(projection.answerStates['Q' + fid + '.Afirstfid']).toBe(true);
      expect(projection.answerStates['Q' + fid + '.AnswerTitle']).toBe('"First, Second"');
      expect(projection.answerStates['Q' + fid + '.PointWeigth']).toBe(18);
    }

    const scalarTypes = [
      FormQuestionTypesEnum.ShortText,
      FormQuestionTypesEnum.LongText,
      FormQuestionTypesEnum.Date,
      FormQuestionTypesEnum.Time,
      FormQuestionTypesEnum.Email,
      FormQuestionTypesEnum.Mobile,
      FormQuestionTypesEnum.NationalCode,
      FormQuestionTypesEnum.Phone,
      FormQuestionTypesEnum.PostalCode,
      FormQuestionTypesEnum.CustomMaskShortText,
    ];
    for (const [index, type] of scalarTypes.entries()) {
      const q = question('scalar-' + index, type);
      const projection = createLegacyFormulaAnswerStates(makeContext([q], {
        [q.id]: { value: 'sample' },
      }));
      const fid = ('scalar-' + index + '-fid').replace(/-/g, '');
      expect(projection.answerStates['Q' + fid + '.Text']).toBe('"sample"');
    }
  });
});
