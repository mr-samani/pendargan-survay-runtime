import { Component, computed } from '@angular/core';
import { QuestionBase } from '../shared/question.base';
import { QuestionSharedModule } from '../shared/shared.module';
import type { DynamicDataOption } from '../../runtime/data/dynamic-data-http-loader';
import { findRecordsOtherFormsOption, toRecordsOtherFormsAnswer } from './records-other-forms-state';

@Component({
  selector: 'question-records-other-forms',
  imports: [QuestionSharedModule],
  templateUrl: './RecordsOtherForms.html',
  styleUrl: './RecordsOtherForms.scss',
})
export class RecordsOtherForms extends QuestionBase {
  readonly options = computed(() => {
    const source = (this.question() as unknown as { initialDynamicDataAnswer?: readonly DynamicDataOption[] | null }).initialDynamicDataAnswer;
    return Array.isArray(source) ? source : [];
  });
  readonly selectedIdentificationCode = computed(() => {
    const answer = this.question().answer as DynamicDataOption | null | undefined;
    return answer?.identificationCode === undefined ? '' : String(answer.identificationCode);
  });
  select(rawIdentificationCode: string): void {
    if (this.disabled()) return;
    const option = findRecordsOtherFormsOption(this.options(), rawIdentificationCode);
    const question = this.question();
    (question as unknown as { answer: DynamicDataOption | null }).answer = option ?? null;
    this.publishRuntimeAnswerChange({
      kind: 'question-value',
      questionRef: question.uniqueIdPerForm ?? question.uniqueId ?? '',
      value: toRecordsOtherFormsAnswer(option),
    });
    question.invalid.set(question.isRequired === true && !option);
  }
}
