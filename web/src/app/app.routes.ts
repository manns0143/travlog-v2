import type { Routes } from '@angular/router';
import { guestOnly, requireProfile, requireSetup } from './core/auth/guards';
import { smartOpening } from './core/auth/smart-opening.guard';

export const routes: Routes = [
  {
    path: 'welcome',
    title: 'Travlog',
    canActivate: [guestOnly],
    loadComponent: () => import('./pages/welcome/welcome').then((m) => m.WelcomePage),
  },
  {
    path: 'setup',
    title: 'Where’s home? · Travlog',
    canActivate: [requireSetup],
    loadComponent: () => import('./pages/setup/setup').then((m) => m.SetupPage),
  },
  {
    path: 'profile',
    title: 'Profile · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/profile/profile').then((m) => m.ProfilePage),
  },
  {
    path: 'status',
    title: 'Status · Travlog',
    loadComponent: () => import('./pages/status/status').then((m) => m.StatusPage),
  },
  {
    // No guard: the page handles signed-out visitors itself, so the invite isn't lost
    path: 'join',
    title: 'Join a trip · Travlog',
    loadComponent: () => import('./pages/join/join').then((m) => m.JoinPage),
  },
  {
    // must come before trips/:id, or "new" would be read as an id
    path: 'trips/new',
    title: 'New trip · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-new/trip-new').then((m) => m.TripNewPage),
  },
  {
    path: 'trips/:id/notes',
    title: 'Notes · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-notes/trip-notes').then((m) => m.TripNotesPage),
  },
  {
    path: 'trips/:id/notes/:noteId',
    title: 'Note · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-note/trip-note').then((m) => m.TripNotePage),
  },
  {
    path: 'trips/:id/pins/new',
    title: 'Add a pin · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-add-pin/trip-add-pin').then((m) => m.TripAddPinPage),
  },
  {
    path: 'trips/:id/pins/:pinId',
    title: 'Pin · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-pin/trip-pin').then((m) => m.TripPinPage),
  },
  {
    path: 'trips/:id/stops/:stopId',
    title: 'Edit stop · Travlog',
    canActivate: [requireProfile],
    loadComponent: () =>
      import('./pages/trip-stop-edit/trip-stop-edit').then((m) => m.TripStopEditPage),
  },
  {
    path: 'trips/:id/add',
    title: 'Add a stop · Travlog',
    canActivate: [requireProfile],
    loadComponent: () =>
      import('./pages/trip-add-stop/trip-add-stop').then((m) => m.TripAddStopPage),
  },
  {
    path: 'trips/:id/compare',
    title: 'Compare · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-compare/trip-compare').then((m) => m.TripComparePage),
  },
  {
    path: 'trips/:id',
    title: 'Trip · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-detail/trip-detail').then((m) => m.TripDetailPage),
  },
  {
    path: 'trips/:id/edit',
    title: 'Edit trip · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-edit/trip-edit').then((m) => m.TripEditPage),
  },
  {
    path: 'trips/:id/people',
    title: 'People · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-people/trip-people').then((m) => m.TripPeoplePage),
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'Trips · Travlog',
    canActivate: [requireProfile, smartOpening],
    loadComponent: () => import('./pages/trips/trips').then((m) => m.TripsPage),
  },
  {
    path: 'places/:placeId',
    title: 'Place · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/place-info/place-info').then((m) => m.PlaceInfoPage),
  },
  {
    path: 'trips/:id/search',
    title: 'Search · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-search/trip-search').then((m) => m.TripSearchPage),
  },
  {
    path: 'countries/:code',
    title: 'Country · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/country/country').then((m) => m.CountryPage),
  },
  {
    path: 'trips/:id/export',
    title: 'Share or print · Travlog',
    canActivate: [requireProfile],
    loadComponent: () => import('./pages/trip-export/trip-export').then((m) => m.TripExportPage),
  },
  { path: '**', redirectTo: '' },
];
