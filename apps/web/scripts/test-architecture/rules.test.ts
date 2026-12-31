import { expect, it } from 'vitest';
import { browserProjects, groupsFor } from './groups';
import { violations } from './rules';

const component = 'apps/web/src/client/Thing.test.tsx';
const spec = 'apps/web/e2e/feature.spec.ts';
const visitor = "import { test } from './visitor';\n";

it('allows execution, rendering, types and intentional style contracts', () => {
  expect(
    violations(
      component,
      `
    import type { Stats } from 'node:fs';
    import { Thing } from './Thing';
    it('runs', { skip: false, fails: false }, fn);
    render(<Thing />); // test.skip('example')
    expect(label()).toBe('Bun.file("Thing.tsx")');
  `,
    ),
  ).toEqual([]);
  expect(violations('motion.contract.test.ts', "import css from './motion.css?raw';")).toEqual([]);
  expect(violations(spec, `${visitor}test("tab", async ({context}) => context.newPage())`)).toEqual(
    [],
  );
});

it.each([
  'it("case", { fails: true }, fn)',
  'import.meta.glob("./*.tsx", { query: "raw" })',
  'import.meta.glob("./*.tsx", { as: "raw" })',
  'import.meta.glob("./*.tsx", { query: { raw: true } })',
  'it("case", { skip: true }, fn)',
  'describe("suite", { only: true }, fn)',
  'test("case", { todo: true }, fn)',
  'import.meta.glob("./*.tsx", { query: "?raw" })',
  'import text from "./Thing.tsx?raw"',
  'import("./Thing.tsx?raw")',
  'import { readFileSync as read } from "node:fs"',
  'require("fs").readFileSync(path)',
  'globalThis["Bun"].file(path)',
  'fetch(new URL("./Thing.tsx", import.meta.url).href)',
  'import source from "./Thing.tsx" with { type: "text" }',
  'import { it as check } from "vitest"; check.only("case", fn)',
  'import * as v from "vitest"; v.describe.skip("suite", fn)',
  'const run = test; run["skip"]("case", fn)',
  'test.describe.only("case", fn)',
  'it.skipIf(true)("case", fn)',
  'test.fixme()',
  'test.todo("later")',
  'import "./Other.test"',
])('reports a file and line for %s', (source) => {
  expect(violations(component, `\n${source}`)[0]).toContain(`${component}:2 `);
});

it.each([
  "import { test } from '@playwright/test'",
  "import('playwright')",
  `${visitor}test.use({ expectedFault: 'desk' })`,
  `${visitor}test.use({ context: unguarded })`,
  `${visitor}test.extend({ page: unguarded })`,
  `${visitor}browser.newPage()`,
  `${visitor}browser.newContext()`,
  `${visitor}chromium.launch()`,
  `${visitor}test.skip(true, "later")`,
  "import { test } from './unguarded'",
])('rejects browser fixture bypasses in %s', (source) => {
  expect(violations(spec, source).length).toBeGreaterThan(0);
});

it.each([
  ['src/client/new/logic.test.ts', 'unit'],
  ['src/client/new/logic.integration.test.ts', 'react-integration'],
  ['src/client/new/Thing.test.tsx', 'react-integration'],
  ['contracts/motion.contract.test.ts', 'contract'],
  ['src/shared/shape.test.ts', 'contract'],
  ['contracts/round-trip.test.ts', 'contract'],
  ['src/worker/api/new.test.ts', 'worker-integration'],
])('assigns %s exactly once', (file, group) => {
  expect(groupsFor(file)).toEqual([group]);
});

it('rejects misplaced contracts and unknown test locations', () => {
  expect(groupsFor('src/client/card.contract.test.ts')).toEqual([]);
  expect(groupsFor('other/card.test.ts')).toEqual([]);
  expect(violations('apps/web/src/worker/card.contract.test.ts', '')).toHaveLength(1);
  expect(violations('apps/web/src/worker/contracts/card.contract.test.ts', '')).toEqual([]);
});

it.each([
  "import {render} from '@testing-library/react'",

  "document.createElement('div')",
])('keeps runtime APIs out of units: %s', (source) => {
  expect(violations('apps/web/src/client/card.test.ts', source)).toHaveLength(1);
  expect(violations('apps/web/src/client/card.integration.test.ts', source)).toEqual([]);
});

it('keeps Worker bindings in workerd and integration tests out of contracts', () => {
  const code = "import('cloudflare:test')";
  expect(violations('apps/web/src/client/card.integration.test.ts', code)).toHaveLength(1);
  expect(violations('apps/web/src/worker/card.test.ts', code)).toEqual([]);
  expect(violations('apps/web/contracts/card.integration.test.ts', '')).toHaveLength(1);
});

it('requires project selectors and preserves duplicates for the coverage comparison', () => {
  expect(() => browserProjects('test:e2e')).toThrow();
  expect(() => browserProjects('benchmark --project --workers=2')).toThrow();
  expect(browserProjects('test:e2e --workers=2 --project desktop --project=desktop')).toEqual([
    'test:e2e --project=desktop',
    'test:e2e --project=desktop',
  ]);
});

it('allows feature detection but keeps DOM reads out of units', () => {
  const file = 'apps/web/src/client/card.test.ts';
  expect(violations(file, 'typeof window; typeof globalThis.document')).toEqual([]);
  for (const source of [
    'const {innerWidth} = window',
    'globalThis.document',
    'const doc = document',
    'read(window)',
  ]) {
    expect(violations(file, source)).toHaveLength(1);
    expect(violations(component, source)).toEqual([]);
  }
  expect(violations(file, 'window.innerWidth')).toHaveLength(1);
});
