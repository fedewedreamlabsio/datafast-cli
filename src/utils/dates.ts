import { DateTime } from 'luxon';

export type Period = 'today' | 'yesterday' | '7d' | '30d' | '90d' | 'all';
export type Interval = 'hour' | 'day' | 'week' | 'month';

export interface DateRange {
  startAt?: string;
  endAt?: string;
}

export const DEFAULT_TIMEZONE = 'Europe/Rome';

const PERIOD_SET = new Set<Period>(['today', 'yesterday', '7d', '30d', '90d', 'all']);

export function normalizePeriod(value: string, allowAll = true): Period {
  const normalized = value.toLowerCase() as Period;
  if (!PERIOD_SET.has(normalized)) {
    throw new Error(`Unsupported period: ${value}`);
  }

  if (!allowAll && normalized === 'all') {
    throw new Error(`Unsupported period: ${value}`);
  }

  return normalized;
}

export function parseCommaList(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function resolvePeriodRange(period: Period, timezone = DEFAULT_TIMEZONE): DateRange {
  const now = DateTime.now().setZone(timezone);

  switch (period) {
    case 'today': {
      return {
        startAt: now.startOf('day').toISO()!,
        endAt: now.toISO()!
      };
    }
    case 'yesterday': {
      const start = now.minus({ days: 1 }).startOf('day');
      return {
        startAt: start.toISO()!,
        endAt: start.endOf('day').toISO()!
      };
    }
    case '7d': {
      return {
        startAt: now.minus({ days: 6 }).startOf('day').toISO()!,
        endAt: now.toISO()!
      };
    }
    case '30d': {
      return {
        startAt: now.minus({ days: 29 }).startOf('day').toISO()!,
        endAt: now.toISO()!
      };
    }
    case '90d': {
      return {
        startAt: now.minus({ days: 89 }).startOf('day').toISO()!,
        endAt: now.toISO()!
      };
    }
    case 'all': {
      return {};
    }
  }
}

export function autoIntervalForPeriod(period: Period): Interval {
  switch (period) {
    case 'today':
    case 'yesterday':
      return 'hour';
    case '7d':
    case '30d':
      return 'day';
    case '90d':
      return 'week';
    case 'all':
      return 'month';
  }
}
