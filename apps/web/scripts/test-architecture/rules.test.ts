import { expect, it } from 'vitest';
import { groupsFor } from './groups';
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
  ['src/client/new/motion.contract.test.ts', 'contract'],
  ['src/shared/shape.test.ts', 'contract'],
  ['contracts/round-trip.test.ts', 'contract'],
  ['src/worker/api/new.test.ts', 'worker-integration'],
])('assigns %s exactly once', (file, group) => {
  expect(groupsFor(file)).toEqual([group]);
});
