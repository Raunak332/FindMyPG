/**
 * API client for the owner dashboard. Two session kinds share one client:
 * - "owner": owner-audience tokens from /v1/owner-auth (PG owners)
 * - "admin": regular API tokens from /v1/auth whose role is ADMIN
 * Tokens are refreshed once on 401 and the request retried.
 */
export type SessionKind = 'owner' | 'admin';

export interface Session {
  kind: SessionKind;
  accessToken: string;
  refreshToken: string;
  /** 10-digit local number used to sign in (admin logout needs it). */
  phone: string;
  /** ownerId for owners, userId for admins. */
  subjectId: string;
}

const STORAGE_KEY = 'findmypg.ownerDashboard.session';
const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

let session: Session | null = load();
const listeners = new Set<(s: Session | null) => void>();

function load(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function getSession(): Session | null {
  return session;
}

export function setSession(next: Session | null): void {
  session = next;
  if (next) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
  listeners.forEach((fn) => fn(next));
}

export function onSessionChange(fn: (s: Session | null) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  form?: FormData;
  auth?: boolean;
  headers?: Record<string, string>;
}

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  const current = session;
  if (!current) return false;
  const path = current.kind === 'owner' ? '/v1/owner-auth/refresh' : '/v1/auth/refresh';
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { accessToken: string; refreshToken: string };
    setSession({ ...current, accessToken: data.accessToken, refreshToken: data.refreshToken });
    return true;
  } catch {
    return false;
  }
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const doFetch = () => {
    const headers: Record<string, string> = { ...options.headers };
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (options.auth !== false && session) headers.authorization = `Bearer ${session.accessToken}`;
    return fetch(`${BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    });
  };

  let res = await doFetch();
  if (res.status === 401 && options.auth !== false && session) {
    refreshing ??= refresh().finally(() => {
      refreshing = null;
    });
    if (await refreshing) {
      res = await doFetch();
    } else {
      setSession(null);
    }
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) {
    const err = (data ?? {}) as { code?: string; message?: string | string[] };
    const message = Array.isArray(err.message) ? err.message.join(', ') : err.message;
    throw new ApiError(res.status, err.code ?? 'ERROR', message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong';
}
