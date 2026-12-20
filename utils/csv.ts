import * as fs from 'fs';
import * as path from 'path';
import { prefixed } from './naming';

const DATA_DIR = path.resolve(__dirname, '..', 'data');
/** The full reference CSV from the assignment is git-ignored (16,838 numbers); a 60-row sample is committed. */
const REFERENCE_CSV = ['unique_phone_numbers_16838.csv', 'sample_phone_numbers.csv']
  .map((f) => path.join(DATA_DIR, f))
  .find((f) => fs.existsSync(f))!;

/**
 * Builds a small audience CSV (name + phone_number) for the campaign wizard, taking
 * numbers from the reference CSV supplied with the assignment and giving every row a
 * candidate-prefixed name so nothing anonymous is created in the shared workspace.
 */
export function writeAudienceCsv(outDir: string, count: number, offset = 0): { path: string; rows: Array<{ name: string; phone: string }> } {
  const numbers = fs
    .readFileSync(REFERENCE_CSV, 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => /^\d{10}$/.test(l.trim()))
    .slice(offset, offset + count);
  const rows = numbers.map((phone, i) => ({ name: prefixed('csv', String(i + 1)), phone: phone.trim() }));
  const file = path.join(outDir, `${prefixed('audience')}.csv`);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(file, ['name,phone_number', ...rows.map((r) => `${r.name},${r.phone}`)].join('\n') + '\n');
  return { path: file, rows };
}
