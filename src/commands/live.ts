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
import { unwrapDataObject } from '../utils/format';

type LiveResponse = {
  visitors?: unknown;
};

export function registerLiveCommand(program: Command): void {
  program
    .command('live')
    .description('Real-time visitor count')
    .action(wrapCommandAction(async (_options: unknown, command: Command) => {
      const client = new DataFastClient();
      const response = await client.getRealtime();

      if (wantsJson(command)) {
        printJson(response);
        return;
      }

      const payload = unwrapDataObject(response) as LiveResponse;
      const visitors = payload.visitors;

      if (typeof visitors !== 'number') {
        printEmptyState('No realtime visitor count available right now.');
        return;
      }

      printTitle('DataFast Live');
      console.log(`${chalk.green('●')} Active visitors: ${chalk.cyan(visitors.toString())}`);
    }));
}
