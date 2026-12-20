import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true } as any);

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env and fill it in (never commit .env).`,
    );
  }
  return value;
}

/** All runtime configuration comes from environment variables; nothing is hardcoded in tests. */
export const env = {
  baseUrl: required('ZEN_BASE_URL'),
  apiBaseUrl: process.env.ZEN_API_URL ?? 'https://api.beta.serri.co.in',
  username: required('ZEN_USERNAME'),
  password: required('ZEN_PASSWORD'),
  candidateId: process.env.CANDIDATE_ID ?? 'Vishnu',
};
