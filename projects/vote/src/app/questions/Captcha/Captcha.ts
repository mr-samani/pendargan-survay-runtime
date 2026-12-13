import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, Subscription } from 'rxjs';
import { API_BASE_URL } from '@service-proxies/core/api-config';
import { QuestionBase } from '../shared/question.base';
import { BotDetectCaptcha } from './botdetect-captcha';
import { CaptchaHelperService } from './captcha-helper.service';
import { CaptchaService } from './captcha.service';
import { buildCaptchaAnswer, buildCaptchaValidationRequest, parseCaptchaValidationResult } from './captcha-validation';
import type { AnswerValue } from '../../runtime/state/answer-state.types';

@Component({
  selector: 'question-captcha',
  imports: [CommonModule, FormsModule, BotDetectCaptcha],
  providers: [CaptchaService, CaptchaHelperService],
  templateUrl: './Captcha.html',
  styleUrl: './Captcha.scss',
})
export class Captcha extends QuestionBase implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  readonly challenge = viewChild(BotDetectCaptcha);
  readonly code = signal('');
  readonly loaded = signal(false);
  readonly checking = signal(false);
  readonly valid = signal(false);
  readonly error = signal<string | null>(null);
  private validationSubscription?: Subscription;

  get captchaEndpoint(): string {
    return (this.apiBaseUrl ?? '').replace(/\/+$/, '') + '/simple-captcha-endpoint.ashx';
  }

  ngOnDestroy(): void { this.validationSubscription?.unsubscribe(); }

  onCodeChanged(value: string): void {
    this.code.set(value);
    this.error.set(null);
    if (this.valid()) {
      this.valid.set(false);
      this.publish(null);
      this.challenge()?.reloadImage();
    }
  }

  onChallengeLoaded(): void { this.loaded.set(true); }
  onChallengeFailed(message: string): void {
    this.loaded.set(false);
    this.error.set(message);
  }

  async checkCaptcha(): Promise<void> {
    if (this.disabled() || this.checking() || this.valid() || !this.loaded()) return;
    const challenge = this.challenge();
    const question = this.question();
    const request = buildCaptchaValidationRequest(
      this.code(),
      question.uniqueIdPerForm ?? question.uniqueId ?? '',
      this.vote.formGuid,
      challenge?.captchaId ?? '',
    );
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
        if (result.validate && result.validateGuid) {
          const answer = buildCaptchaAnswer(result.validateGuid, challenge?.captchaId ?? '');
          if (!answer) {
            this.error.set('Captcha validation did not return a reusable challenge token.');
            this.resetChallenge();
            return;
          }
          this.valid.set(true);
          this.publish(answer);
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
    this.publish(null);
    this.challenge()?.reloadImage();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      void this.checkCaptcha();
    }
  }

  private publish(value: AnswerValue): void {
    const questionRef = this.question().uniqueIdPerForm ?? this.question().uniqueId ?? '';
    this.publishRuntimeAnswerChange({ kind: 'question-value', questionRef, value });
  }
}
