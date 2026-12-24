/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client-side auth helpers. The server is the only source of identity,
 * passwords, XP, coins and roles. Passwords and OTPs are never stored locally.
 */

import { UserProfile } from '../game/types';
import { ApiError, apiRequest, getStoredToken, setStoredToken, USER_SESSION_KEY, AUTH_TOKEN_KEY } from '../api/client';

export interface UserSession {
  token: string;
  user: UserProfile;
}

export const USER_SESSION_KEY_LEGACY = 'al3ab_nahw_user_session_v2';
export const AUTH_TOKEN_KEY_LEGACY = 'al3ab_nahw_auth_token_v2';

function stripSecrets(user: UserProfile): UserProfile {
  const clean: any = { ...user };
  delete clean.resetPasswordOtp;
  delete clean.otpExpires;
  delete clean.passwordHash;
  return clean as UserProfile;
}

/** Removes legacy local-only pseudo accounts that stored passwords in the browser. */
export function purgeLegacyLocalAuth(): void {
  try {
    localStorage.removeItem('al3ab_nahw_registered_accounts_v1');
    localStorage.removeItem('al3ab_nahw_active_account_id_v1');
    localStorage.removeItem('al3ab_nahw_active_rooms_v1');
    localStorage.removeItem('al3ab_nahw_user_session_v2');
  } catch {
    // ignore
  }
}

export async function saveUserSession(session: UserSession): Promise<void> {
  try {
    localStorage.setItem(USER_SESSION_KEY, JSON.stringify({ token: session.token, user: stripSecrets(session.user) }));
    localStorage.setItem(AUTH_TOKEN_KEY, session.token);
  } catch {
    // ignore storage limits
  }
}

export function getStoredSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(USER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const token = getStoredToken();
    if (!parsed?.user || !token) return null;
    return { token, user: stripSecrets(parsed.user) };
  } catch {
    return null;
  }
}

export async function getUserSession(): Promise<UserSession | null> {
  return getStoredSession();
}

export async function clearUserSession(): Promise<void> {
  try {
    localStorage.removeItem(USER_SESSION_KEY);
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore
  }
  setStoredToken(null);
}

function mapError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'حدث خطأ غير متوقع. يرجى المحاولة مجدداً.';
}

async function applyAuthResponse(json: { token: string; user: UserProfile }): Promise<UserProfile> {
  setStoredToken(json.token);
  await saveUserSession({ token: json.token, user: json.user });
  return stripSecrets(json.user);
}

export async function registerAccount(
  name: string,
  username: string,
  email: string,
  password: string
): Promise<{ success: boolean; error?: string; user?: UserProfile }> {
  try {
    const json = await apiRequest<{ success: boolean; token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ name, username, email, password }),
    });
    const user = await applyAuthResponse(json);
    return { success: true, user };
  } catch (err) {
    return { success: false, error: mapError(err) };
  }
}

export async function loginAccount(
  email: string,
  password: string
): Promise<{ success: boolean; error?: string; user?: UserProfile }> {
  try {
    const json = await apiRequest<{ success: boolean; token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, password }),
    });
    const user = await applyAuthResponse(json);
    return { success: true, user };
  } catch (err) {
    return { success: false, error: mapError(err) };
  }
}

export async function loginWithGoogle(
  idToken: string,
  username?: string
): Promise<{
  success: boolean;
  needsUsername?: boolean;
  suggestedUsername?: string;
  user?: UserProfile;
  error?: string;
}> {
  try {
    const json = await apiRequest<{
      success: boolean;
      needsUsername?: boolean;
      suggestedUsername?: string;
      token?: string;
      user?: UserProfile;
    }>('/api/auth/google', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ idToken, username }),
    });
    if (json.needsUsername) {
      return { success: true, needsUsername: true, suggestedUsername: json.suggestedUsername };
    }
    if (json.token && json.user) {
      const user = await applyAuthResponse({ token: json.token, user: json.user });
      return { success: true, user };
    }
    return { success: false, error: 'تعذر إكمال تسجيل الدخول بحساب Google.' };
  } catch (err) {
    return { success: false, error: mapError(err) };
  }
}

export async function requestPasswordOtp(email: string): Promise<{ success: boolean; message?: string; error?: string; devCode?: string }> {
  try {
    const json = await apiRequest<{ success: boolean; message: string; devCode?: string }>('/api/auth/send-otp', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email }),
    });
    return { success: true, message: json.message, devCode: json.devCode };
  } catch (err) {
    return { success: false, error: mapError(err) };
  }
}

export async function resetPasswordWithOtp(
  email: string,
  otp: string,
  newPassword: string
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const json = await apiRequest<{ success: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, otp, newPassword }),
    });
    return { success: true, message: json.message };
  } catch (err) {
    return { success: false, error: mapError(err) };
  }
}

export async function fetchCurrentUser(): Promise<UserProfile> {
  const json = await apiRequest<{ success: boolean; user: UserProfile }>('/api/auth/me');
  const session = getStoredSession();
  const token = getStoredToken() || session?.token || '';
  await saveUserSession({ token, user: json.user });
  return stripSecrets(json.user);
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' });
  } catch {
    // Even if the network fails, local credentials are removed.
  }
  await clearUserSession();
}

export async function updateProfileApi(
  patch: Omit<Partial<UserProfile>, 'customAvatarUrl'> & { customAvatarUrl?: string | null }
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
  try {
    const json = await apiRequest<{ success: boolean; user: UserProfile; message: string }>('/api/auth/update-profile', {
      method: 'POST',
      body: JSON.stringify(patch),
    });
    const session = getStoredSession();
    const token = getStoredToken() || session?.token || '';
    await saveUserSession({ token, user: json.user });
    return { success: true, user: stripSecrets(json.user) };
  } catch (err) {
    return { success: false, error: mapError(err) };
  }
}

export function isUserAdmin(user?: Pick<UserProfile, 'isAdmin'> | null): boolean {
  return !!user?.isAdmin;
}
