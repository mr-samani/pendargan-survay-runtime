import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '@service-proxies/core/api-config';
import { Observable } from 'rxjs';
import type { ExpressionTrackingPayload } from './expression-tracking-payload';

export const EXPRESSION_TRACKING_ENDPOINT = '/api/services/app/ExpressionTracker/TrackExpression';

/** Non-blocking post-submit telemetry for the legacy expression tracking endpoint. */
@Injectable({ providedIn: 'root' })
export class ExpressionTrackingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  track(payload: ExpressionTrackingPayload): Observable<unknown> {
    const base = this.baseUrl.endsWith('/') ? this.baseUrl.slice(0, -1) : this.baseUrl;
    return this.http.post<unknown>(base + EXPRESSION_TRACKING_ENDPOINT, payload);
  }
}
