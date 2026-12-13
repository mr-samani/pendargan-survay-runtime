import { Routes } from '@angular/router';
import { VoteComponent } from '@vote/vote.component';
import { VoteResolver } from '@vote/vote-resolver';
import { SubmitResultComponent } from '@vote/submit-result/submit-result.component';

export const routes: Routes = [
  { path: '', redirectTo: '/mrs/test', pathMatch: 'full' },
  {
    path: ':tenancyName',
    children: [
      { path: 'submit-result', component: SubmitResultComponent },
      { path: ':shortLink', component: VoteComponent, resolve: { data: VoteResolver } },
    ],
  },
];
