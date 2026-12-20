import { test, expect, APIRequestContext } from '@playwright/test';
import { ACCOUNT_ME, accessTokenFromStorage, apiContext, templatesForAccount } from '../../utils/api';

let api: APIRequestContext;
let accountId: string;
test.beforeAll(async () => {
  api = await apiContext(accessTokenFromStorage());
  accountId = (await (await api.get(ACCOUNT_ME)).json()).data.account_id;
});

test.describe('API – templates', () => {
  test('lists templates with a well-formed shape', async () => {
    const res = await api.get(`${templatesForAccount(accountId)}?limit=20`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    for (const t of body.data) {
      expect(t.name).toMatch(/^[a-z0-9_]+$/i);
      expect(['UTILITY', 'MARKETING', 'AUTHENTICATION']).toContain(t.category);
      expect(typeof t.status).toBe('string');
    }
  });

  test('search filters templates by name', async () => {
    const res = await api.get(`${templatesForAccount(accountId)}?search=vishnu&limit=50`);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
    for (const t of body.data) expect(t.name.toLowerCase()).toContain('vishnu');
  });

  test('at least one template is approved for the mock BSP (BUG-01: currently every template is Failed)', async () => {
    test.fail(true, 'BUG-01 – mock BSP rejects every submission with "[190/0] Token not authorized for this business account"');
    const res = await api.get(`${templatesForAccount(accountId)}?status=APPROVED&limit=5`);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test('failed templates always carry a rejected_reason', async () => {
    const res = await api.get(`${templatesForAccount(accountId)}?limit=100`);
    const body = await res.json();
    for (const t of body.data.filter((x: { status: string }) => x.status === 'FAILED')) {
      expect(t.rejected_reason, `template ${t.name} is FAILED without a reason`).toBeTruthy();
    }
  });
});
