import { expect } from '@playwright/test';
import { AppShell } from './AppShell';

export class DashboardPage extends AppShell {
  async goto() {
    await this.nav.dashboard().click();
    await expect(this.page).toHaveURL(/\/dashboard/);
  }

  async expectLoaded() {
    await expect(this.page.getByRole('main')).toBeVisible();
    await expect(this.page.getByRole('button', { name: 'Open account menu' })).toBeVisible();
  }
}
