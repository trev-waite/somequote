import { dirname, join } from 'node:path';
import { type ESTree, parseSync, Visitor } from 'vite';
import { groupsFor } from './groups';

const fixture = 'apps/web/e2e/visitor';
const executable =
  'Import and exercise the implementation. Move text checks to a .contract.test.ts file.';
const browser = 'Use test from e2e/visitor and its page or context so the browser checks run.';
const runnable = 'Register a runnable test. Filter locally with -t or --grep.';

function pathOf(node: ESTree.Node): string {
  if (node.type === 'MetaProperty') return `${node.meta.name}.${node.property.name}`;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'CallExpression') return pathOf(node.callee);
  if (node.type === 'ChainExpression') return pathOf(node.expression);
  if (node.type !== 'MemberExpression') return '';
  const key = node.computed ? literal(node.property) : pathOf(node.property);
  return `${pathOf(node.object)}.${key}`;
}

function literal(node?: ESTree.Node): string {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && !node.expressions.length)
    return node.quasis[0]?.value.raw ?? '';
  return '';
}

function rawQuery(value: ESTree.Node): boolean {
  if (value.type !== 'ObjectExpression') return /(?:^|[?&])raw\b/.test(literal(value));
  return value.properties.some(
    (item) => item.type === 'Property' && (pathOf(item.key) || literal(item.key)) === 'raw',
  );
}

export function violations(file: string, source: string): string[] {
  const parsed = parseSync(file, source);
  const problems = parsed.errors.map((error) => `${file}: ${error.message}`);
  const contract = /\.contract\.test\.tsx?$/.test(file);
  const local = file.replace(/^apps\/web\//, '');
  const [group] = groupsFor(local);
  const unit = group === 'unit';
  if (/\.integration\.test\./.test(local) && group === 'contract')
    problems.push(`${file}:1 Move integration tests to src/client/ or src/worker/.`);
  if (
    contract &&
    file.startsWith('apps/web/') &&
    !/^(src\/worker\/)?contracts\/.*\.contract\.test\.ts$/.test(local)
  )
    problems.push(`${file}:1 Put shared contracts in contracts/ or src/worker/contracts/.`);
  const visitor = file === `${fixture}.ts`;
  const registrations = new Set(['it', 'test', 'describe', 'suite', 'testInfo']);
  let checked = false;

  function fail(node: ESTree.Node, message: string) {
    const line = source.slice(0, node.start).split('\n').length;
    problems.push(`${file}:${line} ${message}`);
  }

  function checkImport(node: ESTree.Node, name: string) {
    if (!visitor && /^(?:@playwright\/test|playwright(?:-core)?|puppeteer)(?:\/|$)/.test(name))
      fail(node, browser);
    if (
      group &&
      group !== 'react-integration' &&
      /^(?:@testing-library\/react|react-dom\/client|happy-dom|jsdom)(?:\/|$)/.test(name)
    )
      fail(node, 'Use a React integration test for DOM dependencies.');
    if (group && group !== 'worker-integration' && name.startsWith('cloudflare:'))
      fail(node, 'Move Worker tests to src/worker/.');
    if (unit && /^(?:node:)?(child_process|worker_threads)$/.test(name))
      fail(node, 'Keep process tests out of client units.');
    const fixtureWrites =
      file.startsWith('tools/') &&
      node.type === 'ImportDeclaration' &&
      node.specifiers.every(
        (item) =>
          item.type === 'ImportSpecifier' &&
          /^(mkdirSync|mkdtempSync|rmSync|writeFileSync)$/.test(pathOf(item.imported)),
      );
    if (
      !contract &&
      (/[?&]raw\b/.test(name) || (!fixtureWrites && /^(?:node:)?fs(?:\/|$)/.test(name)))
    )
      fail(node, executable);
    if (/\.(test|spec)(\.[jt]sx?)?$/.test(name))
      fail(node, 'Extract a shared helper instead of importing another test.');
  }

  const featureChecks = new WeakSet<ESTree.Node>();
  function checkBrowserValue(node: ESTree.Node) {
    if (
      unit &&
      !featureChecks.has(node) &&
      /^(globalThis\.)?(document|window|localStorage|sessionStorage)$/.test(pathOf(node))
    )
      fail(node, 'Use a React integration test for browser APIs.');
  }

  new Visitor({
    UnaryExpression(node) {
      if (node.operator === 'typeof') featureChecks.add(node.argument);
    },
    AssignmentExpression(node) {
      checkBrowserValue(node.right);
    },
    ReturnStatement(node) {
      if (node.argument) checkBrowserValue(node.argument);
    },
    ImportDeclaration(node) {
      if (node.importKind === 'type') return;
      const name = node.source.value;
      const imports = node.specifiers.filter(
        (item) => item.type !== 'ImportSpecifier' || item.importKind !== 'type',
      );
      if (node.specifiers.length && !imports.length) return;
      checkImport(node, name);
      if (!contract && node.attributes.some((item) => item.value.value === 'text'))
        fail(node, executable);
      for (const item of imports) {
        if (item.type !== 'ImportSpecifier') continue;
        const imported = pathOf(item.imported);
        if (registrations.has(imported)) registrations.add(item.local.name);
        if (imported === 'test' && join(dirname(file), name).replace(/\.ts$/, '') === fixture)
          checked = true;
      }
    },
    ExportNamedDeclaration(node) {
      if (node.source && node.exportKind !== 'type') checkImport(node, node.source.value);
    },
    ExportAllDeclaration(node) {
      checkImport(node, node.source.value);
    },
    ImportExpression(node) {
      checkImport(node, literal(node.source));
    },
    VariableDeclarator(node) {
      if (node.init) checkBrowserValue(node.init);
      if (node.id.type === 'Identifier' && node.init && registrations.has(pathOf(node.init)))
        registrations.add(node.id.name);
    },
    MemberExpression(node) {
      const name = pathOf(node);
      if (pathOf(node.object) === 'globalThis') checkBrowserValue(node);
      else if (node.object.type === 'Identifier') checkBrowserValue(node.object);
      const parts = name.split('.');
      const method = parts.pop() ?? '';
      if (
        parts.some((part) => registrations.has(part)) &&
        /^(only|skip|skipIf|runIf|todo|fixme|fails|failing)$/.test(method) &&
        !(visitor && name === 'test.skip')
      )
        fail(node, runnable);
      if (!contract && /^(globalThis\.)?Bun\.(file|mmap)$/.test(name)) fail(node, executable);
      if (
        !visitor &&
        (method === 'newContext' ||
          (method === 'newPage' && name !== 'context.newPage') ||
          /\.(launch|launchPersistentContext|connectOverCDP)$/.test(name))
      )
        fail(node, browser);
    },
    CallExpression(node) {
      const name = pathOf(node.callee);
      for (const arg of node.arguments) checkBrowserValue(arg);
      const [arg, options] = node.arguments;
      if (options?.type === 'ObjectExpression') {
        const registration = name.split('.').some((part) => registrations.has(part));
        for (const property of options.properties) {
          if (property.type !== 'Property') continue;
          const key = pathOf(property.key) || literal(property.key);
          const value = property.value;
          if (
            registration &&
            /^(only|skip|todo|fails)$/.test(key) &&
            !(value.type === 'Literal' && value.value === false)
          )
            fail(property, runnable);
          if (
            !contract &&
            name === 'import.meta.glob' &&
            (key === 'query' || key === 'as') &&
            rawQuery(value)
          )
            fail(property, executable);
        }
      }
      if (
        !visitor &&
        /\.(use|extend)$/.test(name) &&
        registrations.has(name.split('.')[0] ?? '') &&
        arg?.type === 'ObjectExpression'
      ) {
        for (const property of arg.properties) {
          if (property.type !== 'Property') continue;
          const key = pathOf(property.key) || literal(property.key);
          if (/^(page|context|browser)$/.test(key)) fail(property, browser);
          if (key === 'expectedFault' && file !== 'apps/web/e2e/delivery.spec.ts')
            fail(property, 'Keep deliberate delivery failures in delivery.spec.ts.');
        }
      }
      if (name === 'require' || name === 'process.getBuiltinModule')
        checkImport(node, literal(arg));
      if (!contract && /(^|\.)(readFile|readFileSync)$/.test(name)) fail(node, executable);
      const url = arg?.type === 'MemberExpression' ? arg.object : arg;
      if (
        !contract &&
        name === 'fetch' &&
        url?.type === 'NewExpression' &&
        pathOf(url.callee) === 'URL' &&
        url.arguments[1] &&
        pathOf(url.arguments[1]) === 'import.meta.url'
      )
        fail(node, executable);
    },
  }).visit(parsed.program);
  if (/^apps\/web\/(e2e|benchmarks)\/.*\.spec\.ts$/.test(file) && !checked)
    problems.push(`${file}:1 ${browser}`);
  return [...new Set(problems)];
}
