import { computed, inject, signal } from '@angular/core';
import { ExpressionActionsEnum, GetQuestionOptionDto } from '@service-proxies/models';
import { VoteService } from '../services/vote.service';
import { FilteredExpression } from './FilteredExpression';

export class AnswerModel extends GetQuestionOptionDto {
  originalTitle?: string;
  disabled?: boolean;
  // matrix text box
  answerDescription?: string;
  // sku question total
  total?: number;
  fullQuota?: boolean;
  /** ترتیب لود پرسش های اولویت دار */
  orderAnswer?: number;

  /** درصد باقی مانده در سهمیه */
  remainedPercent!: number | undefined;
  remainedCount!: number | undefined;
  /** Formula-driven option title kept outside the API definition snapshot. */
  readonly runtimeTitle = signal<string | undefined>(undefined);
  readonly effectiveTitle = computed(() => this.runtimeTitle() ?? this.title ?? '');

  setRuntimeTitle(value: string | null | undefined): void {
    const next = value ?? undefined;
    if (!Object.is(this.runtimeTitle(), next)) this.runtimeTitle.set(next);
  }

  /**
   * uniqueIdPerForm without dash
   * - used in formula
   */
  fid: string;

  expressions = new FilteredExpression();

  canShow = true;
  /** Legacy renderer selection projection backed by canonical selectedOptionIds. */
  selected?: boolean;
  /** Canonical visibility projection for the active answer instance. */
  runtimeVisibility?: boolean;
  /** Compatibility flag consumed by older renderer templates. */
  dontShow?: boolean;
  constructor(data?: AnswerModel) {
    super();
    if (data) {
      for (let property in data) {
        if (data.hasOwnProperty(property)) {
          (this as any)[property] = (data as any)[property];
        }
      }
    }

    this.originalTitle ??= this.title ?? '';
    this.rowNumber ??= 0;
    this.fid = this.uniqueIdPerForm?.replace(/-/g, '') ?? '';
  }
}
