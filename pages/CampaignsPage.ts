import { expect, Locator } from '@playwright/test';
import { AppShell } from './AppShell';

/** Campaigns list plus the 3-step Broadcast campaign wizard. */
export class CampaignsPage extends AppShell {
  readonly searchBox = () => this.page.getByPlaceholder('Search campaigns...');
  readonly newCampaignButton = () => this.page.getByRole('button', { name: 'New Campaign' });
  /** Data rows only – the empty state is rendered as a single row saying "No campaigns found". */
  readonly rows = () => this.page.locator('table tbody tr').filter({ hasNot: this.page.getByText('No campaigns found') });
  readonly emptyState = () => this.page.getByText('No campaigns found');

  // Wizard – step 1 (audience)
  readonly fileInput = () => this.page.locator('input[type="file"]');
  readonly importAndNext = () => this.page.getByRole('button', { name: 'Import & Next' });
  readonly confirmAndNext = () => this.page.getByRole('button', { name: /Confirm (&|and) Next/ });
  /** "<n> Contacts Selected" is rendered as two sibling spans; target their shared parent. */
  readonly contactsSelected = () => this.page.getByText('Contacts Selected', { exact: true }).locator('..');
  // Wizard – step 2 (template)
  readonly sendingAccountButton = () => this.page.getByRole('button', { name: /Select sending account/ });
  readonly templateButton = () => this.page.getByRole('button', { name: /Select a template|Select an account first/ });

  async goto() {
    await this.page.goto('/campaigns');
    await expect(this.page.getByRole('heading', { name: 'Campaigns' })).toBeVisible();
    await expect(this.newCampaignButton()).toBeVisible();
  }

  async search(term: string) {
    const response = this.page.waitForResponse(
      (r) => r.url().includes('/project/v2/campaign/by-account/') && r.url().includes(`search=${encodeURIComponent(term)}`),
    );
    await this.searchBox().fill(term);
    const json = await (await response).json();
    return (json.data ?? []) as Array<{ name: string; status: string; short_id: string }>;
  }

  rowByName(name: string): Locator {
    return this.rows().filter({ has: this.page.getByText(name, { exact: true }) });
  }

  async startBroadcastCampaign() {
    await this.newCampaignButton().click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog.getByText('Select Campaign Type')).toBeVisible();
    await dialog.getByRole('link', { name: 'Broadcast Campaign' }).click();
    await expect(this.page).toHaveURL(/\/campaigns\/create/);
    await expect(this.page.getByText('Select Audience')).toBeVisible();
  }

  async uploadAudienceCsv(path: string, expectedCount: number) {
    await this.fileInput().setInputFiles(path);
    await expect(this.page.getByText(`${expectedCount} Contacts Detected (Valid)`)).toBeVisible();
  }

  async importAudience(expectedCount: number) {
    await this.importAndNext().click();
    await expect(this.page).toHaveURL(/step=select-template/);
    await expect(this.contactsSelected()).toContainText(`${expectedCount}`);
  }

  async selectSendingAccount(displayName: string) {
    await this.sendingAccountButton().click();
    const option = this.page.getByText(displayName, { exact: true }).last();
    await expect(option).toBeVisible();
    await option.click();
    await expect(this.page.getByRole('button', { name: new RegExp(displayName) })).toBeVisible();
  }

  /** Opens the template picker and returns the selectable option labels (empty when none are approved). */
  async listTemplateOptions(): Promise<string[]> {
    await this.templateButton().click();
    const listbox = this.page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    const options = listbox.getByRole('option');
    await expect(options.first()).toBeVisible();
    const labels = (await options.allInnerTexts()).map((l) => l.trim());
    return labels.filter((l) => l && !/No templates available/i.test(l));
  }

  async pickTemplate(name: string) {
    await this.page.getByRole('listbox').getByRole('option', { name, exact: true }).click();
  }
}
