import { test, expect, APIRequestContext } from '@playwright/test';
import { ACCOUNT_ME, accessTokenFromStorage, apiContext, campaignsForAccount } from '../../utils/api';

let api: APIRequestContext;
let accountId: string;
test.beforeAll(async () => {
  api = await apiContext(accessTokenFromStorage());
  accountId = (await (await api.get(ACCOUNT_ME)).json()).data.account_id;
});

const list = (query: string) => api.get(`${campaignsForAccount(accountId)}?${query}`);

test.describe('API – campaigns', () => {
  test('lists campaigns with pagination and known states', async () => {
    const res = await list('page=1&limit=5&search=&sort_by=created_at&sort_order=desc&archived=exclude');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeLessThanOrEqual(5);
    expect(body.pagination.limit).toBe(5);
    for (const c of body.data) {
      expect(c.short_id).toMatch(/^WA-\d+$/);
      expect(['DRAFT', 'SCHEDULED', 'QUEUED', 'PROCESSING', 'IN_PROGRESS', 'SENT', 'COMPLETED', 'STOPPED', 'PAUSED', 'FAILED']).toContain(c.status);
      expect(c.sent_count + c.failed_count).toBeLessThanOrEqual(c.total_recipients);
    }
  });

  test('campaigns are sorted by created_at descending when requested', async () => {
    const body = await (await list('page=1&limit=20&search=&sort_by=created_at&sort_order=desc&archived=exclude')).json();
    const times = body.data.map((c: { created_at: string }) => Date.parse(c.created_at));
    for (let i = 1; i < times.length; i++) expect(times[i - 1]).toBeGreaterThanOrEqual(times[i]);
  });

  test('search with a non-matching term returns an empty page', async () => {
    const body = await (await list(`page=1&limit=20&search=vishnu_nomatch_${Date.now()}&sort_by=created_at&sort_order=desc&archived=exclude`)).json();
    expect(body.data).toEqual([]);
    expect(body.pagination.total).toBe(0);
  });
});
