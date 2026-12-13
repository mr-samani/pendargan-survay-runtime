import { Component, ElementRef, OnDestroy, OnInit, inject, input, output } from '@angular/core';
import { SecurityContext } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import { CaptchaHelperService } from './captcha-helper.service';
import { CaptchaService } from './captcha.service';

@Component({
  selector: 'botdetect-captcha',
  template: '',
})
export class BotDetectCaptcha implements OnInit, OnDestroy {
  readonly captchaStyleName = input('mainCaptcha');
  readonly captchaEndpoint = input.required<string>();
  readonly loaded = output<void>();
  readonly failed = output<string>();
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly service = inject(CaptchaService);
  private readonly helper = inject(CaptchaHelperService);
  private subscription?: Subscription;

  ngOnInit(): void {
    this.service.captchaStyleName = this.captchaStyleName();
    this.service.captchaEndpoint = this.captchaEndpoint();
    this.subscription = this.service.getHtml().subscribe({
      next: markup => {
        const rewritten = this.helper.changeRelativeToAbsoluteUrls(markup, this.service.captchaEndpoint);
        const sanitized = this.sanitizer.sanitize(SecurityContext.HTML, rewritten) ?? '';
        this.host.nativeElement.innerHTML = sanitized;
        void this.loadScriptIncludes();
      },
      error: () => this.failed.emit('Captcha challenge could not be loaded.'),
    });
  }

  ngOnDestroy(): void { this.subscription?.unsubscribe(); }

  get captchaId(): string {
    return this.service.botdetectInstance?.captchaId ?? '';
  }
  get userEnteredCaptchaCode(): string {
    return this.service.botdetectInstance?.userInput?.value ?? '';
  }
  reloadImage(): void {
    this.service.botdetectInstance?.reloadImage();
  }

  private async loadScriptIncludes(): Promise<void> {
    const id = (this.host.nativeElement.querySelector(
      '#BDC_VCID_' + this.captchaStyleName(),
    ) as HTMLInputElement | null)?.value;
    if (!id) {
      this.failed.emit('Captcha challenge did not return a challenge ID.');
      return;
    }
    const url = this.service.captchaEndpoint + '?get=script-include&c=' +
      encodeURIComponent(this.captchaStyleName()) + '&t=' + encodeURIComponent(id) + '&cs=201';
    try {
      await this.helper.getScript(url);
      this.loaded.emit();
    } catch {
      this.failed.emit('Captcha verification script could not be loaded.');
    }
  }
}
