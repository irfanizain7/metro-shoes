import type { RegionCode } from '../types/store';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  mobile: string;
  region: RegionCode;
  role: 'customer' | 'handler' | 'warehouse' | 'admin';
  emailVerified: boolean;
}

const TOKEN_KEY = 'ms_token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: user simply stays signed out after a refresh */
  }
}

export async function apiRequest(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown
): Promise<{ ok: boolean; status: number; data: any }> {
  const token = getToken();
  const res = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Token ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON response */
  }
  return { ok: res.ok, status: res.status, data };
}
