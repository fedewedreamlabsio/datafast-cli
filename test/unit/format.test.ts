import { describe, expect, it } from 'vitest';

import {
  formatMetricValue,
  metricSignal,
  prettyMetricName
} from '../../src/utils/format';

function stripAnsi(value: string): string {
  return value.replace(/\u001b\[[0-9;]*m/g, '');
}

describe('formatMetricValue', () => {
  it('formats numbers, percentages, durations, and currencies', () => {
    expect(formatMetricValue('visitors', 1234)).toBe('1,234');
    expect(formatMetricValue('conversion_rate', 3.456)).toBe('3.46%');
    expect(formatMetricValue('avg_session_duration', 3661)).toBe('1h 1m 1s');
    expect(formatMetricValue('revenue', 19.5, 'USD')).toBe('$19.50');
  });

  it('handles missing and non-numeric values gracefully', () => {
    expect(formatMetricValue('visitors', null)).toBe('-');
    expect(formatMetricValue('visitors', 'n/a')).toBe('n/a');
  });
});

describe('prettyMetricName', () => {
  it('converts snake_case metrics into labels', () => {
    expect(prettyMetricName('avg_session_duration')).toBe('Avg Session Duration');
  });
});

describe('metricSignal', () => {
  it('classifies bounce rate thresholds', () => {
    expect(stripAnsi(metricSignal('bounce_rate', 38))).toBe('↓ healthy');
    expect(stripAnsi(metricSignal('bounce_rate', 55))).toBe('→ watch');
    expect(stripAnsi(metricSignal('bounce_rate', 72))).toBe('↑ high');
  });

  it('classifies conversion rate thresholds', () => {
    expect(stripAnsi(metricSignal('conversion_rate', 4.2))).toBe('↑ strong');
    expect(stripAnsi(metricSignal('conversion_rate', 1.2))).toBe('→ moderate');
    expect(stripAnsi(metricSignal('conversion_rate', 0.4))).toBe('↓ weak');
  });

  it('classifies generic numeric and missing values', () => {
    expect(stripAnsi(metricSignal('visitors', 5))).toBe('↑ positive');
    expect(stripAnsi(metricSignal('visitors', -1))).toBe('↓ negative');
    expect(stripAnsi(metricSignal('visitors', null))).toBe('→ neutral');
  });
});
