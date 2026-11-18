import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./dashboard/dashboard.component').then((m) => m.DashboardComponent) },
  { path: 'projects', loadComponent: () => import('./projects/projects.component').then((m) => m.ProjectsComponent) },
  { path: 'skills', loadComponent: () => import('./catalog/explore/explore.component').then((m) => m.ExploreComponent) },
  { path: 'skills/:name', loadComponent: () => import('./catalog/skill-detail/skill-detail.component').then((m) => m.SkillDetailComponent) },
  { path: 'submissions', loadComponent: () => import('./submissions/my-submissions/my-submissions.component').then((m) => m.MySubmissionsComponent) },
  {
    path: 'submissions/:id',
    loadComponent: () => import('./submissions/submission-detail/submission-detail.component').then((m) => m.SubmissionDetailComponent),
    data: { review: false },
  },
  { path: 'submit', loadComponent: () => import('./submissions/submit/submit.component').then((m) => m.SubmitComponent) },
  { path: 'approvals', loadComponent: () => import('./review/approvals/approvals.component').then((m) => m.ApprovalsComponent) },
  {
    path: 'approvals/:id',
    loadComponent: () => import('./submissions/submission-detail/submission-detail.component').then((m) => m.SubmissionDetailComponent),
    data: { review: true },
  },
  { path: 'settings', loadComponent: () => import('./settings/settings.component').then((m) => m.SettingsComponent) },
  { path: '**', redirectTo: '' },
];
