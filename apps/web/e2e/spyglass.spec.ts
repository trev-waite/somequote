import { BACK_AT } from '../src/client/not-found/quote-letters';
import { expect, type Page, test } from './visitor';

/** Time then passes only through `runFor`, so a slow machine samples the same frames as a fast one. */
const stopClock = (page: Page) => page.clock.pauseAt(Date.now() + 60_000);

test('the spyglass turns the 404 into the quote letter by letter, then back', async ({ page }) => {
  await page.clock.install();
  await page.goto('/404');
  const trigger = page.getByRole('button', { name: 'Look through the spyglass' });
  await expect(trigger).toHaveAttribute('aria-disabled', 'false');
  await stopClock(page);
  const spyglass = page.locator('.not-found-spyglass');
  const letters = page.locator('.quote-letter');
  const resting = await spyglass.innerHTML();
  const quote = (await page.getByRole('blockquote').textContent()) ?? '';
  await expect(letters).toHaveCount(0);

  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-disabled', 'true');
  await expect(trigger).toBeFocused();
  await expect(trigger).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.clock.runFor(6000);
  await expect(letters).toHaveCount(quote.replace(/\s/g, '').length);
  expect(await spyglass.innerHTML()).not.toBe(resting);

  await page.clock.runFor(14_000);
  await expect(letters).toHaveCount(0);
  await expect(trigger).toHaveAttribute('aria-disabled', 'false');
  expect(await spyglass.innerHTML()).toBe(resting);
});

test('on a phone, the spyglass itself switches to the quote in dark mode, without moving when motion is reduced', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/404');
  const trigger = page.getByRole('button', { name: 'Look through the spyglass' });
  await expect(trigger).toHaveAttribute('aria-disabled', 'false');
  await stopClock(page);
  const spyglass = page.locator('.not-found-spyglass');
  const letters = page.locator('.quote-letter');
  const resting = await spyglass.innerHTML();
  const bounds = await spyglass.boundingBox();
  if (!bounds) throw new Error('Spyglass illustration is missing');
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);

  const status = page.getByRole('status');
  await expect(status).toHaveText('The spyglass looks over the 404, and it becomes a quote.');
  await expect(letters.first()).toBeAttached();
  expect(await spyglass.innerHTML()).toBe(resting);

  await page.clock.runFor(9000);
  await expect(status).toHaveText('');
  await expect(letters).toHaveCount(0);
});

test('after a background tab, switching back picks up where the spyglass has got to', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/404');
  const trigger = page.getByRole('button', { name: 'Look through the spyglass' });
  await expect(trigger).toHaveAttribute('aria-disabled', 'false');
  await stopClock(page);
  await trigger.click();
  await page.clock.runFor(1000);
  await page.clock.fastForward(BACK_AT + 1500 - 1000);

  const first = page.locator('.quote-letter').first();
  await expect(first).toHaveCSS('animation-direction', 'reverse');
  const delay = await first.evaluate((letter) => getComputedStyle(letter).animationDelay);
  expect(Number.parseFloat(delay)).toBeLessThan(0);
});

test('turning on reduced motion during a look lets it play out as it began', async ({ page }) => {
  await page.clock.install();
  await page.goto('/404');
  const trigger = page.getByRole('button', { name: 'Look through the spyglass' });
  await expect(trigger).toHaveAttribute('aria-disabled', 'false');
  await stopClock(page);
  const spyglass = page.locator('.not-found-spyglass');
  const resting = await spyglass.innerHTML();
  await trigger.click();
  await page.clock.runFor(3000);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.runFor(100);
  const before = await spyglass.innerHTML();
  await page.clock.runFor(500);
  expect(await spyglass.innerHTML()).not.toBe(before);

  await page.clock.runFor(16_000);
  await expect(page.locator('.quote-letter')).toHaveCount(0);
  expect(await spyglass.innerHTML()).toBe(resting);
});

test('turning off reduced motion during a look keeps the spyglass still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/404');
  const trigger = page.getByRole('button', { name: 'Look through the spyglass' });
  await expect(trigger).toHaveAttribute('aria-disabled', 'false');
  await stopClock(page);
  const spyglass = page.locator('.not-found-spyglass');
  const resting = await spyglass.innerHTML();
  await trigger.click();
  await page.clock.runFor(2000);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.runFor(600);
  expect(await spyglass.innerHTML()).toBe(resting);

  await page.clock.runFor(7000);
  await expect(page.locator('.quote-letter')).toHaveCount(0);
});
