/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Production Express server for "العب نحو" (El3ab Nahw).
 * Single source of truth for auth, progression, game rules, online rooms,
 * payments and teacher reports. MongoDB is used when MONGODB_URI is configured;
 * otherwise an explicit in-memory development store is used.
 */

import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

import * as engine from './shared/engine.mjs';
import {
  SHOP_ITEMS,
  SEASON_TIERS,
  BOT_PROFILES,
  CATEGORY_META,
  INITIAL_ACHIEVEMENTS,
} from './shared/content.mjs';
import * as store from './server/store.js';

const __filename = fileURLToPath(import.meta.url);
const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';
const PORT = Number(process.env.PORT) || 3000;

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required in production.');
}
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const KASHIER_SECRET_KEY = process.env.PAYMENT_SECRET_KEY || process.env.KASHIER_SECRET_KEY || process.env.KASHIER_API_KEY || '';
const KASHIER_ACCOUNT_KEY = process.env.PAYMENT_ACCOUNT_KEY || process.env.KASHIER_ACCOUNT_KEY || process.env.KASHIER_MERCHANT_ID || '';
const KASHIER_WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || process.env.KASHIER_WEBHOOK_SECRET || KASHIER_SECRET_KEY;
const KASHIER_MODE = (process.env.PAYMENT_MODE || process.env.KASHIER_MODE || 'test').toLowerCase();
const KASHIER_CHECKOUT_URL = process.env.PAYMENT_CHECKOUT_URL || process.env.KASHIER_CHECKOUT_URL || '';
const DEV_SIMULATION = !isProd && process.env.ENABLE_DEV_PAYMENT_SIMULATION !== 'false';

const SMTP_FROM = process.env.SMTP_FROM || '"العب نحو" <no-reply@el3ab-nahw.com>';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'celestial-resource-xv4kj';
const FIREBASE_OAUTH_CLIENT_ID = process.env.FIREBASE_OAUTH_CLIENT_ID || '';
const OTP_PEPPER = process.env.OTP_PEPPER || JWT_SECRET;
const EXPOSE_DEV_OTP = !isProd && process.env.EXPOSE_DEV_OTP === 'true';
const ADS_VERIFICATION_SECRET = process.env.ADS_VERIFICATION_SECRET || '';

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);

/* ------------------------------------------------------------------ */
/* Security & parsing middleware                                       */
/* ------------------------------------------------------------------ */

app.use(
  helmet({
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", 'https://apis.google.com', 'https://www.gstatic.com'],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com'],
            frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            frameAncestors: ["'self'"],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  })
);

app.use(express.json({ limit: '512kb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

// Same-origin by default; optional explicit allow-list through CORS_ORIGIN.
app.use('/api', (req, res, next) => {
  const allowed = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);
  const origin = req.headers.origin;
  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    if (req.method === 'OPTIONS') return res.status(204).end();
  }
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const skipLimiter = () => isTest || process.env.DISABLE_RATE_LIMIT === 'true';
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipLimiter,
  message: { success: false, error: 'تم تجاوز الحد الأقصى لمحاولات الدخول، يرجى المحاولة بعد 15 دقيقة.' },
});
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipLimiter,
  message: { success: false, error: 'تم تجاوز الحد الأقصى لطلبات رمز التحقق، يرجى المحاولة لاحقاً.' },
});
const claimLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipLimiter,
  message: { success: false, error: 'طلبات مكافآت متكررة غير مصرح بها. يرجى الانتظار قليلاً.' },
});
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipLimiter,
  message: { success: false, error: 'طلبات كثيرة جداً، يرجى التمهّل قليلاً.' },
});
const moveLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipLimiter,
  message: { success: false, code: 'RATE_LIMITED', error: 'حركات سريعة جداً، يرجى الانتظار لحظة.' },
});
app.use('/api', apiLimiter);

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[\p{L}\p{N}_.]{3,24}$/u;
const VALID_DECK_SIZES = new Set(['small', 'medium', 'large']);
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard', 'legendary']);
const VALID_CATEGORIES = new Set(CATEGORY_META.map((c) => c.id));

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}
function normalizeUsername(username) {
  return typeof username === 'string' ? username.trim().replace(/^@/, '').toLowerCase() : '';
}
function normalizeName(name) {
  return typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
}
function safeName(name) {
  return normalizeName(name).slice(0, 60);
}

function isConfiguredAdmin(email) {
  return ADMIN_EMAILS.includes(normalizeEmail(email));
}

function hashOtp(email, otp) {
  return crypto.createHmac('sha256', OTP_PEPPER).update(`${email}:${otp}`).digest('hex');
}
function otpRecordId(email) {
  return crypto.createHmac('sha256', OTP_PEPPER).update(`otp-id:${email}`).digest('hex');
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  try {
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function signToken(user) {
  return jwt.sign({ userId: user.userId, tv: user.tokenVersion || 0 }, JWT_SECRET, { expiresIn: '30d' });
}

function defaultStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    gamesLost: 0,
    totalMatches: 0,
    totalScore: 0,
    nounsMatched: 0,
    verbsMatched: 0,
    particlesMatched: 0,
    sentencesMatched: 0,
    kingsPlayed: 0,
    currentStreak: 0,
    maxStreak: 0,
    accuracyRate: 100,
  };
}

function createUserDoc({ name, username, email, passwordHash = null, googleId = null }) {
  const now = Date.now();
  const admin = isConfiguredAdmin(email);
  return {
    userId: `usr_${crypto.randomBytes(8).toString('hex')}`,
    name: admin ? 'mohanad mohamed' : name,
    username: admin ? 'hondarina' : username,
    email,
    passwordHash,
    googleId,
    coins: admin ? 99999 : 500,
    xp: admin ? 15000 : 0,
    level: admin ? 15 : 1,
    xpForNextLevel: 150,
    stats: admin
      ? { ...defaultStats(), gamesPlayed: 50, gamesWon: 48, gamesLost: 2, totalMatches: 50, totalScore: 450, currentStreak: 14, maxStreak: 21, accuracyRate: 100 }
      : defaultStats(),
    achievements: INITIAL_ACHIEVEMENTS.map((a) => ({
      ...a,
      currentProgress: admin ? a.target : 0,
      unlocked: !!admin,
      unlockedAt: admin ? new Date(now).toLocaleDateString('ar-EG') : undefined,
    })),
    unlockedFrames: admin ? ['إطار الأبطال', 'إطار التاج الذهبي', 'إطار الزمرد الملكي', 'إطار الماسة الزرقاء'] : ['إطار الأبطال'],
    unlockedTitles: [],
    unlockedSkins: admin ? ['skin_classic', 'skin_modern', 'skin_cosmic', 'frame_default', 'frame_gold', 'frame_diamond'] : ['skin_classic', 'frame_default'],
    selectedCardBack: 'skin_classic',
    selectedFrame: 'frame_default',
    isPremium: admin,
    seasonPassPremium: admin,
    isAdmin: admin,
    seasonPassTier: admin ? 10 : 1,
    seasonClaims: { free: [], premium: [] },
    loginStreak: admin ? 7 : 1,
    lastLoginDate: null,
    lastRewardClaimedKey: null,
    lastRewardClaimedAt: null,
    energy: { current: 5, max: 5, lastRechargeTime: now },
    classId: null,
    className: null,
    tokenVersion: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function applyAdminPerksIfConfigured(user) {
  if (!isConfiguredAdmin(user.email)) return user;
  return {
    ...user,
    isAdmin: true,
    isPremium: true,
    seasonPassPremium: true,
    name: 'mohanad mohamed',
    coins: Math.max(user.coins || 0, 99999),
    level: Math.max(user.level || 1, 15),
  };
}

function publicUser(rawUser, now = Date.now()) {
  const user = engine.applyEnergyRefill(rawUser, now);
  const lvl = engine.calculateLevelAndXP(user.xp || 0);
  const todayKey = engine.dateKeyInCairo(new Date(now));
  const claimedToday = user.lastRewardClaimedKey === todayKey;
  const nextStreak = claimedToday
    ? user.loginStreak || 1
    : user.lastRewardClaimedKey === engine.previousDateKey(todayKey)
    ? (user.loginStreak || 0) + 1
    : 1;
  const nextReward = engine.streakReward(nextStreak);
  return {
    id: user.userId,
    userId: user.userId,
    name: user.name || user.username || 'بطل النحو',
    username: user.username || 'player',
    email: user.email || '',
    avatar: user.avatar || '🦁',
    customAvatarUrl: user.customAvatarUrl || undefined,
    avatarFrame: user.avatarFrame || 'إطار الأبطال',
    title: user.title || undefined,
    level: lvl.level,
    xp: user.xp || 0,
    xpForNextLevel: lvl.xpForNextLevel,
    progressPercent: lvl.progressPercent,
    stats: { ...defaultStats(), ...(user.stats || {}) },
    achievements: user.achievements || INITIAL_ACHIEVEMENTS.map((a) => ({ ...a, currentProgress: 0, unlocked: false })),
    dailyChallenge: engine.computePublicDaily(user, now),
    unlockedFrames: user.unlockedFrames || ['إطار الأبطال'],
    unlockedTitles: user.unlockedTitles || [],
    lastDailyResetDateKey: engine.dateKeyInCairo(new Date(now)),
    coins: user.coins || 0,
    energy: {
      current: user.energy?.current ?? 5,
      max: user.energy?.max ?? 5,
      lastRechargeTime: user.energy?.lastRechargeTime ?? now,
    },
    unlockedSkins: user.unlockedSkins || ['skin_classic', 'frame_default'],
    selectedCardBack: user.selectedCardBack || 'skin_classic',
    selectedFrame: user.selectedFrame || 'frame_default',
    isPremium: !!user.isPremium,
    isAdmin: !!user.isAdmin,
    seasonPassTier: user.seasonPassTier || 1,
    seasonPassPremium: !!user.seasonPassPremium,
    seasonClaims: user.seasonClaims || { free: [], premium: [] },
    loginStreak: user.loginStreak || 1,
    lastLoginDate: user.lastLoginDate || undefined,
    lastRewardClaimedKey: user.lastRewardClaimedKey || null,
    lastRewardClaimedAt: user.lastRewardClaimedAt || null,
    streakInfo: {
      todayKey,
      claimedToday,
      currentStreak: user.loginStreak || 1,
      nextStreak,
      coins: nextReward.coins,
      xp: nextReward.xp,
    },
    classId: user.classId || null,
    className: user.className || null,
    matchHistory: Array.isArray(user.matchHistory) ? user.matchHistory.slice(0, 20) : [],
    createdAt: user.createdAt,
  };
}

function sendError(res, status, error, extra = {}) {
  return res.status(status).json({ success: false, error, ...extra });
}

function authMiddleware(req, res, next) {
  const header = req.header('Authorization');
  if (!header || !/^Bearer\s+/i.test(header)) {
    return sendError(res, 401, 'غير مصرح لك بالدخول، يرجى تسجيل الدخول أولاً.');
  }
  const token = header.replace(/^Bearer\s+/i, '').trim();
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    return sendError(res, 401, 'جلسة تسجيل الدخول منتهية أو غير صالحة.');
  }
  store
    .getUser(decoded.userId)
    .then((user) => {
      if (!user || (user.tokenVersion || 0) !== (decoded.tv || 0)) {
        return sendError(res, 401, 'جلسة تسجيل الدخول منتهية أو غير صالحة.');
      }
      req.user = user;
      req.userId = user.userId;
      next();
    })
    .catch(() => sendError(res, 500, 'خطأ في الخادم.'));
}

function requirePremium(req, res, next) {
  if (!req.user || (!req.user.isPremium && !req.user.isAdmin)) {
    return sendError(res, 403, 'هذه الميزة متاحة لاشتراك المعلمين VIP فقط.', { code: 'PREMIUM_REQUIRED' });
  }
  next();
}

function requireOnlineEligible(req, res, next) {
  const lvl = engine.calculateLevelAndXP(req.user.xp || 0).level;
  if (!req.user.isAdmin && lvl < engine.ONLINE_UNLOCK_LEVEL) {
    return sendError(res, 403, `اللعب أونلاين مع لاعب حقيقي يُفتح عند المستوى ${engine.ONLINE_UNLOCK_LEVEL}.`, {
      code: 'LEVEL_LOCKED',
      requiredLevel: engine.ONLINE_UNLOCK_LEVEL,
      currentLevel: lvl,
    });
  }
  next();
}

/* ------------------------------------------------------------------ */
/* Health                                                              */
/* ------------------------------------------------------------------ */

app.get('/healthz', (_req, res) => res.status(200).send('OK'));
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: Date.now(),
    store: store.getStoreMode(),
    environment: isProd ? 'production' : isTest ? 'test' : 'development',
  });
});
app.get('/api/ready', (_req, res) => {
  const persistent = store.isPersistentStore();
  if (isProd && !persistent) {
    return res.status(503).json({ status: 'not-ready', reason: 'persistent-store-unavailable' });
  }
  return res.status(200).json({ status: 'ready', store: store.getStoreMode() });
});

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

const DUMMY_BCRYPT = bcrypt.hashSync('el3ab-nahw-dummy-password', 10);

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const name = normalizeName(req.body?.name);
    const username = normalizeUsername(req.body?.username);
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 60) return sendError(res, 400, 'يرجى كتابة الاسم الشخصي (حرفان على الأقل).');
    if (!USERNAME_RE.test(username)) {
      return sendError(res, 400, 'اسم المستخدم يجب أن يتكون من 3 إلى 24 حرفاً أو رقماً (بدون مسافات).');
    }
    if (!EMAIL_RE.test(email)) return sendError(res, 400, 'يرجى إدخال بريد إلكتروني صحيح.');
    if (password.length < 6 || password.length > 128) return sendError(res, 400, 'كلمة المرور يجب أن تكون بين 6 و128 خانة.');

    const existingEmail = await store.getUserByEmail(email);
    const existingUsername = await store.getUserByUsername(username);
    if (existingEmail) return sendError(res, 409, 'البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول أو استعادة كلمة المرور.');
    if (existingUsername) return sendError(res, 409, 'اسم المستخدم محجوز بالفعل. يرجى اختيار اسم آخر.');

    const passwordHash = await bcrypt.hash(password, 10);
    const doc = createUserDoc({ name, username, email, passwordHash });
    let saved;
    try {
      saved = await store.insertUser(doc);
    } catch (err) {
      if (err.code === 'DUPLICATE_EMAIL') return sendError(res, 409, 'البريد الإلكتروني مسجل بالفعل.');
      if (err.code === 'DUPLICATE_USERNAME') return sendError(res, 409, 'اسم المستخدم محجوز بالفعل.');
      if (err.code === 'DUPLICATE_USER' || err.code === 11000) return sendError(res, 409, 'الحساب مسجل بالفعل.');
      throw err;
    }
    return res.status(201).json({
      success: true,
      token: signToken(saved),
      user: publicUser(saved),
      message: 'تم إنشاء الحساب بنجاح.',
    });
  } catch (err) {
    console.error('[AUTH] register error:', err?.message || err);
    return sendError(res, 500, 'تعذر إنشاء الحساب حالياً. يرجى المحاولة لاحقاً.');
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) return sendError(res, 400, 'يرجى إدخال البريد الإلكتروني وكلمة المرور.');

    let user = await store.getUserByEmail(email);
    let isMatch = false;
    if (user && user.passwordHash) {
      if (/^\$2[aby]\$/.test(user.passwordHash)) {
        isMatch = await bcrypt.compare(password, user.passwordHash);
      } else {
        // One-time migration for legacy hashes from earlier builds.
        const shaHash = crypto.createHash('sha256').update(password).digest('hex');
        const b64 = Buffer.from(password).toString('base64');
        if (user.passwordHash === shaHash || user.passwordHash === b64) {
          isMatch = true;
          user = { ...user, passwordHash: await bcrypt.hash(password, 10), tokenVersion: (user.tokenVersion || 0) + 1 };
          await store.saveUser(user);
        }
      }
    } else {
      await bcrypt.compare(password, DUMMY_BCRYPT);
    }
    if (!isMatch) return sendError(res, 401, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');

    user = applyAdminPerksIfConfigured(user);
    await store.saveUser(user);
    return res.json({ success: true, token: signToken(user), user: publicUser(user), message: 'تم تسجيل الدخول بنجاح.' });
  } catch (err) {
    console.error('[AUTH] login error:', err?.message || err);
    return sendError(res, 500, 'تعذر تسجيل الدخول حالياً. يرجى المحاولة لاحقاً.');
  }
});

app.post('/api/auth/google', authLimiter, async (req, res) => {
  try {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) return sendError(res, 400, 'رمز تسجيل الدخول من Google مطلوب.');
    let info;
    try {
      const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) throw new Error(`tokeninfo ${resp.status}`);
      info = await resp.json();
    } catch {
      return sendError(res, 503, 'تعذر التحقق من حساب Google حالياً. يرجى المحاولة لاحقاً.');
    }
    const audOk = info.aud === FIREBASE_PROJECT_ID || (FIREBASE_OAUTH_CLIENT_ID && info.aud === FIREBASE_OAUTH_CLIENT_ID);
    const issOk = typeof info.iss === 'string' && (info.iss === 'https://accounts.google.com' || info.iss === `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`);
    const emailOk = typeof info.email === 'string' && (info.email_verified === 'true' || info.email_verified === true);
    if (!audOk || !issOk || !emailOk || !info.sub) {
      return sendError(res, 401, 'تعذر التحقق من صلاحية حساب Google.');
    }

    const email = normalizeEmail(info.email);
    const googleId = String(info.sub);
    let user = await store.getUserByGoogleId(googleId);
    if (!user) user = await store.getUserByEmail(email);
    if (user && !user.googleId && user.googleId !== googleId) {
      // Link verified Google identity to the existing email account.
      user = { ...user, googleId };
      await store.saveUser(user);
    }

    if (!user) {
      const requested = normalizeUsername(req.body?.username);
      if (!requested) {
        const base = (email.split('@')[0] || 'player').replace(/[^\p{L}\p{N}_.]/gu, '').slice(0, 16) || 'player';
        let suggestion = base;
        let n = 1;
        while (await store.getUserByUsername(suggestion)) suggestion = `${base}${n++}`.slice(0, 24);
        return res.json({ success: true, needsUsername: true, suggestedUsername: suggestion });
      }
      if (!USERNAME_RE.test(requested)) return sendError(res, 400, 'اسم المستخدم يجب أن يتكون من 3 إلى 24 حرفاً أو رقماً (بدون مسافات).');
      if (await store.getUserByUsername(requested)) return sendError(res, 409, 'اسم المستخدم محجوز بالفعل. يرجى اختيار اسم آخر.');
      const doc = createUserDoc({
        name: safeName(info.name) || requested,
        username: requested,
        email,
        passwordHash: null,
        googleId,
      });
      try {
        user = await store.insertUser(doc);
      } catch (err) {
        if (err.code === 'DUPLICATE_USERNAME') return sendError(res, 409, 'اسم المستخدم محجوز بالفعل. يرجى اختيار اسم آخر.');
        if (err.code === 'DUPLICATE_EMAIL') user = await store.getUserByEmail(email);
        if (!user) throw err;
      }
    }

    user = applyAdminPerksIfConfigured(user);
    await store.saveUser(user);
    return res.json({ success: true, token: signToken(user), user: publicUser(user), message: 'تم تسجيل الدخول بحساب Google بنجاح.' });
  } catch (err) {
    console.error('[AUTH] google error:', err?.message || err);
    return sendError(res, 500, 'تعذر إكمال تسجيل الدخول بحساب Google.');
  }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const refreshed = engine.applyEnergyRefill(req.user, Date.now());
    return res.json({ success: true, user: publicUser(refreshed) });
  } catch {
    return sendError(res, 500, 'خطأ في الخادم.');
  }
});

app.post('/api/auth/logout', authMiddleware, async (req, res) => {
  try {
    const user = { ...req.user, tokenVersion: (req.user.tokenVersion || 0) + 1, updatedAt: Date.now() };
    await store.saveUser(user);
    return res.json({ success: true, message: 'تم تسجيل الخروج.' });
  } catch {
    return sendError(res, 500, 'تعذر إنهاء الجلسة.');
  }
});

app.post('/api/auth/update-profile', authMiddleware, async (req, res) => {
  try {
    const updated = { ...req.user };
    const { name, username, avatar, customAvatarUrl, selectedCardBack, selectedFrame, title } = req.body || {};
    if (name !== undefined) {
      const clean = normalizeName(name);
      if (clean.length < 2 || clean.length > 50) return sendError(res, 400, 'الاسم يجب أن يكون بين حرفين و50 حرفاً.');
      if (!updated.isAdmin) updated.name = clean;
    }
    if (username !== undefined) {
      const clean = normalizeUsername(username);
      if (!USERNAME_RE.test(clean)) return sendError(res, 400, 'اسم المستخدم غير صالح.');
      if (clean !== updated.username) {
        const existing = await store.getUserByUsername(clean);
        if (existing && existing.userId !== updated.userId) return sendError(res, 409, 'اسم المستخدم محجوز بالفعل.');
        if (!updated.isAdmin) updated.username = clean;
      }
    }
    if (avatar !== undefined) {
      if (typeof avatar !== 'string' || avatar.length === 0 || [...avatar].length > 8) return sendError(res, 400, 'الرمز التعبيري غير صالح.');
      updated.avatar = avatar;
    }
    if (customAvatarUrl !== undefined) {
      if (customAvatarUrl === null || customAvatarUrl === '') {
        updated.customAvatarUrl = null;
      } else if (
        typeof customAvatarUrl === 'string' &&
        customAvatarUrl.length <= 400000 &&
        /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(customAvatarUrl)
      ) {
        updated.customAvatarUrl = customAvatarUrl;
      } else {
        return sendError(res, 400, 'صورة الملف الشخصي غير صالحة (الحد الأقصى 300 كيلوبايت).');
      }
    }
    if (selectedCardBack !== undefined) {
      if (!(updated.unlockedSkins || []).includes(selectedCardBack)) return sendError(res, 400, 'تصميم ظهر الكروت غير مملوك.');
      updated.selectedCardBack = selectedCardBack;
    }
    if (selectedFrame !== undefined) {
      if (!(updated.unlockedFrames || []).includes(selectedFrame)) return sendError(res, 400, 'الإطار غير مملوك.');
      updated.selectedFrame = selectedFrame;
      updated.avatarFrame = selectedFrame;
    }
    if (title !== undefined && updated.unlockedTitles && updated.unlockedTitles.includes(title)) updated.title = title;
    updated.updatedAt = Date.now();
    const saved = await store.saveUser(updated);
    return res.json({ success: true, user: publicUser(saved), message: 'تم تحديث الملف الشخصي.' });
  } catch (err) {
    console.error('[AUTH] update-profile error:', err?.message || err);
    return sendError(res, 500, 'تعذر تحديث الملف الشخصي.');
  }
});

/* ------------------------------ OTP ------------------------------ */

let mailTransporter = null;
if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
  mailTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

app.post('/api/auth/send-otp', otpLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!EMAIL_RE.test(email)) return sendError(res, 400, 'يرجى تقديم بريد إلكتروني صالح.');
    const canDeliver = !!mailTransporter || EXPOSE_DEV_OTP;
    if (!canDeliver) {
      return sendError(res, 503, 'خدمة إرسال البريد غير مهيأة حالياً. يرجى التواصل مع الدعم.', { code: 'EMAIL_UNAVAILABLE' });
    }

    const user = await store.getUserByEmail(email);
    const genericMessage = 'إذا كان البريد مسجلاً لدينا فسيصلك رمز تحقق صالح لمدة 10 دقائق.';
    if (user) {
      const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      const now = Date.now();
      await store.saveOtpRecord(otpRecordId(email), {
        emailHash: otpRecordId(email),
        codeHash: hashOtp(email, otp),
        expiresAt: now + 10 * 60 * 1000,
        createdAt: now,
        attempts: 0,
      });
      if (mailTransporter) {
        await mailTransporter.sendMail({
          from: SMTP_FROM,
          to: email,
          subject: 'رمز استعادة كلمة المرور - العب نحو',
          html: `<div dir="rtl" style="font-family:Arial,sans-serif;padding:20px;background:#faf7f2;color:#2e1065;border-radius:12px">
            <h2 style="color:#6d28d9">العب نحو — رمز استعادة كلمة المرور</h2>
            <p>رمز التحقق الخاص بك هو:</p>
            <div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:14px;background:#ffffff;border:2px solid #6d28d9;text-align:center;border-radius:10px">${otp}</div>
            <p style="color:#6b7280;font-size:13px">الرمز صالح لمدة 10 دقائق ولمرة واحدة. إذا لم تطلب هذا الرمز فتجاهل الرسالة.</p>
          </div>`,
        });
      }
      if (!mailTransporter && EXPOSE_DEV_OTP) {
        return res.json({ success: true, message: genericMessage, devCode: otp });
      }
    }
    return res.json({ success: true, message: genericMessage });
  } catch (err) {
    console.error('[OTP] send error:', err?.message || err);
    return sendError(res, 500, 'تعذر إرسال رمز التحقق حالياً.');
  }
});

app.post('/api/auth/reset-password', otpLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(otp) || newPassword.length < 6 || newPassword.length > 128) {
      return sendError(res, 400, 'يرجى تقديم البريد وكود التحقق المكوّن من 6 أرقام وكلمة مرور جديدة (6 خانات على الأقل).');
    }
    const id = otpRecordId(email);
    const record = await store.getOtpRecord(id);
    const invalidMsg = 'كود التحقق غير صحيح أو منتهي الصلاحية.';
    if (!record) return sendError(res, 400, invalidMsg);
    if (Date.now() > record.expiresAt) {
      await store.deleteOtpRecord(id);
      return sendError(res, 400, invalidMsg);
    }
    if ((record.attempts || 0) >= 5) {
      await store.deleteOtpRecord(id);
      return sendError(res, 429, 'تم تجاوز عدد محاولات التحقق. يرجى طلب رمز جديد.');
    }
    const candidate = hashOtp(email, otp);
    if (!timingSafeEqualStr(candidate, record.codeHash)) {
      await store.saveOtpRecord(id, { ...record, attempts: (record.attempts || 0) + 1 });
      return sendError(res, 400, invalidMsg);
    }
    const user = await store.getUserByEmail(email);
    if (!user) {
      await store.deleteOtpRecord(id);
      return sendError(res, 400, invalidMsg);
    }
    const updated = {
      ...user,
      passwordHash: await bcrypt.hash(newPassword, 10),
      tokenVersion: (user.tokenVersion || 0) + 1,
      updatedAt: Date.now(),
    };
    await store.deleteOtpRecord(id);
    await store.saveUser(updated);
    return res.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.' });
  } catch (err) {
    console.error('[OTP] reset error:', err?.message || err);
    return sendError(res, 500, 'تعذر تحديث كلمة المرور حالياً.');
  }
});

/* ------------------------------------------------------------------ */
/* Daily streak & daily challenge                                      */
/* ------------------------------------------------------------------ */

app.post('/api/game/claim-reward', claimLimiter, authMiddleware, async (req, res) => {
  try {
    const userId = req.userId;
    const now = Date.now();
    const todayKey = engine.dateKeyInCairo(new Date(now));
    const yesterdayKey = engine.previousDateKey(todayKey);

    const result = await store.withLock(`user:${userId}`, async () => {
      const user = await store.getUser(userId);
      if (!user) return { error: [404, 'المستخدم غير موجود.'] };
      if (user.lastRewardClaimedKey === todayKey) {
        return { error: [409, 'لقد استلمت مكافأتك اليوم بالفعل!', { code: 'ALREADY_CLAIMED' }] };
      }
      const streak = user.lastRewardClaimedKey === yesterdayKey ? (user.loginStreak || 0) + 1 : 1;
      const reward = engine.streakReward(streak);
      const claimId = `${userId}:${todayKey}`;
      const inserted = await store.insertRewardClaim(claimId, { userId, dateKey: todayKey, createdAt: now, reward });
      if (!inserted) return { error: [409, 'لقد استلمت مكافأتك اليوم بالفعل!', { code: 'ALREADY_CLAIMED' }] };
      try {
        const updated = {
          ...user,
          coins: (user.coins || 0) + reward.coins,
          xp: (user.xp || 0) + reward.xp,
          loginStreak: streak,
          lastLoginDate: todayKey,
          lastRewardClaimedKey: todayKey,
          lastRewardClaimedAt: now,
          updatedAt: now,
        };
        const lvl = engine.calculateLevelAndXP(updated.xp);
        updated.level = lvl.level;
        updated.xpForNextLevel = lvl.xpForNextLevel;
        const saved = await store.saveUser(updated);
        return { saved, streak, reward };
      } catch (err) {
        await store.deleteRewardClaim(claimId);
        throw err;
      }
    });

    if (result.error) {
      const [status, msg, extra] = result.error;
      return sendError(res, status, msg, extra || {});
    }
    return res.json({
      success: true,
      message: 'تم استلام المكافأة اليومية بنجاح!',
      streak: result.streak,
      coinsReward: result.reward.coins,
      xpReward: result.reward.xp,
      totalCoins: result.saved.coins,
      totalXP: result.saved.xp,
      user: publicUser(result.saved, now),
    });
  } catch (err) {
    console.error('[REWARD] claim error:', err?.message || err);
    return sendError(res, 500, 'حدث خطأ في معالجة المكافأة اليومية.');
  }
});

app.post('/api/game/claim-daily-challenge', claimLimiter, authMiddleware, async (req, res) => {
  try {
    const now = Date.now();
    const result = await store.withLock(`user:${req.userId}`, async () => {
      const user = await store.getUser(req.userId);
      if (!user) return { error: [404, 'المستخدم غير موجود.'] };
      const challenge = engine.computePublicDaily(user, now);
      if (challenge.claimed) return { error: [409, 'تم استلام مكافأة تحدي اليوم بالفعل.', { code: 'ALREADY_CLAIMED' }] };
      if (!challenge.readyToClaim) return { error: [400, 'لم يكتمل تحدي اليوم بعد.'] };
      const todayKey = challenge.dateKey;
      const claimId = `${req.userId}:challenge:${todayKey}`;
      const inserted = await store.insertRewardClaim(claimId, { userId: req.userId, dateKey: todayKey, createdAt: now, xp: challenge.xpReward });
      if (!inserted) return { error: [409, 'تم استلام مكافأة تحدي اليوم بالفعل.', { code: 'ALREADY_CLAIMED' }] };
      try {
        const updated = {
          ...user,
          xp: (user.xp || 0) + challenge.xpReward,
          daily: { dateKey: todayKey, count: user.daily?.dateKey === todayKey ? user.daily.count : challenge.currentCount, claimed: true },
          updatedAt: now,
        };
        if (challenge.frameReward) {
          updated.unlockedFrames = Array.from(new Set([...(user.unlockedFrames || []), challenge.frameReward]));
        }
        const lvl = engine.calculateLevelAndXP(updated.xp);
        updated.level = lvl.level;
        updated.xpForNextLevel = lvl.xpForNextLevel;
        const saved = await store.saveUser(updated);
        return { saved, challenge };
      } catch (err) {
        await store.deleteRewardClaim(claimId);
        throw err;
      }
    });
    if (result.error) {
      const [status, msg, extra] = result.error;
      return sendError(res, status, msg, extra || {});
    }
    return res.json({
      success: true,
      message: 'تم استلام مكافأة التحدي اليومي بنجاح!',
      xpReward: result.challenge.xpReward,
      frameReward: result.challenge.frameReward || null,
      user: publicUser(result.saved, now),
    });
  } catch (err) {
    console.error('[CHALLENGE] claim error:', err?.message || err);
    return sendError(res, 500, 'تعذر استلام مكافأة التحدي.');
  }
});

/* ------------------------------------------------------------------ */
/* Shop, season pass, ads                                              */
/* ------------------------------------------------------------------ */

function publicShopItem(item) {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    category: item.category,
    icon: item.icon,
    priceEGP: item.priceEGP,
    coinPrice: item.coinPrice,
    badge: item.badge || null,
    coinOnly: !!item.coinOnly,
    active: item.active,
    grants: item.grants,
  };
}

function getPaymentMode() {
  if (KASHIER_SECRET_KEY && KASHIER_ACCOUNT_KEY && KASHIER_MODE === 'live' && KASHIER_CHECKOUT_URL) return 'live';
  if (DEV_SIMULATION) return 'test';
  return 'unavailable';
}

app.get('/api/shop/catalog', (_req, res) => {
  res.json({
    success: true,
    items: SHOP_ITEMS.filter((i) => i.active).map(publicShopItem),
    paymentMode: getPaymentMode(),
    simulatedPayments: getPaymentMode() === 'test',
  });
});

function applyGrants(user, grants, now = Date.now()) {
  const next = { ...user };
  if (!grants) return next;
  if (grants.coins) next.coins = (next.coins || 0) + Number(grants.coins);
  if (grants.energy !== undefined) {
    const max = next.energy?.max || 5;
    const add = Number(grants.energy) || 0;
    const current = Math.min(max, (next.energy?.current || 0) + add);
    next.energy = { current, max, lastRechargeTime: current >= max ? now : next.energy?.lastRechargeTime || now };
  }
  if (grants.seasonPassPremium) next.seasonPassPremium = true;
  if (grants.isPremium) next.isPremium = true;
  if (grants.skin) next.unlockedSkins = Array.from(new Set([...(next.unlockedSkins || []), grants.skin]));
  if (grants.frame) {
    next.unlockedFrames = Array.from(new Set([...(next.unlockedFrames || []), grants.frame]));
    next.avatarFrame = grants.frame;
    next.selectedFrame = grants.frame;
  }
  next.updatedAt = now;
  return next;
}

app.post('/api/shop/buy-with-coins', claimLimiter, authMiddleware, async (req, res) => {
  try {
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const item = SHOP_ITEMS.find((i) => i.id === itemId && i.active && i.coinOnly && i.coinPrice);
    if (!item) return sendError(res, 400, 'العنصر المطلوب غير متاح للشراء بالعملات.');
    const now = Date.now();
    const result = await store.withLock(`user:${req.userId}`, async () => {
      const user = engine.applyEnergyRefill(await store.getUser(req.userId), now);
      if (!user) return { error: [404, 'المستخدم غير موجود.'] };
      if ((user.coins || 0) < item.coinPrice) return { error: [400, 'رصيد العملات غير كافٍ.', { code: 'INSUFFICIENT_COINS' }] };
      const charged = { ...user, coins: user.coins - item.coinPrice };
      const updated = applyGrants(charged, item.grants, now);
      const saved = await store.saveUser(updated);
      return { saved, item };
    });
    if (result.error) {
      const [status, msg, extra] = result.error;
      return sendError(res, status, msg, extra || {});
    }
    return res.json({ success: true, message: `تم شراء «${item.title}» بنجاح.`, user: publicUser(result.saved, now) });
  } catch (err) {
    console.error('[SHOP] coin purchase error:', err?.message || err);
    return sendError(res, 500, 'تعذر إتمام عملية الشراء.');
  }
});

app.get('/api/season', authMiddleware, (req, res) => {
  const user = req.user;
  res.json({
    success: true,
    tiers: SEASON_TIERS,
    claims: user.seasonClaims || { free: [], premium: [] },
    premiumUnlocked: !!(user.seasonPassPremium || user.isPremium || user.isAdmin),
    level: engine.calculateLevelAndXP(user.xp || 0).level,
    xp: user.xp || 0,
  });
});

app.post('/api/season/claim', claimLimiter, authMiddleware, async (req, res) => {
  try {
    const tierNumber = Number(req.body?.tier);
    const track = req.body?.track === 'premium' ? 'premium' : req.body?.track === 'free' ? 'free' : null;
    const tier = SEASON_TIERS.find((t) => t.tier === tierNumber);
    if (!tier || !track) return sendError(res, 400, 'مكافأة الموسم غير صالحة.');
    const now = Date.now();
    const result = await store.withLock(`user:${req.userId}`, async () => {
      const fresh = await store.getUser(req.userId);
      if (!fresh) return { error: [404, 'المستخدم غير موجود.'] };
      const claims = fresh.seasonClaims || { free: [], premium: [] };
      if ((claims[track] || []).includes(tierNumber)) return { error: [409, 'تم استلام هذه المكافأة بالفعل.', { code: 'ALREADY_CLAIMED' }] };
      const lvl = engine.calculateLevelAndXP(fresh.xp || 0).level;
      const unlocked = lvl >= tier.tier || (fresh.xp || 0) >= tier.xpRequired;
      if (!unlocked) return { error: [403, 'لم تصل إلى المستوى المطلوب لهذه المكافأة.', { code: 'TIER_LOCKED' }] };
      if (track === 'premium' && !(fresh.seasonPassPremium || fresh.isPremium || fresh.isAdmin)) {
        return { error: [403, 'المسار الممتاز يتطلب بطاقة الموسم أو اشتراك VIP.', { code: 'PREMIUM_REQUIRED' }] };
      }
      const reward = track === 'premium' ? tier.premiumReward : tier.freeReward;
      const grants = {};
      if (reward.type === 'coins') grants.coins = reward.amount || 0;
      else if (reward.type === 'energy') grants.energy = reward.amount || 0;
      else if (reward.type === 'skin') grants.skin = reward.itemId || `skin_tier_${tier.tier}`;
      else if (reward.type === 'frame') grants.frame = reward.itemId || `frame_tier_${tier.tier}`;

      const claimId = `${req.userId}:season:${track}:${tierNumber}`;
      const inserted = await store.insertRewardClaim(claimId, { userId: req.userId, tier: tierNumber, track, createdAt: now });
      if (!inserted) return { error: [409, 'تم استلام هذه المكافأة بالفعل.', { code: 'ALREADY_CLAIMED' }] };
      try {
        const next = applyGrants({ ...fresh, seasonPassTier: Math.max(fresh.seasonPassTier || 1, tierNumber) }, grants, now);
        next.seasonClaims = { free: [...(claims.free || [])], premium: [...(claims.premium || [])] };
        next.seasonClaims[track].push(tierNumber);
        const saved = await store.saveUser(next);
        return { saved, reward };
      } catch (err) {
        await store.deleteRewardClaim(claimId);
        throw err;
      }
    });
    if (result.error) {
      const [status, msg, extra] = result.error;
      return sendError(res, status, msg, extra || {});
    }
    return res.json({ success: true, reward: result.reward, user: publicUser(result.saved, now), message: 'تم استلام مكافأة الموسم.' });
  } catch (err) {
    console.error('[SEASON] claim error:', err?.message || err);
    return sendError(res, 500, 'تعذر استلام مكافأة الموسم.');
  }
});

// Rewarded ads require a verifiable provider proof. Until keys are configured
// the endpoint stays disabled instead of granting fake rewards.
app.post('/api/ads/reward', authMiddleware, async (req, res) => {
  if (!ADS_VERIFICATION_SECRET) {
    return sendError(res, 503, 'مكافآت الإعلانات غير مفعّلة حالياً لعدم ربط مزود إعلانات موثوق. يمكنك شحن الطاقة تلقائياً مع الوقت.', {
      code: 'ADS_UNAVAILABLE',
    });
  }
  const { userId, rewardType, nonce, signature } = req.body || {};
  if (userId && userId !== req.userId) return sendError(res, 403, 'غير مصرح.');
  if (!['energy', 'coins'].includes(rewardType) || !nonce || !signature) {
    return sendError(res, 400, 'إثبات مشاهدة الإعلان غير مكتمل.');
  }
  const expected = crypto.createHmac('sha256', ADS_VERIFICATION_SECRET).update(`${req.userId}:${rewardType}:${nonce}`).digest('hex');
  if (!timingSafeEqualStr(signature, expected)) return sendError(res, 400, 'إثبات مشاهدة الإعلان غير صالح.');
  const claimId = `${req.userId}:ad:${nonce}`;
  const inserted = await store.insertRewardClaim(claimId, { userId: req.userId, createdAt: Date.now() });
  if (!inserted) return sendError(res, 409, 'تم استخدام هذا الإثبات بالفعل.');
  try {
    const saved = await store.withLock(`user:${req.userId}`, async () => {
      const user = await store.getUser(req.userId);
      const grants = rewardType === 'energy' ? { energy: 5 - (user.energy?.current || 0) } : { coins: 150 };
      return store.saveUser(applyGrants(user, grants, Date.now()));
    });
    return res.json({ success: true, user: publicUser(saved) });
  } catch (err) {
    await store.deleteRewardClaim(claimId);
    throw err;
  }
});

/* ------------------------------------------------------------------ */
/* Payments (server-side catalog, signed webhook, idempotent grants)   */
/* ------------------------------------------------------------------ */

function orderGrants(item) {
  return { ...(item.grants || {}) };
}

async function completePaidOrder(orderId, gatewayRef = 'gateway') {
  return store.withLock(`order:${orderId}`, async () => {
    const order = await store.getOrder(orderId);
    if (!order) return { error: [404, 'الطلب غير موجود.'] };
    if (order.status === 'paid') return { order, duplicate: true, user: await store.getUser(order.userId) };
    const now = Date.now();
    const before = await store.claimOrderForPayment(orderId, { paidAt: now, gatewayRef });
    if (!before) {
      const current = await store.getOrder(orderId);
      return { order: current, duplicate: current?.status === 'paid', user: current ? await store.getUser(current.userId) : null };
    }
    const user = await store.getUser(before.userId);
    if (!user) {
      await store.saveOrder(orderId, { ...(await store.getOrder(orderId)), status: 'paid_unfulfilled' });
      return { order: await store.getOrder(orderId), user: null, warning: 'USER_NOT_FOUND' };
    }
    const updatedUser = applyGrants(user, before.grants || {}, now);
    await store.saveUser(updatedUser);
    const finalOrder = { ...(await store.getOrder(orderId)), fulfilled: true };
    await store.saveOrder(orderId, finalOrder);
    return { order: finalOrder, user: updatedUser, duplicate: false };
  });
}

function verifyWebhookSignature(req, payloadString) {
  if (!KASHIER_WEBHOOK_SECRET) return { ok: false, reason: 'unconfigured' };
  const signature = req.header('x-kashier-signature') || req.query?.signature || req.body?.signature;
  if (!signature || typeof signature !== 'string') return { ok: false, reason: 'missing' };
  const computed = crypto.createHmac('sha256', KASHIER_WEBHOOK_SECRET).update(payloadString).digest('hex');
  return { ok: timingSafeEqualStr(signature, computed), reason: 'mismatch' };
}

async function handleWebhook(req, res) {
  try {
    if (!KASHIER_WEBHOOK_SECRET) return sendError(res, 503, 'خدمة الدفع غير مهيأة.');
    const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body || {});
    const check = verifyWebhookSignature(req, raw);
    if (!check.ok) {
      return sendError(res, 400, 'توقيع غير صالح، محاولة احتيال مرفوضة.', { code: check.reason });
    }
    const body = req.body || {};
    const orderId = typeof body.orderId === 'string' ? body.orderId : '';
    const statusRaw = String(body.status || body.paymentStatus || '').toUpperCase();
    if (!orderId) return sendError(res, 400, 'معرّف الطلب مطلوب.');
    const order = await store.getOrder(orderId);
    if (!order) return sendError(res, 404, 'الطلب غير موجود.');
    if (body.amount !== undefined && Number(body.amount) !== Number(order.amount)) {
      return sendError(res, 400, 'مبلغ العملية لا يطابق قيمة الطلب.');
    }

    if (statusRaw === 'SUCCESS' || statusRaw === 'PAID') {
      const result = await completePaidOrder(orderId, body.transactionId || 'webhook');
      if (result.error) return sendError(res, result.error[0], result.error[1]);
      return res.json({ success: true, status: 'success', duplicate: !!result.duplicate });
    }

    if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(statusRaw)) {
      await store.withLock(`order:${orderId}`, async () => {
        const fresh = await store.getOrder(orderId);
        if (fresh && fresh.status !== 'paid') await store.saveOrder(orderId, { ...fresh, status: 'failed', failedAt: Date.now() });
      });
      return res.json({ success: true, status: 'failed' });
    }

    if (['REVERSED', 'REFUNDED'].includes(statusRaw)) {
      const result = await store.withLock(`order:${orderId}`, async () => {
        const fresh = await store.getOrder(orderId);
        if (!fresh) return { error: [404, 'الطلب غير موجود.'] };
        if (fresh.status === 'reversed') return { order: fresh, duplicate: true };
        if (fresh.status !== 'paid') {
          await store.saveOrder(orderId, { ...fresh, status: 'reversed', reversedAt: Date.now() });
          return { order: { ...fresh, status: 'reversed' } };
        }
        const user = await store.getUser(fresh.userId);
        if (user) {
          const otherPaid = (await store.listOrdersByUser(fresh.userId)).filter(
            (o) => o._id !== fresh._id && o.status === 'paid' && o.orderId !== orderId
          );
          const otherGrants = otherPaid.flatMap((o) => Object.keys(o.grants || {}));
          const next = { ...user };
          const grants = fresh.grants || {};
          if (grants.coins) next.coins = Math.max(0, (next.coins || 0) - Number(grants.coins));
          if (grants.skin && !otherPaid.some((o) => o.grants?.skin === grants.skin)) {
            next.unlockedSkins = (next.unlockedSkins || []).filter((s) => s !== grants.skin);
          }
          if (grants.frame && !otherPaid.some((o) => o.grants?.frame === grants.frame)) {
            next.unlockedFrames = (next.unlockedFrames || []).filter((f) => f !== grants.frame);
          }
          if (grants.seasonPassPremium && !otherGrants.includes('seasonPassPremium')) next.seasonPassPremium = false;
          if (grants.isPremium && !otherGrants.includes('isPremium')) next.isPremium = false;
          await store.saveUser(next);
        }
        const reversed = { ...fresh, status: 'reversed', reversedAt: Date.now() };
        await store.saveOrder(orderId, reversed);
        return { order: reversed };
      });
      if (result.error) return sendError(res, result.error[0], result.error[1]);
      return res.json({ success: true, status: 'reversed', duplicate: !!result.duplicate });
    }

    return res.json({ success: true, status: 'ignored' });
  } catch (err) {
    console.error('[PAYMENT] webhook error:', err?.message || err);
    return sendError(res, 500, 'خطأ في معالجة الدفع.');
  }
}

function buildSimulationPage(order) {
  const title = String(order.itemTitle || 'عنصر').replace(/[<>&"]/g, '');
  const amount = Number(order.amount || 0).toFixed(2);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>بوابة دفع تجريبية — العب نحو</title>
  <style>
  body{margin:0;font-family:'Segoe UI',Tahoma,Arial,sans-serif;background:#faf7f2;color:#2e1065;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:16px;box-sizing:border-box}
  .card{background:#fff;border:2px solid #6d28d9;border-radius:22px;max-width:420px;width:100%;padding:24px;box-shadow:0 18px 40px rgba(46,16,101,.15);text-align:center}
  .badge{display:inline-block;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:700}
  h1{font-size:20px;margin:14px 0 6px}
  p{color:#5b5570;font-size:14px;line-height:1.7;margin:6px 0}
  .amount{font-size:30px;font-weight:900;color:#6d28d9;margin:12px 0}
  button{width:100%;border:0;border-radius:14px;padding:13px;font-size:15px;font-weight:800;cursor:pointer;margin-top:10px;font-family:inherit}
  .pay{background:#16a34a;color:#fff}.cancel{background:#f1f5f9;color:#475569}
  .ok{color:#15803d;font-weight:800}.err{color:#b91c1c;font-weight:800}
  </style></head><body><div class="card">
    <span class="badge">وضع تجريبي — لا يتم خصم أموال حقيقية</span>
    <h1>بوابة الدفع الإلكتروني</h1>
    <p>${title}</p>
    <div class="amount">${amount} جنيه</div>
    <p>رقم الطلب: <code>${order._id || order.orderId}</code></p>
    <p>هذه الصفحة تحاكي تأكيد الدفع في بيئة التطوير فقط. في الإنتاج يتم تأكيد الدفع عبر Webhook موقّع من مزود الدفع.</p>
    <button class="pay" id="payBtn">تأكيد الدفع التجريبي</button>
    <button class="cancel" id="cancelBtn">إلغاء العملية</button>
    <p id="status"></p>
  </div>
  <script>
  const orderId = ${JSON.stringify(order._id || order.orderId)};
  const statusEl = document.getElementById('status');
  async function act(action){
    statusEl.textContent='جارٍ المعالجة...'; statusEl.className='';
    try{
      const r=await fetch('/api/payments/simulate/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderId,action})});
      const d=await r.json();
      if(d.success){ statusEl.textContent = action==='pay' ? 'تم تأكيد الدفع التجريبي بنجاح ✓' : 'تم إلغاء العملية'; statusEl.className= action==='pay'?'ok':'err'; document.getElementById('payBtn').disabled=true; document.getElementById('cancelBtn').disabled=true; }
      else { statusEl.textContent=d.error||'تعذرت العملية'; statusEl.className='err'; }
    }catch(e){ statusEl.textContent='تعذر الاتصال بالخادم'; statusEl.className='err'; }
  }
  document.getElementById('payBtn').onclick=()=>act('pay');
  document.getElementById('cancelBtn').onclick=()=>act('cancel');
  </script></body></html>`;
}

app.post('/api/payments/checkout', authMiddleware, async (req, res) => {
  try {
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const item = SHOP_ITEMS.find((i) => i.id === itemId && i.active && i.priceEGP && !i.coinOnly);
    if (!item) return sendError(res, 400, 'المنتج المطلوب غير متاح للشراء.');
    const mode = getPaymentMode();
    if (mode === 'unavailable') {
      return sendError(res, 503, 'الدفع الإلكتروني غير متاح حالياً. يرجى المحاولة لاحقاً.', { code: 'PAYMENT_UNAVAILABLE' });
    }
    const now = Date.now();
    const orderId = `ORD_${now}_${crypto.randomBytes(4).toString('hex')}`;
    const amount = Number(item.priceEGP);
    const order = {
      _id: orderId,
      orderId,
      userId: req.userId,
      itemId: item.id,
      itemTitle: item.title,
      itemType: item.category,
      amount,
      amountCents: Math.round(amount * 100),
      currency: 'EGP',
      status: 'pending',
      grants: orderGrants(item),
      environment: mode === 'test' ? 'simulation' : 'live',
      createdAt: now,
    };

    let checkoutUrl;
    let hash = null;
    if (mode === 'live') {
      const pathHash = `/?payment=${KASHIER_ACCOUNT_KEY}.${orderId}.${amount}.EGP`;
      hash = crypto.createHmac('sha256', KASHIER_SECRET_KEY).update(pathHash).digest('hex');
      order.hash = hash;
      checkoutUrl = `${KASHIER_CHECKOUT_URL}${KASHIER_CHECKOUT_URL.includes('?') ? '&' : '?'}orderId=${encodeURIComponent(orderId)}&hash=${encodeURIComponent(hash)}`;
    } else {
      checkoutUrl = `/api/payments/simulate?orderId=${encodeURIComponent(orderId)}`;
    }
    await store.saveOrder(orderId, order);
    return res.json({
      success: true,
      orderId,
      amount,
      currency: 'EGP',
      checkoutUrl,
      simulated: mode === 'test',
      paymentMode: mode,
      itemId: item.id,
      itemTitle: item.title,
    });
  } catch (err) {
    console.error('[PAYMENT] checkout error:', err?.message || err);
    return sendError(res, 500, 'حدث خطأ في إنشاء طلب الدفع.');
  }
});

app.get('/api/payments/simulate', async (req, res) => {
  if (!DEV_SIMULATION) return sendError(res, 404, 'غير متاح.');
  const orderId = typeof req.query?.orderId === 'string' ? req.query.orderId : '';
  const order = await store.getOrder(orderId);
  if (!order) return sendError(res, 404, 'الطلب غير موجود.');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(buildSimulationPage(order));
});

app.post('/api/payments/simulate/confirm', async (req, res) => {
  try {
    if (!DEV_SIMULATION) return sendError(res, 404, 'غير متاح.');
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : '';
    const action = req.body?.action === 'pay' ? 'pay' : req.body?.action === 'cancel' ? 'cancel' : null;
    const order = await store.getOrder(orderId);
    if (!order) return sendError(res, 404, 'الطلب غير موجود.');
    if (order.environment !== 'simulation') return sendError(res, 400, 'هذا الطلب لا يخضع للمحاكاة.');
    if (action === 'cancel') {
      await store.withLock(`order:${orderId}`, async () => {
        const fresh = await store.getOrder(orderId);
        if (fresh && fresh.status === 'pending') await store.saveOrder(orderId, { ...fresh, status: 'failed', failedAt: Date.now() });
      });
      return res.json({ success: true, status: 'failed' });
    }
    const result = await completePaidOrder(orderId, 'simulation');
    if (result.error) return sendError(res, result.error[0], result.error[1]);
    return res.json({ success: true, status: 'success', duplicate: !!result.duplicate });
  } catch (err) {
    console.error('[PAYMENT] simulate confirm error:', err?.message || err);
    return sendError(res, 500, 'تعذر تأكيد الدفع التجريبي.');
  }
});

app.get('/api/payments/check-status/:orderId', authMiddleware, async (req, res) => {
  try {
    const order = await store.getOrder(req.params.orderId);
    if (!order) return sendError(res, 404, 'الطلب غير موجود.');
    if (order.userId !== req.userId) return sendError(res, 403, 'غير مصرح.');
    const user = await store.getUser(req.userId);
    return res.json({
      success: true,
      orderId: order.orderId,
      status: order.status,
      itemId: order.itemId,
      itemTitle: order.itemTitle,
      amount: order.amount,
      currency: order.currency,
      user: user ? publicUser(user) : undefined,
    });
  } catch {
    return sendError(res, 500, 'تعذر الاستعلام عن حالة الطلب.');
  }
});

app.post('/api/payments/kashier-webhook', handleWebhook);
app.post('/api/payments/webhook', handleWebhook);

/* ------------------------------------------------------------------ */
/* Game matches (server-authoritative)                                 */
/* ------------------------------------------------------------------ */

function rewardSummaryFor(state, side, applied, previousLevel) {
  const isDraw = state.winner === 'draw';
  const won = state.winner === side;
  const opp = engine.otherSide(side);
  return {
    winner: isDraw ? 'draw' : won ? 'me' : 'opponent',
    won,
    isDraw,
    playerRemainingShapes: (state.players[side].hand || []).length,
    opponentRemainingShapes: (state.players[opp].hand || []).length,
    reason: state.finishReason,
    playerScore: state.players[side].score,
    opponentScore: state.players[opp].score,
    earnedXP: applied.totalXpEarned ?? applied.xpEarned,
    baseXP: applied.xpEarned,
    achievementXP: applied.achievementXP || 0,
    coinsEarned: applied.coinsEarned,
    correctCount: state.players[side].capturedWords.length,
    wrongCount: side === 'player' ? state.mistakes.length : 0,
    newLevel: applied.newLevel,
    levelUp: applied.newLevel > previousLevel,
    newAchievements: (applied.user.achievements || []).filter((a) => a.unlocked && (applied.unlockedAchievements || []).includes(a.id)),
  };
}

async function finalizeMatchState(state, now = Date.now()) {
  if (state.finalized) return state;
  state.finalized = true;
  const finalization = {};
  const host = state.ownerId ? await store.getUser(state.ownerId) : null;
  if (host) {
    const prevLevel = engine.calculateLevelAndXP(host.xp || 0).level;
    const applied = engine.applyMatchToUser(host, state, now, 'player');
    await store.saveUser(applied.user);
    finalization.host = rewardSummaryFor(state, 'player', applied, prevLevel);
  }
  if (state.isOnline && state.guestId) {
    const guest = await store.getUser(state.guestId);
    if (guest) {
      const prevLevel = engine.calculateLevelAndXP(guest.xp || 0).level;
      const applied = engine.applyMatchToUser(guest, state, now, 'opponent');
      await store.saveUser(applied.user);
      finalization.guest = rewardSummaryFor(state, 'opponent', applied, prevLevel);
    }
  }
  state.finalization = finalization;
  await store.saveMatch(state);
  return state;
}

async function rewardForViewer(state, viewer) {
  if (!state.finalization) return null;
  const key = viewer === 'player' ? 'host' : 'guest';
  const summary = state.finalization[key];
  if (!summary) return null;
  const userId = viewer === 'player' ? state.ownerId : state.guestId;
  const user = userId ? await store.getUser(userId) : null;
  return { ...summary, user: user ? publicUser(user) : undefined };
}

function viewerForMatch(state, userId) {
  if (!state) return null;
  if (state.isOnline) {
    if (state.ownerId === userId) return 'player';
    if (state.guestId === userId) return 'opponent';
    return null;
  }
  return state.ownerId === userId ? 'player' : null;
}

async function getClassWordsForUser(user) {
  if (!user?.classId) return [];
  const cls = await store.getClass(user.classId);
  if (!cls || !Array.isArray(cls.words)) return [];
  return cls.words.map((w) => ({ ...w, explanation: w.explanation || 'كلمة مخصصة من بنك كلمات فصلك الدراسي.' }));
}

app.post('/api/game/match', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const mode = ['tutorial', 'bot', 'blitz', 'expert'].includes(body.mode) ? body.mode : 'bot';
    const now = Date.now();
    const difficulty = VALID_DIFFICULTIES.has(body.botDifficulty) ? body.botDifficulty : mode === 'tutorial' ? 'easy' : 'medium';
    let deckSize = VALID_DECK_SIZES.has(body.deckSize) ? body.deckSize : 'large';
    const turnSeconds = Math.min(120, Math.max(0, Number.isFinite(Number(body.turnSeconds)) ? Number(body.turnSeconds) : 30));
    const featuresIn = body.specialFeatures || {};
    const specialFeatures = mode === 'tutorial'
      ? { tickingBomb: false, fogOfWar: false, suddenDeathDuel: false }
      : { tickingBomb: !!featuresIn.tickingBomb, fogOfWar: !!featuresIn.fogOfWar, suddenDeathDuel: !!featuresIn.suddenDeathDuel };
    const focusCategory = VALID_CATEGORIES.has(body.focusCategory) ? body.focusCategory : null;

    if (mode === 'blitz') deckSize = 'small';
    const effectiveTurnSeconds = mode === 'tutorial' ? 0 : mode === 'blitz' ? 15 : turnSeconds;

    let savedEnergyUser = req.user;
    if (mode !== 'tutorial') {
      savedEnergyUser = await store.withLock(`user:${req.userId}`, async () => {
        const fresh = engine.applyEnergyRefill(await store.getUser(req.userId), now);
        if ((fresh.energy?.current ?? 0) <= 0) return null;
        const nextEnergy = {
          current: fresh.energy.current - 1,
          max: fresh.energy.max || 5,
          lastRechargeTime: fresh.energy.lastRechargeTime || now,
        };
        // Start the refill clock when spending from a full bar.
        if ((fresh.energy.current || 0) >= (fresh.energy.max || 5)) nextEnergy.lastRechargeTime = now;
        const updated = { ...fresh, energy: nextEnergy, updatedAt: now };
        return store.saveUser(updated);
      });
      if (!savedEnergyUser) {
        return sendError(res, 402, 'لا توجد طاقة كافية لبدء مباراة جديدة. تتجدد الطاقة تلقائياً مع الوقت.', {
          code: 'NO_ENERGY',
          energy: publicUser(req.user, now).energy,
        });
      }
    }

    const extraWords = await getClassWordsForUser(req.user);
    const state = engine.createMatchState({
      mode,
      deckSize,
      botDifficulty: difficulty,
      turnSeconds: effectiveTurnSeconds,
      specialFeatures,
      focusCategory,
      extraWords,
      now,
    });
    state.ownerId = req.userId;
    state.guestId = null;
    await store.saveMatch(state);

    return res.status(201).json({
      success: true,
      state: engine.sanitizeState(state, 'player', now),
      user: publicUser(savedEnergyUser, now),
    });
  } catch (err) {
    console.error('[GAME] create match error:', err?.message || err);
    return sendError(res, 500, 'تعذر بدء المباراة حالياً.');
  }
});

app.get('/api/game/match/:id', authMiddleware, async (req, res) => {
  try {
    const state = await store.getMatch(req.params.id);
    if (!state) return sendError(res, 404, 'المباراة غير موجودة.');
    const viewer = viewerForMatch(state, req.userId);
    if (!viewer) return sendError(res, 403, 'غير مصرح لك بالوصول إلى هذه المباراة.');
    if (state.status === 'finished' && !state.finalized) {
      await store.withLock(`match:${state.id}`, async () => {
        const fresh = await store.getMatch(state.id);
        if (fresh && fresh.status === 'finished' && !fresh.finalized) await finalizeMatchState(fresh, Date.now());
      });
      const fresh = await store.getMatch(state.id);
      return res.json({ success: true, state: engine.sanitizeState(fresh, viewer, Date.now()), rewards: await rewardForViewer(fresh, viewer) });
    }
    return res.json({
      success: true,
      state: engine.sanitizeState(state, viewer, Date.now()),
      rewards: state.finalized ? await rewardForViewer(state, viewer) : null,
    });
  } catch (err) {
    console.error('[GAME] get match error:', err?.message || err);
    return sendError(res, 500, 'تعذر جلب حالة المباراة.');
  }
});

app.post('/api/game/match/:id/move', moveLimiter, authMiddleware, async (req, res) => {
  const matchId = req.params.id;
  try {
    const move = req.body || {};
    const outcome = await store.withLock(`match:${matchId}`, async () => {
      const state = await store.getMatch(matchId);
      if (!state) return { error: [404, 'المباراة غير موجودة.'] };
      const viewer = viewerForMatch(state, req.userId);
      if (!viewer) return { error: [403, 'غير مصرح لك بالوصول إلى هذه المباراة.'] };
      const now = Date.now();
      let result;
      try {
        result = engine.applyMove(state, viewer, move, now);
      } catch (err) {
        if (err instanceof engine.MoveError) return { error: [err.status || 400, err.message, { code: err.code }] };
        throw err;
      }
      if (state.status === 'finished' && !state.finalized) {
        await finalizeMatchState(state, now);
      } else {
        await store.saveMatch(state);
      }
      // Keep an online room in sync with the match life-cycle.
      if (state.isOnline && state.roomCode) {
        const room = await store.getRoom(state.roomCode);
        if (room) {
          room.lastActivityAt = now;
          if (state.status === 'finished') {
            room.status = 'finished';
            room.winnerRole = state.winner === 'draw' ? null : state.winner === 'player' ? 'host' : 'guest';
            room.finishReason = state.finishReason;
          }
          await store.saveRoom(room);
        }
      }
      const rewards = state.status === 'finished' ? await rewardForViewer(state, viewer) : null;
      return {
        state: engine.sanitizeState(state, viewer, now),
        duplicate: !!result.duplicate,
        mismatch: !!result.mismatch,
        fogPenalty: !!result.fogPenalty,
        rewards,
      };
    });
    if (outcome.error) {
      const [status, msg, extra] = outcome.error;
      return sendError(res, status, msg, extra || {});
    }
    return res.json({ success: true, ...outcome });
  } catch (err) {
    console.error('[GAME] move error:', err?.message || err);
    return sendError(res, 500, 'تعذر تنفيذ الحركة حالياً.');
  }
});

/* ------------------------------------------------------------------ */
/* Online multiplayer (server-authoritative rooms + queue)             */
/* ------------------------------------------------------------------ */

function profileSummary(user) {
  const lvl = engine.calculateLevelAndXP(user.xp || 0).level;
  return {
    id: user.userId,
    name: user.name || user.username || 'لاعب',
    avatar: user.avatar || '🎓',
    level: lvl,
  };
}

async function generateRoomCode(now) {
  for (let i = 0; i < 30; i++) {
    const code = String(crypto.randomInt(1000, 10000));
    const existing = await store.getRoom(code);
    if (!existing || existing.expiresAt < now || existing.status === 'cancelled') return code;
  }
  const code = String(crypto.randomInt(1000, 10000));
  return code;
}

async function createRoomFor(hostUser, guestUser = null) {
  const now = Date.now();
  const code = await generateRoomCode(now);
  const state = engine.createMatchState({
    mode: 'multiplayer',
    isOnline: true,
    deckSize: 'large',
    turnSeconds: 30,
    specialFeatures: { tickingBomb: true, fogOfWar: false, suddenDeathDuel: true },
    roomCode: code,
    now,
  });
  state.ownerId = hostUser.userId;
  state.guestId = guestUser ? guestUser.userId : null;
  await store.saveMatch(state);
  const room = {
    code,
    createdAt: now,
    expiresAt: now + engine.ONLINE_ROOM_TTL_MS,
    status: guestUser ? 'playing' : 'waiting',
    hostId: hostUser.userId,
    guestId: guestUser ? guestUser.userId : null,
    host: profileSummary(hostUser),
    guest: guestUser ? profileSummary(guestUser) : null,
    matchId: state.id,
    hostLastSeen: now,
    guestLastSeen: guestUser ? now : 0,
  };
  await store.saveRoom(room);
  return { room, state };
}

async function joinRoomAsGuest(room, guestUser) {
  const now = Date.now();
  const state = await store.getMatch(room.matchId);
  if (!state) return { error: [500, 'تعذر تحميل المباراة.'] };
  state.guestId = guestUser.userId;
  state.updatedAt = now;
  await store.saveMatch(state);
  room.guestId = guestUser.userId;
  room.guest = profileSummary(guestUser);
  room.status = 'playing';
  room.guestLastSeen = now;
  room.hostLastSeen = now;
  await store.saveRoom(room);
  return { room, state };
}

function roomPublic(room, now) {
  return {
    code: room.code,
    status: room.status,
    expiresAt: room.expiresAt,
    host: room.host,
    guest: room.guest,
    winnerRole: room.winnerRole || null,
    forfeitBy: room.forfeitBy || null,
    cancelReason: room.cancelReason || null,
    remainingMs: Math.max(0, room.expiresAt - now),
  };
}

async function spendEnergyForMatch(userId, now = Date.now()) {
  return store.withLock(`user:${userId}`, async () => {
    const fresh = engine.applyEnergyRefill(await store.getUser(userId), now);
    if (!fresh || (fresh.energy?.current ?? 0) <= 0) return null;
    const nextEnergy = {
      current: fresh.energy.current - 1,
      max: fresh.energy.max || 5,
      lastRechargeTime: (fresh.energy.current || 0) >= (fresh.energy.max || 5) ? now : fresh.energy.lastRechargeTime || now,
    };
    return store.saveUser({ ...fresh, energy: nextEnergy, updatedAt: now });
  });
}

app.post('/api/online/rooms', authMiddleware, requireOnlineEligible, async (req, res) => {
  try {
    const now = Date.now();
    const spent = await spendEnergyForMatch(req.userId, now);
    if (!spent) {
      return sendError(res, 402, 'لا توجد طاقة كافية لبدء مباراة أونلاين. تتجدد الطاقة تلقائياً مع الوقت.', {
        code: 'NO_ENERGY',
        energy: publicUser(req.user, now).energy,
      });
    }
    const { room, state } = await createRoomFor(spent, null);
    return res.status(201).json({
      success: true,
      roomCode: room.code,
      role: 'host',
      expiresAt: room.expiresAt,
      state: engine.sanitizeState(state, 'player', Date.now()),
      user: publicUser(spent),
    });
  } catch (err) {
    console.error('[ONLINE] create room error:', err?.message || err);
    return sendError(res, 500, 'تعذر إنشاء الغرفة حالياً.');
  }
});

app.post('/api/online/rooms/:code/join', authMiddleware, requireOnlineEligible, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    const now = Date.now();
    const outcome = await store.withLock(`room:${code}`, async () => {
      const room = await store.getRoom(code);
      if (!room) return { error: [404, 'رمز الغرفة غير موجود. تأكد من الرمز وحاول مجدداً.'] };
      if (room.status === 'cancelled') return { error: [410, 'تم إلغاء هذه الغرفة.'] };
      if (room.expiresAt < now && room.status === 'waiting') return { error: [410, 'انتهت صلاحية رمز الغرفة (5 دقائق). اطلب من المضيف إنشاء غرفة جديدة.'] };
      if (room.hostId === req.userId) return { error: [400, 'لا يمكنك الانضمام إلى غرفتك؛ شارك الرمز مع صديق.'] };
      if (room.guestId && room.guestId !== req.userId) return { error: [409, 'الغرفة ممتلئة بلاعبين آخرين.'] };
      if (room.status === 'finished' || room.status === 'forfeited') return { error: [409, 'انتهت هذه المباراة بالفعل.'] };
      const spent = await spendEnergyForMatch(req.userId, now);
      if (!spent) return { error: [402, 'لا توجد طاقة كافية للانضمام إلى المباراة. تتجدد الطاقة تلقائياً مع الوقت.', { code: 'NO_ENERGY' }] };
      const joined = await joinRoomAsGuest(room, spent);
      if (joined.error) return joined;
      return { room: joined.room, state: joined.state };
    });
    if (outcome.error) return sendError(res, outcome.error[0], outcome.error[1], outcome.error[2] || {});
    return res.json({
      success: true,
      roomCode: code,
      role: 'guest',
      room: roomPublic(outcome.room, now),
      state: engine.sanitizeState(outcome.state, 'opponent', now),
    });
  } catch (err) {
    console.error('[ONLINE] join room error:', err?.message || err);
    return sendError(res, 500, 'تعذر الانضمام إلى الغرفة.');
  }
});

app.get('/api/online/rooms/:code/state', authMiddleware, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    const now = Date.now();
    let room = await store.getRoom(code);
    if (!room) return sendError(res, 404, 'الغرفة غير موجودة.');
    const isHost = room.hostId === req.userId;
    const isGuest = room.guestId === req.userId;
    if (!isHost && !isGuest) return sendError(res, 403, 'غير مصرح لك بالوصول إلى هذه الغرفة.');

    if (room.status === 'waiting') {
      if (now > room.expiresAt) {
        room = { ...room, status: 'cancelled', cancelReason: 'انتهت مهلة انتظار اللاعب الآخر (5 دقائق).' };
        await store.saveRoom(room);
        return res.json({ success: true, status: 'cancelled', role: isHost ? 'host' : 'guest', room: roomPublic(room, now) });
      }
      room = { ...room, hostLastSeen: isHost ? now : room.hostLastSeen };
      await store.saveRoom(room);
      return res.json({ success: true, status: 'waiting', role: 'host', room: roomPublic(room, now) });
    }

    // Update heartbeat for the polling member.
    if (isHost) room.hostLastSeen = now;
    else room.guestLastSeen = now;
    await store.saveRoom(room);

    if (room.status === 'playing') {
      const otherLastSeen = isHost ? room.guestLastSeen : room.hostLastSeen;
      const otherId = isHost ? room.guestId : room.hostId;
      if (otherId && otherLastSeen && now - otherLastSeen > 60000) {
        const forfeiterSide = isHost ? 'opponent' : 'player';
        const done = await store.withLock(`match:${room.matchId}`, async () => {
          const state = await store.getMatch(room.matchId);
          if (!state) return null;
          engine.forfeitMatch(state, forfeiterSide, now);
          await finalizeMatchState(state, now);
          return state;
        });
        room = { ...room, status: 'forfeited', forfeitBy: isHost ? 'guest' : 'host', winnerRole: isHost ? 'host' : 'guest', cancelReason: 'انقطع اتصال اللاعب الآخر وتجاوزت المهلة (60 ثانية).' };
        await store.saveRoom(room);
        if (done) {
          const viewer = isHost ? 'player' : 'opponent';
          return res.json({
            success: true,
            status: 'forfeited',
            role: isHost ? 'host' : 'guest',
            room: roomPublic(room, now),
            state: engine.sanitizeState(done, viewer, now),
            rewards: await rewardForViewer(done, viewer),
          });
        }
      }
    }

    const state = await store.getMatch(room.matchId);
    if (!state) return sendError(res, 404, 'المباراة غير موجودة.');
    const viewer = isHost ? 'player' : 'opponent';
    return res.json({
      success: true,
      status: room.status,
      role: isHost ? 'host' : 'guest',
      room: roomPublic(room, now),
      state: engine.sanitizeState(state, viewer, now),
      rewards: state.finalized ? await rewardForViewer(state, viewer) : null,
    });
  } catch (err) {
    console.error('[ONLINE] room state error:', err?.message || err);
    return sendError(res, 500, 'تعذر جلب حالة الغرفة.');
  }
});

app.post('/api/online/rooms/:code/cancel', authMiddleware, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    const room = await store.getRoom(code);
    if (!room) return sendError(res, 404, 'الغرفة غير موجودة.');
    if (room.hostId !== req.userId) return sendError(res, 403, 'فقط منشئ الغرفة يمكنه إلغاؤها.');
    if (room.status !== 'waiting') return sendError(res, 409, 'لا يمكن إلغاء غرفة جارية؛ استخدم الانسحاب.');
    const updated = { ...room, status: 'cancelled', cancelReason: req.body?.reason || 'تم إلغاء الغرفة من قبل المضيف.' };
    await store.saveRoom(updated);
    return res.json({ success: true, status: 'cancelled' });
  } catch {
    return sendError(res, 500, 'تعذر إلغاء الغرفة.');
  }
});

app.post('/api/online/rooms/:code/forfeit', authMiddleware, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    const now = Date.now();
    const outcome = await store.withLock(`room:${code}`, async () => {
      const room = await store.getRoom(code);
      if (!room) return { error: [404, 'الغرفة غير موجودة.'] };
      const isHost = room.hostId === req.userId;
      const isGuest = room.guestId === req.userId;
      if (!isHost && !isGuest) return { error: [403, 'غير مصرح.'] };
      if (room.status === 'waiting') {
        const updated = { ...room, status: 'cancelled', cancelReason: 'غادر المضيف غرفة الانتظار.' };
        await store.saveRoom(updated);
        return { room: updated, state: null, finalizedState: null };
      }
      if (room.status !== 'playing') return { room, state: await store.getMatch(room.matchId) };
      const forfeiterSide = isHost ? 'player' : 'opponent';
      const state = await store.withLock(`match:${room.matchId}`, async () => {
        const fresh = await store.getMatch(room.matchId);
        if (!fresh) return null;
        if (fresh.status === 'playing') {
          engine.forfeitMatch(fresh, forfeiterSide, now);
          await finalizeMatchState(fresh, now);
        }
        return fresh;
      });
      const updatedRoom = {
        ...room,
        status: freshStatus(state) || 'forfeited',
        forfeitBy: isHost ? 'host' : 'guest',
        winnerRole: isHost ? 'guest' : 'host',
        cancelReason: 'انسحب أحد اللاعبين من المباراة.',
      };
      await store.saveRoom(updatedRoom);
      return { room: updatedRoom, state };
    });
    if (outcome.error) return sendError(res, outcome.error[0], outcome.error[1]);
    const state = outcome.state;
    const viewer = outcome.room.hostId === req.userId ? 'player' : 'opponent';
    return res.json({
      success: true,
      status: outcome.room.status,
      room: roomPublic(outcome.room, now),
      state: state ? engine.sanitizeState(state, viewer, now) : null,
      rewards: state && state.finalized ? await rewardForViewer(state, viewer) : null,
    });
  } catch (err) {
    console.error('[ONLINE] forfeit error:', err?.message || err);
    return sendError(res, 500, 'تعذر تسجيل الانسحاب.');
  }
});

function freshStatus(state) {
  if (!state) return null;
  if (state.status === 'finished') return state.finishReason === 'forfeit' ? 'forfeited' : 'finished';
  return null;
}

app.post('/api/online/queue', authMiddleware, requireOnlineEligible, async (req, res) => {
  try {
    const now = Date.now();
    const outcome = await store.withLock('matchmaking_queue', async () => {
      const entries = await store.listQueueEntries();
      const selfId = req.userId;
      const waiting = entries
        .filter((e) => e.status === 'waiting' && e.userId !== selfId && now - (e.joinedAt || 0) < 60000)
        .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
      for (const candidate of waiting) {
        const hostUser = await store.getUser(candidate.userId);
        if (!hostUser) {
          await store.deleteQueueEntry(candidate.userId);
          continue;
        }
        const hostLevel = engine.calculateLevelAndXP(hostUser.xp || 0).level;
        if (!hostUser.isAdmin && hostLevel < engine.ONLINE_UNLOCK_LEVEL) continue;
        // Both players spend one energy when a real pairing is created.
        const hostFresh = engine.applyEnergyRefill(hostUser, now);
        if ((hostFresh.energy?.current ?? 0) <= 0) continue;
        const callerFresh = engine.applyEnergyRefill(await store.getUser(selfId), now);
        if (!callerFresh || (callerFresh.energy?.current ?? 0) <= 0) {
          return { error: [402, 'لا توجد طاقة كافية لبدء مباراة أونلاين. تتجدد الطاقة تلقائياً مع الوقت.', { code: 'NO_ENERGY' }] };
        }
        const hostSpent = await spendEnergyForMatch(candidate.userId, now);
        if (!hostSpent) continue;
        const callerSpent = await spendEnergyForMatch(selfId, now);
        if (!callerSpent) {
          await store.saveUser({ ...hostSpent, energy: { ...hostSpent.energy, current: Math.min(hostSpent.energy.max || 5, (hostSpent.energy.current || 0) + 1) } });
          continue;
        }
        const { room, state } = await createRoomFor(hostSpent, callerSpent);
        await store.saveQueueEntry({
          userId: candidate.userId,
          status: 'matched',
          roomCode: room.code,
          role: 'host',
          joinedAt: candidate.joinedAt,
          matchedAt: now,
        });
        await store.deleteQueueEntry(selfId).catch(() => {});
        return { matched: true, room: room, state: state, role: 'guest' };
      }
      await store.saveQueueEntry({
        userId: selfId,
        status: 'waiting',
        joinedAt: now,
        lastSeen: now,
      });
      return { matched: false, room: null, state: null, role: 'host' };
    });
    if (outcome.error) return sendError(res, outcome.error[0], outcome.error[1], outcome.error[2] || {});
    if (outcome.matched) {
      return res.json({
        success: true,
        matched: true,
        roomCode: outcome.room.code,
        role: 'guest',
        room: roomPublic(outcome.room, now),
        state: engine.sanitizeState(outcome.state, 'opponent', now),
      });
    }
    return res.json({ success: true, matched: false, status: 'waiting' });
  } catch (err) {
    console.error('[ONLINE] queue error:', err?.message || err);
    return sendError(res, 500, 'تعذر البحث عن لاعبين حالياً.');
  }
});

app.get('/api/online/queue/status', authMiddleware, async (req, res) => {
  try {
    const entry = await store.getQueueEntry(req.userId);
    if (!entry) return res.json({ success: true, status: 'idle' });
    if (entry.status === 'matched' && entry.roomCode) {
      const room = await store.getRoom(entry.roomCode);
      if (room && room.status === 'playing') {
        const state = await store.getMatch(room.matchId);
        if (state) {
          const viewer = room.hostId === req.userId ? 'player' : 'opponent';
          return res.json({
            success: true,
            status: 'matched',
            roomCode: room.code,
            role: room.hostId === req.userId ? 'host' : 'guest',
            room: roomPublic(room, Date.now()),
            state: engine.sanitizeState(state, viewer, Date.now()),
          });
        }
      }
      return res.json({ success: true, status: 'waiting' });
    }
    const now = Date.now();
    if (now - (entry.joinedAt || 0) > 60000) {
      const updated = { ...entry, joinedAt: now, lastSeen: now };
      await store.saveQueueEntry(updated);
    }
    return res.json({ success: true, status: 'waiting' });
  } catch {
    return sendError(res, 500, 'تعذر الاستعلام عن حالة البحث.');
  }
});

app.delete('/api/online/queue', authMiddleware, async (req, res) => {
  try {
    await store.deleteQueueEntry(req.userId);
    return res.json({ success: true });
  } catch {
    return sendError(res, 500, 'تعذر إلغاء البحث.');
  }
});

/* ------------------------------------------------------------------ */
/* Leaderboard (public display names only, never emails)               */
/* ------------------------------------------------------------------ */

app.get('/api/leaderboard', async (_req, res) => {
  try {
    const users = await store.listTopUsers(50);
    const players = users.map((u, idx) => {
      const lvl = engine.calculateLevelAndXP(u.xp || 0).level;
      return {
        rank: idx + 1,
        displayName: u.name || 'بطل النحو',
        avatar: u.avatar || '🦁',
        level: lvl,
        xp: u.xp || 0,
      };
    });
    return res.json({ success: true, players });
  } catch (err) {
    console.error('[LEADERBOARD] error:', err?.message || err);
    return sendError(res, 500, 'تعذر تحميل لوحة الصدارة.');
  }
});

/* ------------------------------------------------------------------ */
/* Teacher dashboard & classrooms                                      */
/* ------------------------------------------------------------------ */

function generateJoinCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[crypto.randomInt(0, alphabet.length)];
  return code;
}

async function createUniqueJoinCode() {
  for (let i = 0; i < 20; i++) {
    const code = generateJoinCode();
    if (!(await store.findClassByJoinCode(code))) return code;
  }
  return generateJoinCode();
}

function publicClass(cls, extra = {}) {
  const now = Date.now();
  return {
    id: cls.id,
    name: cls.name,
    teacherName: cls.teacherName,
    joinCode: cls.joinCode,
    joinCodeExpiresAt: cls.joinCodeExpiresAt,
    codeExpired: now > cls.joinCodeExpiresAt,
    studentCount: (cls.studentIds || []).length,
    wordCount: (cls.words || []).length,
    createdAt: cls.createdAt,
    ...extra,
  };
}

app.get('/api/teacher/classes', authMiddleware, requirePremium, async (req, res) => {
  try {
    const classes = await store.listClassesByTeacher(req.userId);
    return res.json({ success: true, classes: classes.map((c) => publicClass(c)) });
  } catch {
    return sendError(res, 500, 'تعذر تحميل الفصول.');
  }
});

app.post('/api/teacher/classes', authMiddleware, requirePremium, async (req, res) => {
  try {
    const name = safeName(req.body?.name);
    if (name.length < 2 || name.length > 60) return sendError(res, 400, 'اسم الفصل يجب أن يكون بين حرفين و60 حرفاً.');
    const teacherClasses = await store.listClassesByTeacher(req.userId);
    if (teacherClasses.length >= 20) return sendError(res, 400, 'الحد الأقصى 20 فصلاً لكل معلم.', { code: 'CLASS_LIMIT' });
    const now = Date.now();
    const cls = {
      id: `cls_${crypto.randomBytes(6).toString('hex')}`,
      name,
      teacherId: req.userId,
      teacherName: req.user.name || req.user.username,
      joinCode: await createUniqueJoinCode(),
      joinCodeExpiresAt: now + 7 * 24 * 60 * 60 * 1000,
      studentIds: [],
      words: [],
      createdAt: now,
      updatedAt: now,
    };
    await store.saveClass(cls);
    return res.status(201).json({ success: true, class: publicClass(cls) });
  } catch {
    return sendError(res, 500, 'تعذر إنشاء الفصل.');
  }
});

app.post('/api/teacher/classes/:id/regenerate-code', authMiddleware, requirePremium, async (req, res) => {
  try {
    const cls = await store.getClass(req.params.id);
    if (!cls) return sendError(res, 404, 'الفصل غير موجود.');
    if (cls.teacherId !== req.userId) return sendError(res, 403, 'غير مصرح.');
    const updated = {
      ...cls,
      joinCode: await createUniqueJoinCode(),
      joinCodeExpiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      updatedAt: Date.now(),
    };
    await store.saveClass(updated);
    return res.json({ success: true, class: publicClass(updated) });
  } catch {
    return sendError(res, 500, 'تعذر تجديد رمز الانضمام.');
  }
});

app.get('/api/teacher/classes/:id/report', authMiddleware, requirePremium, async (req, res) => {
  try {
    const cls = await store.getClass(req.params.id);
    if (!cls) return sendError(res, 404, 'الفصل غير موجود.');
    if (cls.teacherId !== req.userId) return sendError(res, 403, 'غير مصرح.');
    const students = [];
    for (const studentId of cls.studentIds || []) {
      const u = await store.getUser(studentId);
      if (!u) continue;
      const stats = { ...defaultStats(), ...(u.stats || {}) };
      students.push({
        displayName: u.name || 'طالب',
        avatar: u.avatar || '🦁',
        level: engine.calculateLevelAndXP(u.xp || 0).level,
        xp: u.xp || 0,
        gamesPlayed: stats.gamesPlayed,
        gamesWon: stats.gamesWon,
        accuracyRate: stats.accuracyRate,
        nounsMatched: stats.nounsMatched,
        verbsMatched: stats.verbsMatched,
        particlesMatched: stats.particlesMatched,
        sentencesMatched: stats.sentencesMatched,
      });
    }
    const totals = students.reduce(
      (acc, s) => {
        acc.gamesPlayed += s.gamesPlayed;
        acc.gamesWon += s.gamesWon;
        acc.nouns += s.nounsMatched;
        acc.verbs += s.verbsMatched;
        acc.particles += s.particlesMatched;
        acc.sentences += s.sentencesMatched;
        acc.accuracySum += s.accuracyRate;
        return acc;
      },
      { gamesPlayed: 0, gamesWon: 0, nouns: 0, verbs: 0, particles: 0, sentences: 0, accuracySum: 0 }
    );
    const summary = {
      studentCount: students.length,
      gamesPlayed: totals.gamesPlayed,
      gamesWon: totals.gamesWon,
      averageAccuracy: students.length ? Math.round(totals.accuracySum / students.length) : 0,
      categoryMatches: {
        noun: totals.nouns,
        verb: totals.verbs,
        particle: totals.particles,
        sentences: totals.sentences,
      },
    };
    return res.json({ success: true, class: publicClass(cls), students, summary });
  } catch (err) {
    console.error('[TEACHER] report error:', err?.message || err);
    return sendError(res, 500, 'تعذر تحميل تقرير الفصل.');
  }
});

app.post('/api/teacher/classes/:id/words', authMiddleware, requirePremium, async (req, res) => {
  try {
    const cls = await store.getClass(req.params.id);
    if (!cls) return sendError(res, 404, 'الفصل غير موجود.');
    if (cls.teacherId !== req.userId) return sendError(res, 403, 'غير مصرح.');
    const text = normalizeName(req.body?.text);
    const category = req.body?.category;
    if (text.length < 2 || text.length > 100) return sendError(res, 400, 'نص الكلمة أو الجملة يجب أن يكون بين حرفين و100 حرف.');
    if (!VALID_CATEGORIES.has(category)) return sendError(res, 400, 'التصنيف النحوي غير صالح.');
    if ((cls.words || []).length >= 50) return sendError(res, 400, 'الحد الأقصى 50 كلمة مخصصة لكل فصل.');
    if ((cls.words || []).some((w) => w.text === text)) return sendError(res, 409, 'هذه الكلمة مضافة بالفعل.');
    const meta = CATEGORY_META.find((c) => c.id === category);
    const word = {
      id: `cw_${crypto.randomBytes(4).toString('hex')}`,
      text,
      category,
      explanation: `كلمة مخصصة من بنك كلمات الفصل. تصنيفها: ${meta?.label || category}. ${meta?.rule || ''}`,
      createdAt: Date.now(),
    };
    const updated = { ...cls, words: [...(cls.words || []), word], updatedAt: Date.now() };
    await store.saveClass(updated);
    return res.status(201).json({ success: true, word, class: publicClass(updated) });
  } catch {
    return sendError(res, 500, 'تعذر إضافة الكلمة.');
  }
});

app.delete('/api/teacher/classes/:id/words/:wordId', authMiddleware, requirePremium, async (req, res) => {
  try {
    const cls = await store.getClass(req.params.id);
    if (!cls) return sendError(res, 404, 'الفصل غير موجود.');
    if (cls.teacherId !== req.userId) return sendError(res, 403, 'غير مصرح.');
    const words = cls.words || [];
    const nextWords = words.filter((w) => w.id !== req.params.wordId);
    if (nextWords.length === words.length) return sendError(res, 404, 'الكلمة غير موجودة.');
    const updated = { ...cls, words: nextWords, updatedAt: Date.now() };
    await store.saveClass(updated);
    return res.json({ success: true, class: publicClass(updated) });
  } catch {
    return sendError(res, 500, 'تعذر حذف الكلمة.');
  }
});

app.get('/api/teacher/classes/:id/words', authMiddleware, requirePremium, async (req, res) => {
  try {
    const cls = await store.getClass(req.params.id);
    if (!cls) return sendError(res, 404, 'الفصل غير موجود.');
    if (cls.teacherId !== req.userId) return sendError(res, 403, 'غير مصرح.');
    return res.json({ success: true, words: cls.words || [] });
  } catch {
    return sendError(res, 500, 'تعذر تحميل الكلمات.');
  }
});

app.post('/api/classes/join', authMiddleware, async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!code) return sendError(res, 400, 'يرجى إدخال رمز الفصل.');
    const now = Date.now();
    const outcome = await store.withLock(`class-join:${req.userId}`, async () => {
      const cls = await store.findClassByJoinCode(code);
      if (!cls) return { error: [404, 'رمز الفصل غير صحيح.'] };
      if (now > cls.joinCodeExpiresAt) return { error: [410, 'انتهت صلاحية رمز الفصل. اطلب من المعلم رمزاً جديداً.'] };
      if (cls.teacherId === req.userId) return { error: [400, 'لا يمكن للمعلم الانضمام إلى فصله كطالب.'] };
      if ((cls.studentIds || []).length >= 200) return { error: [400, 'الفصل ممتلئ.'], };
      const user = await store.getUser(req.userId);
      if (!user) return { error: [404, 'المستخدم غير موجود.'] };
      // Leave any previous classroom first.
      if (user.classId && user.classId !== cls.id) {
        const old = await store.getClass(user.classId);
        if (old) {
          await store.saveClass({ ...old, studentIds: (old.studentIds || []).filter((id) => id !== req.userId), updatedAt: now });
        }
      }
      const nextStudents = Array.from(new Set([...(cls.studentIds || []), req.userId]));
      const updatedClass = await store.saveClass({ ...cls, studentIds: nextStudents, updatedAt: now });
      const updatedUser = await store.saveUser({ ...user, classId: cls.id, className: cls.name, updatedAt: now });
      return { class: updatedClass, user: updatedUser };
    });
    if (outcome.error) {
      const [status, msg, extra] = outcome.error;
      return sendError(res, status, msg, extra || {});
    }
    return res.json({
      success: true,
      message: `انضممت إلى فصل «${outcome.class.name}». ستظهر كلمات الفصل المخصصة في مبارياتك.`,
      user: publicUser(outcome.user, now),
      class: { id: outcome.class.id, name: outcome.class.name, teacherName: outcome.class.teacherName, wordCount: (outcome.class.words || []).length },
    });
  } catch (err) {
    console.error('[CLASS] join error:', err?.message || err);
    return sendError(res, 500, 'تعذر الانضمام إلى الفصل.');
  }
});

app.get('/api/classes/me', authMiddleware, async (req, res) => {
  try {
    if (!req.user.classId) return res.json({ success: true, class: null });
    const cls = await store.getClass(req.user.classId);
    if (!cls) return res.json({ success: true, class: null });
    return res.json({
      success: true,
      class: { id: cls.id, name: cls.name, teacherName: cls.teacherName, wordCount: (cls.words || []).length },
    });
  } catch {
    return sendError(res, 500, 'تعذر تحميل معلومات الفصل.');
  }
});

app.post('/api/classes/leave', authMiddleware, async (req, res) => {
  try {
    const user = req.user;
    if (user.classId) {
      const cls = await store.getClass(user.classId);
      if (cls) {
        await store.saveClass({ ...cls, studentIds: (cls.studentIds || []).filter((id) => id !== req.userId), updatedAt: Date.now() });
      }
    }
    const saved = await store.saveUser({ ...user, classId: null, className: null, updatedAt: Date.now() });
    return res.json({ success: true, user: publicUser(saved) });
  } catch {
    return sendError(res, 500, 'تعذر مغادرة الفصل.');
  }
});

/* ------------------------------------------------------------------ */
/* Local E2E test fixtures (NEVER enabled in production)               */
/* ------------------------------------------------------------------ */

if (process.env.NODE_ENV !== 'production' && process.env.ENABLE_TEST_FIXTURES === 'true') {
  app.post('/api/test/fixtures/grant', authMiddleware, async (req, res) => {
    try {
      const user = await store.getUser(req.userId);
      if (!user) return sendError(res, 404, 'المستخدم غير موجود.');
      const next = {
        ...user,
        isPremium: true,
        seasonPassPremium: true,
        coins: Math.max(user.coins || 0, 5000),
        xp: Math.max(user.xp || 0, 200),
        unlockedSkins: Array.from(new Set([...(user.unlockedSkins || []), 'skin_classic', 'skin_modern', 'skin_cosmic'])),
      };
      const saved = await store.saveUser(next);
      return res.json({ success: true, user: publicUser(saved) });
    } catch {
      return sendError(res, 500, 'تعذر تجهيز بيانات الاختبار.');
    }
  });
}

/* ------------------------------------------------------------------ */
/* API 404 + SPA fallback                                              */
/* ------------------------------------------------------------------ */

app.use('/api', (_req, res) => sendError(res, 404, 'المسار المطلوب غير موجود.'));

// Central error handler: never leak stack traces to clients.
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.too.large') return sendError(res, 413, 'حجم البيانات المرسلة كبير جداً.');
  if (err?.type === 'entity.parse.failed') return sendError(res, 400, 'صيغة البيانات المرسلة غير صالحة.');
  console.error('[SERVER] unhandled error:', err?.message || err);
  if (res.headersSent) return;
  return sendError(res, 500, 'حدث خطأ في الخادم.');
});

/* ------------------------------------------------------------------ */
/* Server startup                                                      */
/* ------------------------------------------------------------------ */

export async function startServer() {
  const persistent = await store.initStore();
  if (isProd && !persistent) {
    throw new Error('MONGODB_URI is required in production; refusing to run with the in-memory store.');
  }

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 العب نحو يعمل على http://0.0.0.0:${PORT} (store: ${store.getStoreMode()}, env: ${isProd ? 'production' : 'development'})`);
  });
  server.on('error', (err) => console.error('Server listen error:', err?.message || err));
  return server;
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err?.message || err);
    process.exit(1);
  });
}

export { app };
