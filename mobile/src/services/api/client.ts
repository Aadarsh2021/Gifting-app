import { ENV } from '../../config/env';
import { getSupabaseAccessToken, supabase } from '../supabase';

export const REQUEST_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request timed out. Please check your connection.', 408, 'TIMEOUT');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await getSupabaseAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchWithAuthRetry(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  let res = await fetchWithTimeout(url, options, timeoutMs);
  if (res.status === 401 && supabase) {
    await supabase.auth.refreshSession();
    const newHeaders = await getAuthHeaders();
    res = await fetchWithTimeout(
      url,
      { ...options, headers: { ...options.headers, ...newHeaders } },
      timeoutMs,
    );
  }
  return res;
}

export async function parseError(res: Response, fallback: string): Promise<ApiError> {
  try {
    const data = (await res.json()) as { error?: string; message?: string; code?: string };
    return new ApiError(
      data.error || data.message || `${fallback} (${res.status})`,
      res.status,
      data.code || `HTTP_${res.status}`,
    );
  } catch {
    return new ApiError(`${fallback} (${res.status})`, res.status, `HTTP_${res.status}`);
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  retryOn401?: boolean;
  fallbackError: string;
}

/** Shared JSON request helper with timeout, auth header injection, and normalized errors. */
export async function apiJson<T>(path: string, opts: ApiRequestOptions): Promise<T> {
  const useAuth = opts.auth !== false;
  const headers = useAuth ? await getAuthHeaders() : { 'Content-Type': 'application/json' };
  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  };
  const url = `${ENV.API_URL}${path}`;
  const res =
    useAuth && opts.retryOn401 !== false
      ? await fetchWithAuthRetry(url, init)
      : await fetchWithTimeout(url, init);
  if (!res.ok) {
    throw await parseError(res, opts.fallbackError);
  }
  return (await res.json()) as T;
}
