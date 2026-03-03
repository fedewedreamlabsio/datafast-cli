import { Command } from 'commander';

export function wantsJson(command: Command): boolean {
  const maybeCommand = command as Command & {
    optsWithGlobals?: () => Record<string, unknown>;
  };

  if (typeof maybeCommand.optsWithGlobals === 'function') {
    return Boolean(maybeCommand.optsWithGlobals().json);
  }

  return Boolean(command.opts().json);
}
