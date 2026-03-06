import chalk from 'chalk';
import { Command } from 'commander';

import { DataFastClient } from '../client';
import {
  printEmptyState,
  printJson,
  printTitle,
  wantsJson,
  wrapCommandAction
} from '../utils/command';
import { DEFAULT_TIMEZONE, normalizePeriod, parseCommaList, resolvePeriodRange } from '../utils/dates';
import {
  formatMetricValue,
  makeTable,
  metricSignal,
  prettyMetricName,
  unwrapDataObject
} from '../utils/format';

const DEFAULT_FIELDS = [
  'visitors',
  'sessions',
  'bounce_rate',
  'avg_session_duration',
  'revenue',
  'revenue_per_visitor',
  'conversion_rate',
  'currency'
];

type OverviewOptions = {
  period: string;
  timezone: string;
  fields?: string;
};

export function registerOverviewCommand(program: Command): void {
  program
    .command('overview')
    .description('Site overview stats')
    .option('--period <period>', 'today|yesterday|7d|30d|90d|all', '30d')
    .option('--timezone <tz>', 'IANA timezone', DEFAULT_TIMEZONE)
    .option('--fields <list>', 'Comma-separated metrics list')
    .action(wrapCommandAction(async (options: OverviewOptions, command: Command) => {
      const period = normalizePeriod(options.period, true);
      const range = resolvePeriodRange(period, options.timezone);
      const fieldList = parseCommaList(options.fields);
      const fields = fieldList.length > 0 ? fieldList : DEFAULT_FIELDS;

      const client = new DataFastClient();
      const response = await client.getOverview({
        timezone: options.timezone,
        fields: fields.join(','),
        ...range
      });

      if (wantsJson(command)) {
        printJson(response);
        return;
      }

      const raw = response as Record<string, unknown>;
      const dataArr = Array.isArray(raw?.data) ? raw.data : [];
      const payload = (dataArr[0] && typeof dataArr[0] === 'object' ? dataArr[0] : unwrapDataObject(response)) as Record<string, unknown>;
      if (Object.keys(payload).length === 0) {
        printEmptyState('No overview data available for this period.');
        return;
      }

      const currency = String(payload.currency ?? 'EUR');
      const table = makeTable(['Metric', 'Value', 'Signal']);

      for (const metric of fields) {
        if (metric === 'currency') {
          continue;
        }

        if (payload[metric] === undefined) {
          continue;
        }

        table.push([
          prettyMetricName(metric),
          formatMetricValue(metric, payload[metric], currency),
          metricSignal(metric, payload[metric])
        ]);
      }

      if (table.length === 0) {
        printEmptyState('No overview metrics returned for your requested fields.');
        return;
      }

      printTitle(`DataFast Overview (${period}, ${options.timezone})`);
      console.log(table.toString());
    }));
}
