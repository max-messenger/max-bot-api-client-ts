import createDebug from 'debug';
import { getTelemetryHeaders } from '../../../telemetry';

const debug = createDebug('max:client');

const defaultOptions = {
  // baseUrl: 'https://platform-api.max.ru', // @deprecated: use botapi v2 instead
  baseUrl: 'https://platform-api2.max.ru',
};

export type FetchFn = typeof globalThis.fetch;

export type ClientOptions = {
  baseUrl?: string;
  /**
   * Custom fetch implementation used by the Bot API client.
   *
   * Applies only to Bot API requests, such as `/me`, `/updates`,
   * `/messages`, and the request that obtains an upload URL via `/uploads`.
   *
   * Does not affect the subsequent file content upload to the returned upload URL,
   * which is performed by `StreamUploadClient` using a separate
   * `http`/`https.request`-based transport.
   */
  fetch?: FetchFn;
};

export type HTTPMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ReqOptions = {
  method?: HTTPMethod;
  body?: object | null,
  query?: Record<string, string | number | boolean | null | undefined>,
  path?: Record<string, string | number | boolean>,
  signal?: AbortSignal,
};

type CallOptions = {
  method: string;
  options: ReqOptions;
};

const SECRET_KEYS = new Set(['secret'])

const sanitizeJsonFieldCallback = (key: string, value: unknown)=> {
  if (SECRET_KEYS.has(key)) return '[HIDDEN]';

  return value;
}

export const createClient = (token: string, options: ClientOptions = {}) => {
  const {
    baseUrl = defaultOptions.baseUrl,
    fetch: fetchFn = globalThis.fetch,
  } = options;

  const call = async ({ method, options: callOptions }: CallOptions) => {
    const httpMethod = callOptions.method || 'GET';
    debug(`Call method ${httpMethod} /${method}`, JSON.stringify(callOptions, sanitizeJsonFieldCallback, 2));

    if (!token) {
      return {
        status: 401,
        data: {
          code: 'verify.token',
          message: 'Empty access_token',
        },
      };
    }

    const url = new URL(buildUrl(method, callOptions.path), baseUrl);

    Object.keys(callOptions.query ?? {}).forEach((param) => {
      const value = callOptions.query?.[param];
      if (value === null || value === undefined || value === '') return;
      url.searchParams.set(param, value.toString());
    });

    const init: RequestInit = { ...getResponseInit(callOptions?.body), method: httpMethod };
    init.headers = { ...getTelemetryHeaders(), ...init.headers, Authorization: token };
    if (callOptions.signal) {
      init.signal = callOptions.signal;
    }

    const res = await fetchFn(url.href, init);

    if (res.status === 401) {
      return {
        status: 401,
        data: {
          code: 'verify.token',
          message: 'Invalid access_token',
        },
      };
    }

    return getJsonResponse(res);
  };

  return { call };
};

export type Client = ReturnType<typeof createClient>;

const getJsonResponse = async (res: Response) => {
  try {
    const data = await res.json();
    return { status: res.status, data };
  } catch {
    const contentType = res.headers.get('content-type') ?? 'unknown';
    return {
      status: res.status,
      data: {
        code: 'unexpected.response',
        message: `Failed to parse JSON. Content-Type was "${contentType}"`,
      },
    };
  }
};

const getResponseInit = (body?: ReqOptions['body']): RequestInit => {
  if (!body) return {};

  return {
    body: JSON.stringify(body),
    headers: {
      'content-type': 'application/json',
    },
  };
};

const buildUrl = (baseUrl: string, path?: ReqOptions['path']): string => {
  let url = baseUrl;

  if (path) {
    Object.keys(path)?.forEach((key) => {
      const regexp = new RegExp(`{${key}}`, 'g');
      const value = path[key].toString();
      url = url.replace(regexp, value);
    });
  }

  return url;
};
