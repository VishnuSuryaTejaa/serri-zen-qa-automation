import { expect, Page } from '@playwright/test';

/** Shared left-hand navigation available on every authenticated page. */
export class AppShell {
  constructor(readonly page: Page) {}

  readonly nav = {
    dashboard: () => this.page.getByRole('link', { name: 'Dashboard' }),
    people: () => this.page.getByRole('link', { name: 'People' }),
    campaigns: () => this.page.getByRole('link', { name: 'Campaigns' }),
    templates: () => this.page.getByRole('link', { name: 'Templates' }),
  };

  async expectSignedIn() {
    await expect(this.nav.people()).toBeVisible();
    await expect(this.page.getByRole('button', { name: 'Open account menu' })).toBeVisible();
  }

  /** Dismiss any transient toast so it never overlaps elements under test. */
  async dismissToasts() {
    const close = this.page.getByRole('button', { name: 'Dismiss notification' });
    while (await close.count()) {
      await close.first().click().catch(() => undefined);
      await this.page.waitForTimeout(100);
    }
  }
}
