import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject, input, output, signal, viewChild } from '@angular/core';
import { finalize, Subscription } from 'rxjs';
import { API_BASE_URL } from '@service-proxies/core/api-config';
import { BotDetectCaptcha } from '../Captcha/botdetect-captcha';
import { CaptchaHelperService } from '../Captcha/captcha-helper.service';
import { CaptchaService } from '../Captcha/captcha.service';
import {
  buildCaptchaAnswer,
  buildCaptchaValidationRequest,
  parseCaptchaValidationResult,
  type CaptchaAnswerValue,
} from '../Captcha/captcha-validation';

@Component({
  selector: 'retail-audit-captcha-child',
  standalone: true,
  imports: [CommonModule, BotDetectCaptcha],
  providers: [CaptchaService, CaptchaHelperService],
  template: `
    <section class="retail-captcha">
      <botdetect-captcha captchaStyleName="mainCaptcha" [captchaEndpoint]="captchaEndpoint"
        (loaded)="loaded.set(true)" (failed)="onChallengeFailed($event)" />
      <div class="retail-captcha__entry">
        <input type="text" autocomplete="off" [value]="code()"
          [disabled]="disabled() || valid() || checking()"
          (input)="onCodeChanged($any($event.target).value)"
          (keydown.enter)="checkCaptcha()"
          aria-label="Captcha code" />
        @if (checking()) { <span role="status">Checking…</span> }
        @else if (valid()) { <span role="status">Verified</span> }
        @else {
          <button type="button" (click)="checkCaptcha()"
            [disabled]="disabled() || !loaded() || !code().trim()">Check</button>
        }
        <button type="button" (click)="resetChallenge()"
          [disabled]="disabled() || checking()" aria-label="Reload captcha">↻</button>
      </div>
      @if (error()) { <p role="alert">{{ error() }}</p> }
    </section>
  `,
  styles: [`
    .retail-captcha { display: grid; gap: .5rem; min-width: 0; }
    .retail-captcha__entry { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
    .retail-captcha__entry input { min-width: 8rem; flex: 1 1 10rem; }
    .retail-captcha p { color: var(--danger-color, #b42318); margin: 0; }
  `],
})
export class RetailAuditCaptchaChild implements OnInit, OnDestroy {
  readonly questionId = input.required<string>();
  readonly formGuid = input.required<string>();
  readonly disabled = input(false);
  readonly initialAnswer = input<Readonly<Record<string, string>> | null>(null);
  readonly validated = output<CaptchaAnswerValue | null>();
  readonly challenge = viewChild(BotDetectCaptcha);
  readonly code = signal('');
  readonly loaded = signal(false);
  readonly checking = signal(false);
  readonly valid = signal(false);
  readonly error = signal<string | null>(null);

  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private validationSubscription?: Subscription;

  get captchaEndpoint(): string {
    return (this.apiBaseUrl ?? '').replace(/\/+$/, '') + '/simple-captcha-endpoint.ashx';
  }

  ngOnInit(): void {
    const restored = this.initialAnswer();
    if (restored && typeof restored['answer'] === 'string' && restored['answer'].trim() &&
        typeof restored['validationKey'] === 'string' && restored['validationKey'].trim()) {
      this.valid.set(true);
    }
  }

  ngOnDestroy(): void {
    this.validationSubscription?.unsubscribe();
  }

  onCodeChanged(value: string): void {
    this.code.set(value);
    this.error.set(null);
    if (this.valid()) {
      this.valid.set(false);
      this.validated.emit(null);
      this.challenge()?.reloadImage();
    }
  }

  onChallengeFailed(message: string): void {
    this.loaded.set(false);
    this.error.set(message);
  }

  checkCaptcha(): void {
    if (this.disabled() || this.checking() || this.valid() || !this.loaded()) return;
    const captchaId = this.challenge()?.captchaId ?? '';
    const request = buildCaptchaValidationRequest(this.code(), this.questionId(), this.formGuid(), captchaId);
    if (!request) {
      this.error.set('Enter the captcha code before checking it.');
      return;
    }
    this.validationSubscription?.unsubscribe();
    this.checking.set(true);
    this.error.set(null);
    const base = (this.apiBaseUrl ?? '').replace(/\/+$/, '');
    this.validationSubscription = this.http.post<unknown>(
      base + '/api/services/app/VoterAnswerDetailValidation/ValidateVoterAnswerDetailData',
      request,
    ).pipe(finalize(() => this.checking.set(false))).subscribe({
      next: response => {
        const result = parseCaptchaValidationResult(response);
        const answer = result.validate && result.validateGuid
          ? buildCaptchaAnswer(result.validateGuid, captchaId) : undefined;
        if (answer) {
          this.valid.set(true);
          this.validated.emit(answer);
        } else {
          this.error.set('The captcha code is invalid. Try the refreshed challenge.');
          this.resetChallenge();
        }
      },
      error: () => {
        this.error.set('Captcha verification failed. Please try again.');
        this.resetChallenge();
      },
    });
  }

  resetChallenge(): void {
    if (this.disabled()) return;
    this.validationSubscription?.unsubscribe();
    this.checking.set(false);
    this.valid.set(false);
    this.code.set('');
    this.validated.emit(null);
    this.challenge()?.reloadImage();
  }
}
