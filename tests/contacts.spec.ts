import { test, expect } from '@playwright/test';
import { ContactsPage } from '../pages/ContactsPage';
import { prefixed, uniquePhone, candidatePrefix } from '../utils/naming';

test.describe('Flow 3 – People / Contacts', () => {
  let contacts: ContactsPage;

  test.beforeEach(async ({ page }) => {
    contacts = new ContactsPage(page);
    await contacts.goto();
  });

  test('creates a prefixed contact and finds it by phone number', async ({ page }) => {
    const contact = { name: prefixed('contact'), phone: uniquePhone(), tag: `${candidatePrefix}QA` };

    const body = await contacts.createContact(contact);
    expect(body.success ?? true).toBeTruthy();

    // The new contact must be the one (and only) result when searching by its number.
    const total = await contacts.search(contact.phone);
    expect(total).toBe(1);
    const row = contacts.rowByName(contact.name);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(contact.phone.slice(-4)); // phone column is masked: ******1234
    await expect(row).toContainText(contact.tag);
  });

  test('search by name prefix returns only contacts that match the term', async ({ page }) => {
    const contact = { name: prefixed('search'), phone: uniquePhone(7) };
    await contacts.createContact(contact);

    // A prefix unique to this run (not the full name) – e.g. "Vishnu_search_mxvz" – so the
    // assertion is about prefix matching and is not diluted by other runs' contacts.
    const term = contact.name.slice(0, candidatePrefix.length + 'search_'.length + 5);
    const total = await contacts.search(term);
    expect(total).toBeGreaterThanOrEqual(1);

    const names = await contacts.rows().locator('td:nth-child(2)').allInnerTexts();
    expect(names.length).toBeGreaterThanOrEqual(1);
    for (const name of names) {
      expect(name.toLowerCase(), `row "${name}" should match search term "${term}"`).toContain(term.toLowerCase());
    }
    await expect(contacts.rowByName(contact.name)).toHaveCount(1);
  });

  test('search with a term that matches nothing shows no contact rows', async () => {
    const total = await contacts.search(`${candidatePrefix}does_not_exist_${Date.now()}`);
    expect(total).toBe(0);
    await expect(contacts.rows()).toHaveCount(0);
  });

  test('rejects a second contact with an already-used phone number (de-duplication)', async () => {
    const contact = { name: prefixed('dedup'), phone: uniquePhone(13) };
    await contacts.createContact(contact);

    await contacts.openAddContact();
    await contacts.fillContact({ name: prefixed('dedup', 'copy'), phone: contact.phone });
    await contacts.createButton().click();

    await expect(contacts.dialog()).toContainText(/already exists/i);
    await expect(contacts.dialog()).toBeVisible(); // nothing was created, dialog stays open
  });

  test('validates the phone number length before submitting', async () => {
    await contacts.openAddContact();
    await contacts.fillContact({ name: prefixed('badphone'), phone: '12345' });
    await contacts.createButton().click();
    await expect(contacts.dialog()).toContainText('Phone number must be 10 digits');
    await expect(contacts.dialog()).toBeVisible();
  });
});
