import { expect, Locator, Page } from '@playwright/test';
import { AppShell } from './AppShell';

export interface NewContact {
  name: string;
  phone: string; // 10 digit national number, +91 is the dialog default
  email?: string;
  tag?: string;
}

/** People > Contacts: list, search, and the "Add contact" dialog. */
export class ContactsPage extends AppShell {
  readonly searchBox = () => this.page.getByPlaceholder('Search by name, phone or email');
  readonly addContactButton = () => this.page.getByRole('button', { name: 'Add contact' });
  readonly dialog = () => this.page.getByRole('dialog');
  readonly nameInput = () => this.dialog().getByPlaceholder('e.g. Aditya Kumar');
  readonly phoneInput = () => this.dialog().getByPlaceholder('98765 43210');
  readonly emailInput = () => this.dialog().getByPlaceholder('name@email.com');
  readonly tagsInput = () => this.dialog().getByPlaceholder('VIP, Lead');
  readonly createButton = () => this.dialog().getByRole('button', { name: 'Create contact' });
  /** Data rows only (skeleton rows while loading contain no buttons). */
  readonly rows = () => this.page.locator('table tbody tr:has(button)');
  readonly contactCountLabel = () => this.page.getByText(/\d+ contacts?$/);

  async goto() {
    await this.page.goto('/people/contacts');
    await expect(this.page.getByRole('heading', { name: 'People' })).toBeVisible();
    await expect(this.searchBox()).toBeVisible();
  }

  /** Types a search term and waits for the matching contacts API response to land. */
  async search(term: string) {
    const response = this.page.waitForResponse(
      (r) =>
        r.url().includes('/api/v2/contacts/list') &&
        r.request().method() === 'POST' &&
        (r.request().postDataJSON()?.search ?? '') === term,
    );
    await this.searchBox().fill(term);
    const res = await response;
    const json = await res.json();
    return json.pagination?.total as number;
  }

  rowByName(name: string): Locator {
    return this.rows().filter({ has: this.page.getByText(name, { exact: true }) });
  }

  async openAddContact() {
    await this.addContactButton().click();
    await expect(this.dialog()).toBeVisible();
    await expect(this.dialog().getByRole('heading', { name: 'Add contact' })).toBeVisible();
  }

  async fillContact(contact: NewContact) {
    await this.nameInput().fill(contact.name);
    await this.phoneInput().fill(contact.phone);
    if (contact.email) await this.emailInput().fill(contact.email);
    if (contact.tag) {
      await this.tagsInput().fill(contact.tag);
      await this.tagsInput().press('Enter');
    }
  }

  /** Creates a contact via the dialog and waits for the create API call to succeed. */
  async createContact(contact: NewContact) {
    await this.openAddContact();
    await this.fillContact(contact);
    const created = this.page.waitForResponse(
      (r) => /\/api\/v2\/contacts\/?$/.test(r.url()) && r.request().method() === 'POST',
    );
    await this.createButton().click();
    const res = await created;
    expect(res.ok(), `create contact API responded ${res.status()}`).toBeTruthy();
    await expect(this.dialog()).toBeHidden();
    return res.json();
  }
}
