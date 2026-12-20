import { test, expect } from '@playwright/test';
import { env } from '../../utils/env';
import { ACCOUNT_ME, accessTokenFromStorage, apiContext, accountOverview } from '../../utils/api';

test.describe('API – authentication & session', () => {
  test('GET /account/me returns the signed-in agent for a valid token', async () => {
    const api = await apiContext(accessTokenFromStorage());
    const res = await api.get(ACCOUNT_ME);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.agent.email).toBe(env.username);
    expect(body.data.account_id).toMatch(/^[a-f0-9]{24}$/);
    expect(body.data.role.permissions.granted['contact.view']).toBe(true);
  });

  test('requests without a token are rejected with 401', async () => {
    const api = await apiContext();
    const res = await api.get(ACCOUNT_ME);
    expect(res.status()).toBe(401);
    expect((await res.json()).error).toMatch(/Authorization header|API-Key/i);
  });

  test('requests with a malformed token are rejected with 401', async () => {
    const api = await apiContext('not.a.valid.token');
    const res = await api.get(ACCOUNT_ME);
    expect(res.status()).toBe(401);
    expect((await res.json()).error).toMatch(/invalid token/i);
  });

  test('role without account-overview permission gets a clean 403 (root cause of BUG-06 toast noise)', async () => {
    const api = await apiContext(accessTokenFromStorage());
    const me = await (await api.get(ACCOUNT_ME)).json();
    const res = await api.get(accountOverview(me.data.account_id));
    expect(res.status()).toBe(403);
    expect((await res.json()).code).toBe('PERMISSION_DENIED');
  });
});
