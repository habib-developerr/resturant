const rawBase =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
    ? String(import.meta.env.VITE_API_BASE_URL).trim()
    : '';

export const API_BASE_URL = rawBase.replace(/\/+$/, '');

export function hasConfiguredRemoteApi(): boolean {
  return API_BASE_URL.length > 0;
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export class ApiResponseError extends Error {
  readonly status: number;
  readonly contentType: string;
  readonly code?: string;
  readonly isHtmlResponse: boolean;
  readonly isBackendUnavailable: boolean;

  constructor(
    message: string,
    opts: {
      status: number;
      contentType?: string;
      code?: string;
      isHtmlResponse?: boolean;
      isBackendUnavailable?: boolean;
    }
  ) {
    super(message);
    this.name = 'ApiResponseError';
    this.status = opts.status;
    this.contentType = opts.contentType ?? '';
    this.code = opts.code;
    this.isHtmlResponse = Boolean(opts.isHtmlResponse);
    this.isBackendUnavailable = Boolean(opts.isBackendUnavailable);
  }
}

export function isBackendUnavailableError(err: unknown): boolean {
  if (err instanceof ApiResponseError) {
    return err.isBackendUnavailable;
  }
  return false;
}

function looksLikeHtml(body: string, contentType: string): boolean {
  if (contentType.toLowerCase().includes('text/html')) return true;
  const trimmed = body.trimStart().slice(0, 200).toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html');
}

export async function readJsonSafe<T = Record<string, unknown>>(
  res: Response,
  fallbackMessage = 'Unexpected response from the server.'
): Promise<T> {
  const contentType = res.headers.get('content-type') ?? '';
  const text = await res.text();
  const isJsonHeader = contentType.toLowerCase().includes('application/json') || contentType.toLowerCase().includes('+json');

  if (looksLikeHtml(text, contentType)) {
    throw new ApiResponseError(
      'The server returned an HTML webpage instead of JSON data. Make sure the backend API is deployed or set VITE_API_BASE_URL.',
      {
        status: res.status,
        contentType,
        code: 'HTML_RESPONSE',
        isHtmlResponse: true,
        isBackendUnavailable: true,
      }
    );
  }

  let parsed: unknown = null;
  if (text.trim().length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ApiResponseError(
        res.ok
          ? 'The server returned invalid JSON data.'
          : `${fallbackMessage} (HTTP ${res.status})`,
        {
          status: res.status,
          contentType,
          code: isJsonHeader ? 'INVALID_JSON' : 'NON_JSON_RESPONSE',
          isHtmlResponse: false,
          isBackendUnavailable: res.status === 404 || res.status === 405 || res.status === 503,
        }
      );
    }
  }

  const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  const code = typeof obj?.code === 'string' ? obj.code : undefined;

  if (!res.ok) {
    const serverMsg = typeof obj?.error === 'string' && obj.error.trim() ? obj.error : fallbackMessage;
    throw new ApiResponseError(serverMsg, {
      status: res.status,
      contentType,
      code,
      isHtmlResponse: false,
      isBackendUnavailable: code === 'BACKEND_NOT_CONFIGURED' || res.status === 404 || res.status === 405 || res.status === 503,
    });
  }

  if (parsed === null) {
    throw new ApiResponseError('The server returned an empty response.', {
      status: res.status,
      contentType,
      code: 'EMPTY_RESPONSE',
    });
  }

  return parsed as T;
}

export async function fetchJsonSafe<T = Record<string, unknown>>(
  path: string,
  init?: RequestInit,
  fallbackMessage?: string
): Promise<T> {
  const res = await fetch(resolveApiUrl(path), init);
  return readJsonSafe<T>(res, fallbackMessage);
}

/**
 * Returns true only when a same-origin static deployment (e.g. Netlify without
 * an attached backend server) returns HTML, 404, 405, or BACKEND_NOT_CONFIGURED.
 */
export function isStaticDeploymentFallbackError(err: unknown): boolean {
  if (hasConfiguredRemoteApi()) return false;
  if (!(err instanceof ApiResponseError)) return false;
  return err.isHtmlResponse || err.code === 'BACKEND_NOT_CONFIGURED' || err.status === 404 || err.status === 405;
}
