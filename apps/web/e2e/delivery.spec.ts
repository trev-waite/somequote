import { createHash } from 'node:crypto';
import { PublicationDto } from '../src/shared/api-contract';
import { showDesk } from './desk';
import { expect, test } from './visitor';

test('shows today’s quote under the production headers without browser errors', async ({
  page,
}) => {
  const api = await page.request.get('/api/quote/today');
  expect(api.status()).toBe(200);
  const { quote } = PublicationDto.parse(await api.json());

  const response = await page.goto('/');

  const headers = response?.headers() ?? {};
  expect(headers['content-security-policy']).toContain("script-src 'self' 'sha384-");
  expect(headers['strict-transport-security']).toBe('max-age=63072000; includeSubDomains');
  expect(headers['x-content-type-options']).toBe('nosniff');
  await expect(page.locator('blockquote .visually-hidden')).toHaveText(`“${quote.text}”`);
  await expect(page.locator('figcaption')).toContainText(
    quote.category === 'general' ? quote.author : quote.reference,
  );
  const attribution = page.getByRole('link', {
    name: quote.category === 'general' ? quote.author : quote.reference,
    exact: true,
  });
  await expect(attribution).toHaveAttribute('href', /^https:\/\/grokipedia\.com\/page\/.+/);
  await expect(attribution).toHaveAttribute('target', '_blank');
  await expect(attribution).toHaveCSS('user-select', 'text');
  expect(await page.evaluate(() => document.fonts.check('400 1em "Instrument Serif"'))).toBe(true);
});

test('authorizes the built scripts with matching hashes and integrity', async ({
  page,
  request,
}) => {
  const response = await page.goto('/');
  const policy = response?.headers()['content-security-policy'] ?? '';
  const scripts = await page
    .locator('script:not([type="application/ld+json"])')
    .evaluateAll((elements) =>
      elements.map((script) => ({
        src: script.getAttribute('src'),
        text: script.textContent ?? '',
        integrity: script.getAttribute('integrity'),
      })),
    );
  expect(scripts).toHaveLength(3);
  for (const script of scripts) {
    const content = script.src ? await (await request.get(script.src)).body() : script.text;
    const hash = `sha384-${createHash('sha384').update(content).digest('base64')}`;
    expect(policy).toContain(`'${hash}'`);
    if (script.src) expect(script.integrity).toBe(hash);
  }
});

test.describe(() => {
  test.use({ expectedFault: 'csp' });
  test('blocks an injected inline script under the production policy', async ({ page }) => {
    await page.route('**/', async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      await route.fulfill({
        response,
        body: html.replace('<head>', '<head><script>window.untrustedScriptRan = true</script>'),
      });
    });
    await page.goto('/');
    await expect(page.locator('blockquote')).toBeVisible();
    expect(await page.evaluate(() => Reflect.get(window, 'untrustedScriptRan'))).toBeUndefined();
  });
});

test('runs the Cloudflare Web Analytics beacon the zone injects', async ({ page }) => {
  await page.route('https://static.cloudflareinsights.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: 'window.analyticsBeaconRan = true',
    }),
  );
  await page.route('**/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({
      response,
      body: html.replace(
        '</body>',
        '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/v1" crossorigin="anonymous"></script></body>',
      ),
    });
  });
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, 'analyticsBeaconRan')))
    .toBe(true);
});

test.describe(() => {
  test.use({ expectedFault: 'integrity' });
  test('rejects modified app bytes through Subresource Integrity', async ({ page }) => {
    const rejected = page.waitForEvent(
      'console',
      (message) => message.type() === 'error' && /integrity/i.test(message.text()),
    );
    await page.route('**/assets/index-*.js', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: `${await response.text()}\nwindow.modifiedBundleRan = true;`,
      });
    });
    await page.goto('/');
    await rejected;
    expect(await page.evaluate(() => Reflect.get(window, 'modifiedBundleRan'))).toBeUndefined();
    await expect(page.locator('blockquote')).toHaveCount(0);
  });
});

test.describe(() => {
  test.use({ expectedFault: 'desk' });
  test('shows the quote before requesting the desk and survives a failed desk download', async ({
    page,
  }) => {
    let quoteMountedAtRequest = false;
    await page.route('**/assets/Desk-*.js', async (route) => {
      quoteMountedAtRequest = (await page.locator('blockquote').count()) === 1;
      await route.abort('failed');
    });
    await page.goto('/');
    await expect(page.locator('blockquote')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('The desk couldn’t be loaded.');
    expect(quoteMountedAtRequest).toBe(true);
    await expect(page.locator('blockquote')).toBeVisible();
    await page.unroute('**/assets/Desk-*.js');
    await showDesk(page);
    await page.getByRole('button', { name: 'Reload' }).click();
    await expect(page.locator('.desk')).toBeAttached();
    await expect(page.locator('blockquote')).toBeVisible();
  });
});

test('requests today’s quote once, in parallel with the bundle', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(`console warning: ${message.text()}`);
  });
  const quoteRequests: string[] = [];
  const bootstrapRequests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === '/api/quote/today') quoteRequests.push(request.url());
    if (pathname === '/color-scheme.js' || pathname === '/request-today.js') {
      bootstrapRequests.push(request.url());
    }
  });

  await page.goto('/');
  await expect(page.locator('blockquote')).toBeVisible();
  await page.waitForTimeout(3500);

  expect(quoteRequests).toHaveLength(1);
  expect(bootstrapRequests).toEqual([]);
  expect(warnings).toEqual([]);
});

test('has a social preview card with a published image', async ({ page, request }) => {
  await page.goto('/');
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toBe('https://somequote.com/og-image.png');
  expect(await page.locator('meta[name="twitter:card"]').getAttribute('content')).toBe(
    'summary_large_image',
  );

  const response = await request.get(new URL(image ?? '').pathname);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/png');
});

test('gives search engines raster icons, a sitemap, and the site name', async ({
  page,
  request,
}) => {
  await page.goto('/');
  for (const [selector, type] of [
    ['link[rel="icon"][href$=".ico"]', 'image/vnd.microsoft.icon'],
    ['link[rel="icon"][type="image/svg+xml"]', 'image/svg+xml'],
    ['link[rel="apple-touch-icon"]', 'image/png'],
  ] as const) {
    const href = await page.locator(selector).getAttribute('href');
    const response = await request.get(href ?? '');
    expect(response.status(), selector).toBe(200);
    expect(response.headers()['content-type'], selector).toBe(type);
  }
  expect((await request.get('/favicon.ico')).status()).toBe(200);

  const site = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? '',
  );
  expect(site).toMatchObject({
    '@type': 'WebSite',
    name: 'SomeQuote',
    url: 'https://somequote.com/',
  });

  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Sitemap: https://somequote.com/sitemap.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain('<loc>https://somequote.com/</loc>');
});

test('serves fingerprinted bundles as immutable', async ({ page, request }) => {
  await page.goto('/');
  const bundle = await page.locator('script[type="module"][src^="/assets/"]').getAttribute('src');
  expect(bundle).toMatch(/^\/assets\/index-[\w-]+\.js$/);

  const response = await request.get(bundle ?? '');

  expect(response.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
});

test('missing resources and private path probes return 404 without app fallbacks', async ({
  request,
}) => {
  for (const path of [
    '/assets/missing.js',
    '/.env',
    '/.git/config',
    '/src/worker/index.ts',
    '/%2e%2e%2f.env',
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(response.headers()['content-type'], path).toContain('text/plain');
    expect(response.headers()['x-content-type-options'], path).toBe('nosniff');
    expect(await response.text(), path).toBe('Not found.');
  }

  const api = await request.get('/api/does-not-exist');
  expect(api.status()).toBe(404);
  expect(api.headers()['content-type']).toContain('application/json');

  const head = await request.head('/404');
  expect(head.status()).toBe(404);
  expect(await head.body()).toHaveLength(0);
});
