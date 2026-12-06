import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { VoteService } from '../../questions/services/vote.service';
import { resolveSubmitRedirectUrl } from '../submit-result-redirect';

@Component({
  selector: 'app-submit-result',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './submit-result.component.html',
  styleUrl: './submit-result.component.scss',
})
export class SubmitResultComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly vote = inject(VoteService);

  get trackingCode(): string {
    return this.route.snapshot.queryParamMap.get('trackingCode') ?? '';
  }
  get message(): string {
    return this.route.snapshot.queryParamMap.get('message') ??
      this.vote.pollData?.messageAfterVoting ??
      'Your response has been submitted successfully.';
  }
  get returnUrl(): string {
    return this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
  }
  get language(): string {
    return this.route.snapshot.queryParamMap.get('lang') ?? this.vote.pollData?.languageName ?? '';
  }

  async copyTrackingCode(): Promise<void> {
    if (!this.trackingCode || !this.document.defaultView?.navigator.clipboard) return;
    await this.document.defaultView.navigator.clipboard.writeText(this.trackingCode);
  }

  close(): void {
    const redirect = resolveSubmitRedirectUrl(
      this.route.snapshot.queryParamMap.get('addressLink') ?? this.vote.pollData?.addressLink,
      this.route.snapshot.queryParamMap.get('sourceQuery') ?? '',
      this.document.defaultView?.location.origin ?? 'https://survey.invalid',
    );
    if (redirect) {
      this.document.defaultView?.location.assign(redirect);
      return;
    }
    if (this.returnUrl) void this.router.navigateByUrl(this.returnUrl);
  }

  newResponse(): void {
    if (this.returnUrl) void this.router.navigateByUrl(this.returnUrl);
  }
}
