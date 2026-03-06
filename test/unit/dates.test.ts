import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { normalizePeriod, parseCommaList, resolvePeriodRange } from '../../src/utils/dates';

describe('normalizePeriod', () => {
  it('normalizes supported period values', () => {
    expect(normalizePeriod('ALL')).toBe('all');
    expect(normalizePeriod('7D', false)).toBe('7d');
  });

  it('rejects unsupported values', () => {
    expect(() => normalizePeriod('14d')).toThrow('Unsupported period: 14d');
  });

  it('rejects all when disallowed', () => {
    expect(() => normalizePeriod('all', false)).toThrow('Unsupported period: all');
  });
});

describe('parseCommaList', () => {
  it('splits, trims, and removes empty items', () => {
    expect(parseCommaList(' visitors, sessions ,, revenue ')).toEqual([
      'visitors',
      'sessions',
      'revenue'
    ]);
  });

  it('returns an empty list for undefined input', () => {
    expect(parseCommaList(undefined)).toEqual([]);
  });
});

describe('resolvePeriodRange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-06T12:34:56.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves today in the requested timezone', () => {
    expect(resolvePeriodRange('today', 'UTC')).toEqual({
      startAt: '2026-03-06T00:00:00.000Z',
      endAt: '2026-03-06T12:34:56.000Z'
    });
  });

  it('resolves yesterday to a full closed day range', () => {
    expect(resolvePeriodRange('yesterday', 'UTC')).toEqual({
      startAt: '2026-03-05T00:00:00.000Z',
      endAt: '2026-03-05T23:59:59.999Z'
    });
  });

  it('resolves rolling ranges inclusively', () => {
    expect(resolvePeriodRange('7d', 'UTC')).toEqual({
      startAt: '2026-02-28T00:00:00.000Z',
      endAt: '2026-03-06T12:34:56.000Z'
    });
  });

  it('returns an empty range for all', () => {
    expect(resolvePeriodRange('all', 'UTC')).toEqual({});
  });
});
