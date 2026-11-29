import { CommonModule, NgComponentOutlet } from '@angular/common';
import { Component, ElementRef, ViewChild, computed } from '@angular/core';
import { QuestionBase } from '../shared/question.base';
import type { QuestionModel } from '../models/question';
import { projectPopupSectionQuestions, hasInvalidRequiredPopupQuestion } from './popup-section-state';

@Component({
  selector: 'question-popup',
  imports: [CommonModule, NgComponentOutlet],
  templateUrl: './Popup.html',
  styleUrl: './Popup.scss',
})
export class Popup extends QuestionBase {
  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;
  readonly sectionQuestions = computed(() => {
    const question = this.question();
    const sectionId = question.settings?.['formSectionUniqueId'] ?? question.formSectionUniqueId;
    return projectPopupSectionQuestions(this.vote.questions.filter(item =>
      item.formSectionUniqueId === sectionId && !item.parentUniqueId
    ).map(item => ({
      model: item,
      questionType: item.questionType,
      isActive: item.isActive === true,
      dontShow: item.dontShow === true,
      runtimeVisibility: item.runtimeVisibility(),
      legacyVisibility: item.canShow() === true,
      runtimeEndForm: item.runtimeEndForm(),
    }))).map(item => item.model);
  });

  open(): void {
    if (this.disabled()) return;
    const dialog = this.dialog?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
  }
  close(): void {
    const dialog = this.dialog?.nativeElement;
    if (dialog?.open) dialog.close();
  }
  childInputs(child: QuestionModel): Record<string, unknown> {
    return { question: child, disabled: this.disabled() };
  }
  save(): void {
    const children = this.sectionQuestions();
    const invalid = hasInvalidRequiredPopupQuestion(children.map(child => ({
      questionType: child.questionType,
      isActive: child.isActive === true,
      dontShow: child.dontShow === true,
      runtimeVisibility: child.runtimeVisibility(),
      legacyVisibility: child.canShow() === true,
      runtimeEndForm: child.runtimeEndForm(),
      isRequired: child.isRequired === true,
      invalid: child.invalid() === true,
      answer: child.answer,
    })));
    if (invalid) {
      this.vote.showRequiredFormQuestionValidate = true;
      return;
    }
    const question = this.question();
    question.answer = true;
    question.invalid.set(false);
    this.publishRuntimeAnswerChange({ kind: 'question-value', questionRef: question.uniqueIdPerForm ?? question.uniqueId ?? '', value: true });
    this.close();
  }
  reset(): void {
    for (const child of this.sectionQuestions()) {
      child.answer = null;
      child.invalid.set(false);
      for (const option of child.questionOptions ?? []) option.selected = false;
      this.publishRuntimeAnswerChange({ kind: 'question-value', questionRef: child.uniqueIdPerForm ?? child.uniqueId ?? '', value: null });
    }
    const question = this.question();
    question.answer = null;
    question.invalid.set(question.isRequired === true);
    this.publishRuntimeAnswerChange({ kind: 'question-value', questionRef: question.uniqueIdPerForm ?? question.uniqueId ?? '', value: null });
  }
}
