import chalk from 'chalk';
import { Command } from 'commander';

import { DataFastClient } from '../client';
import { wantsJson } from '../utils/command';
import { unwrapDataObject } from '../utils/format';

type LiveResponse = {
  visitors?: unknown;
};

export function registerLiveCommand(program: Command): void {
  program
    .command('live')
    .description('Real-time visitor count')
    .action(async (_options: unknown, command: Command) => {
      const client = new DataFastClient();
      const response = await client.getRealtime();

      if (wantsJson(command)) {
        console.log(JSON.stringify(response, null, 2));
        return;
      }

      const payload = unwrapDataObject(response) as LiveResponse;
      const visitors = payload.visitors;

      if (typeof visitors !== 'number') {
        console.log(chalk.yellow('No realtime visitor count available right now.'));
        return;
      }

      console.log(chalk.bold('DataFast Live Visitors'));
      console.log(`${chalk.green('●')} Active visitors: ${chalk.cyan(visitors.toString())}`);
    });
}
