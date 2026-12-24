/**
 * Small typed API client. The JWT lives in localStorage (never a password or OTP).
 */

export const AUTH_TOKEN_KEY = 'al3ab_nahw_auth_token_v2';
export const USER_SESSION_KEY = 'al3ab_nahw_user_session_v3';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: any;

  constructor(message: string, status = 0, code?: string, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Storage may be unavailable in private mode; the app will ask for login again.
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const finalHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(headers as Record<string, string> | undefined),
  };
  if (rest.body && !finalHeaders['Content-Type']) finalHeaders['Content-Type'] = 'application/json';
  if (auth) {
    const token = getStoredToken();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(path, { ...rest, headers: finalHeaders });
  } catch {
    throw new ApiError('تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت وحاول مجدداً.', 0, 'NETWORK');
  }

  let data: any = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message = data?.error || 'تعذر إتمام الطلب. يرجى المحاولة مجدداً.';
    throw new ApiError(message, response.status, data?.code, data);
  }
  return data as T;
}

export function makeMoveId(prefix = 'mv'): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return `${prefix}_${crypto.randomUUID()}`;
  } catch {
    // ignore
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
