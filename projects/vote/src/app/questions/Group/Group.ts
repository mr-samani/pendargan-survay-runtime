import { CommonModule, NgComponentOutlet } from '@angular/common';
import { Component, computed } from '@angular/core';
import { QuestionBase } from '../shared/question.base';
import type { QuestionModel } from '../models/question';
import { projectGroupChildren } from './group-children';

@Component({
  selector: 'question-group',
  imports: [CommonModule, NgComponentOutlet],
  templateUrl: './Group.html',
  styleUrl: './Group.scss',
})
export class Group extends QuestionBase {
  readonly children = computed(() => {
    const parent = this.question();
    return projectGroupChildren(this.vote.questions.filter(item => item.parentUniqueId === parent.uniqueId));
  });

  childInputs(child: QuestionModel): Record<string, unknown> {
    return { question: child, disabled: this.disabled() };
  }
}
