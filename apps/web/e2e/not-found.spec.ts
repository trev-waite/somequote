import { expect, test } from './visitor';

test('unknown page visits redirect to the custom 404 without requesting a daily quote', async ({
  page,
}) => {
  const quoteRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/quote/today') quoteRequests.push(request.url());
  });
  const response = await page.goto('/onfjr?next=https://example.com');

  await expect(page).toHaveURL('/404');
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle('Page not found · SomeQuote');
  await expect(page.getByRole('heading', { name: '404 — Page not found' })).toBeAttached();
  await expect(page.getByRole('blockquote')).toHaveText(
    '“Not till we are lost … do we begin to find ourselves.”',
  );
  expect(response?.headers()['x-robots-tag']).toBe('noindex');
  expect(response?.headers()['content-security-policy']).toContain("script-src 'self' 'sha384-");
  expect(await page.locator('link[rel="canonical"]').count()).toBe(0);
  expect(quoteRequests).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

  const home = page.getByRole('link', { name: 'Back to today’s quote' });
  const homeBox = await home.boundingBox();
  const artBox = await page.locator('.not-found-art').boundingBox();
  if (!homeBox || !artBox) throw new Error('The 404 page is missing its link or drawing');
  expect(homeBox.y + homeBox.height).toBeLessThanOrEqual(artBox.y);

  await home.click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('blockquote')).toBeVisible();
});
