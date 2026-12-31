import { globSync, readFileSync } from 'node:fs';
import benchmark from '../../playwright.benchmark.config';
import browser from '../../playwright.config';
import vitest from '../../vitest.config';
import { groups, groupsFor } from './groups';
import { violations } from './rules';

const files = globSync(
  [
    'apps/web/**/*{.test,.spec,_test,_spec}.{ts,tsx,js,jsx,mjs,cjs,mts,cts}',
    'apps/web/{e2e,benchmarks}/**/*.{ts,tsx}',
    '{packages,tools}/**/*.{test,spec}.{ts,tsx}',
  ],
  { exclude: ['**/node_modules/**', '**/dist/**'] },
).sort();

const problems = [...new Set(files)].flatMap((file) => {
  const errors = violations(file, readFileSync(file, 'utf8'));
  if (file.startsWith('apps/web/') && /[._](test|spec)\.[cm]?[jt]sx?$/.test(file)) {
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
declare const Bun: { YAML: { parse(input: string): unknown } };
type Job = { steps: { run?: string }[]; strategy: { matrix: { include: { suite: string }[] } } };
const { jobs } = Bun.YAML.parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
  jobs: { checks: Job; browser: Job };
};
for (const command of ['bun run lint:tests', 'bun run test']) {
  if (!jobs.checks.steps.some((step) => step.run === command))
    problems.push(`CI must run ${command}`);
}
function requireCoverage(label: string, actual: string[], expected: string[]) {
  if (!expected.length || JSON.stringify(actual.sort()) !== JSON.stringify(expected.sort()))
    problems.push(`${label}: expected ${expected.join(', ')}, got ${actual.join(', ')}`);
}
const projects = vitest.test?.projects as { test: { name: string } }[];
requireCoverage(
  'Vitest projects',
  projects.map((project) => project.test.name),
  Object.values(groups).map((group) => group.name),
);
const suites = jobs.browser.strategy.matrix.include.flatMap(({ suite }) => {
  const [command, ...args] = suite.split(/\s+/);
  return args.map((arg) => `${command} ${arg}`);
});
const suiteCommand = `bun run \${{ matrix.suite }}`;
if (!jobs.browser.steps.some((step) => step.run === suiteCommand))
  problems.push('CI must run each browser suite.');
requireCoverage('CI browser projects', suites, [
  ...(browser.projects ?? []).map((project) => `test:e2e --project=${project.name}`),
  ...(benchmark.projects ?? []).map((project) => `benchmark --project=${project.name}`),
]);
if (!files.length) throw new Error('No tests found. Run from the repository root.');
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
