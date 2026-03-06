import chalk from 'chalk';
import { Command, InvalidArgumentError } from 'commander';

import { ApiError, DataFastClient } from '../client';
import {
  printEmptyState,
  printJson,
  printTitle,
  wantsJson,
  wrapCommandAction
} from '../utils/command';
import {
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
const TOP_TYPES = ['pages', 'referrers', 'countries', 'devices'] as const;

type TopOptions = {
  type: string;
  period: string;
  limit: string;
  timezone: string;
  debug?: boolean;
};

type AggregatedTopRow = {
  name: string;
  visitors: number;
  revenue: number;
  sessions: number | null;
};

type TopQueryValue = string | number | boolean | null | undefined;
type TopQuery = Record<string, TopQueryValue>;

type TopTypeConfig = {
  endpoint: string;
  fields: string;
  fetch: (client: DataFastClient, query: TopQuery) => Promise<unknown>;
  getName: (row: Record<string, unknown>) => string | null;
};

const TOP_TYPE_CONFIG: Record<TopType, TopTypeConfig> = {
  pages: {
    endpoint: '/analytics/pages',
    fields: 'hostname,path,visitors,revenue',
    fetch: (client, query) => client.getPages(query),
    getName: (row) => {
      const path = asString(row.path);
      const hostname = asString(row.hostname);

      if (path && hostname && !path.startsWith('http://') && !path.startsWith('https://')) {
        const normalizedPath = path.startsWith('/') ? path : `/${path}`;
        return `${hostname}${normalizedPath}`;
      }

      return path ?? asString(row.page) ?? asString(row.name);
    }
  },
  referrers: {
    endpoint: '/analytics/referrers',
    fields: 'referrer,visitors,revenue',
    fetch: (client, query) => client.getReferrers(query),
    getName: (row) => asString(row.referrer) ?? asString(row.name)
  },
  countries: {
    endpoint: '/analytics/countries',
    fields: 'country,visitors,revenue',
    fetch: (client, query) => client.getCountries(query),
    getName: (row) => asString(row.country) ?? asString(row.name)
  },
  devices: {
    endpoint: '/analytics/devices',
    fields: 'device,visitors,revenue',
    fetch: (client, query) => client.getDevices(query),
    getName: (row) => asString(row.device) ?? asString(row.name)
  }
};

export function registerTopCommand(program: Command): void {
  program
    .command('top')
    .description('Top pages, referrers, countries, devices')
    .argument('[type]', 'pages|referrers|countries|devices', parseTopType)
    .option('--type <type>', 'pages|referrers|countries|devices', 'pages')
    .option('--period <period>', '7d|30d|90d', '30d')
    .option('--limit <n>', 'Maximum results', '10')
    .option('--timezone <tz>', 'IANA timezone', DEFAULT_TIMEZONE)
    .option('--debug', 'Include endpoint/query/raw response in output')
    .action(wrapCommandAction(async (positionalType: TopType | undefined, options: TopOptions, command: Command) => {
      const type = positionalType ?? resolveTopType(options.type);

      const period = normalizePeriod(options.period, false);
      if (!['7d', '30d', '90d'].includes(period)) {
        throw new Error('Top command supports periods: 7d, 30d, 90d');
      }

      const limit = Number.parseInt(options.limit, 10);
      if (!Number.isFinite(limit) || limit <= 0) {
        throw new Error(`Invalid --limit value: ${options.limit}`);
      }

      const range = resolvePeriodRange(period, options.timezone);
      const config = TOP_TYPE_CONFIG[type];
      const query = {
        fields: config.fields,
        timezone: options.timezone,
        limit,
        ...range
      };

      const client = new DataFastClient();
      let response: unknown;

      try {
        response = await config.fetch(client, query);
      } catch (error) {
        if (options.debug) {
          console.error(chalk.dim(`[top:debug] endpoint=${config.endpoint}`));
          console.error(chalk.dim(`[top:debug] query=${safeStringify(query)}`));

          if (error instanceof ApiError) {
            console.error(chalk.dim(`[top:debug] errorBody=${safeStringify(error.body)}`));
          }
        }

        throw error;
      }

      const rows = extractRows(response);
      const payload = unwrapDataObject(response);

      const aggregated = aggregateRows(rows, config.getName);
      const items = aggregated
        .sort((a, b) => {
          if (b.visitors !== a.visitors) {
            return b.visitors - a.visitors;
          }
          return b.revenue - a.revenue;
        })
        .slice(0, limit);

      if (wantsJson(command)) {
        if (options.debug) {
          console.error(chalk.dim(`[top:debug] endpoint=${config.endpoint}`));
          console.error(chalk.dim(`[top:debug] query=${safeStringify(query)}`));
        }

        printJson(response);
        return;
      }

      if (options.debug) {
        console.error(chalk.dim(`[top:debug] endpoint=${config.endpoint}`));
        console.error(chalk.dim(`[top:debug] query=${safeStringify(query)}`));
        console.error(chalk.dim(`[top:debug] raw=${safeStringify(response)}`));
      }

      if (items.length === 0) {
        printEmptyState('No top results available for the selected period.');
        return;
      }

      const currency = String(payload.currency ?? 'EUR');
      const hasSessions = items.some((item) => item.sessions !== null);
      const headers = hasSessions
        ? ['#', 'Name', 'Visitors', 'Sessions', 'Revenue']
        : ['#', 'Name', 'Visitors', 'Revenue'];
      const table = makeTable(headers);

      items.forEach((item, index) => {
        const cells = [
          index + 1,
          item.name,
          formatMetricValue('visitors', item.visitors)
        ];

        if (hasSessions) {
          cells.push(formatMetricValue('sessions', item.sessions));
        }

        cells.push(formatMetricValue('revenue', item.revenue, currency));
        table.push(cells);
      });

      printTitle(`DataFast Top ${titleCase(type)} (${period}, ${options.timezone})`);
      console.log(table.toString());
    }));
}

function parseTopType(value: string): TopType {
  if (isTopType(value)) {
    return value;
  }

  throw new InvalidArgumentError(
    `Invalid top type "${value}". Expected one of: ${TOP_TYPES.join(', ')}.`
  );
}

function resolveTopType(value: string): TopType {
  if (TOP_TYPES.includes(value as TopType)) {
    return value as TopType;
  }

  throw new Error(
    `Unsupported top type "${value}". Expected one of: ${TOP_TYPES.join(', ')}.`
  );
}

function isTopType(value: string): value is TopType {
  return TOP_TYPES.includes(value as TopType);
}

function aggregateRows(
  rows: Record<string, unknown>[],
  getName: (row: Record<string, unknown>) => string | null
): AggregatedTopRow[] {
  const bucket = new Map<string, AggregatedTopRow>();

  for (const row of rows) {
    const name = getName(row);
    if (!name) {
      continue;
    }

    const current = bucket.get(name) ?? {
      name,
      visitors: 0,
      revenue: 0,
      sessions: null
    };

    const visitors = toNumber(row.visitors);
    const sessions = toNumber(row.sessions);
    const revenue = toNumber(row.revenue);

    current.visitors += visitors ?? 0;
    current.revenue += revenue ?? 0;

    if (sessions !== null) {
      current.sessions = (current.sessions ?? 0) + sessions;
    }

    bucket.set(name, current);
  }

  return [...bucket.values()];
}

function asString(value: unknown): string | null {
  if (typeof value === 'string') {
    const normalized = value.trim();
    if (normalized.length > 0) {
      return normalized;
    }
  }

  return null;
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return '[unserializable]';
  }
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}
