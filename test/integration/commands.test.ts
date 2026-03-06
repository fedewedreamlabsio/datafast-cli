import { readFileSync } from 'node:fs';
import path from 'node:path';

import { CommanderError } from 'commander';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const clientMethods = {
  getCountries: vi.fn(),
  getDevices: vi.fn(),
  getOverview: vi.fn(),
  getPages: vi.fn(),
  getRealtime: vi.fn(),
  getReferrers: vi.fn(),
  getTimeseries: vi.fn(),
  getVisitor: vi.fn()
};

vi.mock('../../src/client', async () => {
  const actual = await vi.importActual<typeof import('../../src/client')>('../../src/client');

  return {
    ...actual,
    DataFastClient: vi.fn().mockImplementation(() => clientMethods)
  };
});

import { ApiError } from '../../src/client';
import { buildProgram } from '../../src/program';

function stripAnsi(value: string): string {
  return value.replace(/\u001b\[[0-9;]*m/g, '');
}

function formatConsole(values: unknown[]): string {
  return `${values.map((value) => String(value)).join(' ')}\n`;
}

async function runCli(args: string[]): Promise<{
  exitCode: number;
  stderr: string;
  stdout: string;
}> {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const logSpy = vi.spyOn(console, 'log').mockImplementation((...values: unknown[]) => {
    stdout.push(formatConsole(values));
  });
  const errorSpy = vi.spyOn(console, 'error').mockImplementation((...values: unknown[]) => {
    stderr.push(formatConsole(values));
  });
  const originalExitCode = process.exitCode;

  process.exitCode = undefined;

  try {
    const program = buildProgram();
    program.configureOutput({
      writeOut: (value) => {
        stdout.push(value);
      },
      writeErr: (value) => {
        stderr.push(value);
      },
      outputError: (value, write) => {
        write(value);
      }
    });
    program.exitOverride();

    try {
      await program.parseAsync(args, { from: 'user' });
    } catch (error) {
      if (!(error instanceof CommanderError)) {
        throw error;
      }

      if (!['commander.helpDisplayed', 'commander.version'].includes(error.code)) {
        throw error;
      }
    }

    return {
      exitCode: process.exitCode ?? 0,
      stderr: stderr.join('').replace(/\r\n/g, '\n'),
      stdout: stdout.join('').replace(/\r\n/g, '\n')
    };
  } finally {
    logSpy.mockRestore();
    errorSpy.mockRestore();

    process.exitCode = originalExitCode;
  }
}

describe('CLI command output', () => {
  beforeEach(() => {
    for (const method of Object.values(clientMethods)) {
      method.mockReset();
    }

    process.exitCode = undefined;
  });

  it('formats overview output', async () => {
    clientMethods.getOverview.mockResolvedValue({
      data: [
        {
          avg_session_duration: 61,
          bounce_rate: 42.5,
          currency: 'USD',
          revenue: 99.5,
          visitors: 1234
        }
      ]
    });

    const result = await runCli([
      'overview',
      '--period',
      '7d',
      '--timezone',
      'UTC',
      '--fields',
      'visitors,bounce_rate,avg_session_duration,revenue,currency'
    ]);
    const stdout = stripAnsi(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(stdout).toContain('DataFast Overview (7d, UTC)');
    expect(stdout).toContain('Visitors');
    expect(stdout).toContain('1,234');
    expect(stdout).toContain('Bounce Rate');
    expect(stdout).toContain('42.50%');
    expect(stdout).toContain('Avg Session Duration');
    expect(stdout).toContain('1m 1s');
    expect(stdout).toContain('$99.50');
    expect(clientMethods.getOverview).toHaveBeenCalledWith(
      expect.objectContaining({
        fields: 'visitors,bounce_rate,avg_session_duration,revenue,currency',
        timezone: 'UTC'
      })
    );
  });

  it('formats timeseries output and charts', async () => {
    clientMethods.getTimeseries.mockResolvedValue({
      currency: 'USD',
      data: [
        {
          sessions: 20,
          timestamp: '2026-03-01',
          visitors: 10
        },
        {
          sessions: null,
          timestamp: '2026-03-02',
          visitors: 15
        }
      ]
    });

    const result = await runCli([
      'timeseries',
      '--period',
      '7d',
      '--timezone',
      'UTC',
      '--fields',
      'visitors,sessions'
    ]);
    const stdout = stripAnsi(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(stdout).toContain('DataFast Timeseries (7d, day, UTC)');
    expect(stdout).toContain('2026-03-01');
    expect(stdout).toContain('2026-03-02');
    expect(stdout).toContain('Charts');
    expect(stdout).toContain('Visitors');
    expect(stdout).toContain('Sessions');
  });

  it('shows a friendly message when timeseries has no datapoints', async () => {
    clientMethods.getTimeseries.mockResolvedValue({ data: [] });

    const result = await runCli(['timeseries', '--period', '7d', '--timezone', 'UTC']);

    expect(stripAnsi(result.stdout)).toContain(
      'No timeseries datapoints found for the selected filters.'
    );
  });

  it('formats live output', async () => {
    clientMethods.getRealtime.mockResolvedValue({
      data: {
        visitors: 27
      }
    });

    const result = await runCli(['live']);
    const stdout = stripAnsi(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(stdout).toContain('DataFast Live');
    expect(stdout).toContain('Active visitors: 27');
  });

  it('formats visitor detail output', async () => {
    clientMethods.getVisitor.mockResolvedValue({
      data: {
        activity: {
          goals: 2,
          visit_count: 5
        },
        identity: {
          browser: 'Firefox',
          country: 'Italy'
        },
        prediction_score: 87
      }
    });

    const result = await runCli(['visitors', 'visitor_123']);
    const stdout = stripAnsi(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(stdout).toContain('DataFast Visitor visitor_123');
    expect(stdout).toContain('Identity');
    expect(stdout).toContain('Italy');
    expect(stdout).toContain('Firefox');
    expect(stdout).toContain('Activity');
    expect(stdout).toContain('Visit Count');
    expect(stdout).toContain('5');
    expect(stdout).toContain('Prediction Score');
    expect(stdout).toContain('87/100');
  });

  it('formats top output with aggregation', async () => {
    clientMethods.getPages.mockResolvedValue({
      currency: 'USD',
      data: [
        {
          hostname: 'app.datafa.st',
          path: '/pricing',
          revenue: 19,
          visitors: 5
        },
        {
          hostname: 'app.datafa.st',
          path: '/pricing',
          revenue: 1,
          visitors: 2
        },
        {
          hostname: 'app.datafa.st',
          path: '/docs',
          revenue: null,
          visitors: 3
        }
      ]
    });

    const result = await runCli([
      'top',
      'pages',
      '--period',
      '7d',
      '--timezone',
      'UTC',
      '--limit',
      '2'
    ]);
    const stdout = stripAnsi(result.stdout);

    expect(result.exitCode).toBe(0);
    expect(stdout).toContain('DataFast Top Pages (7d, UTC)');
    expect(stdout).toContain('app.datafa.st/pricing');
    expect(stdout).toContain('7');
    expect(stdout).toContain('$20.00');
    expect(stdout).toContain('app.datafa.st/docs');
  });

  it('shows a friendly message when top returns no results', async () => {
    clientMethods.getPages.mockResolvedValue({ data: [] });

    const result = await runCli(['top', 'pages', '--period', '7d']);

    expect(stripAnsi(result.stdout)).toContain(
      'No top results available for the selected period.'
    );
  });

  it.each([
    {
      args: ['overview'],
      method: 'getOverview' as const,
      response: { data: [{ visitors: 1 }] }
    },
    {
      args: ['timeseries'],
      method: 'getTimeseries' as const,
      response: { data: [{ timestamp: '2026-03-01', visitors: 1 }] }
    },
    {
      args: ['live'],
      method: 'getRealtime' as const,
      response: { data: { visitors: 1 } }
    },
    {
      args: ['visitors', 'abc'],
      method: 'getVisitor' as const,
      response: { data: { id: 'abc' } }
    },
    {
      args: ['top', 'pages'],
      method: 'getPages' as const,
      response: { data: [{ hostname: 'site.test', path: '/', visitors: 1, revenue: 0 }] }
    }
  ])('emits raw JSON for $args[0]', async ({ args, method, response }) => {
    clientMethods[method].mockResolvedValue(response);

    const result = await runCli(['--json', ...args]);

    expect(JSON.parse(result.stdout)).toEqual(response);
  });

  it('prints the package version from package.json', async () => {
    const packageJson = JSON.parse(
      readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
    ) as {
      version: string;
    };

    const result = await runCli(['--version']);

    expect(result.stdout.trim()).toBe(packageJson.version);
  });

  it('prints friendly authentication guidance for 401 responses', async () => {
    clientMethods.getOverview.mockRejectedValue(new ApiError(401, 'Unauthorized', {}));

    const result = await runCli(['overview']);
    const stderr = stripAnsi(result.stderr);

    expect(result.exitCode).toBe(1);
    expect(stderr).toContain('Authentication failed (401).');
    expect(stderr).toContain('DATAFAST_API_KEY');
    expect(stderr).toContain('datafast-api');
    expect(stderr).not.toContain('ApiError');
  });

  it('prints friendly network guidance for connection refusals', async () => {
    clientMethods.getRealtime.mockRejectedValue(
      Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:443'), {
        code: 'ECONNREFUSED'
      })
    );

    const result = await runCli(['live']);

    expect(stripAnsi(result.stderr)).toContain(
      'Network error: Connection to the DataFast API was refused.'
    );
  });

  it('prints friendly network guidance for timeouts', async () => {
    clientMethods.getRealtime.mockRejectedValue(
      Object.assign(new Error('request timed out'), {
        code: 'ETIMEDOUT'
      })
    );

    const result = await runCli(['live']);

    expect(stripAnsi(result.stderr)).toContain(
      'Network error: Request to the DataFast API timed out.'
    );
  });
});
