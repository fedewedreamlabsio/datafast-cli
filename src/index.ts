#!/usr/bin/env node
import chalk from 'chalk';
import { Command, CommanderError } from 'commander';

import { ApiError } from './client';
import { registerLiveCommand } from './commands/live';
import { registerOverviewCommand } from './commands/overview';
import { registerTimeseriesCommand } from './commands/timeseries';
import { registerTopCommand } from './commands/top';
import { registerVisitorsCommand } from './commands/visitors';
import { AuthError } from './utils/auth';

const program = new Command();

program
  .name('datafast')
  .description('CLI wrapper for the DataFast analytics API')
  .version('0.1.0')
  .option('--json', 'Output raw JSON')
  .showHelpAfterError();

registerOverviewCommand(program);
registerTimeseriesCommand(program);
registerLiveCommand(program);
registerVisitorsCommand(program);
registerTopCommand(program);

if (process.argv.length <= 2) {
  program.outputHelp();
  process.exit(0);
}

program.parseAsync(process.argv).catch((error: unknown) => {
  if (error instanceof CommanderError) {
    process.exit(error.exitCode);
  }

  if (error instanceof AuthError) {
    console.error(chalk.red(`Auth error: ${error.message}`));
    process.exit(1);
  }

  if (error instanceof ApiError) {
    console.error(chalk.red(`API error (${error.status}): ${error.message}`));
    process.exit(1);
  }

  if (error instanceof Error) {
    console.error(chalk.red(`Error: ${error.message}`));
    process.exit(1);
  }

  console.error(chalk.red('Unexpected error.'));
  process.exit(1);
});
