import { env } from './env';

/** Unique-per-run suffix so parallel candidates / repeated runs never collide. */
export const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Everything this suite creates is prefixed with the candidate ID, e.g. Vishnu_contact_xyz. */
export function prefixed(kind: string, extra = ''): string {
  return `${env.candidateId}_${kind}_${runId}${extra ? `_${extra}` : ''}`;
}

/** Template names must be lowercase letters, digits and underscores only. */
export function prefixedTemplateName(kind: string): string {
  return `${env.candidateId}_${kind}_${runId}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
}

/**
 * A unique, syntactically valid Indian mobile number (10 digits, starts with 9).
 * Derived from the current time so every run creates a new contact instead of
 * colliding with the de-duplication rule.
 */
export function uniquePhone(offset = 0): string {
  const base = (Date.now() + offset) % 1_000_000_000; // 9 digits
  return `9${base.toString().padStart(9, '0')}`;
}

export const candidatePrefix = `${env.candidateId}_`;
