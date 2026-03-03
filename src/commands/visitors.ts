import chalk from 'chalk';
import { Command } from 'commander';

import { DataFastClient } from '../client';
import { wantsJson } from '../utils/command';
import {
  asRecord,
  formatMetricValue,
  makeTable,
  prettyMetricName,
  unwrapDataObject
} from '../utils/format';

export function registerVisitorsCommand(program: Command): void {
  program
    .command('visitors <id>')
    .description('Get details for a specific visitor')
    .action(async (id: string, _options: unknown, command: Command) => {
      const client = new DataFastClient();
      const response = await client.getVisitor(id);

      if (wantsJson(command)) {
        console.log(JSON.stringify(response, null, 2));
        return;
      }

      const visitor = unwrapDataObject(response);
      if (Object.keys(visitor).length === 0) {
        console.log(chalk.yellow(`No visitor data found for ID: ${id}`));
        return;
      }

      const identity = asRecord(visitor.identity);
      const activity = asRecord(visitor.activity);
      const prediction = asRecord(visitor.prediction);

      const predictionScore =
        visitor.prediction_score ?? prediction.score ?? prediction.conversion_likelihood ?? '-';

      console.log(chalk.bold(`Visitor ${id}`));

      const identityTable = makeTable(['Identity', 'Value']);
      const identityFields: Array<[string, unknown]> = [
        ['country', identity.country ?? visitor.country],
        ['region', identity.region ?? visitor.region],
        ['city', identity.city ?? visitor.city],
        ['browser', identity.browser ?? visitor.browser],
        ['device', identity.device ?? visitor.device],
        ['os', identity.os ?? visitor.os]
      ];

      for (const [field, value] of identityFields) {
        if (value === undefined || value === null || value === '') {
          continue;
        }

        identityTable.push([prettyMetricName(field), String(value)]);
      }

      const activityTable = makeTable(['Activity', 'Value']);
      const activityFields: Array<[string, unknown]> = [
        ['visit_count', activity.visit_count ?? visitor.visit_count],
        ['pages', activity.pages ?? visitor.pages],
        ['goals', activity.goals ?? visitor.goals],
        ['prediction_score', predictionScore]
      ];

      for (const [field, value] of activityFields) {
        if (value === undefined || value === null || value === '') {
          continue;
        }

        activityTable.push([
          prettyMetricName(field),
          field === 'prediction_score'
            ? `${formatMetricValue('number', value)}/100`
            : formatMetricValue(field, value)
        ]);
      }

      if (identityTable.length > 0) {
        console.log(chalk.cyan('\nIdentity'));
        console.log(identityTable.toString());
      }

      if (activityTable.length > 0) {
        console.log(chalk.cyan('\nActivity'));
        console.log(activityTable.toString());
      }
    });
}
