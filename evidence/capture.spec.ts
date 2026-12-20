import { test, expect, Page, Response } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { ContactsPage } from '../pages/ContactsPage';
import { TemplatesPage } from '../pages/TemplatesPage';
import { CampaignsPage } from '../pages/CampaignsPage';
import { writeAudienceCsv } from '../utils/csv';
import { prefixed, uniquePhone, prefixedTemplateName } from '../utils/naming';
import { env } from '../utils/env';
import { accessTokenFromStorage, CONTACTS, CONTACTS_LIST, contactSearchBody } from '../utils/api';

const OUT = __dirname;
const ACCOUNT = process.env.ZEN_WABA_ACCOUNT ?? 'test';
const KNOWN_FAILED_TEMPLATE = 'vishnu_explore_tpl_a1'; // created manually on 20 Dec 2026 during exploration

type Capture = { bug: string; captured_at: string; url?: string; notes?: string[]; console_errors: string[]; network: unknown[] };

function shot(name: string) {
  return path.join(OUT, `${name}.png`);
}
function saveJson(name: string, data: unknown) {
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(data, null, 2));
}
async function body(r: Response) {
  return r.json().catch(async () => r.text().catch(() => ''));
}
function recorder(page: Page, bug: string): Capture & { attach: (r: Response) => Promise<void> } {
  const cap: Capture = { bug, captured_at: new Date().toISOString(), console_errors: [], network: [] };
  page.on('console', (m) => {
    if (m.type() === 'error') cap.console_errors.push(m.text());
  });
  return {
    ...cap,
    attach: async (r: Response) => {
      cap.network.push({ method: r.request().method(), url: r.url(), status: r.status(), body: await body(r) });
    },
    get console_errors() {
      return cap.console_errors;
    },
    get network() {
      return cap.network;
    },
  } as Capture & { attach: (r: Response) => Promise<void> };
}
const authHeaders = () => ({ authorization: `Bearer ${accessTokenFromStorage()}` });

test.describe.configure({ mode: 'serial' });

test('BUG-01 every template submission ends in Failed at the mock BSP', async ({ page }) => {
  const rec = recorder(page, 'BUG-01');
  const templates = new TemplatesPage(page);

  // 2nd reproduction: submit a brand-new template and watch its status.
  const name = prefixedTemplateName('evidence');
  await templates.gotoNew();
  await templates.fillTemplate({ name, account: ACCOUNT, body: 'Evidence template {{1}} from Vishnu QA.', samples: ['run'] });
  const created = page.waitForResponse((r) => r.url().includes('/api/v2/template') && r.request().method() === 'POST');
  await templates.submitButton().click();
  await rec.attach(await created);
  await expect(page).toHaveURL(/\/template-message\/my-template$/);
  await templates.search(name);
  const row = templates.rowByName(name);
  await expect(row).toBeVisible();
  await expect(row).toContainText(/Failed/i);
  await page.screenshot({ path: shot('BUG-01-new-template-status-failed'), fullPage: true });

  await templates.search('vishnu');
  await expect(templates.rows().first()).toBeVisible();
  await page.screenshot({ path: shot('BUG-01-template-list-all-failed'), fullPage: true });

  const api = await page.request.get(`${env.apiBaseUrl}/api/v2/template/account/${await accountId(page)}?limit=100&search=vishnu`, { headers: authHeaders() });
  const json = await api.json();
  const summary = (json.data as Array<{ name: string; status: string; rejected_reason: string; created_at: string }>).map((t) => ({
    name: t.name, status: t.status, rejected_reason: t.rejected_reason, created_at: t.created_at,
  }));
  saveJson('BUG-01-api-templates', { ...rec, url: api.url(), status_breakdown: countBy(summary.map((s) => s.status)), templates: summary, network: rec.network, console_errors: rec.console_errors });
  expect(summary.every((t) => t.status === 'FAILED')).toBeTruthy();
});

test('BUG-02 broadcast campaign cannot be completed: template picker offers nothing', async ({ page }) => {
  const rec = recorder(page, 'BUG-02');
  const campaigns = new CampaignsPage(page);
  const audience = writeAudienceCsv(test.info().outputPath('audience'), 3);
  await campaigns.goto();
  await campaigns.startBroadcastCampaign();
  await campaigns.uploadAudienceCsv(audience.path, 3);
  await campaigns.importAudience(3);
  await campaigns.selectSendingAccount(ACCOUNT);
  page.on('response', (r) => { if (r.url().includes('status=APPROVED')) void rec.attach(r); });
  const options = await campaigns.listTemplateOptions();
  await expect(page.getByRole('option', { name: 'No templates available' })).toBeVisible();
  await page.screenshot({ path: shot('BUG-02-no-templates-available'), fullPage: true });
  await page.keyboard.press('Escape');
  await expect(campaigns.confirmAndNext()).toBeDisabled();
  await page.screenshot({ path: shot('BUG-02-confirm-disabled'), fullPage: true });
  saveJson('BUG-02-capture', { ...rec, url: page.url(), selectable_templates: options, network: rec.network, console_errors: rec.console_errors });
  expect(options).toEqual([]);
});

test('BUG-03 mixed-case contact names cannot be found by name search', async ({ page }) => {
  const rec = recorder(page, 'BUG-03');
  const contacts = new ContactsPage(page);
  const name = prefixed('Evidence_MixedCase');
  const phone = uniquePhone(900);
  const create = await page.request.post(`${env.apiBaseUrl}${CONTACTS}`, { headers: authHeaders(), data: { name, phone_number: phone, country_code: '+91', email: '', tags: [] } });
  expect(create.ok()).toBeTruthy();

  await contacts.goto();
  const byName = await contacts.search(name);
  await expect(contacts.rows()).toHaveCount(0);
  await page.screenshot({ path: shot('BUG-03-search-by-exact-name-0-results'), fullPage: true });
  const byPhone = await contacts.search(phone);
  await expect(contacts.rowByName(name)).toHaveCount(1);
  await page.screenshot({ path: shot('BUG-03-same-contact-found-by-phone'), fullPage: true });

  const apiByName = await page.request.post(`${env.apiBaseUrl}${CONTACTS_LIST}`, { headers: authHeaders(), data: contactSearchBody(name) });
  const apiByPhone = await page.request.post(`${env.apiBaseUrl}${CONTACTS_LIST}`, { headers: authHeaders(), data: contactSearchBody(phone) });
  saveJson('BUG-03-api-search', {
    ...rec, contact: { name, phone },
    ui_totals: { by_exact_name: byName, by_phone: byPhone },
    api_by_name: { request: contactSearchBody(name), status: apiByName.status(), pagination: (await apiByName.json()).pagination },
    api_by_phone: { request: contactSearchBody(phone), status: apiByPhone.status(), pagination: (await apiByPhone.json()).pagination },
    console_errors: rec.console_errors,
  });
  expect(byName).toBe(0);
  expect(byPhone).toBe(1);
});

test('BUG-04 template preview shows "Sample 1/2" instead of the saved sample values', async ({ page }) => {
  const rec = recorder(page, 'BUG-04');
  const templates = new TemplatesPage(page);
  await templates.goto();
  await templates.search(KNOWN_FAILED_TEMPLATE);
  await templates.openPreview(KNOWN_FAILED_TEMPLATE);
  const dialog = templates.previewDialog();
  await expect(dialog).toContainText('Sample 1');
  await dialog.screenshot({ path: shot('BUG-04-preview-shows-sample-placeholders') });
  const api = await page.request.get(`${env.apiBaseUrl}/api/v2/template/account/${await accountId(page)}?limit=5&search=${KNOWN_FAILED_TEMPLATE}`, { headers: authHeaders() });
  const t = (await api.json()).data[0];
  saveJson('BUG-04-api-template', { ...rec, url: page.url(), template: { name: t.name, text: t.text, sample_text: t.sample_text, status: t.status }, preview_text_seen: await dialog.innerText(), console_errors: rec.console_errors });
  expect(t.sample_text).toContain('Vishnu');
});

test('BUG-05 campaign list ignores the datePreset=today filter it adds to the URL', async ({ page }) => {
  const rec = recorder(page, 'BUG-05');
  const campaigns = new CampaignsPage(page);
  await campaigns.goto();
  await expect(page).toHaveURL(/datePreset=today/);
  await expect(campaigns.rows().first()).toBeVisible();
  const dates = await campaigns.rows().locator('td').filter({ hasText: /\d{1,2} \w{3} \d{4}|20\d\d/ }).allInnerTexts();
  await page.screenshot({ path: shot('BUG-05-today-preset-shows-old-campaigns'), fullPage: true });
  const api = await page.request.get(`${env.apiBaseUrl}/project/v2/campaign/by-account/${await accountId(page)}?page=1&limit=20&search=&sort_by=created_at&sort_order=desc&archived=exclude`, { headers: authHeaders() });
  const json = await api.json();
  saveJson('BUG-05-capture', { ...rec, url: page.url(), rows_rendered: await campaigns.rows().count(), date_cells_sample: dates.slice(0, 10), api_created_at_sample: json.data.slice(0, 5).map((c: { name: string; created_at: string }) => ({ name: c.name, created_at: c.created_at })), console_errors: rec.console_errors });
  expect(await campaigns.rows().count()).toBeGreaterThan(0);
});

test('BUG-06 permission-error toasts fire on every page for calls the role is not allowed to make', async ({ page }) => {
  const rec = recorder(page, 'BUG-06');
  page.on('response', (r) => { if (r.status() === 403) void rec.attach(r); });
  await page.goto('/people/contacts');
  await expect(page.getByText(/insufficient permissions/i).first()).toBeVisible();
  await page.screenshot({ path: shot('BUG-06-people-insufficient-permissions-toast') });
  await page.goto('/campaigns');
  await expect(page.getByText(/permission to view chats/i).first()).toBeVisible();
  await page.screenshot({ path: shot('BUG-06-campaigns-view-chats-toast') });
  await page.waitForTimeout(500);
  saveJson('BUG-06-403-responses', { ...rec, network: rec.network, console_errors: rec.console_errors });
  expect(rec.network.length).toBeGreaterThan(0);
});

test('BUG-07 leading-zero 10-digit phone passes client validation, server returns raw error', async ({ page }) => {
  const rec = recorder(page, 'BUG-07');
  const contacts = new ContactsPage(page);
  await contacts.goto();
  await contacts.openAddContact();
  await contacts.fillContact({ name: prefixed('Evidence_LeadingZero'), phone: '0123400002' });
  await expect(contacts.dialog().getByText('10 / 10 digits')).toBeVisible();
  await expect(contacts.createButton()).toBeEnabled();
  await page.screenshot({ path: shot('BUG-07-leading-zero-accepted-by-form') });
  const res = page.waitForResponse((r) => /\/api\/v2\/contacts\/?$/.test(r.url()) && r.request().method() === 'POST');
  await contacts.createButton().click();
  await rec.attach(await res);
  await expect(page.getByText(/phone_number is invalid/i).first()).toBeVisible();
  await page.screenshot({ path: shot('BUG-07-raw-server-error-toast') });
  saveJson('BUG-07-capture', { ...rec, url: page.url(), network: rec.network, console_errors: rec.console_errors });
});

test('BUG-08 duplicate template name error leaks internal field name project_ids', async ({ page }) => {
  const rec = recorder(page, 'BUG-08');
  const templates = new TemplatesPage(page);
  await templates.gotoNew();
  await templates.fillTemplate({ name: KNOWN_FAILED_TEMPLATE, account: ACCOUNT, body: 'Duplicate name evidence from Vishnu QA.' });
  const res = page.waitForResponse((r) => r.url().includes('/api/v2/template') && r.request().method() === 'POST');
  await templates.submitButton().click();
  await rec.attach(await res);
  await expect(page.getByText(/already exists for one of the project_ids/i).first()).toBeVisible();
  await page.screenshot({ path: shot('BUG-08-duplicate-name-leaks-project_ids') });
  saveJson('BUG-08-capture', { ...rec, url: page.url(), network: rec.network, console_errors: rec.console_errors });
});

test('BUG-09 contacts table renders the literal text "null" in media/location custom fields', async ({ page }) => {
  const rec = recorder(page, 'BUG-09');
  const contacts = new ContactsPage(page);
  await contacts.goto();
  await expect(contacts.rows().first()).toBeVisible();
  const nullCell = page.locator('table tbody td', { hasText: /^null$/ }).first();
  await expect(nullCell).toBeAttached();
  await nullCell.scrollIntoViewIfNeeded();
  const header = await nullCell.evaluate((td) => {
    const idx = Array.from(td.parentElement!.children).indexOf(td);
    return td.closest('table')!.querySelectorAll('thead th')[idx]?.textContent?.trim();
  });
  const count = await page.locator('table tbody td', { hasText: /^null$/ }).count();
  await page.screenshot({ path: shot('BUG-09-null-rendered-in-custom-field-cells') });
  saveJson('BUG-09-capture', { ...rec, url: page.url(), first_null_column_header: header, null_cells_on_page: count, console_errors: rec.console_errors });
  expect(count).toBeGreaterThan(0);
});

test('BUG-10 CSV of 10-digit local numbers is pre-marked "Numbers Include Country Code" and Valid', async ({ page }) => {
  const rec = recorder(page, 'BUG-10');
  const campaigns = new CampaignsPage(page);
  const audience = writeAudienceCsv(test.info().outputPath('audience'), 5, 20);
  await campaigns.goto();
  await campaignsStart(campaigns);
  await campaigns.uploadAudienceCsv(audience.path, 5);
  const includeCode = page.getByRole('radio', { name: /Numbers Include Country Code/ });
  await expect(includeCode).toBeChecked();
  await page.screenshot({ path: shot('BUG-10-include-country-code-preselected'), fullPage: true });
  saveJson('BUG-10-capture', { ...rec, url: page.url(), csv_rows: audience.rows, console_errors: rec.console_errors });
});

test('BUG-11 contact search matches only from the start of the name (surname search finds nothing)', async ({ page }) => {
  const rec = recorder(page, 'BUG-11');
  const contacts = new ContactsPage(page);
  const surname = `surname${Date.now().toString(36)}`;
  const name = `${prefixed('evidence')} ${surname}`;
  const create = await page.request.post(`${env.apiBaseUrl}${CONTACTS}`, { headers: authHeaders(), data: { name, phone_number: uniquePhone(950), country_code: '+91', email: '', tags: [] } });
  expect(create.ok()).toBeTruthy();
  await contacts.goto();
  const full = await contacts.search(name);
  await expect(contacts.rowByName(name)).toHaveCount(1);
  const partial = await contacts.search(surname);
  await expect(contacts.rows()).toHaveCount(0);
  await page.screenshot({ path: shot('BUG-11-surname-search-0-results'), fullPage: true });
  saveJson('BUG-11-capture', { ...rec, url: page.url(), contact: name, totals: { full_name: full, surname_only: partial }, console_errors: rec.console_errors });
  expect(full).toBe(1);
  expect(partial).toBe(0);
});

async function campaignsStart(campaigns: CampaignsPage) {
  await campaigns.startBroadcastCampaign();
}
async function accountId(page: Page): Promise<string> {
  const me = await page.request.get(`${env.apiBaseUrl}/api/v1/account/me`, { headers: authHeaders() });
  return (await me.json()).data.account_id;
}
function countBy(values: string[]) {
  return values.reduce<Record<string, number>>((acc, v) => ((acc[v] = (acc[v] ?? 0) + 1), acc), {});
}
