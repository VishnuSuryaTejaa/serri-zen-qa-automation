import { test, expect } from '@playwright/test';
import { env } from '../utils/env';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';

// This spec deliberately starts from a clean browser state (no stored session)
// so it exercises the real login form rather than the shared storageState.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Flow 1 – Login and dashboard', () => {
  test('signs in with the shared QA account and lands inside the app', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(env.username, env.password);

    await expect(page).toHaveURL(/\/(chatbot|dashboard)/);
    const dashboard = new DashboardPage(page);
    await dashboard.expectSignedIn();

    // Session is established for the configured user (verified through the app's own session call).
    const me = await page.request.get(`${env.apiBaseUrl}/api/v1/account/me`, {
      headers: { authorization: `Bearer ${await accessToken(page)}` },
    });
    expect(me.ok()).toBeTruthy();
    const body = await me.json();
    expect(body.data.agent.email).toBe(env.username);
  });

  test('dashboard page loads for the signed-in user', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(env.username, env.password);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await dashboard.expectLoaded();
    // All three in-scope modules are reachable from the navigation.
    await expect(dashboard.nav.people()).toHaveAttribute('href', '/people/contacts');
    await expect(dashboard.nav.campaigns()).toHaveAttribute('href', '/campaigns');
    await expect(dashboard.nav.templates()).toHaveAttribute('href', '/template-message/my-template');
  });
});

async function accessToken(page: import('@playwright/test').Page): Promise<string> {
  const cookies = await page.context().cookies();
  const token = cookies.find((c) => c.name === 'access_token')?.value;
  expect(token, 'access_token cookie should be set after login').toBeTruthy();
  return token!;
}
