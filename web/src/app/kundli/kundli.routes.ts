import type { Routes } from '@angular/router';

/** Add to the portal's routes; `provideHttpClient()` must be configured. */
export const kundliRoutes: Routes = [
  { path: 'kundli', loadComponent: () => import('./kundli-page.component').then(m => m.KundliPageComponent) },
  { path: 'kundli/saved', loadComponent: () => import('./saved-list.component').then(m => m.SavedListComponent) },
  { path: 'kundli/privacy', loadComponent: () => import('./privacy.component').then(m => m.KundliPrivacyComponent) },
  { path: 'kundli/data-deletion', loadComponent: () => import('./privacy.component').then(m => m.KundliPrivacyComponent) },
  { path: 'kundli/admin', loadComponent: () => import('./admin-list.component').then(m => m.AdminListComponent) },
];
