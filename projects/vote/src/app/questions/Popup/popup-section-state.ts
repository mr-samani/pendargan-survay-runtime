import { FormQuestionTypesEnum } from '@service-proxies/models';
export interface PopupSectionQuestion {
  readonly questionType?: FormQuestionTypesEnum;
  readonly isActive: boolean;
  readonly runtimeVisibility?: boolean;
  readonly legacyVisibility: boolean;
  readonly runtimeEndForm: boolean;
  readonly isRequired?: boolean;
  readonly invalid?: boolean;
  readonly answer?: unknown;
}
export function isPopupQuestionVisible(question: PopupSectionQuestion): boolean {
  if (!question.isActive || question.runtimeEndForm) return false;
  return question.runtimeVisibility === undefined ? question.legacyVisibility : question.runtimeVisibility;
}
export function projectPopupSectionQuestions<T>(questions: readonly T[], read: (question: T) => PopupSectionQuestion): readonly T[] {
  return Object.freeze(questions.filter(question => {
    const state = read(question);
    return state.questionType !== FormQuestionTypesEnum.Group && isPopupQuestionVisible(state);
  }));
}
export function hasInvalidRequiredPopupQuestion(questions: readonly PopupSectionQuestion[]): boolean {
  return questions.some(question => isPopupQuestionVisible(question) && question.isRequired === true &&
    (question.invalid === true || isEmpty(question.answer)));
}
function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return (value as Record<string, unknown>)['identificationCode'] == null;
  return false;
}
