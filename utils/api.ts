import { request, APIRequestContext } from '@playwright/test';
import * as fs from 'fs';
import { env } from './env';
import { AUTH_FILE } from '../playwright.config';

/** Reads the session token that the auth setup project stored (cookie "access_token"). */
export function accessTokenFromStorage(): string {
  const state = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
  const token = state.cookies.find((c: { name: string }) => c.name === 'access_token')?.value;
  if (!token) throw new Error('access_token not found in storage state; run the setup project first');
  return token;
}

export async function apiContext(token?: string): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: env.apiBaseUrl,
    extraHTTPHeaders: token ? { authorization: `Bearer ${token}` } : {},
  });
}

export const ACCOUNT_ME = '/api/v1/account/me';
export const CONTACTS_LIST = '/api/v2/contacts/list';
export const CONTACTS = '/api/v2/contacts/';
export const templatesForAccount = (accountId: string) => `/api/v2/template/account/${accountId}`;
export const campaignsForAccount = (accountId: string) => `/project/v2/campaign/by-account/${accountId}`;
export const accountOverview = (accountId: string) => `/api/v2/account/${accountId}/overview`;

export function contactSearchBody(search: string, limit = 25) {
  return { page: 1, limit, sortBy: '', sortOrder: '', filters: [], filter_match_mode: 'all', search, search_values: [] };
}
