import { DOCUMENT } from '@angular/common';
import { Injectable, NgZone, inject } from '@angular/core';

@Injectable()
export class CaptchaHelperService {
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);

  getScript(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const script = this.document.createElement('script');
      script.src = url;
      script.async = true;
      script.type = 'text/javascript';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Captcha script could not be loaded.'));
      this.zone.runOutsideAngular(() => this.document.head.appendChild(script));
    });
  }

  changeRelativeToAbsoluteUrls(markup: string, endpoint: string): string {
    const handler = endpoint.split('/').pop() ?? '';
    const index = endpoint.lastIndexOf(handler);
    const backend = index >= 0 ? endpoint.slice(0, index) : endpoint;
    const safeMarkup = markup.replace(/<script\b[\s\S]*?<\/script>/gi, '');
    return safeMarkup.replace(/(src|href)="([^"]+)"/g, (_match, attribute: string, value: string) => {
      const absolute = /^(?:[a-z]+:)?\/\//i.test(value) || value.startsWith('data:')
        ? value
        : backend + handler + value.replace(new RegExp('^.*' + handler), '');
      return attribute + '="' + absolute + '"';
    });
  }
}
