/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UserProfile } from '../game/types';
import { calculateLevelAndXP, getTodayDailyChallenge } from '../game/rules';
import { INITIAL_ACHIEVEMENTS } from '../game/data';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  createdAt: number;
  profile: UserProfile;
}

export interface UserSession {
  id: string;
  email: string;
  username: string;
  name: string;
  token: string;
  isAdmin?: boolean;
}

const STORAGE_ACCOUNTS_KEY = 'al3ab_nahw_registered_accounts_v1';
const STORAGE_ACTIVE_USER_ID_KEY = 'al3ab_nahw_active_account_id_v1';
const STORAGE_ACTIVE_ROOMS_KEY = 'al3ab_nahw_active_rooms_v1';
export const USER_SESSION_KEY = 'al3ab_nahw_user_session_v2';
export const AUTH_TOKEN_KEY = 'al3ab_nahw_auth_token_v2';

// React Native / Web AsyncStorage compatibility layer
export const AsyncStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch (e) {
      console.warn('AsyncStorage.getItem error', e);
    }
    return null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch (e) {
      console.warn('AsyncStorage.setItem error', e);
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (e) {
      console.warn('AsyncStorage.removeItem error', e);
    }
  },
};

export async function saveUserSession(session: UserSession): Promise<void> {
  await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(session));
  await AsyncStorage.setItem(AUTH_TOKEN_KEY, session.token);
  setActiveAccountId(session.id);
}

export async function getUserSession(): Promise<UserSession | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

export async function clearUserSession(): Promise<void> {
  await AsyncStorage.removeItem(USER_SESSION_KEY);
  await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
  setActiveAccountId(null);
}

// Admin Credentials Verification
// Admin Credentials: Email: mmaeas11@gmail.com (username: hondarina)(account name : mohanad mohamed)
export function isUserAdmin(email?: string, username?: string): boolean {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanUsername = (username || '').trim().toLowerCase();
  return cleanEmail === 'mmaeas11@gmail.com' || cleanUsername === 'hondarina';
}

export function getAllAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_ACCOUNTS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to parse accounts', err);
  }
  return [];
}

export function saveAccount(account: UserAccount) {
  const accounts = getAllAccounts();
  const index = accounts.findIndex((a) => a.id === account.id || a.email.toLowerCase() === account.email.toLowerCase());
  if (index >= 0) {
    accounts[index] = account;
  } else {
    accounts.push(account);
  }
  localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getActiveAccount(): UserAccount | null {
  const activeId = localStorage.getItem(STORAGE_ACTIVE_USER_ID_KEY);
  if (!activeId) return null;
  const accounts = getAllAccounts();
  return accounts.find((a) => a.id === activeId) || null;
}

export function setActiveAccountId(id: string | null) {
  if (id) {
    localStorage.setItem(STORAGE_ACTIVE_USER_ID_KEY, id);
  } else {
    localStorage.removeItem(STORAGE_ACTIVE_USER_ID_KEY);
  }
}

export function createDefaultProfile(id: string, name: string, username: string, email: string): UserProfile {
  const isAdmin = isUserAdmin(email, username);
  const initialXP = isAdmin ? 15000 : 0;
  const { level, xpForNextLevel } = calculateLevelAndXP(initialXP);

  return {
    id,
    name: isAdmin ? 'mohanad mohamed' : name,
    username: isAdmin ? 'hondarina' : username,
    email: isAdmin ? 'mmaeas11@gmail.com' : email,
    avatar: isAdmin ? '👑' : '🦁',
    avatarFrame: isAdmin ? 'إطار التاج الذهبي' : 'إطار الأبطال',
    level: isAdmin ? Math.max(10, level) : level,
    xp: initialXP,
    xpForNextLevel,
    stats: {
      gamesPlayed: isAdmin ? 50 : 0,
      gamesWon: isAdmin ? 48 : 0,
      gamesLost: isAdmin ? 2 : 0,
      totalMatches: isAdmin ? 50 : 0,
      totalScore: isAdmin ? 450 : 0,
      nounsMatched: 0,
      verbsMatched: 0,
      particlesMatched: 0,
      sentencesMatched: 0,
      kingsPlayed: 0,
      currentStreak: isAdmin ? 14 : 0,
      maxStreak: isAdmin ? 21 : 0,
      accuracyRate: 100,
    },
    achievements: INITIAL_ACHIEVEMENTS.map((a) => ({
      ...a,
      currentProgress: isAdmin ? a.target : 0,
      unlocked: isAdmin,
    })),
    dailyChallenge: getTodayDailyChallenge(),
    unlockedFrames: isAdmin
      ? ['إطار الأبطال', 'إطار التاج الذهبي', 'إطار الزمرد الملكي', 'إطار الماسة الزرقاء']
      : ['إطار الأبطال'],

    // Monetization & Energy System - Unlimited for Admin
    coins: isAdmin ? 99999 : 500,
    energy: {
      current: 5,
      max: 5,
      lastRechargeTime: Date.now(),
    },
    unlockedSkins: isAdmin
      ? ['skin_classic', 'skin_modern', 'skin_cosmic', 'frame_default', 'frame_gold', 'frame_diamond']
      : ['skin_classic', 'frame_default'],
    selectedCardBack: 'skin_classic',
    selectedFrame: 'frame_default',
    isPremium: isAdmin,
    isAdmin,

    // Season Pass
    seasonPassTier: isAdmin ? 10 : 1,
    seasonPassPremium: isAdmin,

    // Daily Login Streak
    loginStreak: isAdmin ? 7 : 1,
    lastLoginDate: undefined,
  };
}

export function recordDailyLogin(
  profile: UserProfile,
  coinsReward: number,
  xpReward: number
): UserProfile {
  const todayKey = new Date().toISOString().split('T')[0];

  // ANTI-CHEAT & RE-CLAIM VULNERABILITY FIX: Prevent duplicate reward claims on the same day
  if (profile.lastLoginDate === todayKey) {
    return profile;
  }

  const newXP = profile.xp + xpReward;
  const { level, xpForNextLevel } = calculateLevelAndXP(newXP);

  // If lastLogin was yesterday, increment streak; otherwise reset to 1
  let newStreak = profile.loginStreak || 0;
  if (profile.lastLoginDate) {
    const lastDate = new Date(profile.lastLoginDate);
    const today = new Date(todayKey);
    const diffDays = Math.round((today.getTime() - lastDate.getTime()) / (1000 * 3600 * 24));
    if (diffDays === 1) {
      newStreak += 1;
    } else {
      newStreak = 1;
    }
  } else {
    newStreak = 1;
  }

  return {
    ...profile,
    loginStreak: newStreak,
    lastLoginDate: todayKey,
    coins: profile.coins + coinsReward,
    xp: newXP,
    level,
    xpForNextLevel,
  };
}

export async function registerAccount(
  name: string,
  username: string,
  email: string,
  password: string
): Promise<{ success: boolean; error?: string; account?: UserAccount }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim().replace(/^@/, '');
  const cleanName = name.trim();

  // Strict UI / Form Validations
  if (!cleanName) return { success: false, error: 'الاسم الكامل مطلوب.' };
  if (!cleanUsername || cleanUsername.length < 3) return { success: false, error: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل.' };
  if (!cleanEmail || !cleanEmail.includes('@')) return { success: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' };
  if (!password || password.length < 6) return { success: false, error: 'كلمة المرور يجب أن لا تقل عن 6 خانات.' };

  const localAccounts = getAllAccounts();
  if (localAccounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
    return { success: false, error: 'البريد الإلكتروني مسجل بالفعل! يرجى تسجيل الدخول.' };
  }

  // Call Node.js & MongoDB backend registration API
  let serverUserDoc: any = null;
  let serverToken: string = '';
  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        password,
      }),
    });

    const json = await response.json();
    if (!response.ok || !json.success) {
      return { success: false, error: json.error || 'فشل تسجيل الحساب في قاعدة البيانات.' };
    }
    serverUserDoc = json.user;
    serverToken = json.token;
  } catch (err) {
    console.warn('Backend registration network error, persisting locally:', err);
  }

  const id = serverUserDoc?.userId || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const profile = createDefaultProfile(id, cleanName, cleanUsername, cleanEmail);

  if (serverUserDoc) {
    profile.coins = serverUserDoc.coins ?? profile.coins;
    profile.level = serverUserDoc.level ?? profile.level;
    profile.isPremium = !!serverUserDoc.isPremium;
    profile.isAdmin = !!serverUserDoc.isAdmin;
    profile.seasonPassPremium = !!serverUserDoc.seasonPassPremium;
  }

  const newAccount: UserAccount = {
    id,
    name: profile.name || cleanName,
    username: profile.username || cleanUsername,
    email: cleanEmail,
    passwordHash: btoa(password),
    createdAt: Date.now(),
    profile,
  };

  saveAccount(newAccount);
  setActiveAccountId(id);

  // Save session in AsyncStorage for persistence across app loads
  await saveUserSession({
    id,
    email: cleanEmail,
    username: cleanUsername,
    name: cleanName,
    token: serverToken || `tok_${id}_${Date.now()}`,
    isAdmin: profile.isAdmin,
  });

  return { success: true, account: newAccount };
}

export async function loginAccount(
  email: string,
  password: string
): Promise<{ success: boolean; error?: string; account?: UserAccount }> {
  const cleanEmail = email.trim().toLowerCase();

  // Strict Form Validation
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: 'البريد الإلكتروني مطلوب ويرجى كتابته بصيغة صحيحة.' };
  }
  if (!password) {
    return { success: false, error: 'كلمة المرور مطلوبة.' };
  }

  // Call Node.js backend
  let serverUserDoc: any = null;
  let serverToken: string = '';
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password }),
    });

    const json = await response.json();
    if (response.ok && json.success) {
      serverUserDoc = json.user;
      serverToken = json.token;
    } else if (response.status === 401 || response.status === 400) {
      return { success: false, error: json.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
    }
  } catch (err) {
    console.warn('Backend login network error, checking local store:', err);
  }

  // Check local accounts
  const accounts = getAllAccounts();
  let account = accounts.find((a) => a.email.toLowerCase() === cleanEmail);
  const isAdmin = isUserAdmin(cleanEmail);

  if (!account && !serverUserDoc) {
    return { success: false, error: 'البريد الإلكتروني غير مسجل. يرجى إنشاء حساب جديد أولاً.' };
  }

  // STRICT SECURITY: Password MUST match correctly! Zero bypass for wrong passwords!
  if (account && !serverUserDoc) {
    if (account.passwordHash !== btoa(password)) {
      return { success: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
    }
  }

  if (!account && serverUserDoc) {
    const profile = createDefaultProfile(
      serverUserDoc.userId,
      serverUserDoc.name || 'بطل النحو',
      serverUserDoc.username || 'player',
      cleanEmail
    );
    profile.coins = serverUserDoc.coins ?? profile.coins;
    profile.level = serverUserDoc.level ?? profile.level;
    profile.isPremium = !!serverUserDoc.isPremium;
    profile.isAdmin = !!serverUserDoc.isAdmin;
    profile.seasonPassPremium = !!serverUserDoc.seasonPassPremium;

    account = {
      id: serverUserDoc.userId,
      name: serverUserDoc.name || 'بطل النحو',
      username: serverUserDoc.username || 'player',
      email: cleanEmail,
      passwordHash: btoa(password),
      createdAt: Date.now(),
      profile,
    };
    saveAccount(account);
  }

  if (account) {
    if (isAdmin || isUserAdmin(account.email, account.username)) {
      account.profile.isAdmin = true;
      account.profile.isPremium = true;
      account.profile.seasonPassPremium = true;
      account.profile.coins = Math.max(account.profile.coins || 0, 99999);
      account.profile.level = Math.max(account.profile.level || 1, 10);
      saveAccount(account);
    }

    setActiveAccountId(account.id);

    // Persist session to AsyncStorage
    await saveUserSession({
      id: account.id,
      email: account.email,
      username: account.username,
      name: account.name,
      token: serverToken || `tok_${account.id}_${Date.now()}`,
      isAdmin: account.profile.isAdmin,
    });

    return { success: true, account };
  }

  return { success: false, error: 'فشل تسجيل الدخول. يرجى المحاولة مرة أخرى.' };
}

/**
 * Initiates password recovery.
 * Generates an OTP and saves it secretly with expiration.
 * CRITICAL: NEVER returns the OTP in the response! Only returns success confirmation.
 */
export function verifyAccountOwnerBeforeReset(
  email: string,
  username: string
): { success: boolean; error?: string; message?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
  const accounts = getAllAccounts();
  const account = accounts.find((a) => a.email.toLowerCase() === cleanEmail);

  if (!account) {
    return { success: false, error: 'البريد الإلكتروني غير مسجل في النظام.' };
  }

  if (account.username.toLowerCase() !== cleanUsername) {
    return {
      success: false,
      error: 'فشل التحقق الأمني: اسم المستخدم غير مطابق لهذا الحساب! يرجى إدخال اسم المستخدم الصحيح لصاحب الحساب.',
    };
  }

  // Generate a secure 6-digit OTP code and store it in the account with a 10-minute expiry
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  account.profile.resetPasswordOtp = code;
  account.profile.otpExpires = Date.now() + 10 * 60 * 1000;
  saveAccount(account);

  // Trigger backend email dispatch via fetch if available
  if (typeof window !== 'undefined') {
    fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrUsername: cleanEmail }),
    }).catch(() => {});
  }

  // STRICT SECURITY: Do NOT return the OTP code!
  return {
    success: true,
    message: 'تم إرسال كود التحقق (OTP) إلى بريدك الإلكتروني بنجاح. يرجى مراجعة بريدك.',
  };
}

export function resetPassword(
  email: string,
  username: string,
  newPassword: string,
  verificationCode: string
): { success: boolean; error?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
  const accounts = getAllAccounts();
  const account = accounts.find((a) => a.email.toLowerCase() === cleanEmail);

  if (!account) {
    return { success: false, error: 'البريد الإلكتروني غير مسجل.' };
  }

  if (account.username.toLowerCase() !== cleanUsername) {
    return {
      success: false,
      error: 'اسم المستخدم غير مطابق لهذا الحساب.',
    };
  }

  const storedOtp = account.profile.resetPasswordOtp;
  const otpExpires = account.profile.otpExpires || 0;

  if (!storedOtp || !verificationCode) {
    return {
      success: false,
      error: 'يرجى إدخال رمز التحقق الأمني (OTP).',
    };
  }

  if (Date.now() > otpExpires) {
    return {
      success: false,
      error: 'انتهت صلاحية رمز التحقق (صالح لمدة 10 دقائق فقط). يرجى طلب رمز جديد.',
    };
  }

  if (verificationCode.trim() !== storedOtp.trim()) {
    return {
      success: false,
      error: 'رمز التحقق (OTP) غير صحيح! يرجى مراجعة بريدك الإلكتروني.',
    };
  }

  if (newPassword.length < 6) {
    return { success: false, error: 'كلمة المرور يجب ألا تقل عن 6 خانات.' };
  }

  account.passwordHash = btoa(newPassword);
  account.profile.resetPasswordOtp = undefined;
  account.profile.otpExpires = undefined;
  saveAccount(account);

  // Also notify backend API
  if (typeof window !== 'undefined') {
    fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrUsername: cleanEmail, otp: verificationCode, newPassword }),
    }).catch(() => {});
  }

  return { success: true };
}

// Active Room Codes registry with 5-minute expiration
export const ROOM_EXPIRATION_TIME_MS = 5 * 60 * 1000; // 5 minutes

export function createCustomRoom(hostName: string, hostAvatar: string): string {
  const code = Math.floor(1000 + Math.random() * 9000).toString();
  const rooms = getActiveRooms();
  rooms[code] = {
    code,
    hostName,
    hostAvatar,
    createdAt: Date.now(),
    status: 'waiting',
  };
  localStorage.setItem(STORAGE_ACTIVE_ROOMS_KEY, JSON.stringify(rooms));
  return code;
}

export function cancelCustomRoom(code: string | null | undefined): void {
  if (!code) return;
  const cleanCode = code.trim();
  const rooms = getActiveRooms();
  if (rooms[cleanCode]) {
    delete rooms[cleanCode];
    localStorage.setItem(STORAGE_ACTIVE_ROOMS_KEY, JSON.stringify(rooms));
  }
}

export function getActiveRooms(): Record<string, { code: string; hostName: string; hostAvatar: string; createdAt: number; status: string }> {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_ROOMS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to parse rooms', err);
  }
  return {};
}

export function verifyRoomCode(code: string): { valid: boolean; hostName?: string; error?: string } {
  const cleanCode = code.trim();
  const rooms = getActiveRooms();
  const room = rooms[cleanCode];

  if (!room) {
    return { valid: false, error: 'رمز الغرفة غير صحيح أو أن الغرفة غير موجودة حالياً.' };
  }

  // Check 5-minute expiration
  if (Date.now() - room.createdAt > ROOM_EXPIRATION_TIME_MS) {
    cancelCustomRoom(cleanCode);
    return {
      valid: false,
      error: 'انتهت صلاحية رمز هذه الغرفة (مرور 5 دقائق). يرجى إنشاء رمز غرفة جديد.',
    };
  }

  return { valid: true, hostName: room.hostName };
}
