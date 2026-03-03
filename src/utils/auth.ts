import { execFileSync } from 'node:child_process';

const KEYCHAIN_SERVICE = 'datafast-api';
const KEYCHAIN_ACCOUNT = 'datafast';

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

export function getApiToken(): string {
  const envToken = process.env.DATAFAST_API_KEY?.trim();
  if (envToken) {
    return envToken;
  }

  try {
    const keychainToken = execFileSync(
      'security',
      [
        'find-generic-password',
        '-a',
        KEYCHAIN_ACCOUNT,
        '-s',
        KEYCHAIN_SERVICE,
        '-w'
      ],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe']
      }
    ).trim();

    if (keychainToken) {
      return keychainToken;
    }
  } catch {
    throw new AuthError(
      'Missing API token. Set DATAFAST_API_KEY or add a macOS Keychain item with service "datafast-api" and account "datafast".'
    );
  }

  throw new AuthError(
    'Missing API token. Set DATAFAST_API_KEY or add a macOS Keychain item with service "datafast-api" and account "datafast".'
  );
}
