import type { BrowserContext, Frame } from '@playwright/test';

import { publicationDateAt } from '../src/shared/schedule';

export function browserProblems(context: BrowserContext): string[] {
  const problems: string[] = [];
  const loaded = new WeakMap<Frame, string>();
  context.on('page', (page) => page.on('framenavigated', (frame) => loaded.delete(frame)));
  context.on('request', (request) => {
    if (request.serviceWorker()) return;
    if (request.isNavigationRequest()) return;
    if (new URL(request.url()).pathname !== '/api/quote/today') return;
    const frame = request.frame();
    const today = publicationDateAt(new Date());
    if (loaded.get(frame) === today) problems.push(`Duplicate quote request on ${frame.url()}`);
    loaded.set(frame, today);
  });
  context.on('console', (message) => {
    if (message.type() !== 'error') return;
    const url = message.location().url;
    if (url.endsWith('/404') && message.text().includes('404')) return;
    problems.push(`console: ${message.text()} (${url})`);
  });
  context.on('weberror', (event) => problems.push(`exception: ${event.error().message}`));
  context.on('requestfailed', (request) =>
    problems.push(`request failed: ${request.url()} (${request.failure()?.errorText})`),
  );
  context.on('response', (response) => {
    if (
      response.status() === 404 &&
      response.url().endsWith('/404') &&
      response.request().isNavigationRequest()
    )
      return;
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  return problems;
}
