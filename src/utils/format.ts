import chalk from 'chalk';
import Table from 'cli-table3';

const SPARKLINE_TICKS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];

export function makeTable(headers: string[]) {
  return new Table({
    head: headers,
    style: {
      head: ['cyan'],
      border: ['gray']
    }
  });
}

export function prettyMetricName(metric: string): string {
  return metric
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return null;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
}

export function formatPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function formatCurrency(value: number, currency = 'EUR'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function formatDuration(seconds: number): string {
  const sec = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const remain = sec % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${remain}s`;
  }

  if (minutes > 0) {
    return `${minutes}m ${remain}s`;
  }

  return `${remain}s`;
}

export function formatMetricValue(metric: string, value: unknown, currency = 'EUR'): string {
  if (value === null || value === undefined) {
    return '-';
  }

  if (metric === 'currency') {
    return String(value);
  }

  const numericValue = toNumber(value);
  if (numericValue === null) {
    return String(value);
  }

  if (metric.includes('rate')) {
    return formatPercent(numericValue);
  }

  if (metric.includes('duration')) {
    return formatDuration(numericValue);
  }

  if (metric.includes('revenue') || metric === 'amount') {
    return formatCurrency(numericValue, currency);
  }

  return formatNumber(numericValue);
}

export function metricSignal(metric: string, value: unknown): string {
  const numericValue = toNumber(value);
  if (numericValue === null) {
    return chalk.dim('→ neutral');
  }

  if (metric.includes('bounce_rate')) {
    if (numericValue <= 40) {
      return chalk.green('↓ healthy');
    }
    if (numericValue <= 60) {
      return chalk.yellow('→ watch');
    }
    return chalk.red('↑ high');
  }

  if (metric.includes('conversion_rate')) {
    if (numericValue >= 3) {
      return chalk.green('↑ strong');
    }
    if (numericValue >= 1) {
      return chalk.yellow('→ moderate');
    }
    return chalk.red('↓ weak');
  }

  if (numericValue > 0) {
    return chalk.green('↑ positive');
  }

  if (numericValue < 0) {
    return chalk.red('↓ negative');
  }

  return chalk.dim('→ neutral');
}

export function sparkline(values: number[]): string {
  if (values.length === 0) {
    return '';
  }

  const min = Math.min(...values);
  const max = Math.max(...values);

  if (max === min) {
    return SPARKLINE_TICKS[0].repeat(values.length);
  }

  return values
    .map((value) => {
      const normalized = (value - min) / (max - min);
      const index = Math.min(
        SPARKLINE_TICKS.length - 1,
        Math.max(0, Math.floor(normalized * (SPARKLINE_TICKS.length - 1)))
      );
      return SPARKLINE_TICKS[index];
    })
    .join('');
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return {};
}

export function unwrapDataObject(payload: unknown): Record<string, unknown> {
  const record = asRecord(payload);
  const nestedData = asRecord(record.data);

  if (Object.keys(nestedData).length > 0) {
    return nestedData;
  }

  return record;
}

export function extractRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((entry) => entry && typeof entry === 'object') as Record<string, unknown>[];
  }

  const base = asRecord(payload);
  const candidates = [base.data, base.results, base.rows];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate.filter((entry) => entry && typeof entry === 'object') as Record<string, unknown>[];
    }
  }

  return [];
}
