import type { DynamicDataOption } from '../../runtime/data/dynamic-data-http-loader';
import type { AnswerValue } from '../../runtime/state/answer-state.types';

export function findRecordsOtherFormsOption(options: readonly DynamicDataOption[], identificationCode: string): DynamicDataOption | undefined {
  if (!identificationCode) return undefined;
  return options.find(option => String(option.identificationCode) === identificationCode);
}

export function toRecordsOtherFormsAnswer(option: DynamicDataOption | undefined): AnswerValue {
  if (!option) return null;
  return {
    identificationCode: option.identificationCode,
    id: option.identificationCode,
    answerTitle: option.answerTitle ?? '',
    jsonValuesDictionary: { ...(option.jsonValuesDictionary ?? {}) },
  };
}
