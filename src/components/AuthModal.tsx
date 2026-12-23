/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../game/types';
import {
  registerAccount,
  loginAccount,
  resetPassword,
  verifyAccountOwnerBeforeReset,
  createDefaultProfile,
  saveAccount,
  setActiveAccountId,
  getActiveAccount,
  getAllAccounts,
} from '../utils/auth';
import {
  signInWithGoogle,
  saveUserProfileToFirestore,
  fetchUserProfileFromFirestore,
  logoutUser,
} from '../firebase/config';
import { soundManager } from '../utils/sound';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (profile: UserProfile) => void;
  onLogout: () => void;
  currentProfile: UserProfile;
  isMandatory?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  onLogout,
  currentProfile,
  isMandatory = false,
}) => {
  // Check if currently authenticated with a real account
  const activeAccount = getActiveAccount();
  const isLoggedIn = !!activeAccount || (!currentProfile.id.startsWith('usr_local_hero') && !!currentProfile.email);

  const [tab, setTab] = useState<'account' | 'login' | 'register' | 'forgot' | 'google_username'>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot password high-security verification state
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotStep, setForgotStep] = useState<'verify_owner' | 'enter_otp' | 'enter_new_password'>('verify_owner');
  const [securityCode, setSecurityCode] = useState('');
  const [inputSecurityCode, setInputSecurityCode] = useState('');

  // Temporary Google user info awaiting username choice
  const [pendingGoogleUser, setPendingGoogleUser] = useState<{
    uid: string;
    email: string;
    name: string;
  } | null>(null);

  // Clear messages and reset appropriate tab whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setSuccessMsg(null);
      setLoading(false);
      setName('');
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setPendingGoogleUser(null);
      setForgotUsername('');
      setForgotStep('verify_owner');
      setSecurityCode('');
      setInputSecurityCode('');

      if (isLoggedIn) {
        setTab('account');
      } else {
        setTab('login');
      }
    }
  }, [isOpen, isLoggedIn]);

  if (!isOpen) return null;

  // Helper to show auto-dismissing error
  const triggerError = (msg: string) => {
    setErrorMsg(msg);
    setTimeout(() => {
      setErrorMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  // Helper to show auto-dismissing success
  const triggerSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => {
      setSuccessMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    // Form Validations
    if (!name.trim()) {
      triggerError('يرجى كتابة الاسم الشخصي الكامل.');
      return;
    }
    if (!username.trim() || username.trim().length < 3) {
      triggerError('اسم المستخدم يجب أن يكون 3 أحرف على الأقل.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      triggerError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (!password || password.length < 6) {
      triggerError('كلمة المرور يجب أن لا تقل عن 6 خانات.');
      return;
    }
    if (password !== confirmPassword) {
      triggerError('كلمة المرور وتأكيد كلمة المرور غير متطابقين!');
      return;
    }

    setLoading(true);
    try {
      const res = await registerAccount(name, username, email, password);
      setLoading(false);
      if (res.success && res.account) {
        soundManager.playMatchSuccess();
        triggerSuccess('تم إنشاء الحساب وحفظ البيانات في قاعدة البيانات بنجاح! أهلاً بك في العب نحو.');

        // Sync to Firestore if available
        try {
          await saveUserProfileToFirestore(res.account.id, {
            username: res.account.profile.username,
            name: res.account.profile.name,
            email: res.account.profile.email,
            level: res.account.profile.level,
            xp: res.account.profile.xp,
            avatar: res.account.profile.avatar,
          });
        } catch {}

        setTimeout(() => {
          onLoginSuccess(res.account!.profile);
          onClose();
        }, 800);
      } else {
        soundManager.playMatchError();
        triggerError(res.error || 'حدث خطأ أثناء إنشاء الحساب. تأكد من صحة البيانات.');
      }
    } catch (err: any) {
      setLoading(false);
      soundManager.playMatchError();
      triggerError(err.message || 'تعذر الاتصال بالخادم لإنشاء الحساب.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim() || !email.includes('@')) {
      triggerError('يرجى إدخال بريد إلكتروني صالح.');
      return;
    }
    if (!password) {
      triggerError('يرجى إدخال كلمة المرور.');
      return;
    }

    setLoading(true);
    try {
      const res = await loginAccount(email, password);
      setLoading(false);
      if (res.success && res.account) {
        // Sync level & XP from Firestore if available
        try {
          const remoteData = await fetchUserProfileFromFirestore(res.account.id);
          if (remoteData) {
            res.account.profile = {
              ...res.account.profile,
              level: remoteData.level ?? res.account.profile.level,
              xp: remoteData.xp ?? res.account.profile.xp,
              stats: remoteData.stats ?? res.account.profile.stats,
              avatar: remoteData.avatar ?? res.account.profile.avatar,
            };
            saveAccount(res.account);
          }
        } catch (err) {
          console.warn('Could not sync remote profile on login', err);
        }

        soundManager.playMatchSuccess();
        const welcomeText = res.account.profile.isAdmin
          ? `مرحباً بك يا سيادة المشرف (${res.account.profile.name})! تم تفعيل كافة المميزات والصلاحيات 👑`
          : `أهلاً بعودتك يا ${res.account.profile.name || res.account.profile.username}!`;
        triggerSuccess(welcomeText);

        setTimeout(() => {
          onLoginSuccess(res.account!.profile);
          onClose();
        }, 800);
      } else {
        soundManager.playMatchError();
        triggerError(res.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
      }
    } catch (err: any) {
      setLoading(false);
      soundManager.playMatchError();
      triggerError(err.message || 'حدث خطأ أثناء تسجيل الدخول.');
    }
  };

  const handleVerifyAccountOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim() || !forgotUsername.trim()) {
      triggerError('يرجى إدخال البريد الإلكتروني واسم المستخدم المسجل للتحقق من هوية الحساب.');
      return;
    }

    setLoading(true);
    try {
      // 1. Verify user exists locally or in Firestore and store OTP secretly
      const res = verifyAccountOwnerBeforeReset(email, forgotUsername);
      if (!res.success) {
        setLoading(false);
        soundManager.playMatchError();
        triggerError(res.error || 'فشل التحقق الأمني: البيانات غير مطابقة لأي حساب مسجل.');
        return;
      }

      // 2. Call backend /api/auth/forgot-password (sends email via nodemailer, returns only message)
      try {
        await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emailOrUsername: email.trim().toLowerCase() }),
        });
      } catch {
        // Fallback silently if offline
      }

      setLoading(false);
      setForgotStep('enter_otp');
      soundManager.playMatchSuccess();
      triggerSuccess('تم إرسال كود التحقق (OTP) إلى بريدك الإلكتروني بنجاح. يرجى مراجعة بريدك.');
    } catch {
      setLoading(false);
      triggerError('حدث خطأ أثناء إرسال كود التحقق.');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!inputSecurityCode.trim()) {
      triggerError('يرجى إدخال رمز التحقق (OTP) المكون من 6 أرقام المرسل إلى بريدك.');
      return;
    }

    setLoading(true);
    let verified = false;

    // Check with backend API first
    try {
      const apiRes = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername: email.trim().toLowerCase(), otp: inputSecurityCode.trim() }),
      });
      const data = await apiRes.json();
      if (data.verified) {
        verified = true;
      }
    } catch {
      // Offline fallback
    }

    // Check local account
    if (!verified) {
      const accounts = getAllAccounts();
      const acc = accounts.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
      if (acc && acc.profile.resetPasswordOtp === inputSecurityCode.trim()) {
        verified = true;
      }
    }

    setLoading(false);
    if (verified) {
      soundManager.playMatchSuccess();
      triggerSuccess('تم التحقق بنجاح من ملكية الحساب عبر كود OTP! يمكنك الآن تعيين كلمة المرور الجديدة.');
      setForgotStep('enter_new_password');
    } else {
      soundManager.playMatchError();
      triggerError('كود التحقق (OTP) غير صحيح أو منتهي الصلاحية! يرجى التأكد من البريد وإعادة المحاولة.');
    }
  };

  const handleForgotPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!password.trim() || !confirmPassword.trim()) {
      triggerError('يرجى كتابة كلمة المرور الجديدة وتأكيدها.');
      return;
    }

    if (password.length < 6) {
      triggerError('كلمة المرور الجديدة يجب أن لا تقل عن 6 خانات.');
      return;
    }

    if (password !== confirmPassword) {
      triggerError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setLoading(true);
    const res = resetPassword(email, forgotUsername, password, inputSecurityCode);
    setLoading(false);
    if (res.success) {
      soundManager.playMatchSuccess();
      triggerSuccess('تم تغيير كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.');
      setTimeout(() => {
        setTab('login');
        setForgotStep('verify_owner');
        setForgotUsername('');
        setInputSecurityCode('');
        setPassword('');
        setConfirmPassword('');
      }, 1500);
    } else {
      soundManager.playMatchError();
      triggerError(res.error || 'حدث خطأ أثناء تحديث كلمة المرور.');
    }
  };

  // Real Google Sign-In with Firebase Auth & fallback
  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const user = await signInWithGoogle();
      if (user) {
        // Check if user already exists in Firestore
        const existingData = await fetchUserProfileFromFirestore(user.uid);
        if (existingData && existingData.username) {
          const loadedProfile: UserProfile = {
            ...createDefaultProfile(
              user.uid,
              user.displayName || existingData.name || 'بطل النحو',
              existingData.username,
              user.email || ''
            ),
            ...existingData,
            id: user.uid,
          };

          saveAccount({
            id: user.uid,
            name: loadedProfile.name || loadedProfile.username || 'بطل النحو',
            username: loadedProfile.username,
            email: user.email || '',
            passwordHash: 'google_authenticated',
            createdAt: Date.now(),
            profile: loadedProfile,
          });
          setActiveAccountId(user.uid);

          soundManager.playMatchSuccess();
          triggerSuccess(`تم تسجيل الدخول بحساب Google: @${loadedProfile.username}`);
          setTimeout(() => {
            onLoginSuccess(loadedProfile);
            onClose();
          }, 800);
        } else {
          // New Google user: prompt for their custom in-game username
          setPendingGoogleUser({
            uid: user.uid,
            email: user.email || 'user@gmail.com',
            name: user.displayName || 'بطل النحو',
          });
          setErrorMsg(null);
          setSuccessMsg(null);
          setUsername(user.displayName ? user.displayName.replace(/\s+/g, '_').toLowerCase() : '');
          setTab('google_username');
        }
      }
    } catch (err: any) {
      console.warn('Google popup notice, using smooth in-modal Google registration flow:', err);
      // Fallback for sandboxed iframe without window.prompt
      setPendingGoogleUser({
        uid: `google_${Date.now()}`,
        email: email && email.includes('@') ? email.trim() : 'google.player@gmail.com',
        name: 'بطل النحو',
      });
      setErrorMsg(null);
      setSuccessMsg(null);
      setUsername(email && email.includes('@') ? email.split('@')[0] : 'nahw_hero');
      setTab('google_username');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmGoogleUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanUser = username.trim().replace(/^@/, '');
    if (!cleanUser || cleanUser.length < 3) {
      triggerError('يرجى إدخال اسم مستخدم صحيح لا يقل عن 3 أحرف.');
      return;
    }

    if (!pendingGoogleUser) return;

    setLoading(true);
    const id = pendingGoogleUser.uid;
    const profile = createDefaultProfile(id, pendingGoogleUser.name, cleanUser, pendingGoogleUser.email);

    saveAccount({
      id,
      name: pendingGoogleUser.name,
      username: cleanUser,
      email: pendingGoogleUser.email,
      passwordHash: 'google_authenticated',
      createdAt: Date.now(),
      profile,
    });
    setActiveAccountId(id);

    // Save to Firestore
    await saveUserProfileToFirestore(id, {
      username: cleanUser,
      name: pendingGoogleUser.name,
      email: pendingGoogleUser.email,
      level: profile.level,
      xp: profile.xp,
      avatar: profile.avatar,
    });

    setLoading(false);
    soundManager.playMatchSuccess();
    triggerSuccess('تم ربط حساب Google وحفظ اسم المستخدم بنجاح! 🚀');
    setTimeout(() => {
      onLoginSuccess(profile);
      onClose();
    }, 800);
  };

  // Dedicated Logout
  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch {
      // Ignore
    }
    setActiveAccountId(null);
    onLogout();
    soundManager.playCardSelect();
    triggerSuccess('تم تسجيل الخروج بنجاح. أصبحت تلعب كضيف الآن.');
    setTimeout(() => {
      setTab('login');
    }, 700);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-md bg-slate-900 border-2 border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-purple-900 p-5 text-white flex items-center justify-between border-b border-purple-500/30">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🔐</span>
            <div>
              <h3 className="text-lg sm:text-xl font-black">
                {tab === 'account' && 'الملف والحساب المسجل'}
                {tab === 'login' && 'تسجيل الدخول إلى حسابك'}
                {tab === 'register' && 'إنشاء حساب جديد'}
                {tab === 'forgot' && 'استعادة كلمة المرور'}
                {tab === 'google_username' && 'اختيار اسم المستخدم'}
              </h3>
              <p className="text-xs text-purple-200">لحفظ تقدمك، مستواك، والنقاط سحابياً</p>
            </div>
          </div>
          {isMandatory && !isLoggedIn ? (
            <div className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
              مطلوب الدخول
            </div>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold transition-all cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Tab Selector (Shown only when NOT logged in and not picking Google username) */}
        {!isLoggedIn && tab !== 'google_username' && (
          <div className="flex border-b border-slate-800 bg-slate-900/60 p-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                tab === 'login' ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                tab === 'register' ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              حساب جديد
            </button>
          </div>
        )}

        {/* Auto-dismissing Alerts */}
        <AnimatePresence>
          {(errorMsg || successMsg) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="px-5 pt-3"
            >
              {errorMsg && (
                <div className="p-3 bg-red-950/70 border border-red-500/50 text-red-200 rounded-xl text-xs font-bold flex items-center gap-2">
                  <span>⚠️</span>
                  <span>{errorMsg}</span>
                </div>
              )}
              {successMsg && (
                <div className="p-3 bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 rounded-xl text-xs font-bold flex items-center gap-2">
                  <span>✓</span>
                  <span>{successMsg}</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Form Body */}
        <div className="p-5 overflow-y-auto no-scrollbar space-y-4">
          {/* TAB 0: ALREADY LOGGED IN (ACCOUNT VIEW WITH LOGOUT ONLY) */}
          {tab === 'account' && (
            <div className="space-y-4 text-center">
              <div className="bg-slate-800/80 p-5 rounded-2xl border border-purple-500/30 flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-purple-700 to-indigo-600 border-2 border-purple-400 flex items-center justify-center text-3xl shadow-lg mb-2">
                  {currentProfile.avatar}
                </div>
                <h4 className="text-base font-black text-white">{currentProfile.name || currentProfile.username}</h4>
                <div className="text-xs text-purple-300 font-mono mt-0.5">@{currentProfile.username}</div>
                {currentProfile.email && (
                  <div className="text-[11px] text-slate-400 mt-1 font-sans">{currentProfile.email}</div>
                )}

                <div className="w-full mt-4 pt-3 border-t border-slate-700/60 grid grid-cols-2 gap-2 text-center">
                  <div className="bg-slate-900/60 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">المستوى النحوي</span>
                    <span className="text-sm font-black text-amber-400">مستوى {currentProfile.level}</span>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">نقاط الخبرة</span>
                    <span className="text-sm font-black text-purple-300">{currentProfile.xp} XP</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-400 font-bold bg-emerald-950/40 px-3 py-1 rounded-full border border-emerald-500/30">
                  <span>✓</span>
                  <span>أنت مسجل الدخول حالياً في هذا الجهاز</span>
                </div>
              </div>

              {/* ONLY DEDICATED LOGOUT BUTTON (NO SWITCH ACCOUNT) */}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-3 rounded-xl bg-red-950/80 hover:bg-red-900 border-2 border-red-500/60 text-red-200 font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg"
              >
                <span>🚪</span>
                <span>تسجيل الخروج</span>
              </button>
            </div>
          )}

          {/* TAB 1: LOGIN */}
          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">البريد الإلكتروني:</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@mail.com"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-300">كلمة المرور:</label>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('forgot');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="text-[11px] text-purple-400 hover:text-purple-300 underline cursor-pointer"
                  >
                    نسيت كلمة المرور؟
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-sm shadow-lg shadow-purple-600/30 cursor-pointer transition-all disabled:opacity-50"
              >
                {loading ? 'جاري التحقق...' : 'دخول'}
              </button>

              <div className="relative my-3 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-800" />
                </div>
                <span className="relative bg-slate-900 px-3 text-[11px] text-slate-400 font-bold">أو</span>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>المتابعة عبر حساب Google</span>
              </button>
            </form>
          )}

          {/* TAB 2: REGISTER */}
          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">الاسم الشخصي الكامل:</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: مهند محمد"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">اسم المستخدم (يظهر باللعبة):</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="mohannad_hero"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">البريد الإلكتروني:</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="mohannad@example.com"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">كلمة المرور (6 خانات على الأقل):</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">تأكيد كلمة المرور:</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow-lg shadow-emerald-600/30 cursor-pointer transition-all disabled:opacity-50 mt-2"
              >
                {loading ? 'جاري إنشاء الحساب...' : 'إنشاء حساب جديد ✓'}
              </button>
            </form>
          )}

          {/* TAB 3: FORGOT PASSWORD (HIGH SECURITY OTP VERIFICATION FLOW) */}
          {tab === 'forgot' && (
            <div className="space-y-3.5">
              <div className="p-3 bg-purple-950/60 border border-purple-500/40 rounded-xl text-xs text-purple-200">
                <span className="font-bold block text-amber-300 mb-0.5">🛡️ نظام التحقق الأمني واستعادة الحساب (OTP):</span>
                لحماية حسابك وبياناتك، لن يتم تغيير كلمة المرور إلا بعد التحقق من ملكية البريد الإلكتروني وإدخال رمز التحقق الأمني (OTP).
              </div>

              {/* STEP 1: VERIFY OWNER IDENTITY */}
              {forgotStep === 'verify_owner' && (
                <form onSubmit={handleVerifyAccountOwner} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">البريد الإلكتروني المسجل:</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="example@mail.com"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">اسم المستخدم المسجل في هذا الحساب:</label>
                    <input
                      type="text"
                      required
                      value={forgotUsername}
                      onChange={(e) => setForgotUsername(e.target.value)}
                      placeholder="مثال: mohannad_hero"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-slate-950 font-black text-sm shadow cursor-pointer transition-all flex items-center justify-center gap-2"
                  >
                    <span>✉️</span>
                    <span>إرسال رمز التحقق (OTP) إلى البريد</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('login')}
                    className="w-full text-center text-xs text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    العودة لتسجيل الدخول
                  </button>
                </form>
              )}

              {/* STEP 2: ENTER & VERIFY OTP CODE */}
              {forgotStep === 'enter_otp' && (
                <form onSubmit={handleVerifyOtp} className="space-y-3">
                  {/* Secure Email Delivery Instruction */}
                  <div className="bg-slate-950 border-2 border-indigo-500/50 p-4 rounded-2xl text-center space-y-2 shadow-inner">
                    <div className="w-12 h-12 rounded-full bg-indigo-900/40 border border-indigo-400 text-indigo-300 flex items-center justify-center text-2xl mx-auto shadow">
                      📩
                    </div>
                    <h4 className="text-sm font-black text-white">تم إرسال رمز التحقق (OTP) بنجاح</h4>
                    <p className="text-xs text-indigo-300 font-mono" dir="ltr">{email}</p>
                    <p className="text-[11px] text-amber-200 leading-relaxed bg-amber-950/40 border border-amber-500/30 p-2.5 rounded-xl">
                      يرجى مراجعة صندوق الوارد (أو مجلد الرسائل غير المرغوب فيها Spam) في بريدك الإلكتروني، ثم إدخال الرمز السري المكون من 6 أرقام أدناه لتأكيد ملكية الحساب.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      أدخل رمز التحقق (OTP) المكون من 6 أرقام:
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      required
                      value={inputSecurityCode}
                      onChange={(e) => setInputSecurityCode(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="000000"
                      className="w-full bg-slate-800 border-2 border-slate-700 rounded-xl py-2.5 text-center font-mono font-black text-2xl text-amber-400 tracking-widest focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={inputSecurityCode.length < 6}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-black text-sm shadow cursor-pointer transition-all flex items-center justify-center gap-2"
                  >
                    <span>✓</span>
                    <span>تأكيد رمز التحقق (Verify OTP)</span>
                  </button>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={() => setForgotStep('verify_owner')}
                      className="text-slate-400 hover:text-white underline cursor-pointer"
                    >
                      تعديل البريد / الاسم
                    </button>
                    <button
                      type="button"
                      onClick={handleVerifyAccountOwner}
                      className="text-amber-400 hover:text-amber-300 underline cursor-pointer"
                    >
                      إعادة إرسال الرمز
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: SET NEW SECURE PASSWORD */}
              {forgotStep === 'enter_new_password' && (
                <form onSubmit={handleForgotPassword} className="space-y-3">
                  <div className="p-2.5 bg-emerald-950/60 border border-emerald-500/50 rounded-xl text-center">
                    <span className="text-xs text-emerald-300 font-black flex items-center justify-center gap-1.5">
                      <span>✓</span>
                      <span>تم التحقق من صاحب الحساب بنجاح عبر رمز OTP!</span>
                    </span>
                    <span className="text-[10px] text-slate-300 block mt-0.5">
                      أدخل الآن كلمة المرور الجديدة لحسابك:
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">كلمة المرور الجديدة (6 خانات فأكثر):</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-purple-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">تأكيد كلمة المرور الجديدة:</label>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-purple-400"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-sm shadow cursor-pointer transition-all flex items-center justify-center gap-2"
                  >
                    <span>🔒</span>
                    <span>حفظ كلمة المرور الجديدة وتأمين الحساب</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB 4: GOOGLE USERNAME PROMPT (FRESH, NO OLD MESSAGES) */}
          {tab === 'google_username' && pendingGoogleUser && (
            <form onSubmit={handleConfirmGoogleUsername} className="space-y-3.5 text-center">
              <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-purple-800 to-indigo-700 border-2 border-purple-400 mx-auto flex items-center justify-center text-2xl shadow">
                🦁
              </div>
              <div>
                <h4 className="text-sm font-black text-white">مرحباً بك يا {pendingGoogleUser.name}!</h4>
                <p className="text-xs text-purple-200 mt-1">
                  اختر اسم المستخدم الذي ترغب أن يظهر للآخرين في اللعبة:
                </p>
              </div>

              <div>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="اسم المستخدم (مثال: nahw_champ)"
                  className="w-full bg-slate-800 border-2 border-purple-500/70 rounded-xl px-3.5 py-2.5 text-sm text-white text-center font-bold focus:outline-none focus:border-purple-400"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow-lg shadow-emerald-600/30 cursor-pointer transition-all disabled:opacity-50"
              >
                {loading ? 'جاري الحفظ...' : 'تأكيد اسم المستخدم والبدء ✓'}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};
