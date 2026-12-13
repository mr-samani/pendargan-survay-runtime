import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_BASE_URL } from '../../../service-proxies/core/api-config';
import { RegionSelectorComponent } from './region-selector.component';

describe('RegionSelectorComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RegionSelectorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads first-level regions and emits only the selected leaf', async () => {
    const fixture = TestBed.createComponent(RegionSelectorComponent);
    fixture.componentRef.setInput('formGuid', 'form-guid');
    const selected: (string | null)[] = [];
    fixture.componentInstance.regionChange.subscribe((value) => selected.push(value));
    fixture.detectChanges();

    const firstLevel = http.expectOne('/api/services/app/RegionsAdditions/GetAllPollQuotaByGuid');
    expect(firstLevel.request.body).toEqual({ guid: 'form-guid', parentRegionUniqueId: undefined });
    firstLevel.flush({ result: [
      { uniqueId: 'province', title: 'Province', hasChildren: true, hasCapacity: false },
    ] });
    await fixture.whenStable();

    const loadingChildren = fixture.componentInstance.selectRegion(0, 'province');
    const secondLevel = http.expectOne('/api/services/app/RegionsAdditions/GetAllPollQuotaByGuid');
    expect(secondLevel.request.body.parentRegionUniqueId).toBe('province');
    secondLevel.flush({ result: [
      { uniqueId: 'city', title: 'City', hasChildren: false, hasCapacity: true },
    ] });
    await loadingChildren;

    await fixture.componentInstance.selectRegion(1, 'city');
    expect(selected).toEqual([null, 'city']);
    expect(fixture.componentInstance.levels()).toHaveLength(2);
  });

  it('does not emit a region when the selected area has no remaining capacity', async () => {
    const fixture = TestBed.createComponent(RegionSelectorComponent);
    fixture.componentRef.setInput('formGuid', 'form-guid');
    const selected: (string | null)[] = [];
    fixture.componentInstance.regionChange.subscribe((value) => selected.push(value));
    fixture.detectChanges();

    http.expectOne('/api/services/app/RegionsAdditions/GetAllPollQuotaByGuid')
      .flush({ result: [
        { uniqueId: 'full', title: 'Full', hasChildren: false, hasCapacity: false },
      ] });
    await fixture.whenStable();

    await fixture.componentInstance.selectRegion(0, 'full');
    expect(selected).toEqual([null]);
    expect(fixture.componentInstance.capacityWarning()).toBe(true);
    expect(fixture.componentInstance.levels()[0].selectedId).toBe('');
  });
  it('shows backend errors and retries the failed region request', async () => {
    const fixture = TestBed.createComponent(RegionSelectorComponent);
    fixture.componentRef.setInput('formGuid', 'form-guid');
    fixture.detectChanges();

    http.expectOne('/api/services/app/RegionsAdditions/GetAllPollQuotaByGuid')
      .flush({ success: false, error: { message: 'Region service unavailable' }, result: null });
    await fixture.whenStable();
    expect(fixture.componentInstance.error()).toBe('Region service unavailable');

    const retry = fixture.componentInstance.retry();
    http.expectOne('/api/services/app/RegionsAdditions/GetAllPollQuotaByGuid')
      .flush({ success: true, result: [] });
    await retry;
    expect(fixture.componentInstance.error()).toBeNull();
  });
});
