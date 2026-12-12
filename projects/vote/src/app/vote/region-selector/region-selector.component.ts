import { Component, DestroyRef, EventEmitter, OnInit, Output, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { API_BASE_URL } from '../../../service-proxies/core/api-config';
import { GetAllPollRegionCapacityChildByPollId } from '../../../service-proxies/models';
import type { APIResult } from '../../../core/models/api.model';

interface RegionLevel {
  readonly parentUniqueId?: string;
  readonly regions: readonly GetAllPollRegionCapacityChildByPollId[];
  readonly selectedId: string;
}

@Component({
  selector: 'vote-region-selector',
  standalone: true,
  templateUrl: './region-selector.component.html',
  styleUrl: './region-selector.component.scss',
})
export class RegionSelectorComponent implements OnInit {
  readonly formGuid = input.required<string>();
  @Output('selectedRegionChange') readonly regionChange = new EventEmitter<string | null>();

  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly destroyRef = inject(DestroyRef);
  private requestRevision = 0;

  readonly levels = signal<readonly RegionLevel[]>([
    { regions: [], selectedId: '' },
  ]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly capacityWarning = signal(false);

  ngOnInit(): void {
    void this.loadLevel(0, undefined);
  }

  async selectRegion(index: number, uniqueId: string): Promise<void> {
    const current = this.levels();
    const level = current[index];
    const selected = level?.regions.find((item) => item.uniqueId === uniqueId);
    if (!selected) return;

    const next = current.slice(0, index + 1);
    next[index] = { ...level, selectedId: uniqueId };
    this.levels.set(next);
    this.capacityWarning.set(false);
    this.error.set(null);

    if (selected.hasChildren) {
      this.levels.set([...next, {
        parentUniqueId: selected.uniqueId,
        regions: [],
        selectedId: '',
      }]);
      this.regionChange.emit(null);
      await this.loadLevel(index + 1, selected.uniqueId);
      return;
    }

    if (selected.hasCapacity === false) {
      this.capacityWarning.set(true);
      next[index] = { ...next[index], selectedId: '' };
      this.levels.set(next);
      this.regionChange.emit(null);
      return;
    }

    this.regionChange.emit(selected.uniqueId ?? null);
  }

  async retry(): Promise<void> {
    const index = this.levels().length - 1;
    const parent = this.levels()[index]?.parentUniqueId;
    await this.loadLevel(index, parent);
  }

  private async loadLevel(index: number, parentRegionUniqueId?: string): Promise<void> {
    const revision = ++this.requestRevision;
    this.loading.set(true);
    this.error.set(null);
    try {
      const response = await new Promise<APIResult<GetAllPollRegionCapacityChildByPollId[]>>((resolve, reject) => {
        this.http.post<APIResult<GetAllPollRegionCapacityChildByPollId[]>>(
          `${this.baseUrl}/api/services/app/RegionsAdditions/GetAllPollQuotaByGuid`,
          { guid: this.formGuid(), parentRegionUniqueId },
        ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: resolve, error: reject });
      });
      if (revision !== this.requestRevision) return;
      if (response?.success === false) {
        throw new Error(response.error?.message || 'The region service rejected the request.');
      }
      const regions = (response?.result ?? []).map((item) =>
        item instanceof GetAllPollRegionCapacityChildByPollId
          ? item
          : GetAllPollRegionCapacityChildByPollId.fromJS(item),
      );
      const levels = this.levels().slice(0, index + 1);
      levels[index] = { parentUniqueId: parentRegionUniqueId, regions, selectedId: levels[index]?.selectedId ?? '' };
      this.levels.set(levels);
    } catch (reason) {
      if (revision === this.requestRevision) {
        this.error.set(reason instanceof Error && reason.message
          ? reason.message
          : 'Could not load regions. Please try again.');
      }
    } finally {
      if (revision === this.requestRevision) this.loading.set(false);
    }
  }
}
