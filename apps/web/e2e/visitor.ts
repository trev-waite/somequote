import { test as base } from '@playwright/test';

export { expect, type Page } from '@playwright/test';

/**
 * Each test is a separate visitor to the API's per-IP rate limit, as separate people would be. The
 * local Worker takes the address from this header; in production Cloudflare sets it.
 */
export const test = base.extend<object, { mouseLands: boolean }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright fixtures take their dependencies first
  extraHTTPHeaders: async ({}, use) => {
    const address = crypto.getRandomValues(new Uint8Array(3)).join('.');
    await use({ 'CF-Connecting-IP': `10.${address}` });
  },

  /**
   * Since Playwright 1.65 its WebKit misplaces every click on some Macs, even on a blank page. Tests
   * that need the mouse skip there; CI always runs them.
   */
  mouseLands: [
    async ({ browser, browserName }, use) => {
      if (browserName !== 'webkit' || process.env.CI) {
        await use(true);
        return;
      }
      const page = await browser.newPage();
      await page.evaluate(() =>
        document.addEventListener('mousedown', ({ clientX, clientY }) => {
          document.title = `${clientX},${clientY}`;
        }),
      );
      await page.mouse.click(20, 30);
      const landedAt = await page.title();
      await page.close();
      await use(landedAt === '20,30');
    },
    { scope: 'worker' },
  ],

  context: async ({ context, browserName }, use) => {
    if (browserName === 'webkit') {
      // WebKit upgrades loopback HTTP assets to TLS. Keep the rest of the production CSP intact.
      await context.route('**/*', async (route) => {
        const response = await route.fetch();
        const headers = { ...response.headers() };
        headers['content-security-policy'] =
          headers['content-security-policy']?.replace(/;?\s*upgrade-insecure-requests/g, '') ?? '';
        await route.fulfill({ response, headers });
      });
    }
    await use(context);
    // A page still loading its last assets must not fail a test that has already finished.
    await Promise.all(
      [...context.pages(), context].map((routed) =>
        routed.unrouteAll({ behavior: 'ignoreErrors' }),
      ),
    );
  },
});
