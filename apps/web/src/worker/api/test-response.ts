import { expect } from 'vitest';
import { ErrorDto, HistoryDto, PublicationDto } from '../../shared/api-contract';

export async function checkedBody(response: Response, path: string): Promise<unknown> {
  expect(response.headers.get('Content-Type')).toMatch(/^application\/json/);
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  const body: unknown = await response.json();
  if (!response.ok) {
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(ErrorDto.parse(body)).toEqual(body);
  } else {
    const route = decodeURIComponent(path.split('?')[0] ?? '');
    const schema = route === '/api/quotes/history' ? HistoryDto : PublicationDto;
    expect(schema.parse(body)).toEqual(body);
  }
  return body;
}
