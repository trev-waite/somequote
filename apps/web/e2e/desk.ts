import { expect, type Page } from './visitor';

/** Scrolls to the desk and waits until it stops scaling with the scroll, so a click lands where it aims. */
export async function showDesk(page: Page) {
  await page.locator('.scene-lamp').evaluate((scene) => scene.scrollIntoView());
  await expect
    .poll(() =>
      page
        .locator('.lamp-stage')
        .evaluate(
          (stage) => stage.getBoundingClientRect().width / (stage as HTMLElement).offsetWidth,
        ),
    )
    .toBeCloseTo(1, 2);
}
