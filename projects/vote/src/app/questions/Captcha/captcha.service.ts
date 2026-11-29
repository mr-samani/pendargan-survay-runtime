import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable()
export class CaptchaService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private styleName = 'mainCaptcha';
  private endpoint = '';

  set captchaStyleName(value: string) { this.styleName = value; }
  get captchaStyleName(): string { return this.styleName; }
  set captchaEndpoint(value: string) { this.endpoint = value.replace(/\/+$/, ''); }
  get captchaEndpoint(): string { return this.endpoint; }

  get botdetectInstance(): any {
    const global = (this.document.defaultView as (Window & { BotDetect?: any }) | null)?.BotDetect;
    return global?.getInstanceByStyleName(this.styleName);
  }

  getHtml(): Observable<string> {
    if (!this.endpoint) throw new Error('Captcha endpoint is not configured.');
    return this.http.get(this.endpoint + '?get=html&c=' + encodeURIComponent(this.styleName), {
      responseType: 'text',
    });
  }
}
