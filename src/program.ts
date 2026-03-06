import { Command, CommanderError } from 'commander';

import { registerLiveCommand } from './commands/live';
import { registerOverviewCommand } from './commands/overview';
import { registerTimeseriesCommand } from './commands/timeseries';
import { registerTopCommand } from './commands/top';
import { registerVisitorsCommand } from './commands/visitors';
import { printCommandError, readPackageVersion } from './utils/command';

export function buildProgram(): Command {
  const program = new Command();

  program
    .name('datafast')
    .description('CLI wrapper for the DataFast analytics API')
    .version(readPackageVersion())
    .option('--json', 'Output raw JSON')
    .showHelpAfterError();

  registerOverviewCommand(program);
  registerTimeseriesCommand(program);
  registerLiveCommand(program);
  registerVisitorsCommand(program);
  registerTopCommand(program);

  return program;
}

export async function runCli(argv = process.argv): Promise<number> {
  const program = buildProgram();

  if (argv.length <= 2) {
    program.outputHelp();
    return 0;
  }

  try {
    await program.parseAsync(argv);
    return Number(process.exitCode ?? 0);
  } catch (error) {
    if (error instanceof CommanderError) {
      return error.exitCode;
    }

    printCommandError(error);
    return 1;
  }
}
