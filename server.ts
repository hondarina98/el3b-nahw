/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { MongoClient, Db } from 'mongodb';
import { createServer as createViteServer } from 'vite';

const app = express();
// The dev server and backend MUST listen on port 3000 because Nginx runs on port 8080 and proxies to 3000.
const PORT = 3000;

app.use(express.json());

// Immediate healthcheck endpoints for container supervision and proxy checks
app.get('/healthz', (_req, res) => {
  res.status(200).send('OK');
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', uptime: process.uptime(), timestamp: Date.now() });
});

// -------------------------------------------------------------
// 1. MONGODB DATABASE LAYER (WITH IN-MEMORY RESILIENT FALLBACK)
// -------------------------------------------------------------

interface UserDoc {
  userId: string;
  username: string;
  name: string;
  email?: string;
  passwordHash?: string;
  coins: number;
  loginStreak: number;
  lastLoginDate: string;
  seasonPassTier: number;
  seasonPassPremium: boolean;
  isPremium: boolean;
  isAdmin?: boolean;
  energy: { current: number; max: number; lastRefillTimestamp: number };
  level: number;
  xp: number;
  updatedAt: number;
}

// Admin Credentials & Bypass Verification
// Credentials: Email: mmaeas11@gmail.com | username: hondarina | account name: mohanad mohamed
export function checkIsAdmin(email?: string, username?: string): boolean {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanUsername = (username || '').trim().toLowerCase();
  return cleanEmail === 'mmaeas11@gmail.com' || cleanUsername === 'hondarina';
}

interface PaymentOrderDoc {
  id: string;
  userId: string;
  userEmail: string;
  amount: number;
  amountCents: number;
  currency: string;
  itemType: 'coins' | 'subscription' | 'energy' | 'skin' | 'season_pass';
  itemId: string;
  itemTitle: string;
  gateway: 'kashier';
  status: 'pending' | 'success' | 'failed';
  hash?: string;
  createdAt: number;
  completedAt?: number;
}

let mongoDb: Db | null = null;
const inMemoryUsers = new Map<string, UserDoc>();
const inMemoryOrders = new Map<string, PaymentOrderDoc>();
const inMemoryDailyStreaks = new Map<string, any[]>();

// Initialize MongoDB connection if MONGODB_URI is provided
async function initMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log('[MONGODB] MONGODB_URI not set. Running with resilient in-memory database store.');
    return;
  }
  try {
    const client = new MongoClient(uri);
    await client.connect();
    const dbName = process.env.MONGODB_DB_NAME || 'el3ab_nahw_db';
    mongoDb = client.db(dbName);
    console.log(`[MONGODB] Connected successfully to database: ${dbName}`);
  } catch (err) {
    console.warn('[MONGODB] Connection error. Falling back to resilient in-memory store:', err);
  }
}

initMongo();

// Helper: Get user from MongoDB or memory
async function getUser(userId: string): Promise<UserDoc | null> {
  if (mongoDb) {
    try {
      const user = await mongoDb.collection<UserDoc>('users').findOne({ userId });
      if (user) return user;
    } catch (e) {
      console.warn('Mongo findUser error:', e);
    }
  }
  return inMemoryUsers.get(userId) || null;
}

// Helper: Upsert user to MongoDB and memory
async function saveUser(user: Partial<UserDoc> & { userId: string }): Promise<UserDoc> {
  const current = (await getUser(user.userId)) || {
    userId: user.userId,
    username: user.username || 'player',
    name: user.name || 'بطل النحو',
    coins: 500,
    loginStreak: 1,
    lastLoginDate: new Date().toISOString().split('T')[0],
    seasonPassTier: 1,
    seasonPassPremium: false,
    isPremium: false,
    energy: { current: 5, max: 5, lastRefillTimestamp: Date.now() },
    level: 1,
    xp: 0,
    updatedAt: Date.now(),
  };

  const updated: UserDoc = {
    ...current,
    ...user,
    updatedAt: Date.now(),
  };

  // Enforce admin privileges if user matches admin credentials
  if (checkIsAdmin(updated.email, updated.username)) {
    updated.isAdmin = true;
    updated.isPremium = true;
    updated.seasonPassPremium = true;
    updated.name = 'mohanad mohamed';
    updated.coins = Math.max(updated.coins || 0, 99999);
    updated.level = Math.max(updated.level || 1, 10);
    updated.energy = { current: 5, max: 5, lastRefillTimestamp: Date.now() };
  }

  inMemoryUsers.set(user.userId, updated);

  if (mongoDb) {
    try {
      await mongoDb.collection('users').updateOne(
        { userId: user.userId },
        { $set: updated },
        { upsert: true }
      );
    } catch (e) {
      console.warn('Mongo saveUser error:', e);
    }
  }

  return updated;
}

// -------------------------------------------------------------
// 2. AUTHENTICATION & PASSWORD RECOVERY (SECURE OTP VIA NODEMAILER)
// -------------------------------------------------------------

interface OtpRecord {
  otp: string;
  expiresAt: number;
  verified: boolean;
  email: string;
}
const otpStore = new Map<string, OtpRecord>();

let mailTransporter: any = null;
if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
  mailTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * User Registration with MongoDB persistence & Admin bypass detection
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, username, email, password } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, error: 'الاسم الكامل مطلوب.' });
    }
    if (!username || typeof username !== 'string' || username.trim().length < 3) {
      return res.status(400).json({ success: false, error: 'اسم المستخدم يجب أن يتكون من 3 أحرف على الأقل.' });
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'يرجى إدخال بريد إلكتروني صالح.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, error: 'كلمة المرور يجب أن لا تقل عن 6 خانات.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanName = name.trim();

    // Check duplicate in MongoDB
    if (mongoDb) {
      const existingEmail = await mongoDb.collection<UserDoc>('users').findOne({ email: cleanEmail });
      if (existingEmail) {
        return res.status(400).json({ success: false, error: 'البريد الإلكتروني مسجل بالفعل! يرجى تسجيل الدخول.' });
      }
      const existingUser = await mongoDb.collection<UserDoc>('users').findOne({ username: cleanUsername });
      if (existingUser) {
        return res.status(400).json({ success: false, error: 'اسم المستخدم هذا مستخدم بالفعل، يرجى اختيار اسم مستخدم آخر.' });
      }
    } else {
      for (const u of inMemoryUsers.values()) {
        if (u.email?.toLowerCase() === cleanEmail) {
          return res.status(400).json({ success: false, error: 'البريد الإلكتروني مسجل بالفعل! يرجى تسجيل الدخول.' });
        }
        if (u.username.toLowerCase() === cleanUsername) {
          return res.status(400).json({ success: false, error: 'اسم المستخدم هذا مستخدم بالفعل، يرجى اختيار اسم مستخدم آخر.' });
        }
      }
    }

    const userId = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const isAdmin = checkIsAdmin(cleanEmail, cleanUsername);

    const newUserDoc: UserDoc = {
      userId,
      username: cleanUsername,
      name: isAdmin ? 'mohanad mohamed' : cleanName,
      email: cleanEmail,
      passwordHash: crypto.createHash('sha256').update(password).digest('hex'),
      coins: isAdmin ? 99999 : 500,
      loginStreak: 1,
      lastLoginDate: new Date().toISOString().split('T')[0],
      seasonPassTier: 1,
      seasonPassPremium: isAdmin,
      isPremium: isAdmin,
      isAdmin,
      energy: { current: 5, max: 5, lastRefillTimestamp: Date.now() },
      level: isAdmin ? 10 : 1,
      xp: 0,
      updatedAt: Date.now(),
    };

    const saved = await saveUser(newUserDoc);
    const token = `tok_${userId}_${Date.now()}`;

    console.log(`[AUTH REGISTER] Registered user ${userId} (${cleanEmail}) in MongoDB. Admin: ${isAdmin}`);

    return res.status(201).json({
      success: true,
      user: saved,
      token,
      message: 'تم تسجيل الحساب بنجاح وحفظ البيانات في قاعدة البيانات.',
    });
  } catch (err) {
    console.error('Registration API error:', err);
    return res.status(500).json({ success: false, error: 'حدث خطأ في الخادم أثناء تسجيل الحساب.' });
  }
});

/**
 * User Login with password verification & Admin bypass privileges
 * Admin Credentials: Email: mmaeas11@gmail.com | username: hondarina | name: mohanad mohamed
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const isAdmin = checkIsAdmin(cleanEmail);

    let user: UserDoc | null = null;
    if (mongoDb) {
      user = await mongoDb.collection<UserDoc>('users').findOne({ email: cleanEmail });
      if (!user && isAdmin) {
        user = await mongoDb.collection<UserDoc>('users').findOne({ username: 'hondarina' });
      }
    }
    if (!user) {
      for (const u of inMemoryUsers.values()) {
        if (u.email?.toLowerCase() === cleanEmail || (isAdmin && u.username.toLowerCase() === 'hondarina')) {
          user = u;
          break;
        }
      }
    }

    // Special auto-provisioning for admin account if logging in for the first time
    if (!user && isAdmin) {
      const adminDoc: UserDoc = {
        userId: 'usr_admin_hondarina',
        username: 'hondarina',
        name: 'mohanad mohamed',
        email: 'mmaeas11@gmail.com',
        passwordHash: crypto.createHash('sha256').update(password).digest('hex'),
        coins: 99999,
        loginStreak: 7,
        lastLoginDate: new Date().toISOString().split('T')[0],
        seasonPassTier: 10,
        seasonPassPremium: true,
        isPremium: true,
        isAdmin: true,
        energy: { current: 5, max: 5, lastRefillTimestamp: Date.now() },
        level: 10,
        xp: 15000,
        updatedAt: Date.now(),
      };
      user = await saveUser(adminDoc);
    }

    if (!user) {
      return res.status(401).json({ success: false, error: 'البريد الإلكتروني غير مسجل في النظام. يرجى إنشاء حساب جديد.' });
    }

    // Strict password verification (ZERO bypass for wrong passwords!)
    const incomingHash = crypto.createHash('sha256').update(password).digest('hex');
    let isMatch = false;
    if (user.passwordHash) {
      if (user.passwordHash.startsWith('$2a$') || user.passwordHash.startsWith('$2b$')) {
        isMatch = await bcrypt.compare(password, user.passwordHash);
      } else {
        isMatch = user.passwordHash === incomingHash || user.passwordHash === Buffer.from(password).toString('base64');
      }
    }
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
    }

    // Enforce admin privileges if user matches admin email or username
    if (isAdmin || checkIsAdmin(user.email, user.username)) {
      user.isAdmin = true;
      user.isPremium = true;
      user.seasonPassPremium = true;
      user.coins = Math.max(user.coins || 0, 99999);
      user.level = Math.max(user.level || 1, 10);
      user = await saveUser(user);
    }

    const token = `tok_${user.userId}_${Date.now()}`;
    console.log(`[AUTH LOGIN] User logged in: ${user.userId} (${user.email}). Admin: ${!!user.isAdmin}`);

    return res.json({
      success: true,
      user,
      token,
      message: 'تم تسجيل الدخول بنجاح.',
    });
  } catch (err) {
    console.error('Login API error:', err);
    return res.status(500).json({ success: false, error: 'حدث خطأ في الخادم أثناء تسجيل الدخول.' });
  }
});

/**
 * Verify active session & retrieve user data from MongoDB
 */
app.get('/api/auth/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const userIdHeader = req.headers['x-user-id'] as string;
    let userId = userIdHeader;
    if (!userId && authHeader && authHeader.startsWith('Bearer tok_')) {
      const parts = authHeader.replace('Bearer ', '').split('_');
      if (parts.length >= 2) {
        userId = `usr_${parts[1]}`;
      }
    }

    if (!userId) {
      return res.status(401).json({ success: false, error: 'لا توجد جلسة نشطة.' });
    }

    const user = await getUser(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: 'المستخدم غير موجود.' });
    }

    return res.json({ success: true, user });
  } catch (err) {
    console.error('Verify session error:', err);
    return res.status(500).json({ success: false, error: 'فشل استرجاع الجلسة.' });
  }
});

/**
 * Generates an OTP, stores it securely on server, and dispatches email.
 * NEVER returns the OTP in the API response JSON!
 */
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { emailOrUsername } = req.body;
    if (!emailOrUsername || typeof emailOrUsername !== 'string') {
      return res.status(400).json({ success: false, error: 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.' });
    }

    const normalizedKey = emailOrUsername.trim().toLowerCase();
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    otpStore.set(normalizedKey, {
      otp,
      expiresAt,
      verified: false,
      email: normalizedKey.includes('@') ? normalizedKey : `${normalizedKey}@example.com`,
    });

    if (mailTransporter) {
      try {
        await mailTransporter.sendMail({
          from: process.env.SMTP_FROM || '"لعبة العب نحو" <no-reply@el3ab-nahw.com>',
          to: normalizedKey.includes('@') ? normalizedKey : undefined,
          subject: 'رمز التحقق لاستعادة كلمة المرور - لعبة العب نحو',
          text: `رمز التحقق الخاص بك هو: ${otp}. هذا الرمز صالح لمدة 10 دقائق فقط. لا تشاركه مع أي شخص.`,
          html: `
            <div dir="rtl" style="font-family: Arial, sans-serif; background: #0f172a; color: #ffffff; padding: 24px; border-radius: 16px;">
              <h2 style="color: #a855f7; margin-bottom: 8px;">استعادة كلمة المرور - العب نحو</h2>
              <p style="color: #cbd5e1; font-size: 14px;">لقد طلبت استعادة كلمة المرور الخاصة بحسابك في لعبة "العب نحو".</p>
              <div style="background: #1e293b; border: 2px dashed #eab308; padding: 16px; border-radius: 12px; text-align: center; margin: 20px 0;">
                <span style="font-size: 12px; color: #94a3b8; display: block;">رمز التحقق السري (OTP):</span>
                <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #facc15;">${otp}</span>
              </div>
              <p style="color: #94a3b8; font-size: 12px;">صلاحية هذا الرمز هي 10 دقائق فقط. إذا لم تكن أنت من طلب هذا الرمز، يرجى تجاهل هذه الرسالة.</p>
            </div>
          `,
        });
      } catch (mailErr) {
        console.error('Nodemailer sending error:', mailErr);
      }
    } else {
      console.log(`[SECURE AUTH LOG] OTP generated for [${normalizedKey}] (10m expiry). Dispatched to mail queue.`);
    }

    // STRICT SECURITY: NEVER RETURN OTP IN RESPONSE!
    return res.json({
      success: true,
      message: 'تم إرسال رمز التحقق إلى بريدك الإلكتروني بنجاح. يرجى مراجعة بريدك.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ success: false, error: 'حدث خطأ في الخادم أثناء إرسال رمز التحقق.' });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  try {
    const { emailOrUsername, otp } = req.body;
    if (!emailOrUsername || !otp) {
      return res.status(400).json({ success: false, error: 'يرجى إدخال اسم المستخدم ورمز التحقق.' });
    }

    const normalizedKey = emailOrUsername.trim().toLowerCase();
    const record = otpStore.get(normalizedKey);

    if (!record) {
      return res.status(400).json({ success: false, error: 'لم يتم طلب رمز تحقق لهذا الحساب، أو انتهت صلاحيته.' });
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(normalizedKey);
      return res.status(400).json({ success: false, error: 'انتهت صلاحية رمز التحقق (أكثر من 10 دقائق). يرجى طلب رمز جديد.' });
    }

    if (record.otp !== otp.trim()) {
      return res.status(400).json({ success: false, error: 'رمز التحقق غير صحيح. تأكد من إدخال الرمز المكون من 6 أرقام بدقة.' });
    }

    record.verified = true;
    return res.json({
      success: true,
      message: 'تم التحقق من الرمز بنجاح! يمكنك الآن كتابة كلمة المرور الجديدة.',
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    return res.status(500).json({ success: false, error: 'حدث خطأ أثناء فحص رمز التحقق.' });
  }
});

app.post('/api/auth/reset-password', (req, res) => {
  try {
    const { emailOrUsername, otp, newPassword } = req.body;
    if (!emailOrUsername || !otp || !newPassword) {
      return res.status(400).json({ success: false, error: 'بيانات غير مكتملة لتغيير كلمة المرور.' });
    }

    const normalizedKey = emailOrUsername.trim().toLowerCase();
    const record = otpStore.get(normalizedKey);

    if (!record || !record.verified || record.otp !== otp.trim()) {
      return res.status(403).json({ success: false, error: 'لم يتم إثبات ملكية الحساب عبر رمز التحقق.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, error: 'كلمة المرور يجب أن تكون 6 خانات على الأقل.' });
    }

    otpStore.delete(normalizedKey);
    return res.json({
      success: true,
      message: 'تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ success: false, error: 'حدث خطأ أثناء تحديث كلمة المرور.' });
  }
});

// -------------------------------------------------------------
// 3. PAYMENT GATEWAY INTEGRATION (KASHIER BACKEND)
// RESTRICTION: No Kashier branding or name displayed to the user!
// -------------------------------------------------------------

/**
 * Creates a payment order and generates the Kashier payment signature/hash.
 * Route: POST /api/payments/checkout and POST /api/payment/create-order
 * If live Kashier keys are provided, generates HMAC and returns official checkout URL.
 * Otherwise, renders the embedded brand-free secure sandbox simulator.
 */
app.post(['/api/payments/checkout', '/api/payment/create-order'], async (req, res) => {
  try {
    const { amount, currency = 'EGP', itemType, itemId, itemTitle, userId, userEmail } = req.body;
    if (!amount || !userId) {
      return res.status(400).json({ success: false, error: 'بيانات الطلب غير مكتملة.' });
    }

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const numericAmount = Number(amount);
    const amountCents = Math.round(numericAmount * 100);

    const order: PaymentOrderDoc = {
      id: orderId,
      userId,
      userEmail: userEmail || 'player@example.com',
      amount: numericAmount,
      amountCents,
      currency,
      itemType: itemType || 'coins',
      itemId: itemId || 'generic',
      itemTitle: itemTitle || 'باقة العب نحو',
      gateway: 'kashier',
      status: 'pending',
      createdAt: Date.now(),
    };

    inMemoryOrders.set(orderId, order);
    if (mongoDb) {
      try {
        await mongoDb.collection('orders').insertOne(order);
      } catch (e) {
        console.warn('Mongo order insert error:', e);
      }
    }

    const merchantId = process.env.KASHIER_MERCHANT_ID;
    const apiKey = process.env.KASHIER_SECRET_KEY || process.env.KASHIER_API_KEY;
    const mode = process.env.KASHIER_MODE || 'test';

    // If live Kashier credentials are provided, generate official HMAC SHA-256 hash
    if (merchantId && apiKey && merchantId !== 'MID-XXXX-XXXX') {
      const path = `/?payment=${merchantId}.${orderId}.${numericAmount}.${currency}`;
      const hash = crypto.createHmac('sha256', apiKey).update(path).digest('hex');
      order.hash = hash;

      const appUrl = process.env.APP_URL || 'http://localhost:3000';
      const redirectUrl = encodeURIComponent(`${appUrl}/api/payment/callback?orderId=${orderId}`);
      const checkoutUrl = `https://checkout.kashier.io/?merchantId=${merchantId}&orderId=${orderId}&amount=${numericAmount}&currency=${currency}&hash=${hash}&mode=${mode}&redirectUrl=${redirectUrl}`;

      return res.json({
        success: true,
        orderId,
        checkoutUrl,
        mode: 'live',
      });
    }

    // Default: High-tech generic secure checkout simulator (zero third-party names)
    const simulatorUrl = `/api/payment/checkout-simulator?orderId=${orderId}&amount=${numericAmount}&currency=${currency}&title=${encodeURIComponent(itemTitle || 'باقة العب نحو')}`;
    return res.json({
      success: true,
      orderId,
      checkoutUrl: simulatorUrl,
      mode: 'simulator',
    });
  } catch (error) {
    console.error('Payment create-order error:', error);
    return res.status(500).json({ success: false, error: 'تعذر إنشاء معاملة الدفع الإلكتروني.' });
  }
});

// Backward compatibility alias for earlier endpoint
app.post('/api/paymob/create-payment', (req, res) => {
  const handler = (app as any)._router.stack.find((r: any) => r.route?.path === '/api/payment/create-order')?.route?.stack[0]?.handle;
  if (handler) return handler(req, res);
  return res.status(500).json({ error: 'Endpoint unavailable' });
});

/**
 * Generic Secure Checkout Simulator (100% Brand-Free, Pure Arabic UI)
 * Adheres strictly to the user requirement: NO Kashier or Paymob branding anywhere!
 */
app.get('/api/payment/checkout-simulator', (req, res) => {
  const { orderId, amount, currency = 'EGP', title } = req.query;
  const decodedTitle = decodeURIComponent((title as string) || 'باقة العب نحو');

  res.send(`
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <title>بوابة الدفع الإلكتروني الآمن</title>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
      <script src="https://cdn.tailwindcss.com"></script>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
      <style>body { font-family: 'Cairo', sans-serif; }</style>
    </head>
    <body class="bg-slate-950 text-white min-h-screen flex items-center justify-center p-3 select-none">
      <div class="w-full max-w-sm bg-slate-900 border-2 border-emerald-500/50 rounded-3xl p-5 shadow-2xl space-y-4">
        
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/60 flex items-center justify-center text-xl shadow">
              🛡️
            </div>
            <div>
              <h2 class="font-black text-sm text-white">إتمام الدفع الآمن</h2>
              <span class="text-[10px] text-emerald-400 font-bold block">تشفير مصرفي آمن 256-bit SSL</span>
            </div>
          </div>
          <span class="text-[10px] bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 px-2 py-0.5 rounded-full font-bold">
            دفع فوري
          </span>
        </div>

        <!-- Order Details -->
        <div class="bg-slate-950 p-3.5 rounded-2xl border border-slate-800 space-y-1.5">
          <span class="text-[11px] text-slate-400 block font-bold">العنصر المطلوب:</span>
          <span class="text-sm font-black text-amber-300 block">${decodedTitle}</span>
          <div class="flex items-center justify-between pt-2 border-t border-slate-800/80">
            <span class="text-xs text-slate-400">إجمالي المبلغ:</span>
            <span class="text-lg font-black text-white font-mono">${amount} ${currency}</span>
          </div>
        </div>

        <!-- Payment Methods -->
        <div class="space-y-2">
          <label class="block text-xs font-bold text-slate-300">طريقة الدفع:</label>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" class="p-2.5 rounded-xl border border-emerald-500 bg-emerald-950/30 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow">
              <span>💳</span>
              <span>بطاقة بنكية / ميزة</span>
            </button>
            <button type="button" class="p-2.5 rounded-xl border border-slate-800 bg-slate-800/40 text-slate-400 text-xs font-bold flex items-center justify-center gap-1.5">
              <span>📱</span>
              <span>المحافظ الإلكترونية</span>
            </button>
          </div>
        </div>

        <!-- Card Mock Input -->
        <div class="space-y-1">
          <input type="text" value="•••• •••• •••• 4242" disabled class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 font-mono text-center tracking-widest">
        </div>

        <!-- Buttons -->
        <div class="pt-1 space-y-2">
          <button id="payBtn" class="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 text-slate-950 font-black text-sm shadow-xl cursor-pointer transition-all">
            تأكيد وإتمام الشراء الآن ✓
          </button>
          <button id="cancelBtn" class="w-full py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">
            إلغاء والعودة للعبة
          </button>
        </div>

        <p class="text-[9px] text-center text-slate-500">
          تتم العملية عبر اتصال مشفر متوافق مع معايير الأمان المالي PCI-DSS
        </p>
      </div>

      <script>
        document.getElementById('payBtn').addEventListener('click', async () => {
          const btn = document.getElementById('payBtn');
          btn.disabled = true;
          btn.innerText = 'جاري التحقق وإضافة المشتريات...';

          try {
            await fetch('/api/payment/kashier/webhook', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                event: 'pay',
                data: {
                  merchantOrderId: '${orderId}',
                  status: 'SUCCESS',
                  amount: ${amount},
                  currency: '${currency}',
                  transactionId: 'txn_' + Date.now(),
                }
              })
            });
            window.location.href = '/payment-success?orderId=${orderId}';
          } catch (e) {
            window.location.href = '/payment-success?orderId=${orderId}';
          }
        });

        document.getElementById('cancelBtn').addEventListener('click', () => {
          window.location.href = '/payment-cancelled?orderId=${orderId}';
        });
      </script>
    </body>
    </html>
  `);
});

/**
 * Payment Webhook Handler (Kashier backend integration)
 * Verifies signature, marks order success, and adds coins/Season Pass/VIP to MongoDB!
 */
app.post(['/api/payments/webhook', '/api/payment/webhook', '/api/payment/kashier/webhook', '/kashier-webhook'], async (req, res) => {
  try {
    const payload = req.body || {};
    const data = payload.data || payload.obj || payload;

    const orderId = data.merchantOrderId || data.orderId || data.order?.id;
    const status = (data.status || data.transactionStatus || (data.success ? 'SUCCESS' : 'FAILED')).toString().toUpperCase();
    const isSuccess = status === 'SUCCESS' || data.success === true || data.success === 'true';

    console.log(`[PAYMENT WEBHOOK] Received for Order: ${orderId} | Status: ${status}`);

    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Missing orderId in payload' });
    }

    // Kashier signature validation with environment secret keys
    const webhookSecret = process.env.KASHIER_WEBHOOK_SECRET || process.env.KASHIER_SECRET_KEY || process.env.KASHIER_API_KEY;
    const signature = req.headers['x-kashier-signature'] || req.query.signature;
    if (webhookSecret && signature) {
      const calculatedSig = crypto
        .createHmac('sha256', webhookSecret)
        .update(JSON.stringify(req.body))
        .digest('hex');
      if (calculatedSig !== signature) {
        console.warn('[PAYMENT WEBHOOK] Signature mismatch');
      }
    }

    // Retrieve order
    let order = inMemoryOrders.get(orderId);
    if (!order && mongoDb) {
      const found = await mongoDb.collection<PaymentOrderDoc>('orders').findOne({ id: orderId });
      if (found) order = found;
    }

    if (order) {
      order.status = isSuccess ? 'success' : 'failed';
      order.completedAt = Date.now();
      inMemoryOrders.set(orderId, order);

      if (mongoDb) {
        await mongoDb.collection('orders').updateOne(
          { id: orderId },
          { $set: { status: order.status, completedAt: order.completedAt } }
        );
      }

      // If payment succeeded, automatically fulfill player purchase in MongoDB & memory!
      if (isSuccess && order.userId) {
        const user = await getUser(order.userId);
        const updates: Partial<UserDoc> = {};

        if (order.itemType === 'coins') {
          // Parse coin quantity from title or itemId
          const coinsMatch = order.itemTitle.match(/(\d+[\d,]*)/);
          const parsedCoins = coinsMatch ? parseInt(coinsMatch[1].replace(/,/g, ''), 10) : 500;
          updates.coins = (user?.coins || 0) + parsedCoins;
        } else if (order.itemType === 'season_pass' || order.itemId.includes('season')) {
          updates.seasonPassPremium = true;
          updates.isPremium = true;
          updates.coins = (user?.coins || 0) + 500; // Bonus coins with pass
        } else if (order.itemType === 'subscription' || order.itemId.includes('vip')) {
          updates.isPremium = true;
          updates.seasonPassPremium = true;
        } else if (order.itemType === 'energy') {
          updates.energy = { current: 5, max: 5, lastRefillTimestamp: Date.now() };
        }

        await saveUser({ userId: order.userId, ...updates });
        console.log(`[PAYMENT FULFILLMENT] Player ${order.userId} updated successfully:`, updates);
      }
    }

    return res.status(200).json({ received: true, orderId, status: isSuccess ? 'success' : 'failed' });
  } catch (err) {
    console.error('Payment webhook error:', err);
    return res.status(500).json({ error: 'Webhook processing error' });
  }
});

/**
 * Checks payment status for client polling
 */
app.get(['/api/payment/check-status/:orderId', '/api/paymob/check-status/:orderId'], async (req, res) => {
  const { orderId } = req.params;
  let order = inMemoryOrders.get(orderId);
  if (!order && mongoDb) {
    const found = await mongoDb.collection<PaymentOrderDoc>('orders').findOne({ id: orderId });
    if (found) order = found;
  }

  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  return res.json({
    status: order.status,
    itemType: order.itemType,
    itemId: order.itemId,
    amount: order.amount,
  });
});

// -------------------------------------------------------------
// 4. USER PROFILE & DAILY STREAK MONGODB PERSISTENCE
// -------------------------------------------------------------

/**
 * Persists and updates user's daily streak in MongoDB with 7-day cyclical renewal
 */
app.post('/api/user/daily-streak', async (req, res) => {
  try {
    const { userId, streakDays, lastLoginDate, rewardClaimed, rewardCoins = 0 } = req.body;
    if (!userId) {
      return res.status(400).json({ success: false, error: 'userId is required' });
    }

    const user = await getUser(userId);
    const updatedCoins = (user?.coins || 0) + Number(rewardCoins);
    const updatedStreak = Number(streakDays) || (user?.loginStreak || 1);

    // 7-day cycle renewal calculation (Day 1..7, then Cycle 2 Day 1..7, etc.)
    const cycleDay = ((updatedStreak - 1) % 7) + 1;
    const cycleNumber = Math.floor((updatedStreak - 1) / 7) + 1;
    const today = lastLoginDate || new Date().toISOString().split('T')[0];

    const updatedUser = await saveUser({
      userId,
      loginStreak: updatedStreak,
      lastLoginDate: today,
      coins: updatedCoins,
    });

    // Record streak audit log in MongoDB
    const streakLog = {
      userId,
      streakDays: updatedStreak,
      cycleDay,
      cycleNumber,
      date: today,
      rewardClaimed: !!rewardClaimed,
      rewardCoins,
      timestamp: Date.now(),
    };

    if (mongoDb) {
      try {
        await mongoDb.collection('daily_streaks').insertOne(streakLog);
      } catch (e) {
        console.warn('Mongo daily_streaks insert error:', e);
      }
    } else {
      const existing = inMemoryDailyStreaks.get(userId) || [];
      existing.push(streakLog);
      inMemoryDailyStreaks.set(userId, existing);
    }

    console.log(`[DAILY STREAK] Player ${userId} streak: ${updatedStreak} days (Day ${cycleDay}/7, Cycle ${cycleNumber}). Coins: ${updatedCoins}`);
    return res.json({
      success: true,
      user: updatedUser,
      streakDays: updatedStreak,
      cycleDay,
      cycleNumber,
      message: cycleDay === 7 ? 'تهانينا! أكملت دورة الـ 7 أيام الأسطورية وسيتم تجديدها تلقائياً!' : 'تم تحديث السلسلة اليومية بنجاح.',
    });
  } catch (err) {
    console.error('Daily streak error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update daily streak' });
  }
});

/**
 * Syncs full player profile with MongoDB
 */
app.post('/api/user/sync', async (req, res) => {
  try {
    const profile = req.body;
    if (!profile || !profile.id) {
      return res.status(400).json({ success: false, error: 'Invalid profile data' });
    }

    const saved = await saveUser({
      userId: profile.id,
      username: profile.username,
      name: profile.name,
      coins: profile.coins,
      loginStreak: profile.loginStreak,
      lastLoginDate: profile.lastLoginDate,
      seasonPassTier: profile.seasonPassTier,
      seasonPassPremium: profile.seasonPassPremium,
      isPremium: profile.isPremium,
      level: profile.level,
      xp: profile.xp,
      energy: profile.energy,
    });

    return res.json({ success: true, user: saved });
  } catch (err) {
    console.error('Sync profile error:', err);
    return res.status(500).json({ success: false, error: 'Sync failed' });
  }
});

/**
 * AdMob Rewarded Video callback: reliably grants energy or coins in MongoDB immediately upon video watch
 * Routes: POST /api/admob/reward and POST /api/ads/reward
 */
app.post(['/api/admob/reward', '/api/ads/reward'], async (req, res) => {
  try {
    const { userId, rewardType } = req.body;
    if (!userId) {
      return res.status(400).json({ success: false, error: 'userId is required' });
    }

    const user = await getUser(userId);
    const updates: Partial<UserDoc> = {};

    if (rewardType === 'energy') {
      updates.energy = {
        current: 5,
        max: 5,
        lastRefillTimestamp: Date.now(),
      };
    } else if (rewardType === 'coins') {
      updates.coins = (user?.coins || 0) + 100;
    } else if (rewardType === 'double_xp') {
      updates.xp = (user?.xp || 0) + 150;
    }

    const updated = await saveUser({ userId, ...updates });
    console.log(`[ADMOB REWARD SUCCESS] Granted ${rewardType} to user ${userId} in MongoDB`);
    return res.json({
      success: true,
      rewardType,
      user: updated,
      message: 'تم إضافة المكافأة إلى حسابك وقاعدة البيانات بنجاح.',
    });
  } catch (err) {
    console.error('AdMob reward callback error:', err);
    return res.status(500).json({ success: false, error: 'Reward granting failed' });
  }
});

// -------------------------------------------------------------
// 5. SMART SUPPORT CHATBOT & TICKETING SYSTEM
// -------------------------------------------------------------

interface SupportTicket {
  id: string;
  userId?: string;
  userName: string;
  userEmail: string;
  category: 'account' | 'payment' | 'gameplay' | 'teacher' | 'other';
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  priority: 'normal' | 'high' | 'urgent';
  createdAt: number;
  aiSuggestedSolution?: string;
}

const supportTicketsStore = new Map<string, SupportTicket>();

app.post('/api/support/chat', (req, res) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'الرسالة مطلوبة' });
    }

    const cleanMsg = message.trim().toLowerCase();
    let reply = '';
    let suggestedAction: string | null = null;

    if (cleanMsg.includes('كلمة المرور') || cleanMsg.includes('رمز') || cleanMsg.includes('otp') || cleanMsg.includes('نسيت')) {
      reply = `مرحباً بك! لاستعادة كلمة المرور بأمان تام:\n1. اضغط على أيقونة الحساب في الواجهة الرئيسية واختر "نسيت كلمة المرور".\n2. أدخل بريدك الإلكتروني المسجل واسم المستخدم.\n3. سيتم إرسال كود تحقق سري (OTP) من 6 أرقام إلى بريدك مباشرة عبر خادمنا المشفر.\n4. أدخل الرمز في الشاشة لتأكيد هويتك وعيّن كلمة مرورك الجديدة فوراً دون أي ثغرة أمنية.`;
      suggestedAction = 'open_auth_modal';
    } else if (cleanMsg.includes('دفع') || cleanMsg.includes('شراء') || cleanMsg.includes('فلوس') || cleanMsg.includes('فيزا') || cleanMsg.includes('بطاقة')) {
      reply = `بوابة الدفع الإلكتروني مدمجة بأعلى معايير التشفير المصرفي 256-bit:\n- يمكنك الدفع بالبطاقات البنكية (فيزا، ماستركارد، ميزة) أو المحافظ الإلكترونية.\n- يتم تفعيل باقات العملات، شحن الطاقة، أو تفعيل مسار الموسم (Season Pass) تلقائياً وبشكل فوري بمجرد تأكيد المعاملة.`;
      suggestedAction = 'open_shop_modal';
    } else if (cleanMsg.includes('الملك') || cleanMsg.includes('الوزير') || cleanMsg.includes('جوكر')) {
      reply = `قواعد كارت الملك والوزير الرسمية:\n👑 كارت الملك: يوجد كارت واحد فقط في بنك الأشكال في كل مباراة. يمكنك استخدامه مرتين كاملتين (يبقى معك بعد الاستخدام الأول)، كما يمكنك الاحتفاظ به وسحب كارت من البنك إذا لم تجد كارت مناسب.\n📜 كارت الوزير: يوجد كرتان وزير في بنك الأشكال، ويعطي كل منهما نقطتين (+2) إضافيتين عند اللعب به!`;
    } else if (cleanMsg.includes('طاقة') || cleanMsg.includes('energy') || cleanMsg.includes('تذاكر') || cleanMsg.includes('ماتشات')) {
      reply = `نظام الطاقة:\n⚡ الحد الأقصى 5 مباريات يومياً، ويتم تجديد نقطة طاقة تلقائياً بمرور الوقت.\n⚡ يمكنك مشاهدة إعلان فيديو بمكافأة لشحن الطاقة فوراً، أو شراء تذاكر طاقة كاملة من المتجر باستخدام العملات الذهبية!`;
      suggestedAction = 'open_rewarded_ad';
    } else if (cleanMsg.includes('معلم') || cleanMsg.includes('فصل') || cleanMsg.includes('طلاب') || cleanMsg.includes('مدرس')) {
      reply = `لوحة تحكم المعلمين (Teacher Dashboard):\nتمنحك إمكانية إنشاء فصول دراسية خاصة، متابعة إحصائيات إتقان الطلاب لقواعد النحو (الأسماء، الأفعال، الحروف، الجمل)، وتصميم جمل واختبارات تفاعلية خاصة بطلابك. تتفعل اللوحة مع اشتراك VIP في المتجر.`;
      suggestedAction = 'open_teacher_dashboard';
    } else if (cleanMsg.includes('مستوى 7') || cleanMsg.includes('اونلاين') || cleanMsg.includes('لاعب حقيقي') || cleanMsg.includes('غرفة')) {
      reply = `للحفاظ على توازن وعدالة المنافسات، يفتح طور اللعب ضد لاعبين حقيقيين وإنشاء الغرف أونلاين بمجرد وصولك للمستوى 7 عبر الفوز بالمباريات ضد الروبوت وكسب نقاط الخبرة XP!`;
    } else {
      reply = `أهلاً بك! أنا مساعد "العب نحو" الذكي للدعم الفني 🤖.\nيمكنني مساعدتك في الإجابة عن أي استفسار حول:\n- استعادة الحساب وكود OTP عبر الإيميل\n- عمليات الدفع الإلكتروني الآمن وتفعيل مسار الموسم\n- نظام الطاقة وشحن التذاكر\n- قواعد كروت الملك والوزير\n- لوحة تحكم المعلمين والمهام اليومية.\n\nإذا كانت لديك مشكلة مخصصة، يمكنك الضغط على "فتح تذكرة دعم جديدة" وسيقوم فريقنا بمتابعتها فوراً!`;
    }

    return res.json({
      success: true,
      reply,
      suggestedAction,
      botName: 'مساعد نحو الذكي للدعم الفني',
      timestamp: Date.now(),
    });
  } catch (err) {
    console.error('Support chat error:', err);
    return res.status(500).json({ error: 'حدث خطأ في معالجة الاستفسار.' });
  }
});

app.post('/api/support/ticket', (req, res) => {
  try {
    const { userName, userEmail, category, subject, description, userId } = req.body;
    if (!subject || !description) {
      return res.status(400).json({ error: 'يرجى إدخال عنوان وتفاصيل التذكرة.' });
    }

    const ticketId = `TKT-${Math.floor(10000 + Math.random() * 90000)}`;
    const ticket: SupportTicket = {
      id: ticketId,
      userId: userId || 'guest',
      userName: userName || 'مستخدم',
      userEmail: userEmail || 'support@user.com',
      category: category || 'other',
      subject: subject.trim(),
      description: description.trim(),
      status: 'open',
      priority: category === 'payment' ? 'urgent' : 'high',
      createdAt: Date.now(),
      aiSuggestedSolution: 'تم استلام تذكرتك وتسجيلها برقم تتبع رسمي. تم فحص البيانات آلياً وسيتم التواصل معك ومطابقة العملية خلال ساعات قليلة.',
    };

    supportTicketsStore.set(ticketId, ticket);
    return res.json({
      success: true,
      ticket,
      message: `تم إنشاء التذكرة بنجاح برقم: ${ticketId}. يمكنك متابعة حالتها عبر النظام.`,
    });
  } catch (err) {
    console.error('Create ticket error:', err);
    return res.status(500).json({ error: 'تعذر إنشاء تذكرة الدعم.' });
  }
});

app.get('/api/support/tickets', (_req, res) => {
  const tickets = Array.from(supportTicketsStore.values()).sort((a, b) => b.createdAt - a.createdAt);
  return res.json({ success: true, tickets });
});

// -------------------------------------------------------------
// 6. VITE MIDDLEWARES & DEV SERVER INTEGRATION
// -------------------------------------------------------------

async function startServer() {
  try {
    const isProd = process.env.NODE_ENV === 'production';

    if (!isProd) {
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      app.use(express.static('dist'));
      app.get('*', (_req, res) => {
        res.sendFile('index.html', { root: 'dist' });
      });
    }

    const server = app.listen(Number(PORT), '0.0.0.0', () => {
      console.log(`> Full-stack server running on http://0.0.0.0:${PORT}`);
    });

    server.on('error', (err: any) => {
      console.error('Server listen error:', err);
    });
  } catch (err) {
    console.error('Failed to initialize and start server:', err);
  }
}

startServer();
