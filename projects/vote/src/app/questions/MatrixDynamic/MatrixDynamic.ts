import { CommonModule, NgComponentOutlet } from '@angular/common';
import { Component, computed } from '@angular/core';
import { QuestionBase } from '../shared/question.base';
import type { QuestionModel } from '../models/question';
import { buildMatrixDynamicLayout, projectVisibleMatrixDynamicLayout } from './matrix-dynamic-layout';

@Component({
  selector: 'question-matrix-dynamic',
  imports: [CommonModule, NgComponentOutlet],
  templateUrl: './MatrixDynamic.html',
  styleUrl: './MatrixDynamic.scss',
})
export class MatrixDynamic extends QuestionBase {
  readonly children = computed(() => {
    const parent = this.question();
    const parentRefs = new Set([parent.uniqueId, parent.uniqueIdPerForm].filter((value): value is string => !!value));
    return this.vote.questions.filter((item) => !!item.parentUniqueId && parentRefs.has(item.parentUniqueId));
  });

  readonly layout = computed(() =>
    buildMatrixDynamicLayout(this.children(), this.question().matrixParts),
  );

  readonly visibleLayout = computed(() =>
    projectVisibleMatrixDynamicLayout(this.layout(), (child) => this.cellVisible(child)),
  );

  readonly matrixConfig = computed(() => {
    const config = this.question().settings?.['matrixConfig'];
    return config && typeof config === 'object'
      ? config as { readonly simpleMode?: boolean; readonly responsiveInMobile?: boolean; readonly columnSize?: Readonly<Record<number, number>> }
      : {};
  });

  rowHeadingWidth(): string {
    const width = this.matrixConfig().columnSize?.[0];
    return `${typeof width === 'number' && Number.isFinite(width) && width > 0 ? width : 250}px`;
  }

  columnWidth(originalColumnIndex: number): string | null {
    const width = this.matrixConfig().columnSize?.[originalColumnIndex + 1];
    return typeof width === 'number' && Number.isFinite(width) && width > 0
      ? `${width}px`
      : null;
  }

  cellVisible(child: QuestionModel): boolean {
    if (child.isActive !== true || child.runtimeEndForm()) return false;
    const runtimeVisibility = child.runtimeVisibility();
    return runtimeVisibility === undefined ? child.canShow() === true : runtimeVisibility;
  }

}
