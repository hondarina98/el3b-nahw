/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Mail, Lock, User as UserIcon, Eye, EyeOff, LogIn, UserPlus, KeyRound, ShieldCheck, ArrowRight } from 'lucide-react';
import { UserProfile } from '../game/types';
import {
  registerAccount,
  loginAccount,
  loginWithGoogle,
  requestPasswordOtp,
  resetPasswordWithOtp,
  logoutAccount,
} from '../utils/auth';
import { soundManager } from '../utils/sound';
import { Modal, Alert, BrandLogo, Spinner } from './ui/Primitives';

interface AuthModalProps {
  isOpen: boolean;
  isMandatory?: boolean;
  onClose: () => void;
  onLoginSuccess: (profile: UserProfile) => void;
  onLogout?: () => void;
  currentProfile?: UserProfile | null;
}

type Tab = 'login' | 'register' | 'forgot' | 'google_username';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  isMandatory = false,
  onClose,
  onLoginSuccess,
  onLogout,
  currentProfile,
}) => {
  const [tab, setTab] = useState<Tab>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [forgotStep, setForgotStep] = useState<'email' | 'reset'>('email');
  const [otp, setOtp] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [googleIdToken, setGoogleIdToken] = useState<string | null>(null);
  const [googleName, setGoogleName] = useState<string>('');

  const isLoggedIn = !!currentProfile && !currentProfile.id.startsWith('usr_local_hero') && !!currentProfile.email;

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(false);
    setPassword('');
    setConfirmPassword('');
    setOtp('');
    setDevCode(null);
    setGoogleIdToken(null);
    setForgotStep('email');
    if (!isLoggedIn) setTab('login');
  }, [isOpen, isLoggedIn]);

  if (!isOpen) return null;

  const resetMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (name.trim().length < 2) return setErrorMsg('يرجى كتابة الاسم الشخصي (حرفان على الأقل).');
    if (username.trim().replace(/^@/, '').length < 3) return setErrorMsg('اسم المستخدم يجب أن يتكون من 3 أحرف على الأقل.');
    if (!email.includes('@')) return setErrorMsg('يرجى إدخال بريد إلكتروني صحيح.');
    if (password.length < 6) return setErrorMsg('كلمة المرور يجب ألا تقل عن 6 خانات.');
    if (password !== confirmPassword) return setErrorMsg('كلمتا المرور غير متطابقتين.');
    setLoading(true);
    const res = await registerAccount(name, username, email, password);
    setLoading(false);
    if (res.success && res.user) {
      soundManager.playMatchSuccess();
      setSuccessMsg('تم إنشاء الحساب بنجاح. أهلاً بك في العب نحو!');
      setTimeout(() => {
        onLoginSuccess(res.user!);
        onClose();
      }, 500);
    } else {
      soundManager.playMatchError();
      setErrorMsg(res.error || 'تعذر إنشاء الحساب.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!email.includes('@')) return setErrorMsg('يرجى إدخال بريد إلكتروني صحيح.');
    if (!password) return setErrorMsg('يرجى إدخال كلمة المرور.');
    setLoading(true);
    const res = await loginAccount(email, password);
    setLoading(false);
    if (res.success && res.user) {
      soundManager.playMatchSuccess();
      setSuccessMsg(`أهلاً بعودتك يا ${res.user.name || res.user.username}!`);
      setTimeout(() => {
        onLoginSuccess(res.user!);
        onClose();
      }, 450);
    } else {
      soundManager.playMatchError();
      setErrorMsg(res.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    }
  };

  const handleGoogle = async () => {
    resetMessages();
    setLoading(true);
    try {
      // Firebase Auth is loaded lazily so the main bundle stays small.
      const { signInWithGoogle } = await import('../firebase/config');
      const identity = await signInWithGoogle();
      const res = await loginWithGoogle(identity.idToken);
      if (res.success && res.needsUsername) {
        setGoogleIdToken(identity.idToken);
        setGoogleName(identity.name);
        setUsername(res.suggestedUsername || '');
        setTab('google_username');
        return;
      }
      if (res.success && res.user) {
        soundManager.playMatchSuccess();
        onLoginSuccess(res.user);
        onClose();
        return;
      }
      setErrorMsg(res.error || 'تعذر تسجيل الدخول بحساب Google.');
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('تم إغلاق نافذة Google قبل إكمال تسجيل الدخول.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('المتصفح منع نافذة Google. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مجدداً.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg('تسجيل الدخول عبر Google غير مفعّل في إعدادات المشروع حالياً. استخدم البريد وكلمة المرور.');
      } else {
        setErrorMsg('تعذر إكمال تسجيل الدخول عبر Google. تأكد من اتصالك بالإنترنت أو استخدم البريد وكلمة المرور.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmGoogleUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!googleIdToken) return;
    const clean = username.trim().replace(/^@/, '');
    if (clean.length < 3) return setErrorMsg('اسم المستخدم يجب أن يتكون من 3 أحرف على الأقل.');
    setLoading(true);
    const res = await loginWithGoogle(googleIdToken, clean);
    setLoading(false);
    if (res.success && res.user) {
      soundManager.playMatchSuccess();
      onLoginSuccess(res.user);
      onClose();
    } else {
      setErrorMsg(res.error || 'تعذر إكمال إنشاء الحساب.');
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!email.includes('@')) return setErrorMsg('يرجى إدخال بريد إلكتروني صحيح.');
    setLoading(true);
    const res = await requestPasswordOtp(email);
    setLoading(false);
    if (res.success) {
      setForgotStep('reset');
      setDevCode(res.devCode || null);
      setSuccessMsg(res.message || 'إذا كان البريد مسجلاً لدينا فسيصلك رمز تحقق صالح لمدة 10 دقائق.');
    } else {
      setErrorMsg(res.error || 'تعذر إرسال رمز التحقق.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!/^\d{6}$/.test(otp.trim())) return setErrorMsg('رمز التحقق يتكون من 6 أرقام.');
    if (password.length < 6) return setErrorMsg('كلمة المرور الجديدة يجب ألا تقل عن 6 خانات.');
    if (password !== confirmPassword) return setErrorMsg('كلمتا المرور غير متطابقتين.');
    setLoading(true);
    const res = await resetPasswordWithOtp(email, otp.trim(), password);
    setLoading(false);
    if (res.success) {
      soundManager.playMatchSuccess();
      setSuccessMsg('تم تغيير كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.');
      setTimeout(() => {
        setTab('login');
        setForgotStep('email');
        setOtp('');
        setPassword('');
        setConfirmPassword('');
        setDevCode(null);
        resetMessages();
      }, 1200);
    } else {
      setErrorMsg(res.error || 'تعذر تغيير كلمة المرور.');
    }
  };

  const handleLogoutClick = async () => {
    await logoutAccount();
    try {
      const { logoutFirebase } = await import('../firebase/config');
      await logoutFirebase();
    } catch {
      // ignore
    }
    onLogout?.();
    resetMessages();
    setTab('login');
  };

  const title =
    isLoggedIn && !isMandatory
      ? 'حسابك في العب نحو'
      : tab === 'login'
      ? 'تسجيل الدخول'
      : tab === 'register'
      ? 'إنشاء حساب جديد'
      : tab === 'forgot'
      ? 'استعادة كلمة المرور'
      : 'اختر اسم المستخدم';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      closable={!isMandatory}
      closeOnBackdrop={!isMandatory}
      title={title}
      subtitle={
        isMandatory
          ? 'سجّل الدخول لحفظ تقدمك ومستواك ومكافآتك على الخادم.'
          : 'بياناتك محمية على الخادم ولا تُحفظ كلمات المرور في المتصفح.'
      }
      size="sm"
    >
      <div className="space-y-4">
        <div className="flex justify-center pb-1">
          <BrandLogo className="h-16 w-auto" />
        </div>

        {errorMsg && <Alert type="error">{errorMsg}</Alert>}
        {successMsg && <Alert type="success">{successMsg}</Alert>}

        {isLoggedIn && !isMandatory ? (
          <div className="space-y-4">
            <div className="surface p-4 flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-[#ede9fe] border-2 border-[#c4b5fd] flex items-center justify-center text-3xl overflow-hidden shrink-0">
                {currentProfile?.customAvatarUrl ? (
                  <img src={currentProfile.customAvatarUrl} alt={currentProfile.name} className="w-full h-full object-cover" />
                ) : (
                  <span>{currentProfile?.avatar || '🦁'}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="font-black text-[#2b1b4f] truncate">{currentProfile?.name}</div>
                <div className="text-xs font-semibold text-[#6e6483] truncate" dir="ltr">@{currentProfile?.username}</div>
                <div className="text-xs font-semibold text-[#6e6483] truncate" dir="ltr">{currentProfile?.email}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-[#f5f0fb] p-3">
                <div className="text-lg font-black text-[#6d28d9]">{currentProfile?.level}</div>
                <div className="text-[11px] font-bold text-[#6e6483]">المستوى</div>
              </div>
              <div className="rounded-2xl bg-[#f5f0fb] p-3">
                <div className="text-lg font-black text-[#0b8484]">{currentProfile?.xp}</div>
                <div className="text-[11px] font-bold text-[#6e6483]">نقاط الخبرة</div>
              </div>
            </div>
            <button type="button" className="btn btn-soft w-full" onClick={handleLogoutClick}>
              تسجيل الخروج من الحساب
            </button>
          </div>
        ) : tab === 'google_username' ? (
          <form onSubmit={handleConfirmGoogleUsername} className="space-y-3">
            <Alert type="info">
              تم التحقق من حساب Google {googleName ? `(${googleName})` : ''}. اختر اسم مستخدم يظهر للاعبين.
            </Alert>
            <div>
              <label className="label" htmlFor="google-username">اسم المستخدم</label>
              <div className="relative">
                <UserIcon size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857b98]" />
                <input
                  id="google-username"
                  className="input pr-9"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="nahw_hero"
                  autoComplete="username"
                  dir="ltr"
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? <Spinner className="w-5 h-5 !text-white" /> : 'إكمال إنشاء الحساب'}
            </button>
            <button type="button" className="btn btn-ghost w-full btn-sm" onClick={() => setTab('login')}>
              <ArrowRight size={15} /> العودة لتسجيل الدخول
            </button>
          </form>
        ) : tab === 'forgot' ? (
          <div className="space-y-3">
            {forgotStep === 'email' ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <p className="text-xs sm:text-sm text-[#6e6483] font-semibold leading-relaxed">
                  أدخل بريدك الإلكتروني المسجل وسنرسل لك رمز تحقق مكوّناً من 6 أرقام صالحاً لمدة 10 دقائق.
                </p>
                <div>
                  <label className="label" htmlFor="forgot-email">البريد الإلكتروني</label>
                  <div className="relative">
                    <Mail size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857b98]" />
                    <input
                      id="forgot-email"
                      type="email"
                      className="input pr-9"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      dir="ltr"
                      required
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary w-full" disabled={loading}>
                  {loading ? <Spinner className="w-5 h-5 !text-white" /> : 'إرسال رمز التحقق'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-3">
                {devCode && (
                  <Alert type="info">
                    وضع التطوير فقط: رمز التحقق هو <strong dir="ltr">{devCode}</strong>
                  </Alert>
                )}
                <div>
                  <label className="label" htmlFor="otp">رمز التحقق (6 أرقام)</label>
                  <input
                    id="otp"
                    className="input text-center tracking-[0.5em] font-black"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    dir="ltr"
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="new-password">كلمة المرور الجديدة</label>
                  <div className="relative">
                    <Lock size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857b98]" />
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      className="input pr-9 pl-10"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                      required
                    />
                    <button
                      type="button"
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-[#857b98]"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="confirm-new-password">تأكيد كلمة المرور</label>
                  <input
                    id="confirm-new-password"
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary w-full" disabled={loading}>
                  {loading ? <Spinner className="w-5 h-5 !text-white" /> : 'تعيين كلمة المرور الجديدة'}
                </button>
              </form>
            )}
            <button
              type="button"
              className="btn btn-ghost w-full btn-sm"
              onClick={() => {
                setTab('login');
                setForgotStep('email');
                resetMessages();
              }}
            >
              <ArrowRight size={15} /> العودة لتسجيل الدخول
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#f5f0fb] rounded-2xl" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                onClick={() => {
                  setTab('login');
                  resetMessages();
                }}
                className={`rounded-xl py-2 text-sm font-extrabold transition-all ${tab === 'login' ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#6e6483]'}`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'register'}
                onClick={() => {
                  setTab('register');
                  resetMessages();
                }}
                className={`rounded-xl py-2 text-sm font-extrabold transition-all ${tab === 'register' ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#6e6483]'}`}
              >
                حساب جديد
              </button>
            </div>

            {tab === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-3">
                <div>
                  <label className="label" htmlFor="login-email">البريد الإلكتروني</label>
                  <div className="relative">
                    <Mail size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857b98]" />
                    <input
                      id="login-email"
                      type="email"
                      className="input pr-9"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      dir="ltr"
                      required
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="label !mb-0" htmlFor="login-password">كلمة المرور</label>
                    <button
                      type="button"
                      className="text-[11px] font-extrabold text-[#6d28d9] hover:underline"
                      onClick={() => {
                        setTab('forgot');
                        setForgotStep('email');
                        resetMessages();
                      }}
                    >
                      نسيت كلمة المرور؟
                    </button>
                  </div>
                  <div className="relative">
                    <Lock size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857b98]" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      className="input pr-9 pl-10"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-[#857b98]"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary w-full btn-lg" disabled={loading}>
                  {loading ? <Spinner className="w-5 h-5 !text-white" /> : (<><LogIn size={18} /> تسجيل الدخول</>)}
                </button>

                <div className="flex items-center gap-2 py-1">
                  <span className="flex-1 h-px bg-[#e9dff5]" />
                  <span className="text-[11px] font-bold text-[#857b98]">أو</span>
                  <span className="flex-1 h-px bg-[#e9dff5]" />
                </div>
                <button type="button" className="btn btn-soft w-full" onClick={handleGoogle} disabled={loading}>
                  <span className="w-5 h-5 rounded-full bg-white border border-[#e2d7f0] flex items-center justify-center text-[11px] font-black text-[#4285F4]">G</span>
                  <span>المتابعة باستخدام Google</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div>
                  <label className="label" htmlFor="reg-name">الاسم الكامل</label>
                  <div className="relative">
                    <UserIcon size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#857b98]" />
                    <input
                      id="reg-name"
                      className="input pr-9"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="مثال: أحمد النحوي"
                      autoComplete="name"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="reg-username">اسم المستخدم</label>
                  <input
                    id="reg-username"
                    className="input"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ahmed_nahw"
                    autoComplete="username"
                    dir="ltr"
                    required
                  />
                  <p className="text-[10px] font-bold text-[#857b98] mt-1">3–24 حرفاً أو رقماً، بدون مسافات. يظهر في لوحة الصدارة.</p>
                </div>
                <div>
                  <label className="label" htmlFor="reg-email">البريد الإلكتروني</label>
                  <input
                    id="reg-email"
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    dir="ltr"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="reg-password">كلمة المرور</label>
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      className="input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="6 خانات على الأقل"
                      autoComplete="new-password"
                      minLength={6}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-confirm">تأكيد كلمة المرور</label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      className="input"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                      required
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[11px] font-bold text-[#6e6483] cursor-pointer">
                  <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} className="accent-[#6d28d9]" />
                  إظهار كلمة المرور
                </label>
                <button type="submit" className="btn btn-primary w-full btn-lg" disabled={loading}>
                  {loading ? <Spinner className="w-5 h-5 !text-white" /> : (<><UserPlus size={18} /> إنشاء الحساب</>)}
                </button>
              </form>
            )}
          </>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold text-[#857b98] pt-1">
          <ShieldCheck size={13} />
          <span>جلسات مشفّرة • كلمات المرور مخزّنة بتشفير bcrypt • لا نطلب بيانات أكثر من اللازم</span>
        </div>
      </div>
    </Modal>
  );
};
