import { ENV } from '../../config/env';
import { getSupabaseAccessToken, supabase } from '../supabase';

export const REQUEST_TIMEOUT_MS = 15000;

export async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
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

export async function parseError(res: Response, fallback: string): Promise<Error> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    return new Error(data.error || data.message || `${fallback} (${res.status})`);
  } catch {
    return new Error(`${fallback} (${res.status})`);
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
