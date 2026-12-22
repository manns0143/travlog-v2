import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './support/api';
import { makeWorld, type Role, type World } from './support/world';

async function signedIn(page: Page, role: Role = 'owner'): Promise<World> {
  const world = makeWorld(role);
  await mockApi(page, world);
  await page.addInitScript(() => {
    localStorage.setItem(
      'travlog.e2eUser',
      JSON.stringify({
        uid: 'e2e-owner',
        name: 'Test Owner',
        email: 'owner@example.com',
        photoUrl: null,
      }),
    );
  });
  return world;
}

test('signs in and lands on the trips list', async ({ page }) => {
  await mockApi(page, makeWorld());
  await page.goto('/');
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Trips' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Vietnam/ })).toBeVisible();
});

test('opens a trip and shows its stops, even without the map', async ({ page }) => {
  await signedIn(page);
  await page.goto('/trips/t1');
  await expect(page.getByText('Old Quarter Hotel')).toBeVisible();
  await expect(page.getByText('Temple of Literature')).toBeVisible();
});

test('adds and ticks a note line', async ({ page }) => {
  const world = await signedIn(page);
  await page.goto('/trips/t1/notes/n1');
  const add = page.getByRole('textbox', { name: 'Add an item' });
  await add.fill('Sunscreen');
  await add.press('Enter');
  await expect(page.getByText('Sunscreen')).toBeVisible();

  await page.getByRole('button', { name: 'Tick Passport' }).click();
  await expect(page.getByRole('button', { name: 'Untick Passport' })).toBeVisible();
  await expect
    .poll(() => world.notes[0]!.items.find((i) => i.text === 'Passport')?.done)
    .toBe(true);
  expect(world.notes[0]!.items.map((i) => i.text)).toContain('Sunscreen');
});

test('search: an owner gets Google places, a viewer only the trip', async ({ page, browser }) => {
  await signedIn(page, 'owner');
  await page.goto('/trips/t1/search');
  await page.getByRole('searchbox', { name: 'Search this trip' }).fill('banh');
  await expect(page.getByText('Banh Mi 25')).toBeVisible();

  const viewerPage = await browser.newPage();
  const viewer = await signedIn(viewerPage, 'viewer');
  await viewerPage.goto('/trips/t1/search');
  await viewerPage.getByRole('searchbox', { name: 'Search this trip' }).fill('banh');
  await expect(viewerPage.getByText('Nothing on this trip matches')).toBeVisible();
  await expect(viewerPage.getByText('From Google')).toHaveCount(0);
  expect(viewer.calls.some((c) => c.includes('/places/'))).toBe(false);
  await viewerPage.close();
});

test('offline: shows the saved trip with the pill', async ({ page, context }) => {
  const world = await signedIn(page);
  // Online first: the list and the trip are both saved
  await page.goto('/');
  await page.getByRole('link', { name: /Vietnam/ }).click();
  await expect(page.getByText('Old Quarter Hotel')).toBeVisible();

  // Offline: go back and open the trip again inside the app (no page reload needed)
  world.down = true;
  await context.setOffline(true);
  await page.goBack();
  await page.getByRole('link', { name: /Vietnam/ }).click();
  await expect(page.getByText('Old Quarter Hotel')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /Offline|Can’t reach/ })).toBeVisible();
});
