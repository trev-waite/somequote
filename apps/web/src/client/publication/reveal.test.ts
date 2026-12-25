import { describe, expect, it } from 'vitest';
import { planReveal, REVEAL, tokenize } from './reveal';

describe('planReveal', () => {
  it('starts each word 80ms after the previous one and lets each reveal for 650ms', () => {
    const plan = planReveal(5, 'full');
    if (plan.kind !== 'cascade') throw new Error('expected a cascade');

    expect(plan.words).toEqual(
      [0, 80, 160, 240, 320].map((delayMs) => ({ delayMs, durationMs: 650 })),
    );
  });

  it('blurs in the attribution on the next stagger, including for long and single-word quotes', () => {
    for (const { wordCount, delayMs } of [
      { wordCount: 1, delayMs: 80 },
      { wordCount: 2, delayMs: 160 },
      { wordCount: 7, delayMs: 560 },
      { wordCount: 18, delayMs: 1440 },
      { wordCount: 61, delayMs: 2440 },
    ]) {
      const plan = planReveal(wordCount, 'full');
      if (plan.kind !== 'cascade') throw new Error('expected a cascade');
      const lastWord = plan.words.at(-1);
      if (!lastWord) throw new Error('expected words');

      expect(plan.attribution.delayMs).toBe(delayMs);
      expect(plan.attribution.delayMs).toBeLessThan(lastWord.delayMs + lastWord.durationMs);
      expect(plan.attribution.durationMs).toBe(lastWord.durationMs);
    }
  });

  it('replaces motion with a single gentle fade when motion is reduced', () => {
    expect(planReveal(12, 'reduced')).toEqual({
      kind: 'fade',
      fade: { delayMs: 0, durationMs: REVEAL.reducedFadeMs },
    });
  });
});

describe('tokenize', () => {
  it('keeps punctuation with its word and numbers the words in reading order', () => {
    expect(tokenize('Love all, trust a few.')).toEqual([
      { kind: 'word', text: 'Love', index: 0 },
      { kind: 'space' },
      { kind: 'word', text: 'all,', index: 1 },
      { kind: 'space' },
      { kind: 'word', text: 'trust', index: 2 },
      { kind: 'space' },
      { kind: 'word', text: 'a', index: 3 },
      { kind: 'space' },
      { kind: 'word', text: 'few.', index: 4 },
    ]);
  });

  it('turns newlines into line breaks and collapses runs of spaces', () => {
    expect(tokenize('Love all,\nDo  wrong').map((token) => token.kind)).toEqual([
      'word',
      'space',
      'word',
      'line-break',
      'word',
      'space',
      'word',
    ]);
  });
});
