import { globSync, readFileSync } from 'node:fs';
import { groupsFor } from './groups';
import { violations } from './rules';

const files = globSync(
  [
    'apps/web/**/*.{test,spec}.{ts,tsx}',
    'apps/web/{e2e,benchmarks}/**/*.{ts,tsx}',
    '{packages,tools}/**/*.{test,spec}.{ts,tsx}',
  ],
  { exclude: ['**/node_modules/**', '**/dist/**'] },
).sort();

const problems = [...new Set(files)].flatMap((file) => {
  const errors = violations(file, readFileSync(file, 'utf8'));
  if (file.startsWith('apps/web/') && /\.(test|spec)\.tsx?$/.test(file)) {
    const local = file.slice('apps/web/'.length);
    if (/^(e2e|benchmarks)\//.test(local)) {
      if (!local.endsWith('.spec.ts')) errors.push(`${file}:1 Name browser checks *.spec.ts.`);
    } else if (groupsFor(local).length !== 1) {
      errors.push(
        `${file}:1 Expected one Vitest project. Check scripts/test-architecture/groups.ts.`,
      );
    }
  }
  return errors;
});
if (!files.length) throw new Error('No tests found. Run from the repository root.');
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
