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
import {
  autoIntervalForPeriod,
  DEFAULT_TIMEZONE,
  normalizePeriod,
  parseCommaList,
  resolvePeriodRange
} from '../utils/dates';
import {
  extractRows,
  formatMetricValue,
  makeTable,
  prettyMetricName,
  sparkline,
  toNumber,
  unwrapDataObject
} from '../utils/format';

type TimeseriesOptions = {
  period: string;
  interval?: 'hour' | 'day' | 'week' | 'month';
  fields: string;
  timezone: string;
  country?: string;
  device?: string;
  referrer?: string;
  page?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
};

const DEFAULT_FIELDS = ['visitors', 'sessions'];

export function registerTimeseriesCommand(program: Command): void {
  program
    .command('timeseries')
    .description('Time series data with charts')
    .option('--period <period>', 'today|yesterday|7d|30d|90d', '30d')
    .option('--interval <interval>', 'hour|day|week|month')
    .option('--fields <list>', 'Comma-separated field list', DEFAULT_FIELDS.join(','))
    .option('--timezone <tz>', 'IANA timezone', DEFAULT_TIMEZONE)
    .option('--country <country>', 'Filter by country')
    .option('--device <device>', 'Filter by device')
    .option('--referrer <referrer>', 'Filter by referrer')
    .option('--page <page>', 'Filter by page')
    .option('--utm-source <source>', 'Filter by UTM source')
    .option('--utm-medium <medium>', 'Filter by UTM medium')
    .option('--utm-campaign <campaign>', 'Filter by UTM campaign')
    .action(wrapCommandAction(async (options: TimeseriesOptions, command: Command) => {
      const period = normalizePeriod(options.period, false);
      const fields = parseCommaList(options.fields);

      if (fields.length === 0) {
        throw new Error('At least one field is required for timeseries.');
      }

      const range = resolvePeriodRange(period, options.timezone);
      const interval = options.interval ?? autoIntervalForPeriod(period);

      const client = new DataFastClient();
      const response = await client.getTimeseries({
        fields: fields.join(','),
        timezone: options.timezone,
        interval,
        ...range,
        country: options.country,
        device: options.device,
        referrer: options.referrer,
        page: options.page,
        utm_source: options.utmSource,
        utm_medium: options.utmMedium,
        utm_campaign: options.utmCampaign
      });

      if (wantsJson(command)) {
        printJson(response);
        return;
      }

      const payload = unwrapDataObject(response);
      const rows = extractRows(response);

      if (rows.length === 0) {
        printEmptyState('No timeseries datapoints found for the selected filters.');
        return;
      }

      const currency = String(payload.currency ?? 'EUR');
      const table = makeTable(['Timestamp', ...fields.map(prettyMetricName)]);

      const rowLimit = 30;
      const visibleRows = rows.slice(-rowLimit);

      for (const row of visibleRows) {
        const timestamp =
          row.timestamp ?? row.time ?? row.date ?? row.startAt ?? row.endAt ?? row.name ?? '-';

        table.push([
          String(timestamp),
          ...fields.map((field) =>
            field === 'name'
              ? String(row[field] ?? '-')
              : formatMetricValue(field, row[field], currency)
          )
        ]);
      }

      printTitle(`DataFast Timeseries (${period}, ${interval}, ${options.timezone})`);
      console.log(table.toString());

      const numericFields = fields.filter((field) => field !== 'name');
      if (numericFields.length > 0) {
        console.log(chalk.bold('\nCharts'));
      }

      for (const field of numericFields) {
        const values = rows
          .map((row) => toNumber(row[field]))
          .filter((value): value is number => value !== null);

        if (values.length === 0) {
          continue;
        }

        const latest = values[values.length - 1];
        const chart = sparkline(values);
        console.log(
          `${chalk.cyan(prettyMetricName(field).padEnd(22))} ${chart} ${chalk.dim(`latest: ${latest}`)}`
        );
      }

      if (rows.length > rowLimit) {
        console.log(chalk.dim(`\nShowing last ${rowLimit} rows out of ${rows.length}.`));
      }
    }));
}
