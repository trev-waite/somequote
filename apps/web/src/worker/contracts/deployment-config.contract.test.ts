import { env } from 'cloudflare:workers';
import { addDays, parsePublicationDate, publicationStartsAt } from '@somequote/core';
import { describe, expect, it } from 'vitest';
import ciWorkflow from '../../../../../.github/workflows/ci.yml?raw';
import secretsWorkflow from '../../../../../.github/workflows/secrets.yml?raw';
import zoneWorkflow from '../../../../../.github/workflows/zone.yml?raw';
import headers from '../../../public/_headers?raw';
import wranglerConfig from '../../../wrangler.jsonc?raw';
import { createApp } from '../api/app';
import { D1QuoteRepository } from '../db/d1-quote-repository';

const releaseJob = ciWorkflow.slice(ciWorkflow.indexOf('\n  release:'));
const deploymentWorkflow = ciWorkflow.slice(0, ciWorkflow.indexOf('\n  release:'));
const deployJob = deploymentWorkflow.slice(deploymentWorkflow.indexOf('\n  deploy:'));

const configuredCrons = (() => {
  const match = /"crons":\s*\[([^\]]*)\]/.exec(wranglerConfig);
  return [...(match?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((cron) => cron[1] ?? '');
})();

describe('deployment configuration', () => {
  it('has a configured trigger at Eastern midnight on every day', () => {
    const hours = configuredCrons.map((cron) => {
      const match = /^0 (\d{1,2}) \* \* \*$/.exec(cron);
      if (!match) throw new Error(`Unexpected cron expression: ${cron}`);
      return Number(match[1]);
    });

    for (let day = parsePublicationDate('2026-01-01'); day < '2031-01-01'; day = addDays(day, 1)) {
      const midnight = publicationStartsAt(day);
      expect(midnight.getUTCMinutes()).toBe(0);
      expect(hours).toContain(midnight.getUTCHours());
    }
  });

  it('serves only on the custom domain, where the zone forces HTTPS and applies WAF rules', () => {
    expect(wranglerConfig).toMatch(/"pattern":\s*"somequote\.com",\s*"custom_domain":\s*true/);
    expect(wranglerConfig).toMatch(/"workers_dev":\s*false/);
    expect(wranglerConfig).toMatch(/"preview_urls":\s*false/);
  });

  it('sends the same HSTS policy from static assets and the API', async () => {
    const app = createApp({
      repositoryFor: (bindings) => new D1QuoteRepository(bindings.DB),
      now: () => new Date(),
      random: Math.random,
    });
    const response = await app.request('https://somequote.com/api/missing', {}, env);
    const staticPolicy = /Strict-Transport-Security: (.+)/.exec(headers)?.[1];

    expect(staticPolicy).toBe('max-age=63072000; includeSubDomains');
    expect(response.headers.get('Strict-Transport-Security')).toBe(staticPolicy);
  });

  it.each([
    ['ci.yml deployment', deploymentWorkflow],
    ['secrets.yml', secretsWorkflow],
    ['zone.yml', zoneWorkflow],
  ])('%s has a read-only token, so a rollback cannot start another run', (_, workflow) => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(workflow).not.toMatch(/:\s*write\b|write-all/);
    expect(workflow).not.toMatch(/git push|gh workflow run|\/dispatches|repository_dispatch/);
  });

  it('scans every pushed commit for secrets, with no path filters to skip one', () => {
    expect(secretsWorkflow).toMatch(/branches: \['\*\*'\]/);
    expect(secretsWorkflow).not.toMatch(/paths(?:-ignore)?:/);
    // A concurrency group would let GitHub cancel a pending scan when a third push queues.
    expect(secretsWorkflow).not.toMatch(/^\s*concurrency:/m);
  });

  it('reports the required checks on every pull request, with no path filters to skip one', () => {
    const pullRequestTrigger = /^ {2}pull_request:\n((?: {4}.+\n)+)/m.exec(ciWorkflow)?.[1];

    expect(pullRequestTrigger).toMatch(/branches: \[main\]/);
    expect(pullRequestTrigger).not.toMatch(/paths(?:-ignore)?:/);
  });

  it('fails the required browser check when a suite fails, rather than skipping it', () => {
    const browserGate = /\n {2}build:\n([\s\S]*?)\n\n/.exec(ciWorkflow)?.[1];

    expect(browserGate).toMatch(/^ {4}name: Build and browser smoke tests$/m);
    expect(browserGate).toMatch(/^ {4}if: always\(\)$/m);
    expect(browserGate).toMatch(/^ {4}needs: browser$/m);
    expect(browserGate).toContain('test "$RESULT" = success');
    expect(deployJob).toMatch(/^ {4}needs: \[checks, build\]$/m);
  });

  it('reads the Cloudflare secrets only through the main-only prod environment', () => {
    expect(deployJob).toMatch(/^ {4}environment:\n {6}name: prod$/m);
    expect(zoneWorkflow).toMatch(/^ {4}environment: prod$/m);
  });

  it.each([
    ['ci.yml deploy', deployJob],
    ['zone.yml zone', zoneWorkflow.slice(zoneWorkflow.indexOf('\n  zone:'))],
  ])(
    '%s keeps the Cloudflare secrets out of dependency installs and third-party actions',
    (_, job) => {
      const [jobHeader = '', ...steps] = job.split(/\n {6}- name: /);
      const exposed = steps.filter(
        (step) => /secrets\.CLOUDFLARE/.test(step) && /\buses:|bun install/.test(step),
      );

      expect(jobHeader).not.toMatch(/secrets\./);
      expect(exposed).toEqual([]);
    },
  );

  it('rolls back at most once per run, after the only deploy', () => {
    const deploys = [...ciWorkflow.matchAll(/wrangler deploy\b/g)];
    const rollbacks = [...ciWorkflow.matchAll(/wrangler rollback\b/g)];

    expect(deploys).toHaveLength(1);
    expect(rollbacks).toHaveLength(1);
    expect(rollbacks[0]?.index).toBeGreaterThan(deploys[0]?.index ?? Infinity);
  });

  it('publishes releases only after a successful production job, with no Cloudflare access', () => {
    expect(releaseJob).toMatch(/^ {4}needs: deploy$/m);
    expect(releaseJob).toMatch(/^ {4}if: needs\.deploy\.outputs\.tag != ''$/m);
    expect(releaseJob).toMatch(/^ {4}permissions:\n {6}contents: write$/m);
    expect(releaseJob).not.toMatch(/always\(\)|failure\(\)|secrets\.|environment:|wrangler/);
    expect(releaseJob).not.toMatch(/git push|gh workflow run|\/dispatches|repository_dispatch/);
  });

  it('checks for version collisions before migrations and tags Cloudflare with the release version', () => {
    expect(deployJob.indexOf('bun run release:check')).toBeLessThan(
      deployJob.indexOf('bun run db:migrate:remote'),
    );
    expect(deployJob).toContain('--tag "$TAG"');
    expect(deployJob).toMatch(/tag: \$\{\{ steps\.version\.outputs\.tag \}\}/);
    expect(releaseJob).toMatch(/TAG: \$\{\{ needs\.deploy\.outputs\.tag \}\}/);
  });
});
