import { describe, expect, it } from 'vitest';
import { FormQuestionTypesEnum } from '@service-proxies/models';
import type { QuestionModel } from '../models/question';
import type { AnswerValue } from '../../runtime/state/answer-state.types';
import {
  buildRetailAuditChildTree, flattenRetailAuditChildRows, getRetailAuditPersistedVariables, getRetailAuditRatingGlyph, isRetailAuditRatingStepFilled, isRetailAuditChildEditorSupported,
  isRetailAuditChildInputType, isRetailAuditChildPriority, isRetailAuditChildSkuCount, isRetailAuditChildLocation,
  getRetailAuditSkuCountRows, getRetailAuditDynamicSkuRows, isRetailAuditChildDynamicSkuCount,
  isRetailAuditChildChart, isRetailAuditChildDynamicAnswer, isRetailAuditChildHtmlFrame, isRetailAuditChildRecordsOtherForms, isRetailAuditChildCaptcha,
  updateRetailAuditSkuCountRows, updateRetailAuditChildAnswer, validateRetailAuditChildTree, isRetailAuditChildTreeStructurallyValid,
} from './retail-audit-child-state';
function question(uniqueId: string, parentUniqueId: string | null, questionType: FormQuestionTypesEnum): QuestionModel {
  return {
    uniqueId, uniqueIdPerForm: uniqueId + '-form', parentUniqueId, questionType,
    title: uniqueId, isRequired: true, isActive: true, questionOptions: [],
    runtimeEndForm: () => false, runtimeVisibility: () => undefined,
    effectiveTitle: () => uniqueId, canShow: () => true,
  } as unknown as QuestionModel;
}
describe('RetailAudit isolated child-answer state', () => {

  it('persists evaluated product-local variables and falls back to restored values without a projection', () => {
    const restored = Object.freeze({ region: 'north', tier: '1' });
    const evaluated = Object.freeze({ region: 'south', tier: '2' });
    expect(getRetailAuditPersistedVariables(restored, {
      retaliVariables: evaluated,
    })).toBe(evaluated);
    expect(getRetailAuditPersistedVariables(restored, null)).toBe(restored);
    expect(getRetailAuditPersistedVariables(restored)).toBe(restored);
  });


  it('builds nested Group/Matrix descendants and keeps edits immutable', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const group = question('group', 'retail', FormQuestionTypesEnum.Group);
    const matrix = question('matrix', 'group', FormQuestionTypesEnum.Matrix);
    const leaf = question('leaf', 'matrix', FormQuestionTypesEnum.ShortText);
    const tree = buildRetailAuditChildTree(root, [group, matrix, leaf]);
    expect(flattenRetailAuditChildRows(tree).map((row) => row.node.questionId)).toEqual(['group-form', 'matrix-form', 'leaf-form']);
    const next = updateRetailAuditChildAnswer(tree, 'leaf-form', 'first product');
    expect(next).not.toBe(tree);
    expect(tree[0].questionChilds[0].questionChilds[0].answer).toBeNull();
    expect(next[0].questionChilds[0].questionChilds[0].answer).toBe('first product');
  });
  it('restores nested saved child answers into the matching product tree only', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const group = question('group', 'retail', FormQuestionTypesEnum.Group);
    const leaf = question('leaf', 'group', FormQuestionTypesEnum.Numeric);
    const first = buildRetailAuditChildTree(root, [group, leaf], [{ questionId: 'group-form', answer: null, selectedOptionIds: [], questionChilds: [{ questionId: 'leaf-form', answer: 12, selectedOptionIds: [] }] }]);
    const second = buildRetailAuditChildTree(root, [group, leaf], [{ questionId: 'group-form', answer: null, selectedOptionIds: [], questionChilds: [{ questionId: 'leaf-form', answer: 3, selectedOptionIds: [] }] }]);
    expect(first[0].questionChilds[0].answer).toBe(12);
    expect(second[0].questionChilds[0].answer).toBe(3);
    expect(first[0].questionChilds[0]).not.toBe(second[0].questionChilds[0]);
  });
  it('validates required leaves while ignoring container questions', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const group = question('group', 'retail', FormQuestionTypesEnum.Group);
    const leaf = question('leaf', 'group', FormQuestionTypesEnum.ShortText);
    const optional = { ...question('optional', 'group', FormQuestionTypesEnum.ShortText), isRequired: false } as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [group, leaf, optional]);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
    const changed = updateRetailAuditChildAnswer(tree, 'leaf-form', 'ok');
    expect(validateRetailAuditChildTree(changed)).toBe(true);
    const partiallyAnswered = updateRetailAuditChildAnswer(changed, 'optional-form', 'optional value');
    expect(validateRetailAuditChildTree(updateRetailAuditChildAnswer(partiallyAnswered, 'leaf-form', null))).toBe(false);
  });
  it('hides and validates required child questions ended by the current runtime projection', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const endedLeaf = { ...question('ended', 'retail', FormQuestionTypesEnum.ShortText), runtimeEndForm: () => true } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [endedLeaf]);
    expect(flattenRetailAuditChildRows(tree)).toEqual([]);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
  });
  it('uses runtime visibility before legacy expression visibility and skips hidden required descendants', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const hidden = {
      ...question('hidden', 'retail', FormQuestionTypesEnum.ShortText),
      runtimeVisibility: () => false,
      canShow: () => { throw new Error('legacy visibility must not override runtime projection'); },
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [hidden]);
    expect(tree[0].isVisible).toBe(false);
    expect(flattenRetailAuditChildRows(tree)).toEqual([]);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
  });
  it('uses legacy expression visibility when no runtime projection is available', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const hidden = { ...question('hidden', 'retail', FormQuestionTypesEnum.ShortText), canShow: () => false } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [hidden]);
    expect(tree[0].isVisible).toBe(false);
    expect(flattenRetailAuditChildRows(tree)).toEqual([]);
  });
  it('uses runtime option visibility and ignores a hidden selected required option', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const choice = {
      ...question('choice', 'retail', FormQuestionTypesEnum.UniqueSelect),
      questionOptions: [
        { uniqueId: 'option', uniqueIdPerForm: 'option-form', canShow: true, runtimeVisibility: false, title: 'Hidden option' },
        { uniqueId: 'visible', uniqueIdPerForm: 'visible-form', canShow: true, runtimeVisibility: true, title: 'Visible option' },
      ],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [choice], [{ questionId: 'choice-form', answer: 'option-form' }]);
    expect(tree[0].options[0].visible).toBe(false);
    expect(validateRetailAuditChildTree(tree)).toBe(false);
  });
  it('applies archived defaults and numeric bounds to Point and scale answers', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const point = question('point', 'retail', FormQuestionTypesEnum.Point);
    const nps = question('nps', 'retail', FormQuestionTypesEnum.NPS);
    const tree = buildRetailAuditChildTree(root, [point, nps]);
    expect(tree[0].minimumAnswer).toBe(0);
    expect(tree[0].maximumAnswer).toBe(100);
    expect(tree[1].minimumAnswer).toBe(0);
    expect(tree[1].maximumAnswer).toBe(10);
    const completed = updateRetailAuditChildAnswer(
      updateRetailAuditChildAnswer(tree, 'point-form', 50), 'nps-form', 10,
    );
    expect(validateRetailAuditChildTree(completed)).toBe(true);
    const invalidPoint = updateRetailAuditChildAnswer(completed, 'point-form', 101);
    expect(validateRetailAuditChildTree(invalidPoint)).toBe(false);
  });
  it('applies scalar validators to RetailAudit child answers before marking a product complete', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const email = question('email', 'retail', FormQuestionTypesEnum.Email);
    const masked = {
      ...question('masked', 'retail', FormQuestionTypesEnum.CustomMaskShortText),
      settings: { maskRegEx: '^[0-9]{4}' },
    } as unknown as QuestionModel;
    const numeric = {
      ...question('numeric', 'retail', FormQuestionTypesEnum.Numeric),
      settings: { isDecimal: true, maxDecimalDigit: 2 },
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [email, masked, numeric]);
    const valid = updateRetailAuditChildAnswer(
      updateRetailAuditChildAnswer(
        updateRetailAuditChildAnswer(tree, 'email-form', 'person@example.com'),
        'masked-form', '1234',
      ),
      'numeric-form', 12.34,
    );
    expect(validateRetailAuditChildTree(valid)).toBe(true);
    expect(validateRetailAuditChildTree(updateRetailAuditChildAnswer(valid, 'email-form', 'not-an-email'))).toBe(false);
    expect(validateRetailAuditChildTree(updateRetailAuditChildAnswer(valid, 'masked-form', '12ab'))).toBe(false);
    expect(validateRetailAuditChildTree(updateRetailAuditChildAnswer(valid, 'numeric-form', 12.345))).toBe(false);
  });
  it('preserves HasPriority answer order and enforces its configured maximum', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const priority = {
      ...question('priority', 'retail', FormQuestionTypesEnum.HasPriority),
      maximumAnswer: 2,
      questionOptions: [
        { uniqueId: 'first', uniqueIdPerForm: 'first-form', title: 'First' },
        { uniqueId: 'second', uniqueIdPerForm: 'second-form', title: 'Second' },
        { uniqueId: 'third', uniqueIdPerForm: 'third-form', title: 'Third' },
      ],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [priority], [
      { questionId: 'priority-form', answer: 'second,first' },
    ]);
    expect(isRetailAuditChildPriority(tree[0])).toBe(true);
    expect(tree[0].selectedOptionIds).toEqual(['second-form', 'first-form']);
    const valid = updateRetailAuditChildAnswer(tree, 'priority-form', 'second-form,first-form', [
      'second-form', 'first-form',
    ]);
    expect(validateRetailAuditChildTree(valid)).toBe(true);
    const invalid = updateRetailAuditChildAnswer(valid, 'priority-form', 'second-form,first-form,third-form', [
      'second-form', 'first-form', 'third-form',
    ]);
    expect(validateRetailAuditChildTree(invalid)).toBe(false);
  });
  it('projects image-backed single- and multi-choice options for RetailAudit child editors', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const single = {
      ...question('single-image', 'retail', FormQuestionTypesEnum.UniqueSelectWithImageOptions),
      questionOptions: [
        { uniqueId: 'one', uniqueIdPerForm: 'one-form', title: 'One', settings: { imageUrl: '/assets/one.svg' } },
        { uniqueId: 'two', uniqueIdPerForm: 'two-form', title: 'Two', settings: { imageUrl: '/assets/two.svg' } },
      ],
    } as unknown as QuestionModel;
    const multi = {
      ...question('multi-image', 'retail', FormQuestionTypesEnum.MultiSelectWithImageOptions),
      questionOptions: [
        { uniqueId: 'red', uniqueIdPerForm: 'red-form', title: 'Red', settings: { imageUrl: '/assets/red.svg' } },
        { uniqueId: 'blue', uniqueIdPerForm: 'blue-form', title: 'Blue', settings: { imageUrl: '/assets/blue.svg' } },
      ],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [single, multi]);
    expect(tree.map(node => node.options.map(option => option.imageUrl))).toEqual([
      ['/assets/one.svg', '/assets/two.svg'],
      ['/assets/red.svg', '/assets/blue.svg'],
    ]);
    expect(tree.every(isRetailAuditChildEditorSupported)).toBe(true);
    const selectedSingle = updateRetailAuditChildAnswer(tree, 'single-image-form', 'one-form', ['one-form']);
    expect(selectedSingle[0].selectedOptionIds).toEqual(['one-form']);
    const selectedMulti = updateRetailAuditChildAnswer(selectedSingle, 'multi-image-form', 'red-form,blue-form', [
      'red-form', 'blue-form',
    ]);
    expect(selectedMulti[1].selectedOptionIds).toEqual(['red-form', 'blue-form']);
    expect(validateRetailAuditChildTree(selectedMulti)).toBe(true);
  });

  it('projects legacy Emoji imageUrl settings and supports a single image-backed choice', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const emoji = {
      ...question('emoji', 'retail', FormQuestionTypesEnum.Emoji),
      questionOptions: [
        { uniqueId: 'happy', uniqueIdPerForm: 'happy-form', title: 'Happy', settings: { imageUrl: '/assets/happy.svg' } },
        { uniqueId: 'sad', uniqueIdPerForm: 'sad-form', title: 'Sad', settings: { imageUrl: '/assets/sad.svg' } },
      ],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [emoji]);
    expect(tree[0].options.map(option => option.imageUrl)).toEqual(['/assets/happy.svg', '/assets/sad.svg']);
    const selected = updateRetailAuditChildAnswer(tree, 'emoji-form', 'happy-form', ['happy-form']);
    expect(selected[0].selectedOptionIds).toEqual(['happy-form']);
    expect(validateRetailAuditChildTree(selected)).toBe(true);
  });

  it('preserves archived Rating icon selection and cumulative fill behavior', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const rating = {
      ...question('rating', 'retail', FormQuestionTypesEnum.Rating),
      settings: { ratingQuestionType: 2 },
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [rating]);
    expect(getRetailAuditRatingGlyph(tree[0])).toBe('♥');
    expect(tree[0].minimumAnswer).toBe(0);
    expect(tree[0].maximumAnswer).toBe(100);
    const answered = updateRetailAuditChildAnswer(tree, 'rating-form', 4);
    expect(isRetailAuditRatingStepFilled(answered[0], 1)).toBe(true);
    expect(isRetailAuditRatingStepFilled(answered[0], 4)).toBe(true);
    expect(isRetailAuditRatingStepFilled(answered[0], 5)).toBe(false);
    expect(getRetailAuditRatingGlyph({ ...tree[0], settings: { ratingQuestionType: 1 } })).toBe('👍');
    expect(getRetailAuditRatingGlyph({ ...tree[0], settings: { ratingQuestionType: 0 } })).toBe('★');
  });

  it('supports manual Location child coordinates using the legacy latitude,longitude,zoom answer', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const location = question('location', 'retail', FormQuestionTypesEnum.Location);
    const tree = buildRetailAuditChildTree(root, [location]);
    expect(isRetailAuditChildLocation(tree[0])).toBe(true);
    expect(isRetailAuditChildEditorSupported(tree[0])).toBe(true);
    expect(validateRetailAuditChildTree(updateRetailAuditChildAnswer(tree, 'location-form', '35.7,51.4,18'))).toBe(true);
    expect(validateRetailAuditChildTree(updateRetailAuditChildAnswer(tree, 'location-form', '100,51.4,18'))).toBe(false);
    expect(validateRetailAuditChildTree(updateRetailAuditChildAnswer(tree, 'location-form', '35.7,51.4,25'))).toBe(false);
  });

  it('restores and edits static SkuCount child rows with the archived answer shape', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const sku = {
      ...question('sku', 'retail', FormQuestionTypesEnum.SkuCount),
      questionOptions: [
        { uniqueId: 'sku-a', uniqueIdPerForm: 'sku-a-form', title: 'SKU A' },
        { uniqueId: 'sku-b', uniqueIdPerForm: 'sku-b-form', title: 'SKU B' },
      ],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [sku]);
    const node = tree[0];
    expect(isRetailAuditChildSkuCount(node)).toBe(true);
    expect(getRetailAuditSkuCountRows(node).map(row => ({
      id: row.questionOptionUniqueId, title: row.answerTitle, total: row.total,
    }))).toEqual([
      { id: 'sku-a', title: 'SKU A', total: null },
      { id: 'sku-b', title: 'SKU B', total: null },
    ]);
    expect(isRetailAuditChildEditorSupported(node)).toBe(true);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
    const updatedRows = updateRetailAuditSkuCountRows(node, 'sku-a', 2.5);
    const partiallyFilled = updateRetailAuditChildAnswer(tree, node.questionId, updatedRows as unknown as AnswerValue);
    expect(validateRetailAuditChildTree(partiallyFilled)).toBe(false);
    const allFilledRows = updateRetailAuditSkuCountRows(
      { ...node, answer: updatedRows as unknown as AnswerValue }, 'sku-b', 0,
    );
    const complete = updateRetailAuditChildAnswer(tree, node.questionId, allFilledRows as unknown as AnswerValue);
    expect(validateRetailAuditChildTree(complete)).toBe(true);
  });

  it('allows partially completed optional SkuCount rows but requires every total when required', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const optionalSku = {
      ...question('optional-sku', 'retail', FormQuestionTypesEnum.SkuCount),
      isRequired: false,
      questionOptions: [
        { uniqueId: 'sku-a', uniqueIdPerForm: 'sku-a-form', title: 'SKU A' },
        { uniqueId: 'sku-b', uniqueIdPerForm: 'sku-b-form', title: 'SKU B' },
      ],
    } as unknown as QuestionModel;
    const requiredSku = { ...optionalSku, uniqueId: 'required-sku', uniqueIdPerForm: 'required-sku-form', isRequired: true } as unknown as QuestionModel;

    const optionalTree = buildRetailAuditChildTree(root, [optionalSku]);
    const optionalRows = getRetailAuditSkuCountRows(optionalTree[0]);
    const partialOptional = updateRetailAuditChildAnswer(optionalTree, optionalTree[0].questionId, [
      { ...optionalRows[0], total: 3 },
      { ...optionalRows[1], total: null },
    ] as unknown as AnswerValue);
    // Once a SKU row is serialized, each row must have a numeric total even
    // when the overall question is optional; only an entirely untouched answer
    // retains the legacy undefined state.
    expect(validateRetailAuditChildTree(partialOptional)).toBe(false);

    const requiredTree = buildRetailAuditChildTree(root, [requiredSku]);
    const requiredRows = getRetailAuditSkuCountRows(requiredTree[0]);
    const partialRequired = updateRetailAuditChildAnswer(requiredTree, requiredTree[0].questionId, [
      { ...requiredRows[0], total: 3 },
      { ...requiredRows[1], total: null },
    ] as unknown as AnswerValue);
    expect(validateRetailAuditChildTree(partialRequired)).toBe(false);
  });

  it('rejects unknown and duplicate SkuCount option rows during RetailAudit validation', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const sku = {
      ...question('sku', 'retail', FormQuestionTypesEnum.SkuCount),
      questionOptions: [
        { uniqueId: 'sku-a', uniqueIdPerForm: 'sku-a-form', title: 'SKU A' },
        { uniqueId: 'sku-b', uniqueIdPerForm: 'sku-b-form', title: 'SKU B' },
      ],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [sku]);
    const rows = getRetailAuditSkuCountRows(tree[0]);
    const unknown = updateRetailAuditChildAnswer(tree, tree[0].questionId, [
      { ...rows[0], questionOptionUniqueId: 'not-in-definition', total: 1 },
    ] as unknown as AnswerValue);
    const duplicate = updateRetailAuditChildAnswer(tree, tree[0].questionId, [
      { ...rows[0], total: 1 },
      { ...rows[1], questionOptionUniqueId: rows[0].questionOptionUniqueId, total: 2 },
    ] as unknown as AnswerValue);

    expect(validateRetailAuditChildTree(unknown)).toBe(false);
    expect(validateRetailAuditChildTree(duplicate)).toBe(false);
  });

  it('initializes advanced SkuCount rows with the legacy zero total and permits optional empty values', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const sku = {
      ...question('sku', 'retail', FormQuestionTypesEnum.SkuCount),
      isRequired: false,
      settings: { skuAdvanceButtons: true },
      questionOptions: [{ uniqueId: 'sku-a', uniqueIdPerForm: 'sku-a-form', title: 'SKU A' }],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [sku]);
    expect(getRetailAuditSkuCountRows(tree[0])[0].total).toBe(0);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
  });

  it('treats Chart child questions as read-only display nodes, not required answers', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const chart = {
      ...question('chart', 'retail', FormQuestionTypesEnum.Chart),
      isRequired: true,
      dynamicDataUniqueId: 'chart-source',
      settings: {
        chartCategoryColumn: 'region',
        chartSetting: [{ title: 'Sales', nameSpace: 'sales', chartType: 'column' }],
      },
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [chart]);
    expect(isRetailAuditChildChart(tree[0])).toBe(true);
    expect(isRetailAuditChildEditorSupported(tree[0])).toBe(true);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
    const withOtherAnswer = buildRetailAuditChildTree(root, [
      chart,
      question('required-text', 'retail', FormQuestionTypesEnum.ShortText),
    ]);
    const answered = updateRetailAuditChildAnswer(withOtherAnswer, 'required-text-form', 'done');
    expect(validateRetailAuditChildTree(answered)).toBe(true);
  });

  it('renders Captcha children and requires a server-issued validation token', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const captcha = question('captcha', 'retail', FormQuestionTypesEnum.Captcha);
    const tree = buildRetailAuditChildTree(root, [captcha]);
    expect(isRetailAuditChildCaptcha(tree[0])).toBe(true);
    expect(isRetailAuditChildEditorSupported(tree[0])).toBe(true);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();

    const invalid = updateRetailAuditChildAnswer(tree, 'captcha-form', {
      answer: '',
      validationKey: '',
    } as unknown as AnswerValue);
    expect(validateRetailAuditChildTree(invalid)).toBe(false);

    const valid = updateRetailAuditChildAnswer(tree, 'captcha-form', {
      answer: 'server-validation-guid',
      validationKey: 'challenge-id',
    } as unknown as AnswerValue);
    expect(validateRetailAuditChildTree(valid)).toBe(true);
  });

  it('restores and validates RecordsOtherForms child selections from their initial dynamic options', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const records = {
      ...question('records', 'retail', FormQuestionTypesEnum.RecordsOtherForms),
      dynamicDataUniqueId: 'previous-forms',
      initialDynamicDataAnswer: [{
        dynamicDataUniqueId: 'previous-forms',
        identificationCode: 42,
        answerTitle: 'Previous record',
        ordering: 0,
        jsonValuesDictionary: { status: 'approved' },
      }],
    } as unknown as QuestionModel;
    const untouched = buildRetailAuditChildTree(root, [records]);
    expect(isRetailAuditChildRecordsOtherForms(untouched[0])).toBe(true);
    expect(isRetailAuditChildEditorSupported(untouched[0])).toBe(true);
    expect(untouched[0].options).toMatchObject([{ id: '42', title: 'Previous record', identificationCode: 42 }]);
    expect(validateRetailAuditChildTree(untouched)).toBeUndefined();

    const restored = buildRetailAuditChildTree(root, [records], [{
      questionId: 'records-form',
      answer: { identificationCode: 42, id: 42, answerTitle: 'Previous record', jsonValuesDictionary: { status: 'approved' } },
    }]);
    expect(restored[0].selectedOptionIds).toEqual(['42']);
    expect(validateRetailAuditChildTree(restored)).toBe(true);
  });

  it('renders HtmlFrame children as sanitized read-only content without requiring an answer', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const frame = {
      ...question('html-frame', 'retail', FormQuestionTypesEnum.HtmlFrame),
      title: '<p>Product instructions</p><script>alert(1)</script>',
      isRequired: true,
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [frame]);
    expect(isRetailAuditChildHtmlFrame(tree[0])).toBe(true);
    expect(isRetailAuditChildEditorSupported(tree[0])).toBe(true);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
  });

  it('supports DynamicAnswer child questions and validates the selected dynamic record identity', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const dynamic = {
      ...question('dynamic-answer', 'retail', FormQuestionTypesEnum.DynamicAnswer),
      dynamicDataUniqueId: 'products',
    } as unknown as QuestionModel;
    const untouched = buildRetailAuditChildTree(root, [dynamic]);
    expect(isRetailAuditChildDynamicAnswer(untouched[0])).toBe(true);
    expect(isRetailAuditChildEditorSupported(untouched[0])).toBe(true);
    expect(validateRetailAuditChildTree(untouched)).toBeUndefined();

    const restored = buildRetailAuditChildTree(root, [dynamic], [{
      questionId: 'dynamic-answer-form',
      answer: {
        identificationCode: 'SKU-42',
        answerTitle: 'Product 42',
        jsonValuesDictionary: { category: 'tools' },
      },
    }]);
    expect(restored[0].answer).toMatchObject({
      identificationCode: 'SKU-42',
      answerTitle: 'Product 42',
    });
    expect(validateRetailAuditChildTree(restored)).toBe(true);

    const malformed = updateRetailAuditChildAnswer(restored, 'dynamic-answer-form', {
      answerTitle: 'Missing identifier',
    } as unknown as AnswerValue);
    expect(validateRetailAuditChildTree(malformed)).toBe(false);
  });

  it('restores Dynamic SkuCount child rows and validates required totals', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const dynamicSku = {
      ...question('dynamic-sku', 'retail', FormQuestionTypesEnum.SkuCount_Dynamic),
      dynamicDataUniqueId: 'catalog',
      settings: { skuAdvanceButtons: true },
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [dynamicSku], [{
      questionId: 'dynamic-sku-form',
      answer: [{
        identificationCode: 101,
        answerTitle: 'SKU 101',
        quantity: 3,
        total: 8,
        history: [2, 6],
      }],
    }]);
    expect(isRetailAuditChildDynamicSkuCount(tree[0])).toBe(true);
    expect(isRetailAuditChildEditorSupported(tree[0])).toBe(true);
    expect(tree[0].dynamicDataUniqueId).toBe('catalog');
    expect(getRetailAuditDynamicSkuRows(tree[0])[0]).toMatchObject({
      identificationCode: 101,
      quantity: 3,
      total: 8,
      history: [2, 6],
      dynamicDataUniqueId: 'catalog',
    });
    expect(validateRetailAuditChildTree(tree)).toBe(true);

    const missingTotal = updateRetailAuditChildAnswer(tree, 'dynamic-sku-form', [{
      identificationCode: 101,
      answerTitle: 'SKU 101',
      quantity: 1,
      total: null,
      history: [],
    }]);
    expect(validateRetailAuditChildTree(missingTotal)).toBe(false);
  });

  it('allows untouched optional Dynamic SkuCount child answers', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const dynamicSku = {
      ...question('optional-dynamic-sku', 'retail', FormQuestionTypesEnum.SkuCount_Dynamic),
      isRequired: false,
      dynamicDataUniqueId: 'catalog',
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [dynamicSku]);
    expect(getRetailAuditDynamicSkuRows(tree[0])).toEqual([]);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();
  });

  it('rejects RetailAudit Matrix_Dynamic answers when child cells do not fill complete rows', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const matrix = {
      ...question('dynamic-matrix', 'retail', FormQuestionTypesEnum.Matrix_Dynamic),
      matrixParts: 2,
    } as unknown as QuestionModel;
    const cells = [
      { ...question('cell-1', 'dynamic-matrix', FormQuestionTypesEnum.Matrix_MultiShortText), isRequired: false },
      { ...question('cell-2', 'dynamic-matrix', FormQuestionTypesEnum.Matrix_MultiNumeric), isRequired: false },
      { ...question('cell-3', 'dynamic-matrix', FormQuestionTypesEnum.Matrix_MultiShortText), isRequired: false },
    ] as unknown as QuestionModel[];
    const tree = buildRetailAuditChildTree(root, [matrix, ...cells]);
    const answered = updateRetailAuditChildAnswer(tree, 'cell-1-form', 'value');
    expect(validateRetailAuditChildTree(answered)).toBe(false);
  });

  it('accepts a structurally valid RetailAudit Matrix_Dynamic layout with optional empty cells', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const matrix = {
      ...question('dynamic-matrix', 'retail', FormQuestionTypesEnum.Matrix_Dynamic),
      matrixParts: 2,
    } as unknown as QuestionModel;
    const cells = [
      { ...question('cell-1', 'dynamic-matrix', FormQuestionTypesEnum.Matrix_MultiShortText), isRequired: false },
      { ...question('cell-2', 'dynamic-matrix', FormQuestionTypesEnum.Matrix_MultiNumeric), isRequired: false },
      { ...question('cell-3', 'dynamic-matrix', FormQuestionTypesEnum.Matrix_MultiShortText), isRequired: false },
      { ...question('cell-4', 'dynamic-matrix', FormQuestionTypesEnum.Matrix_MultiNumeric), isRequired: false },
    ] as unknown as QuestionModel[];
    const tree = buildRetailAuditChildTree(root, [matrix, ...cells]);
    const answered = updateRetailAuditChildAnswer(tree, 'cell-1-form', 'value');
    expect(validateRetailAuditChildTree(answered)).toBe(true);
  });

  it('uses telephone input semantics for Phone and Mobile child questions', () => {
    const phone = question('phone', 'retail', FormQuestionTypesEnum.Phone);
    const mobile = question('mobile', 'retail', FormQuestionTypesEnum.Mobile);
    const tree = buildRetailAuditChildTree(
      question('retail', null, FormQuestionTypesEnum.RetailAudit),
      [phone, mobile],
    );
    expect(tree.map(isRetailAuditChildInputType)).toEqual(['tel', 'tel']);
  });

  it('supports source-verified Matrix_Dynamic cell answer types', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const numeric = question('numeric-cell', 'retail', FormQuestionTypesEnum.Matrix_MultiNumeric);
    const text = question('text-cell', 'retail', FormQuestionTypesEnum.Matrix_MultiShortText);
    const tree = buildRetailAuditChildTree(root, [numeric, text]);
    expect(tree.every(isRetailAuditChildEditorSupported)).toBe(true);
    expect(isRetailAuditChildInputType(tree[0])).toBe('number');
    expect(isRetailAuditChildInputType(tree[1])).toBe('text');
  });
  it('fails closed for unknown child question types even when they have descendants', () => {
    const unsupported = {
      ...question('unsupported', 'retail', 999 as FormQuestionTypesEnum),
      questionChilds: [{
        ...question('nested', 'unsupported', FormQuestionTypesEnum.ShortText),
        questionChilds: [],
      }],
    } as unknown as import('./retail-audit-child-state').RetailAuditChildNode;

    expect(isRetailAuditChildEditorSupported(unsupported)).toBe(false);
  });

  it('fails closed for RetailAudit child controls that require unavailable host-specific editors', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const hostBoundTypes = [
      FormQuestionTypesEnum.FileUpload,
      FormQuestionTypesEnum.VoiceRecord,
      FormQuestionTypesEnum.Payment,
      FormQuestionTypesEnum.OpenPopUpSection,
    ];
    const children = hostBoundTypes.map((type, index) =>
      question('host-bound-' + index, 'retail', type),
    );
    const tree = buildRetailAuditChildTree(root, children);
    expect(tree.map(isRetailAuditChildEditorSupported)).toEqual(hostBoundTypes.map(() => false));
    expect(isRetailAuditChildTreeStructurallyValid(tree)).toBe(true);
    // The UI's editorCanSave gate combines structural validity with renderer support.
    expect(tree.every(isRetailAuditChildEditorSupported)).toBe(false);
  });

  it('normalizes missing advanced SkuCount quantity and history fields on restore', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const sku = {
      ...question('sku', 'retail', FormQuestionTypesEnum.SkuCount),
      answer: [{ questionOptionUniqueId: 'sku-a-form', answerTitle: 'SKU A', total: 2 }],
      questionOptions: [{ uniqueId: 'sku-a', uniqueIdPerForm: 'sku-a-form', title: 'SKU A' }],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [sku], [{
      questionId: 'sku-form',
      answer: [{ questionOptionUniqueId: 'sku-a-form', answerTitle: 'SKU A', total: 2 }],
    }]);
    expect(getRetailAuditSkuCountRows(tree[0])[0]).toMatchObject({
      quantity: 1,
      history: [],
      total: 2,
    });
  });

  it('returns immutable copies of restored SkuCount rows without freezing API-owned objects', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const sku = {
      ...question('sku', 'retail', FormQuestionTypesEnum.SkuCount),
      answer: [{
        questionOptionUniqueId: 'sku-a-form',
        answerTitle: 'SKU A',
        total: 3,
        history: [1, 2],
        jsonValuesDictionary: { color: { value: 'blue' } },
        questionChilds: [{ questionId: 'child', answer: 'saved' }],
        retaliVariables: { price: '12' },
      }],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [sku], [{
      questionId: 'sku-form',
      answer: [{
        questionOptionUniqueId: 'sku-a-form', answerTitle: 'SKU A', total: 3,
        history: [1, 2], jsonValuesDictionary: { color: { value: 'blue' } },
        questionChilds: [{ questionId: 'child', answer: 'saved' }], retaliVariables: { price: '12' },
      }],
    }]);
    const original = tree[0].answer as unknown as Record<string, unknown>[];
    const rows = getRetailAuditSkuCountRows(tree[0]);
    expect(rows[0]).not.toBe(original[0]);
    expect(rows[0].history).not.toBe(original[0]['history']);
    expect(rows[0].jsonValuesDictionary).not.toBe(original[0]['jsonValuesDictionary']);
    expect(Object.isFrozen(rows)).toBe(true);
    expect(Object.isFrozen(rows[0])).toBe(true);
    expect(Object.isFrozen(rows[0].history)).toBe(true);
    expect(Object.isFrozen(rows[0].jsonValuesDictionary)).toBe(true);
    expect(Object.isFrozen(original[0])).toBe(false);
    expect(() => (rows[0].history as number[]).push(4)).toThrow();
    expect((original[0]['history'] as number[])).toEqual([1, 2]);
  });


  it('validates optional SkuCount values when present and rejects malformed restored rows', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const sku = {
      ...question('sku', 'retail', FormQuestionTypesEnum.SkuCount),
      isRequired: false,
    } as unknown as QuestionModel;
    const empty = buildRetailAuditChildTree(root, [sku]);
    expect(validateRetailAuditChildTree(empty)).toBeUndefined();

    const malformed = buildRetailAuditChildTree(root, [sku], [{
      questionId: 'sku-form', answer: 'not-an-array',
    }]);
    expect(validateRetailAuditChildTree(malformed)).toBe(false);

    const incomplete = buildRetailAuditChildTree(root, [sku], [{
      questionId: 'sku-form', answer: [{ questionOptionUniqueId: 'sku-a', total: null }],
    }]);
    expect(validateRetailAuditChildTree(incomplete)).toBe(false);

    const validZero = buildRetailAuditChildTree(root, [sku], [{
      questionId: 'sku-form', answer: [{ questionOptionUniqueId: 'sku-a', total: 0 }],
    }]);
    expect(validateRetailAuditChildTree(validZero)).toBe(true);
  });

  it('rejects duplicate selected option IDs in restored choice answers', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const choice = {
      ...question('choice', 'retail', FormQuestionTypesEnum.MultiSelect),
      questionOptions: [{ uniqueId: 'option', uniqueIdPerForm: 'option-form', title: 'Option' }],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [choice], [{
      questionId: 'choice-form',
      answer: 'option-form',
      selectedOptionIds: ['option-form', 'option-form'],
    }]);
    expect(validateRetailAuditChildTree(tree)).toBe(false);
  });

  it('validates static Matrix row structure and aligns cells by column position, not option IDs', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const matrix = { ...question('matrix', 'retail', FormQuestionTypesEnum.Matrix), matrixParts: 1 } as unknown as QuestionModel;
    const rowA = {
      ...question('row-a', 'matrix', FormQuestionTypesEnum.Matrix_Radio),
      questionOptions: [
        { uniqueId: 'a-1', uniqueIdPerForm: 'a-1-form', title: 'Yes' },
        { uniqueId: 'a-2', uniqueIdPerForm: 'a-2-form', title: 'No' },
      ],
    } as unknown as QuestionModel;
    const rowB = {
      ...question('row-b', 'matrix', FormQuestionTypesEnum.Matrix_Checkbox),
      questionOptions: [
        { uniqueId: 'b-1', uniqueIdPerForm: 'b-1-form', title: 'Yes' },
        { uniqueId: 'b-2', uniqueIdPerForm: 'b-2-form', title: 'No' },
      ],
    } as unknown as QuestionModel;
    const tree = buildRetailAuditChildTree(root, [matrix, rowA, rowB]);
    expect(isRetailAuditChildTreeStructurallyValid(tree)).toBe(true);
    expect(validateRetailAuditChildTree(tree)).toBeUndefined();

    const malformedRow = { ...rowB, questionOptions: [rowB.questionOptions[0]] } as unknown as QuestionModel;
    const malformed = buildRetailAuditChildTree(root, [matrix, rowA, malformedRow]);
    expect(isRetailAuditChildTreeStructurallyValid(malformed)).toBe(false);
    expect(validateRetailAuditChildTree(malformed)).toBe(false);
  });

  it('rejects incomplete two-dimensional static Matrix pairs', () => {
    const root = question('retail', null, FormQuestionTypesEnum.RetailAudit);
    const matrix = { ...question('matrix-2d', 'retail', FormQuestionTypesEnum.Matrix), matrixParts: 2 } as unknown as QuestionModel;
    const first = {
      ...question('first', 'matrix-2d', FormQuestionTypesEnum.Matrix_Radio),
      questionOptions: [{ uniqueId: 'first-option', uniqueIdPerForm: 'first-option-form', title: 'A' }],
    } as unknown as QuestionModel;
    const second = {
      ...question('second', 'matrix-2d', FormQuestionTypesEnum.Matrix_Checkbox),
      questionOptions: [{ uniqueId: 'second-option', uniqueIdPerForm: 'second-option-form', title: 'B' }],
    } as unknown as QuestionModel;
    const valid = buildRetailAuditChildTree(root, [matrix, first, second]);
    expect(isRetailAuditChildTreeStructurallyValid(valid)).toBe(true);

    const incomplete = buildRetailAuditChildTree(root, [matrix, first]);
    expect(isRetailAuditChildTreeStructurallyValid(incomplete)).toBe(false);
    expect(validateRetailAuditChildTree(incomplete)).toBe(false);
  });

});
