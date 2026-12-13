import { Component, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { QuestionBase } from '../shared/question.base';
import { QuestionSharedModule } from '../shared/shared.module';

@Component({
  selector: 'question-html-frame',
  imports: [QuestionSharedModule],
  templateUrl: './HtmlFrame.html',
  styleUrl: './HtmlFrame.scss',
})
export class HtmlFrame extends QuestionBase implements OnInit, OnDestroy {
  private readonly host = inject(ElementRef<HTMLElement>);
  private stickyHost?: HTMLElement;

  ngOnInit(): void {
    const question = this.question();
    if (question.settings?.['stickyPosition'] !== true) return;
    this.stickyHost = this.host.nativeElement.parentElement ?? undefined;
    this.stickyHost?.classList.add('sticky-position');
    if (question.parentUniqueId) this.stickyHost?.classList.add('is-child');
  }

  ngOnDestroy(): void {
    this.stickyHost?.classList.remove('sticky-position', 'is-child');
  }
}
