import chalk from 'chalk';
import { Command } from 'commander';

import { DataFastClient } from '../client';
import { wantsJson } from '../utils/command';
import {
  autoIntervalForPeriod,
  DEFAULT_TIMEZONE,
  normalizePeriod,
  resolvePeriodRange
} from '../utils/dates';
import {
  extractRows,
  formatMetricValue,
  makeTable,
  toNumber,
  unwrapDataObject
} from '../utils/format';

type TopType = 'pages' | 'referrers' | 'countries' | 'devices';

type TopOptions = {
  type: TopType;
  period: string;
  limit: string;
  timezone: string;
};

type AggregatedTopRow = {
  name: string;
  visitors: number;
  sessions: number;
  revenue: number;
};

const TYPE_VIA_MAP: Record<TopType, string> = {
  pages: 'page',
  referrers: 'referrer',
  countries: 'country',
  devices: 'device'
};

const TYPE_FALLBACK_LABEL_KEY: Record<TopType, string> = {
  pages: 'page',
  referrers: 'referrer',
  countries: 'country',
  devices: 'device'
};

export function registerTopCommand(program: Command): void {
  program
    .command('top')
    .description('Top pages, referrers, countries, devices')
    .option('--type <type>', 'pages|referrers|countries|devices', 'pages')
    .option('--period <period>', '7d|30d|90d', '30d')
    .option('--limit <n>', 'Maximum results', '10')
    .option('--timezone <tz>', 'IANA timezone', DEFAULT_TIMEZONE)
    .action(async (options: TopOptions, command: Command) => {
      const type = options.type;
      if (!['pages', 'referrers', 'countries', 'devices'].includes(type)) {
        throw new Error(`Unsupported top type: ${type}`);
      }

      const period = normalizePeriod(options.period, false);
      if (!['7d', '30d', '90d'].includes(period)) {
        throw new Error('Top command supports periods: 7d, 30d, 90d');
      }

      const limit = Number.parseInt(options.limit, 10);
      if (!Number.isFinite(limit) || limit <= 0) {
        throw new Error(`Invalid --limit value: ${options.limit}`);
      }

      const range = resolvePeriodRange(period, options.timezone);
      const interval = autoIntervalForPeriod(period);

      const client = new DataFastClient();
      const response = await client.getTimeseries({
        fields: 'name,visitors,sessions,revenue',
        timezone: options.timezone,
        interval,
        via: TYPE_VIA_MAP[type],
        ...range
      });

      const rows = extractRows(response);
      const payload = unwrapDataObject(response);

      const aggregated = aggregateRows(rows, TYPE_FALLBACK_LABEL_KEY[type]);
      const items = aggregated
        .sort((a, b) => {
          if (b.sessions !== a.sessions) {
            return b.sessions - a.sessions;
          }
          return b.visitors - a.visitors;
        })
        .slice(0, limit);

      if (wantsJson(command)) {
        console.log(
          JSON.stringify(
            {
              type,
              period,
              interval,
              limit,
              items
            },
            null,
            2
          )
        );
        return;
      }

      if (items.length === 0) {
        console.log(chalk.yellow('No top results available for the selected period.'));
        return;
      }

      const currency = String(payload.currency ?? 'EUR');
      const table = makeTable(['#', 'Name', 'Visitors', 'Sessions', 'Revenue']);

      items.forEach((item, index) => {
        table.push([
          index + 1,
          item.name,
          formatMetricValue('visitors', item.visitors),
          formatMetricValue('sessions', item.sessions),
          formatMetricValue('revenue', item.revenue, currency)
        ]);
      });

      console.log(chalk.bold(`Top ${type} (${period})`));
      console.log(table.toString());
    });
}

function aggregateRows(rows: Record<string, unknown>[], fallbackKey: string): AggregatedTopRow[] {
  const bucket = new Map<string, AggregatedTopRow>();

  for (const row of rows) {
    const rawName = row.name ?? row[fallbackKey];
    if (!rawName) {
      continue;
    }

    const name = String(rawName);
    const current = bucket.get(name) ?? {
      name,
      visitors: 0,
      sessions: 0,
      revenue: 0
    };

    current.visitors += toNumber(row.visitors) ?? 0;
    current.sessions += toNumber(row.sessions) ?? 0;
    current.revenue += toNumber(row.revenue) ?? 0;

    bucket.set(name, current);
  }

  return [...bucket.values()];
}
