import { createScheduledController } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import worker from './index';
import { generalQuote, insertQuotes, publicationRows, quotes } from './test-support';

async function fire(cron: string, scheduledTime: string) {
  await worker.scheduled(
    createScheduledController({ cron, scheduledTime: new Date(scheduledTime) }),
    env,
  );
}

beforeEach(async () => {
  await insertQuotes(quotes('general', 10, generalQuote));
});

describe('scheduled publication', () => {
  it('publishes at midnight during daylight time and treats the later trigger as a no-op', async () => {
    await fire('0 4 * * *', '2026-07-15T04:00:00Z');
    const afterMidnight = await publicationRows();
    await fire('0 5 * * *', '2026-07-15T05:00:00Z');

    expect(afterMidnight.map((row) => row.publish_date)).toEqual(['2026-07-15']);
    expect(await publicationRows()).toEqual(afterMidnight);
  });

  it('publishes at midnight during standard time, when the earlier trigger is still the day before', async () => {
    await fire('0 4 * * *', '2027-01-15T04:00:00Z');
    await fire('0 5 * * *', '2027-01-15T05:00:00Z');

    expect((await publicationRows()).map((row) => row.publish_date)).toEqual([
      '2027-01-14',
      '2027-01-15',
    ]);
  });

  it('fails the run and logs why when nothing can be published', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => logError.mockRestore());
    await env.DB.prepare('UPDATE quotes SET enabled = 0').run();

    await expect(fire('0 4 * * *', '2026-10-19T04:00:00Z')).rejects.toThrow();

    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'ERROR',
        message: 'Scheduled publication failed',
        annotations: { cron: '0 4 * * *', date: '2026-10-19' },
      }),
    );
  });
});
