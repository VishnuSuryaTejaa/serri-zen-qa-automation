import { test, expect, APIRequestContext } from '@playwright/test';
import { CONTACTS, CONTACTS_LIST, accessTokenFromStorage, apiContext, contactSearchBody } from '../../utils/api';
import { prefixed, uniquePhone, candidatePrefix, runId } from '../../utils/naming';

const runIdSuffix = () => runId.slice(-4);

let api: APIRequestContext;
test.beforeAll(async () => {
  api = await apiContext(accessTokenFromStorage());
});

async function createContact(name: string, phone: string) {
  return api.post(CONTACTS, { data: { name, phone_number: phone, country_code: '+91', email: '', tags: [] } });
}

async function search(term: string) {
  const res = await api.post(CONTACTS_LIST, { data: contactSearchBody(term) });
  expect(res.status()).toBe(200);
  const body = await res.json();
  return { total: body.pagination.total as number, contacts: body.data.contacts as Array<{ name: string; phone_number: string }> };
}

test.describe('API – contacts', () => {
  test('creates a prefixed contact and finds it by phone number', async () => {
    const name = prefixed('api_contact');
    const phone = uniquePhone(100);
    const res = await createContact(name, phone);
    expect(res.status(), await res.text()).toBeLessThan(300);

    const found = await search(phone);
    expect(found.total).toBe(1);
    expect(found.contacts[0].name).toBe(name);
    expect(found.contacts[0].phone_number).toBe(`91${phone}`); // stored in E.164 digits without "+"
  });

  test('rejects a duplicate phone number', async () => {
    const phone = uniquePhone(200);
    expect((await createContact(prefixed('api_dup'), phone)).status()).toBeLessThan(300);
    const dup = await createContact(prefixed('api_dup', 'copy'), phone);
    expect(dup.status()).toBeGreaterThanOrEqual(400);
    expect(await dup.text()).toMatch(/already exists/i);
  });

  test('rejects an invalid phone number', async () => {
    const res = await createContact(prefixed('api_badphone'), '12345');
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });

  test('search is case-insensitive on the name prefix', async () => {
    const lower = await search(candidatePrefix.toLowerCase());
    const upper = await search(candidatePrefix.toUpperCase());
    expect(lower.total).toBeGreaterThan(0);
    expect(lower.total).toBe(upper.total);
  });

  test('search finds a name whose letters after the first are all lowercase (control case)', async () => {
    const name = prefixed('api_fullname'); // e.g. Vishnu_api_fullname_abc123
    expect((await createContact(name, uniquePhone(300))).status()).toBeLessThan(300);
    const found = await search(name);
    expect(found.total).toBe(1);
    expect(found.contacts[0].name).toBe(name);
  });

  test('search finds mixed-case names right after creation (BUG-03: unreliable, often never found)', async () => {
    test.fail(
      true,
      'BUG-03 – contacts whose name has an uppercase letter after the first character of a word (e.g. Vishnu_Explore_Contact1) ' +
        'are not found by exact-name search for seconds to many minutes after creation (some never within 10+ min), ' +
        'while lowercase / Title Case names are found immediately',
    );
    const names = ['Api_MixedCase', 'Api_CamelCase', 'Api_UPPER'].map((k) => prefixed(k));
    for (const [i, name] of names.entries()) {
      expect((await createContact(name, uniquePhone(400 + i))).status()).toBeLessThan(300);
    }
    const totals = await Promise.all(names.map(async (n) => (await search(n)).total));
    expect(totals, `exact-name search totals for ${names.join(', ')}`).toEqual([1, 1, 1]);
  });

  test('search matches from the start of the name only (BUG-11: second word alone is not found)', async () => {
    test.fail(true, 'BUG-11 – searching a later word of a multi-word name (e.g. the surname) returns no results');
    const first = prefixed('api');
    const name = `${first} surname${runIdSuffix()}`;
    expect((await createContact(name, uniquePhone(500))).status()).toBeLessThan(300);
    expect((await search(name)).total).toBe(1); // whole name works
    expect((await search(name.split(' ')[1])).total).toBe(1); // second word alone does not
  });

  test('list pagination metadata is consistent', async () => {
    const res = await api.post(CONTACTS_LIST, { data: contactSearchBody('', 10) });
    const body = await res.json();
    expect(body.pagination.limit).toBe(10);
    expect(body.data.contacts.length).toBeLessThanOrEqual(10);
    expect(body.pagination.total_pages).toBe(Math.ceil(body.pagination.total / 10));
  });
});
