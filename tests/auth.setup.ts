import { test as setup, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { env } from '../utils/env';
import { LoginPage } from '../pages/LoginPage';
import { AUTH_FILE } from '../playwright.config';

/**
 * Logs in once per run and stores the browser state (cookies + localStorage).
 * Every other project depends on this, so the UI and API tests reuse one session
 * instead of logging in repeatedly against the shared environment.
 */
setup('authenticate with the shared QA account', async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(env.username, env.password);
  await expect(page).toHaveURL(/\/(chatbot|dashboard)/);
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  await page.context().storageState({ path: AUTH_FILE });
});
