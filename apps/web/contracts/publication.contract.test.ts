import { parsePublicationDate, parseQuoteId, type Quote } from '@somequote/core';
import { expect, it } from 'vitest';
import { parseFavorites } from '../src/client/favorites/favorites';
import { HistoryDto, PublicationDto } from '../src/shared/api-contract';
import { toHistoryDto, toPublicationDto } from '../src/worker/api/dto';

const quotes: Quote[] = [
  {
    category: 'general',
    id: parseQuoteId('thought'),
    text: 'A thought.',
    author: 'A',
    source: 'B',
  },
  {
    category: 'bible',
    id: parseQuoteId('verse'),
    text: 'A verse.',
    reference: 'Psalm 1:1',
    translation: 'WEB',
  },
];

it.each(quotes)(
  'preserves a $category publication through today, history and stored favorites',
  (quote) => {
    const publication = { date: parsePublicationDate('2026-11-01'), quote };
    const today = PublicationDto.parse(toPublicationDto(publication));
    const history = HistoryDto.parse(
      toHistoryDto({ publications: [publication], nextBefore: null }),
    );
    expect(today).toEqual(publication);
    expect(history.items).toEqual([today]);
    expect(parseFavorites(JSON.stringify([today, ...history.items]))).toEqual([publication]);
  },
);
