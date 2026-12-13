import { CommonModule } from '@angular/common';
import { Component, Injector, OnDestroy, OnInit, effect, inject, signal, computed } from '@angular/core';
import type { Subscription } from 'rxjs';
import { QuestionBase } from '../shared/question.base';
import { DynamicDataHttpLoader } from '../../runtime/data/dynamic-data-http-loader';
import { DynamicDataRefreshCoordinator } from '../../runtime/data/dynamic-data-refresh-coordinator';
import {
  projectSurveyChartRows,
  readSurveyChartSettings,
} from './chart-data';

@Component({
  selector: 'question-chart',
  imports: [CommonModule],
  templateUrl: './Chart.html',
  styleUrl: './Chart.scss',
})
export class Chart extends QuestionBase implements OnInit, OnDestroy {
  private readonly injector = inject(Injector);
  private readonly loader = inject(DynamicDataHttpLoader);
  private readonly refreshCoordinator = inject(DynamicDataRefreshCoordinator);
  private subscription?: Subscription;

  readonly options = signal<readonly import('../../runtime/data/dynamic-data-http-loader').DynamicDataOption[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly series = computed(() => readSurveyChartSettings(this.question().settings?.['chartSetting']));
  readonly rows = computed(() => projectSurveyChartRows(
    this.options(),
    String(this.question().settings?.['chartCategoryColumn'] ?? ''),
    this.series(),
  ));
  readonly maximumAbsoluteValue = computed(() => Math.max(
    0,
    ...this.rows().flatMap(row => row.values.map(value => Math.abs(value.value))),
  ));

  ngOnInit(): void {
    effect(() => {
      const question = this.question();
      const questionId = question.uniqueIdPerForm ?? question.uniqueId ?? '';
      const instanceId = this.vote.activeRuntimeAnswerInstanceId();
      const filterValue = question.effectiveFieldValueFilter();
      if (!questionId || !this.vote.formGuid) {
        this.error.set('Chart configuration is incomplete.');
        this.loading.set(false);
        return;
      }
      const registration = this.refreshCoordinator.registerQuestion(question, this.vote.formGuid);
      if (!registration || registration.mode !== 'chart') {
        this.error.set('Chart data source is not configured.');
        this.loading.set(false);
        return;
      }

      this.loader.activateInstance(instanceId);
      this.subscription?.unsubscribe();
      this.subscription = this.loader.watch(instanceId, questionId).subscribe(state => {
        this.loading.set(state.status === 'loading' || state.status === 'idle');
        this.options.set(state.data?.options ?? []);
        this.error.set(state.status === 'error'
          ? (state.error instanceof Error ? state.error.message : 'Chart data could not be loaded.')
          : null);
      });

      const result = this.refreshCoordinator.refresh({ instanceId, questionId, filterValue });
      if (result.status === 'unresolved-filter') {
        this.error.set('Chart filter contains an unresolved formula value.');
        this.loading.set(false);
      } else if (result.status === 'unregistered' || result.status === 'inactive-instance') {
        this.error.set('Chart data request is not available in the active survey instance.');
        this.loading.set(false);
      } else {
        this.error.set(null);
      }
    }, { injector: this.injector });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  barWidth(value: number): number {
    const maximum = this.maximumAbsoluteValue();
    return maximum > 0 ? Math.max(0, Math.min(100, Math.abs(value) / maximum * 100)) : 0;
  }
}
