import type { BrowserContext, Page } from '@playwright/test';
import { PublicationDto } from '../src/shared/api-contract';

export async function mockToday(target: Page | BrowserContext, quote: unknown) {
  const publication = PublicationDto.parse({ date: '2026-11-24', quote });
  await target.clock.setFixedTime(new Date('2026-11-24T17:00:00Z'));
  await target.route('**/api/quote/today', (route) => route.fulfill({ json: publication }));
}
