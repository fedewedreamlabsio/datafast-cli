import { getApiToken } from './utils/auth';

const DEFAULT_BASE_URL = 'https://datafa.st/api/v1';

type QueryValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryValue>;

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

export class DataFastClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey?: string, baseUrl = DEFAULT_BASE_URL) {
    this.apiKey = apiKey ?? getApiToken();
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async getOverview(query: QueryParams): Promise<unknown> {
    return this.request('GET', '/analytics/overview', { query });
  }

  async getTimeseries(query: QueryParams): Promise<unknown> {
    return this.request('GET', '/analytics/timeseries', { query });
  }

  async getPages(query: QueryParams): Promise<unknown> {
    return this.request('GET', '/analytics/pages', { query });
  }

  async getReferrers(query: QueryParams): Promise<unknown> {
    return this.request('GET', '/analytics/referrers', { query });
  }

  async getCountries(query: QueryParams): Promise<unknown> {
    return this.request('GET', '/analytics/countries', { query });
  }

  async getDevices(query: QueryParams): Promise<unknown> {
    return this.request('GET', '/analytics/devices', { query });
  }

  async getRealtime(): Promise<unknown> {
    return this.request('GET', '/analytics/realtime');
  }

  async getVisitor(id: string): Promise<unknown> {
    return this.request('GET', `/visitors/${encodeURIComponent(id)}`);
  }

  async createGoal(body: Record<string, unknown>): Promise<unknown> {
    return this.request('POST', '/goals', { body });
  }

  async createPayment(body: Record<string, unknown>): Promise<unknown> {
    return this.request('POST', '/payments', { body });
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    options: {
      query?: QueryParams;
      body?: Record<string, unknown>;
    } = {}
  ): Promise<unknown> {
    const url = this.buildUrl(path, options.query);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${this.apiKey}`
    };

    let requestBody: string | undefined;
    if (options.body) {
      headers['Content-Type'] = 'application/json';
      requestBody = JSON.stringify(options.body);
    }

    const response = await fetch(url, {
      method,
      headers,
      body: requestBody
    });

    const text = await response.text();
    let parsedBody: unknown = null;

    if (text) {
      try {
        parsedBody = JSON.parse(text);
      } catch {
        parsedBody = text;
      }
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new ApiError(
          response.status,
          'Authentication failed. Verify DATAFAST_API_KEY or your macOS Keychain token.',
          parsedBody
        );
      }

      const parsedRecord =
        parsedBody && typeof parsedBody === 'object' && !Array.isArray(parsedBody)
          ? (parsedBody as Record<string, unknown>)
          : {};

      const messageFromBody =
        parsedRecord.message ?? parsedRecord.error ?? parsedRecord.detail ?? response.statusText;

      const messageStr =
        typeof messageFromBody === 'string'
          ? messageFromBody
          : JSON.stringify(messageFromBody);

      throw new ApiError(response.status, messageStr, parsedBody);
    }

    return parsedBody;
  }

  private buildUrl(path: string, query?: QueryParams): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${normalizedPath}`);

    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null || value === '') {
          continue;
        }

        url.searchParams.set(key, String(value));
      }
    }

    return url.toString();
  }
}
