import { test, expect } from '@playwright/test';
import { TemplatesPage } from '../pages/TemplatesPage';
import { prefixedTemplateName } from '../utils/naming';

const ACCOUNT = process.env.ZEN_WABA_ACCOUNT ?? 'test';
const KNOWN_STATUSES = ['Pending', 'Approved', 'Rejected', 'Failed', 'Submitted', 'In Review', 'Paused', 'Disabled'];

test.describe('Flow 2 – Templates', () => {
  let templates: TemplatesPage;

  test.beforeEach(async ({ page }) => {
    templates = new TemplatesPage(page);
  });

  test('creates a prefixed text template with placeholders and sees it in My Templates', async ({ page }) => {
    const name = prefixedTemplateName('tpl');
    await templates.gotoNew();
    await templates.fillTemplate({
      name,
      account: ACCOUNT,
      body: 'Hello {{1}}, your order {{2}} is confirmed. Thanks from Vishnu QA.',
      samples: ['Vishnu', 'ORD-1001'],
    });

    const result = await templates.submit();
    expect(result.status, JSON.stringify(result.body).slice(0, 300)).toBeLessThan(400);

    await expect(page).toHaveURL(/\/template-message\/my-template$/);
    const row = templates.rowByName(name);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Utility');
    await expect(row).toContainText('TEXT');
    const status = (await row.locator('td').nth(4).innerText()).trim();
    expect(KNOWN_STATUSES, `unexpected status "${status}"`).toContain(status);
    test.info().annotations.push({ type: 'template-status', description: `${name} -> ${status}` });
  });

  test('template search returns only templates whose name matches', async () => {
    await templates.goto();
    const term = 'vishnu';
    const results = await templates.search(term);
    expect(results.length).toBeGreaterThan(0);
    for (const t of results) expect(t.name.toLowerCase()).toContain(term);
    const names = await templates.rows().locator('td:nth-child(2)').allInnerTexts();
    for (const n of names) expect(n.toLowerCase()).toContain(term);
  });

  test('rejects template names with spaces, capitals or symbols', async ({ page }) => {
    await templates.gotoNew();
    await templates.nameInput().fill('Vishnu Explore TPL!');
    await expect(page.getByText(/only lowercase letters, numbers, and underscores/i)).toBeVisible();
  });

  test('rejects a duplicate template name for the same account', async ({ page }) => {
    const name = prefixedTemplateName('dup');
    await templates.gotoNew();
    await templates.fillTemplate({ name, account: ACCOUNT, body: 'Duplicate check from Vishnu QA.' });
    const first = await templates.submit();
    expect(first.status).toBeLessThan(400);

    await templates.gotoNew();
    await templates.fillTemplate({ name, account: ACCOUNT, body: 'Duplicate check from Vishnu QA (again).' });
    const second = await templates.submit();
    expect(second.status).toBeGreaterThanOrEqual(400);
    await expect(page.getByText(/already exists/i)).toBeVisible();
  });
});
