import { readFileSync } from 'node:fs';
import path from 'node:path';

import chalk from 'chalk';
import { Command } from 'commander';

import { ApiError } from '../client';
import { AuthError } from './auth';

type JsonErrorPayload = {
  error: {
    type: 'api' | 'auth' | 'network' | 'runtime';
    message: string;
    status?: number;
    code?: string;
  };
};

const NETWORK_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'ETIMEDOUT'
]);

const TIMEOUT_ERROR_CODES = new Set([
  'ABORT_ERR',
  'ETIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT'
]);

export function wantsJson(command?: Command): boolean {
  if (!command) {
    return false;
  }

  const maybeCommand = command as Command & {
    optsWithGlobals?: () => Record<string, unknown>;
  };

  if (typeof maybeCommand.optsWithGlobals === 'function') {
    return Boolean(maybeCommand.optsWithGlobals().json);
  }

  return Boolean(command.opts().json);
}

export function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

export function printTitle(title: string): void {
  console.log(chalk.bold(title));
}

export function printEmptyState(message: string): void {
  console.log(chalk.yellow(message));
}

export function readPackageVersion(): string {
  try {
    const packagePath = path.resolve(__dirname, '../../package.json');
    const packageJson = JSON.parse(readFileSync(packagePath, 'utf8')) as {
      version?: unknown;
    };

    if (typeof packageJson.version === 'string' && packageJson.version.trim().length > 0) {
      return packageJson.version;
    }
  } catch {
    return '0.0.0';
  }

  return '0.0.0';
}

export function wrapCommandAction<TArgs extends unknown[]>(
  action: (...args: TArgs) => Promise<void> | void
): (...args: TArgs) => Promise<void> {
  return async (...args: TArgs) => {
    try {
      await action(...args);
    } catch (error) {
      printCommandError(error, extractCommand(args));
      process.exitCode = 1;
    }
  };
}

export function printCommandError(error: unknown, command?: Command): void {
  if (wantsJson(command)) {
    console.error(JSON.stringify(toJsonErrorPayload(error), null, 2));
    return;
  }

  console.error(chalk.red(formatCommandError(error)));
}

function extractCommand(args: unknown[]): Command | undefined {
  const maybeCommand = args[args.length - 1];
  return maybeCommand instanceof Command ? maybeCommand : undefined;
}

function formatCommandError(error: unknown): string {
  if (error instanceof AuthError) {
    return `Auth error: ${error.message}`;
  }

  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return [
        `Authentication failed (${error.status}).`,
        'Set DATAFAST_API_KEY or store your token in the macOS Keychain item',
        'with service "datafast-api" and account "datafast".'
      ].join(' ');
    }

    return `API error (${error.status}): ${error.message}`;
  }

  const code = getErrorCode(error);
  const message = getErrorMessage(error);

  if (isTimeoutError(error, code, message)) {
    return 'Network error: Request to the DataFast API timed out. Check your connection and try again.';
  }

  if (code === 'ECONNREFUSED') {
    return 'Network error: Connection to the DataFast API was refused. Verify the service is reachable and try again.';
  }

  if (isNetworkError(code, message)) {
    const suffix = code ? ` (${code})` : '';
    return `Network error: Could not reach the DataFast API${suffix}. Check your connection and try again.`;
  }

  if (error instanceof Error) {
    return `Error: ${error.message}`;
  }

  if (typeof error === 'string') {
    return `Error: ${error}`;
  }

  return 'Unexpected error.';
}

function toJsonErrorPayload(error: unknown): JsonErrorPayload {
  if (error instanceof AuthError) {
    return {
      error: {
        type: 'auth',
        message: error.message
      }
    };
  }

  if (error instanceof ApiError) {
    return {
      error: {
        type: error.status === 401 || error.status === 403 ? 'auth' : 'api',
        message:
          error.status === 401 || error.status === 403
            ? [
                `Authentication failed (${error.status}).`,
                'Set DATAFAST_API_KEY or store your token in the macOS Keychain item',
                'with service "datafast-api" and account "datafast".'
              ].join(' ')
            : error.message,
        status: error.status
      }
    };
  }

  const code = getErrorCode(error);
  const message = getErrorMessage(error);

  if (isTimeoutError(error, code, message)) {
    return {
      error: {
        type: 'network',
        message:
          'Request to the DataFast API timed out. Check your connection and try again.',
        code
      }
    };
  }

  if (code === 'ECONNREFUSED') {
    return {
      error: {
        type: 'network',
        message:
          'Connection to the DataFast API was refused. Verify the service is reachable and try again.',
        code
      }
    };
  }

  if (isNetworkError(code, message)) {
    return {
      error: {
        type: 'network',
        message: 'Could not reach the DataFast API. Check your connection and try again.',
        code
      }
    };
  }

  return {
    error: {
      type: 'runtime',
      message
    }
  };
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    return error;
  }

  return 'Unexpected error.';
}

function getErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }

  const maybeError = error as {
    code?: unknown;
    cause?: unknown;
  };

  if (typeof maybeError.code === 'string' && maybeError.code.trim().length > 0) {
    return maybeError.code;
  }

  return getErrorCode(maybeError.cause);
}

function isTimeoutError(error: unknown, code: string | undefined, message: string): boolean {
  if (code && TIMEOUT_ERROR_CODES.has(code)) {
    return true;
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }

  return /timed?\s*out|timeout/i.test(message);
}

function isNetworkError(code: string | undefined, message: string): boolean {
  if (code && NETWORK_ERROR_CODES.has(code)) {
    return true;
  }

  return /fetch failed|network error|socket|connect/i.test(message);
}
