import { describe, expect, it } from 'vitest';

import {
  isNullableIsoTimestamp,
  parseIsoTimestamp,
} from 'src/front-components/thirteen-f-workspace/iso-timestamp';

describe('strict ISO timestamp parsing', () => {
  it.each([
    '2026-12-03T04:30:00Z',
    '2026-12-03T04:30:00.123Z',
    '2026-12-03T04:30:00.123456Z',
    '2026-12-02T23:30:00-05:00',
    '2026-12-03T18:30:00+14:00',
  ])('accepts a real timestamp with a required zone: %s', (value) => {
    expect(parseIsoTimestamp(value)).toBe(Date.parse(value));
  });

  it.each([
    'December 3, 2026',
    '2026-12-03',
    '2026-12-03T04:30:00',
    '2026-02-30T04:30:00Z',
    '2025-02-29T04:30:00Z',
    '2026-13-01T04:30:00Z',
    '2026-12-03T24:00:00Z',
    '2026-12-03T04:60:00Z',
    '2026-12-03T04:30:60Z',
    '2026-12-03T04:30:00+14:01',
    '2026-12-03T04:30:00-15:00',
  ])('rejects a non-ISO or impossible timestamp: %s', (value) => {
    expect(parseIsoTimestamp(value)).toBeNull();
  });

  it('allows null but not undefined for nullable outreach timestamps', () => {
    expect(isNullableIsoTimestamp(null)).toBe(true);
    expect(isNullableIsoTimestamp(undefined)).toBe(false);
  });
});
