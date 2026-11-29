import { FormQuestionTypesEnum } from '@service-proxies/models';
export interface PopupSectionQuestion {
  readonly questionType: FormQuestionTypesEnum;
  readonly isActive?: boolean;
  readonly dontShow?: boolean;
  readonly runtimeVisibility?: boolean;
  readonly legacyVisibility?: boolean;
  readonly runtimeEndForm?: boolean;
  readonly isRequired?: boolean;
  readonly invalid?: boolean;
  readonly answer?: unknown;
}
export function isPopupQuestionVisible(question: PopupSectionQuestion): boolean {
  if (question.isActive !== true || question.dontShow === true || question.runtimeEndForm === true) return false;
  return question.runtimeVisibility === undefined ? question.legacyVisibility === true : question.runtimeVisibility;
}
export function projectPopupSectionQuestions<T extends PopupSectionQuestion>(questions: readonly T[]): readonly T[] {
  return Object.freeze(questions.filter(question =>
    question.questionType !== FormQuestionTypesEnum.Group && isPopupQuestionVisible(question)));
}
export function hasInvalidRequiredPopupQuestion(questions: readonly PopupSectionQuestion[]): boolean {
  return questions.some(question => isPopupQuestionVisible(question) && question.isRequired === true &&
    (question.invalid === true || isEmpty(question.answer)));
}
function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return record['identificationCode'] === null || record['identificationCode'] === undefined;
  }
  return false;
}
