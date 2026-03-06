#!/usr/bin/env node
import { runCli } from './program';
import { printCommandError } from './utils/command';

void runCli(process.argv)
  .then((exitCode) => {
    process.exitCode = exitCode;
  })
  .catch((error: unknown) => {
    printCommandError(error);
    process.exitCode = 1;
  });
