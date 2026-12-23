import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const CLIENT = fileURLToPath(new URL('../dist/client/', import.meta.url));

const PUBLIC_FILES = [
  /^index\.html$/,
  /^_headers$/,
  /^(?:robots\.txt|sitemap\.xml)$/,
  /^(?:favicon\.(?:svg|ico)|apple-touch-icon\.png)$/,
  /^og-image\.png$/,
  /^(?:color-scheme|request-today)\.js$/,
  /^assets\/(?:index|Desk|color-scheme|NotFound)-[\w-]+\.(?:js|css)$/,
  /^fonts\/[\w-]+\.(?:woff2|txt)$/,
];

/** Raise a budget deliberately, in the same change that needs it. */
const GZIP_BUDGETS = { js: 120_100, css: 7_700 };
/** What the browser must fetch before it can paint the quote; the desk arrives later. */
const INITIAL_GZIP_BUDGETS = { js: 83_500, css: 2_950 };

/** `.assetsignore` keeps the generated Worker config and local secrets out of public assets. */
const REQUIRED_IGNORES = ['wrangler.json', '.dev.vars'];

function filesIn(directory: string, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = `${prefix}${entry.name}`;
    return entry.isDirectory() ? filesIn(`${directory}${entry.name}/`, `${path}/`) : [path];
  });
}

const problems: string[] = [];
const html = readFileSync(`${CLIENT}index.html`, 'utf8');
const linked = new Set(
  [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="\/(assets\/[\w-]+\.(?:js|css))"/g)].map(
    (match) => match[1] ?? '',
  ),
);
const gzippedSize = (paths: readonly string[]) =>
  paths.reduce((sum, path) => sum + gzipSync(readFileSync(CLIENT + path)).length, 0);
for (const [extension, budget] of Object.entries(INITIAL_GZIP_BUDGETS)) {
  const files = [...linked].filter((path) => path.endsWith(`.${extension}`));
  if (files.length === 0) problems.push(`no initial ${extension} in HTML`);
  const bytes = gzippedSize(files);
  console.log(`initial ${extension}: ${bytes} gzipped (budget ${budget})`);
  if (bytes > budget)
    problems.push(`initial ${extension} is ${bytes} bytes gzipped, over ${budget}`);
}
if (!readFileSync(`${CLIENT}_headers`, 'utf8').includes("script-src 'self' 'sha384-")) {
  problems.push('missing generated hash-based script policy');
}

const ignorePath = `${CLIENT}.assetsignore`;
const ignored = existsSync(ignorePath) ? readFileSync(ignorePath, 'utf8').split('\n') : [];
for (const name of REQUIRED_IGNORES) {
  if (!ignored.includes(name)) problems.push(`.assetsignore does not exclude ${name}`);
}

const published = filesIn(CLIENT).filter(
  (path) => path !== '.assetsignore' && !ignored.includes(path),
);
for (const path of published) {
  if (!PUBLIC_FILES.some((pattern) => pattern.test(path))) {
    problems.push(`unexpected public asset: ${path}`);
  }
}

for (const [extension, budget] of Object.entries(GZIP_BUDGETS)) {
  const files = published.filter((path) => path.startsWith('assets/') && path.endsWith(extension));
  if (files.length === 0) problems.push(`no ${extension} bundle in assets/`);
  const bytes = gzippedSize(files);
  const raw = files.reduce((sum, path) => sum + statSync(CLIENT + path).size, 0);
  console.log(`${extension}: ${raw} bytes, ${bytes} gzipped (budget ${budget})`);
  if (bytes > budget) problems.push(`${extension} is ${bytes} bytes gzipped, over ${budget}`);
}

if (problems.length > 0) {
  console.error(problems.map((problem) => `error  ${problem}`).join('\n'));
  process.exit(1);
}
console.log(`${published.length} public assets, all expected.`);
