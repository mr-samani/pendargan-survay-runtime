import { describe, expect, it } from 'vitest';
import { findRecordsOtherFormsOption, toRecordsOtherFormsAnswer } from './records-other-forms-state';
import type { DynamicDataOption } from '../../runtime/data/dynamic-data-http-loader';
const options: readonly DynamicDataOption[] = [
 { dynamicDataUniqueId: 'data', identificationCode: 12, answerTitle: 'Twelve', ordering: 1, jsonValuesDictionary: { score: '4' } },
 { dynamicDataUniqueId: 'data', identificationCode: 'A-2', answerTitle: 'Alpha', ordering: 2 },
];
describe('RecordsOtherForms answer projection', () => {
 it('matches numeric and string record IDs without coercing the stored identifier', () => {
  expect(findRecordsOtherFormsOption(options, '12')?.identificationCode).toBe(12);
  expect(findRecordsOtherFormsOption(options, 'A-2')?.identificationCode).toBe('A-2');
  expect(findRecordsOtherFormsOption(options, '')).toBeUndefined();
 });
 it('serializes the selected record fields using the DynamicAnswer payload contract', () => {
  expect(toRecordsOtherFormsAnswer(options[0])).toEqual({
   identificationCode: 12, id: 12, answerTitle: 'Twelve', jsonValuesDictionary: { score: '4' },
  });
  expect(toRecordsOtherFormsAnswer(undefined)).toBeNull();
 });
});
