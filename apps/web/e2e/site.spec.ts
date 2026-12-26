import { browserProblems } from './browser-problems';
import { expect, test } from './visitor';

for (const { quote, label, url } of [
  {
    quote: {
      category: 'general',
      id: 'james-allen-navigation',
      text: 'As a man thinketh in his heart so is he.',
      author: 'James Allen',
      source: 'As a Man Thinketh',
    },
    label: 'James Allen',
    url: 'https://grokipedia.com/page/James_Allen_(author)',
  },
  {
    quote: {
      category: 'bible',
      id: 'web-psalm-23-1',
      text: 'Yahweh is my shepherd; I shall lack nothing.',
      reference: 'Psalm 23:1',
      translation: 'World English Bible',
    },
    label: 'Psalm 23:1',
    url: 'https://grokipedia.com/page/Psalms',
  },
]) {
  test(`opens the Grokipedia entry for ${label} from the keyboard`, async ({ page, context }) => {
    await page.route('**/api/quote/today', (route) =>
      route.fulfill({ json: { date: '2026-10-24', quote } }),
    );
    await context.route('https://grokipedia.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Attribution destination</title>' }),
    );
    await page.goto('/');
    const attribution = page.getByRole('link', { name: label, exact: true });
    await expect(attribution).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const extraWidth = await attribution.evaluate((link) => {
      const text = document.createRange();
      text.selectNodeContents(link);
      return link.getBoundingClientRect().width - text.getBoundingClientRect().width;
    });
    expect(Math.abs(extraWidth)).toBeLessThan(1);

    await attribution.focus();
    await expect(attribution).toBeFocused();
    const opened = page.waitForEvent('popup');
    await attribution.press('Enter');
    const destination = await opened;
    await expect(destination).toHaveURL(url);
    await destination.waitForLoadState();
    expect(await destination.evaluate(() => window.opener)).toBeNull();
    await expect(page.locator('blockquote')).toBeVisible();
    await destination.close();
  });
}

test('loads the desk on early scrolling while the quote request is still pending', async ({
  page,
}) => {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/quote/today', async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.scene-lamp')).toBeAttached();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator('.desk')).toBeAttached();
    await expect(page.locator('blockquote')).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.locator('blockquote')).toBeAttached();
});

test('fits the viewport without horizontal scrolling', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('blockquote')).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('the desk eases into rest and the quote follows the scroll to its rest, both ways', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('blockquote')).toBeVisible();

  const samples = await page.evaluate(async () => {
    document.documentElement.style.scrollSnapType = 'none';
    const desk = document.querySelector('.scene-lamp');
    const stage = document.querySelector('.lamp-stage');
    const quote = document.querySelector('.scene-content');
    if (!desk || !stage || !quote) throw new Error('Missing scene');
    const distance = desk.getBoundingClientRect().top + window.scrollY;
    const progress = [0, 0.02, 0.25, 0.5, 0.75, 0.98, 1, 0.98, 0.75, 0.5, 0.25, 0.02, 0];
    const samples: Record<'scale' | 'opacity' | 'quoteScale' | 'quoteOpacity', number>[] = [];
    for (const fraction of progress) {
      window.scrollTo(0, distance * fraction);
      // Scroll timelines can be sampled after the first rendering update in WebKit.
      for (let frame = 0; frame < 3; frame++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      const stageStyle = getComputedStyle(stage);
      const quoteStyle = getComputedStyle(quote);
      samples.push({
        scale: new DOMMatrix(stageStyle.transform).a,
        opacity: Number(stageStyle.opacity),
        quoteScale: new DOMMatrix(quoteStyle.transform).a,
        quoteOpacity: Number(quoteStyle.opacity),
      });
    }
    document.documentElement.style.removeProperty('scroll-snap-type');
    return samples;
  });

  const restingDesk = samples[6];
  expect(restingDesk?.scale).toBeCloseTo(1, 4);
  expect(restingDesk?.opacity).toBe(1);
  for (const index of [5, 7]) {
    expect(Math.abs((samples[index]?.scale ?? 0) - 1)).toBeLessThan(0.003);
    expect(Math.abs((samples[index]?.opacity ?? 0) - 1)).toBeLessThan(0.01);
  }
  for (const index of [0, 12]) {
    expect(samples[index]?.quoteScale).toBe(1);
    expect(samples[index]?.quoteOpacity).toBe(1);
  }
  for (const index of [1, 11]) {
    expect(samples[index]?.quoteScale).toBeLessThan(0.995);
    expect(samples[index]?.quoteOpacity).toBeLessThan(0.99);
  }
  for (let index = 1; index <= 6; index++) {
    expect(samples[index]?.scale).toBeGreaterThanOrEqual(samples[index - 1]?.scale ?? 0);
    expect(samples[index]?.scale).toBeCloseTo(samples[12 - index]?.scale ?? 0, 4);
  }
});

test('the quote grows back until the page reaches the top, even with the toolbars showing', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('blockquote')).toBeVisible();

  const scales = await page.evaluate(async () => {
    const root = document.documentElement;
    root.style.scrollSnapType = 'none';
    // Safari's toolbars leave the visible viewport shorter than the large one the scenes fill.
    root.style.setProperty('--scene-height', 'calc(100vh + 120px)');
    const quote = document.querySelector('.scene-content');
    if (!quote) throw new Error('Missing scene');
    const scales: number[] = [];
    for (const top of [100, 0]) {
      window.scrollTo(0, top);
      for (let frame = 0; frame < 3; frame++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      scales.push(new DOMMatrix(getComputedStyle(quote).transform).a);
    }
    return scales;
  });

  expect(scales[0]).toBeLessThan(0.995);
  expect(scales[1]).toBeCloseTo(1, 4);
});

test('the lamp switches the color scheme and the choice survives a reload', async ({ page }) => {
  const problems = browserProblems(page);
  await page.goto('/');
  const scheme = () => page.evaluate(() => document.documentElement.dataset.colorScheme);
  const before = await scheme();

  await page.getByRole('button', { name: /Turn the lamp/ }).click();
  await expect.poll(scheme).not.toBe(before);
  const chosen = await scheme();
  await page.reload();

  expect(await scheme()).toBe(chosen);
  expect(problems).toEqual([]);
});
