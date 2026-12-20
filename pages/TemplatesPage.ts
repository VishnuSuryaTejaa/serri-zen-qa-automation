import { expect, Locator, Page } from '@playwright/test';
import { AppShell } from './AppShell';

export interface NewTemplate {
  name: string;
  account: string; // display name of the WhatsApp account, e.g. "test"
  body: string; // may contain {{1}}, {{2}} placeholders
  samples?: string[]; // sample values for {{1}}, {{2}}, ...
  category?: 'Utility' | 'Marketing' | 'Authentication';
  header?: string;
  footer?: string;
}

/** Templates > My Templates list and the Create New Template form. */
export class TemplatesPage extends AppShell {
  readonly searchBox = () => this.page.getByPlaceholder('Search templates...');
  readonly newTemplateButton = () => this.page.getByRole('button', { name: 'New Template' });
  readonly rows = () => this.page.locator('table tbody tr');
  readonly previewDialog = () => this.page.getByRole('dialog');

  // Create form
  readonly nameInput = () => this.page.getByPlaceholder('Enter name for your template');
  readonly accountButton = () => this.page.getByRole('button', { name: /Select Account|^test$/ });
  readonly bodyEditor = () => this.page.locator('[contenteditable="true"]').first();
  readonly headerInput = () => this.page.getByPlaceholder('Enter header text');
  readonly footerInput = () => this.page.getByPlaceholder('Enter footer text');
  readonly sampleInput = (n: number) => this.page.getByPlaceholder(`Enter Sample value for {{${n}}}`);
  readonly submitButton = () => this.page.getByRole('button', { name: 'Submit Template', exact: true });

  async goto() {
    await this.page.goto('/template-message/my-template');
    await expect(this.page.getByRole('tab', { name: 'My Templates' })).toBeVisible();
    await expect(this.newTemplateButton()).toBeVisible();
  }

  async gotoNew() {
    await this.page.goto('/template-message/my-template/new');
    await expect(this.nameInput()).toBeVisible();
  }

  /** Searches and waits for the templates API response that carries the term. */
  async search(term: string) {
    const response = this.page.waitForResponse(
      (r) => r.url().includes('/api/v2/template/account/') && r.url().includes(`search=${encodeURIComponent(term)}`),
    );
    await this.searchBox().fill(term);
    const json = await (await response).json();
    return (json.data ?? []) as Array<{ name: string; status: string; category: string; type: string }>;
  }

  rowByName(name: string): Locator {
    return this.rows().filter({ has: this.page.getByText(name, { exact: true }) });
  }

  async selectAccount(displayName: string) {
    await this.page.getByRole('button', { name: 'Select Account' }).click();
    const menu = this.page.getByRole('menu').or(this.page.locator('[role="listbox"], [data-radix-popper-content-wrapper]'));
    await expect(menu.first()).toBeVisible();
    await menu.first().getByText(displayName, { exact: true }).first().click();
    await expect(this.page.getByRole('button', { name: displayName, exact: true })).toBeVisible();
  }

  async fillTemplate(t: NewTemplate) {
    await this.nameInput().fill(t.name);
    if (t.category && t.category !== 'Utility') {
      await this.page.getByRole('radio', { name: t.category }).check();
    }
    await this.selectAccount(t.account);
    if (t.header) await this.headerInput().fill(t.header);
    await this.bodyEditor().click();
    await this.bodyEditor().fill(t.body);
    if (t.footer) await this.footerInput().fill(t.footer);
    for (const [i, sample] of (t.samples ?? []).entries()) {
      await this.sampleInput(i + 1).fill(sample);
    }
  }

  /** Submits the form and waits for the create-template API call. Returns the API response body. */
  async submit() {
    const created = this.page.waitForResponse(
      (r) => r.url().includes('/api/v2/template') && r.request().method() === 'POST',
    );
    await this.submitButton().click();
    const res = await created;
    return { status: res.status(), body: await res.json().catch(() => ({})) };
  }

  async openPreview(name: string) {
    await this.rowByName(name).getByText(name, { exact: true }).click();
    await expect(this.previewDialog()).toBeVisible();
    await expect(this.previewDialog().getByText(name)).toBeVisible();
  }
}
