/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { User as UserIcon, Upload, Check, LogOut, Trophy, BarChart3, Users, KeyRound, Coins, Flame, Zap } from 'lucide-react';
import { UserProfile } from '../game/types';
import { CARTOON_AVATARS } from '../game/data';
import { calculateLevelAndXP } from '../game/rules';
import { updateProfileApi } from '../utils/auth';
import { apiRequest, ApiError } from '../api/client';
import { Modal, Alert, ProgressBar, Spinner, Tabs, EmptyState } from './ui/Primitives';
import { soundManager } from '../utils/sound';
import { formatArabicNumber } from '../game/helpers';
import { CharacterAvatar } from './CharacterAvatar';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onProfileUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}

const EXTRA_AVATARS = ['🦁', '🦅', '🦉', '🦋', '🎓', '👑', '🐬', '🌟', '🧑‍🚀', '🦊'];

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, profile, onProfileUpdated, onLogout }) => {
  const [tab, setTab] = useState<'profile' | 'achievements' | 'stats' | 'class'>('profile');
  const [name, setName] = useState(profile.name || '');
  const [username, setUsername] = useState(profile.username || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // class join
  const [joinCode, setJoinCode] = useState('');
  const [classBusy, setClassBusy] = useState(false);
  const [classError, setClassError] = useState<string | null>(null);
  const [classToast, setClassToast] = useState<string | null>(null);

  const levelData = calculateLevelAndXP(profile.xp || 0);

  useEffect(() => {
    if (isOpen) {
      setName(profile.name || '');
      setUsername(profile.username || '');
      setError(null);
      setToast(null);
      setClassError(null);
      setClassToast(null);
      setTab('profile');
    }
  }, [isOpen, profile.name, profile.username]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  const saveProfile = async (patch: Omit<Partial<UserProfile>, 'customAvatarUrl'> & { customAvatarUrl?: string | null }, successMsg: string) => {
    setError(null);
    setBusy(true);
    const res = await updateProfileApi(patch);
    setBusy(false);
    if (res.success && res.user) {
      onProfileUpdated(res.user);
      notify(successMsg);
      soundManager.playMatchSuccess();
      return true;
    }
    setError(res.error || 'تعذر تحديث الملف الشخصي.');
    soundManager.playMatchError();
    return false;
  };

  const handleSaveNames = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('الاسم يجب أن يكون حرفين على الأقل.');
    const cleanUsername = username.trim().replace(/^@/, '').toLowerCase();
    if (cleanUsername.length < 3) return setError('اسم المستخدم يجب أن يكون 3 أحرف على الأقل.');
    await saveProfile({ name: name.trim(), username: cleanUsername }, 'تم حفظ الاسم واسم المستخدم.');
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
      setError('يرجى اختيار صورة بصيغة PNG أو JPG أو WEBP أو GIF.');
      return;
    }
    if (file.size > 250 * 1024) {
      setError('حجم الصورة يجب ألا يتجاوز 250 كيلوبايت.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      if (result) await saveProfile({ customAvatarUrl: result }, 'تم تحديث صورة الملف الشخصي.');
    };
    reader.onerror = () => setError('تعذر قراءة الصورة.');
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setClassError(null);
    setClassToast(null);
    const code = joinCode.trim().toUpperCase();
    if (!code) return setClassError('أدخل رمز الفصل.');
    setClassBusy(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string; user: UserProfile }>('/api/classes/join', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      onProfileUpdated(res.user);
      setJoinCode('');
      setClassToast(res.message);
      soundManager.playMatchSuccess();
    } catch (err) {
      setClassError(err instanceof ApiError ? err.message : 'تعذر الانضمام إلى الفصل.');
    } finally {
      setClassBusy(false);
    }
  };

  const handleLeaveClass = async () => {
    setClassBusy(true);
    setClassError(null);
    setClassToast(null);
    try {
      const res = await apiRequest<{ success: boolean; user: UserProfile }>('/api/classes/leave', { method: 'POST', body: '{}' });
      onProfileUpdated(res.user);
      setClassToast('غادرت الفصل الدراسي.');
    } catch (err) {
      setClassError(err instanceof ApiError ? err.message : 'تعذر مغادرة الفصل.');
    } finally {
      setClassBusy(false);
    }
  };

  const winRate = profile.stats.gamesPlayed > 0 ? Math.round((profile.stats.gamesWon / profile.stats.gamesPlayed) * 100) : 0;
  const unlockedAch = profile.achievements.filter((a) => a.unlocked).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="الملف الشخصي"
      subtitle={`المستوى ${levelData.level} • ${formatArabicNumber(profile.xp)} XP${profile.isPremium ? ' • عضو VIP' : ''}`}
      icon={<UserIcon size={22} />}
      size="lg"
    >
      <div className="space-y-4">
        {error && <Alert type="error">{error}</Alert>}
        {toast && <Alert type="success">{toast}</Alert>}

        <Tabs
          tabs={[
            { id: 'profile', label: 'الهوية والصورة', icon: <UserIcon size={14} /> },
            { id: 'achievements', label: `الإنجازات (${unlockedAch})`, icon: <Trophy size={14} /> },
            { id: 'stats', label: 'الإحصائيات', icon: <BarChart3 size={14} /> },
            { id: 'class', label: 'الفصل الدراسي', icon: <Users size={14} /> },
          ]}
          active={tab}
          onChange={(id) => setTab(id as any)}
        />

        {tab === 'profile' && (
          <div className="space-y-4">
            <div className="rounded-3xl border-2 border-[#eee5f8] bg-[#faf7ff] p-4 flex flex-col sm:flex-row items-center gap-4">
              <div className="relative shrink-0">
                <div
                  className={`w-24 h-24 rounded-[28px] bg-white flex items-center justify-center text-5xl overflow-hidden shadow-sm border-4 ${
                    profile.avatarFrame === 'الإطار الذهبي'
                      ? 'border-[#f5b324] ring-4 ring-[#fde68a]'
                      : profile.avatarFrame === 'إطار النخبة'
                      ? 'border-[#0ea5a5] ring-4 ring-[#99f6e4]'
                      : profile.avatarFrame === 'إطار الأسطورة'
                      ? 'border-[#d9368f] ring-4 ring-[#fbcfe8]'
                      : 'border-[#c4b5fd]'
                  }`}
                >
                  <CharacterAvatar
                    avatar={profile.avatar}
                    customAvatarUrl={profile.customAvatarUrl}
                    name={profile.name || profile.username}
                    className="w-full h-full text-5xl"
                    imgClassName="w-[92%] h-[92%] object-contain"
                  />
                </div>
                <span className="absolute -bottom-2 -left-2 rounded-full bg-[#6d28d9] text-white text-[10px] font-extrabold px-2 py-0.5 shadow">{profile.avatarFrame || 'إطار الأبطال'}</span>
              </div>
              <div className="flex-1 w-full space-y-2.5">
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {[...new Set([...CARTOON_AVATARS.map((a) => a.emoji), ...EXTRA_AVATARS])].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      disabled={busy}
                      onClick={() => saveProfile({ avatar: emoji, customAvatarUrl: null }, 'تم تغيير الرمز التعبيري.')}
                      className={`aspect-square rounded-2xl border-2 flex items-center justify-center text-2xl transition-all ${
                        !profile.customAvatarUrl && profile.avatar === emoji ? 'border-[#6d28d9] bg-[#f5f0ff]' : 'border-[#eee5f8] bg-white hover:border-[#c4b5fd]'
                      }`}
                      aria-label={`اختيار الرمز ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={handleAvatarFile} />
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => fileRef.current?.click()} disabled={busy}>
                    <Upload size={14} /> رفع صورة (حتى 250KB)
                  </button>
                  {profile.customAvatarUrl && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveProfile({ customAvatarUrl: null }, 'تمت إزالة الصورة المخصصة.')} disabled={busy}>
                      إزالة الصورة
                    </button>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveNames} className="surface p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="profile-name">الاسم الظاهر</label>
                  <input id="profile-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} disabled={profile.isAdmin} />
                  {profile.isAdmin && <p className="text-[10px] font-bold text-[#857b98] mt-1">اسم حساب المشرف مُدار من الخادم.</p>}
                </div>
                <div>
                  <label className="label" htmlFor="profile-username">اسم المستخدم</label>
                  <input id="profile-username" className="input" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={24} dir="ltr" disabled={profile.isAdmin} />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#857b98] inline-flex items-center gap-1" dir="ltr"><span dir="rtl">البريد:</span> {profile.email}</span>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy || profile.isAdmin}>
                  {busy ? <Spinner className="w-4 h-4 !text-white" /> : (<><Check size={15} /> حفظ التعديلات</>)}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3 text-center">
                <Coins size={17} className="mx-auto text-[#b45309]" />
                <div className="text-sm font-black text-[#92400e] mt-1">{formatArabicNumber(profile.coins)}</div>
                <div className="text-[10px] font-bold text-[#857b98]">عملة</div>
              </div>
              <div className="rounded-2xl border border-[#a7e8e5] bg-[#ecfdfa] p-3 text-center">
                <Zap size={17} className="mx-auto text-[#0b8484]" />
                <div className="text-sm font-black text-[#0b6b6b] mt-1">{profile.energy?.current ?? 5}/{profile.energy?.max ?? 5}</div>
                <div className="text-[10px] font-bold text-[#857b98]">طاقة</div>
              </div>
              <div className="rounded-2xl border border-[#fed7aa] bg-[#fff7ed] p-3 text-center">
                <Flame size={17} className="mx-auto text-[#c2410c]" />
                <div className="text-sm font-black text-[#9a3412] mt-1">{profile.loginStreak || 1}</div>
                <div className="text-[10px] font-bold text-[#857b98]">يوم متتالٍ</div>
              </div>
              <div className="rounded-2xl border border-[#ddd6fe] bg-[#f5f0ff] p-3 text-center">
                <Trophy size={17} className="mx-auto text-[#6d28d9]" />
                <div className="text-sm font-black text-[#4c1d95] mt-1">{unlockedAch}/{profile.achievements.length}</div>
                <div className="text-[10px] font-bold text-[#857b98]">إنجاز</div>
              </div>
            </div>

            <div className="surface p-4">
              <div className="flex items-center justify-between text-xs font-extrabold text-[#4b3f68] mb-1.5">
                <span>التقدم إلى المستوى {levelData.level + 1}</span>
                <span>{levelData.currentLevelXP}/{levelData.xpForNextLevel} XP</span>
              </div>
              <ProgressBar value={levelData.progressPercent} />
            </div>

            <button type="button" className="btn btn-soft w-full text-[#b91c1c]" onClick={onLogout}>
              <LogOut size={16} /> تسجيل الخروج
            </button>
          </div>
        )}

        {tab === 'achievements' && (
          <div className="space-y-2">
            {profile.achievements.map((ach) => (
              <div key={ach.id} className={`rounded-2xl border-2 p-3 flex items-center gap-3 ${ach.unlocked ? 'border-[#bbf7d0] bg-[#f0fdf4]' : 'border-[#eee5f8] bg-white'}`}>
                <span className="w-11 h-11 rounded-2xl bg-white border border-[#e9dff5] flex items-center justify-center text-2xl shrink-0">{ach.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#2b1b4f]">{ach.title}</span>
                    <span className={`text-[10px] font-extrabold ${ach.unlocked ? 'text-[#166534]' : 'text-[#857b98]'}`}>
                      {ach.unlocked ? 'مكتمل ✓' : `${ach.currentProgress}/${ach.target}`}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#6e6483] mt-0.5 leading-snug">{ach.description}</div>
                  <div className="mt-1.5"><ProgressBar value={Math.min(100, (ach.currentProgress / Math.max(1, ach.target)) * 100)} color={ach.unlocked ? 'linear-gradient(90deg,#16a34a,#0ea5a5)' : undefined} /></div>
                  <div className="text-[10px] font-bold text-[#857b98] mt-1">المكافأة: +{ach.xpReward} XP • {ach.badge}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'stats' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                ['مباريات', profile.stats.gamesPlayed],
                ['انتصارات', profile.stats.gamesWon],
                ['خسائر', profile.stats.gamesLost],
                ['نسبة الفوز', `${winRate}%`],
                ['الدقة', `${profile.stats.accuracyRate}%`],
                ['أطول سلسلة فوز', profile.stats.maxStreak],
                ['إجمالي النقاط', profile.stats.totalScore],
                ['أفضل سلسلة حالية', profile.stats.currentStreak],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-2xl border-2 border-[#eee5f8] bg-white p-3 text-center">
                  <div className="text-xl font-black text-[#6d28d9]">{val}</div>
                  <div className="text-[10px] font-bold text-[#857b98] mt-0.5">{label}</div>
                </div>
              ))}
            </div>
            <div className="surface p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-[#2b1b4f]">المطابقات الناجحة حسب النوع</h4>
              {[
                ['الأسماء', profile.stats.nounsMatched],
                ['الأفعال', profile.stats.verbsMatched],
                ['الحروف', profile.stats.particlesMatched],
                ['الجمل', profile.stats.sentencesMatched],
                ['استخدامات الملك', profile.stats.kingsPlayed],
              ].map(([label, count]) => (
                <div key={String(label)} className="flex items-center justify-between text-xs font-extrabold text-[#4b3f68] rounded-xl bg-[#faf7ff] px-3 py-2">
                  <span>{label}</span><span>{count}</span>
                </div>
              ))}
            </div>
            <div className="rounded-2xl border border-[#ddd6fe] bg-[#f5f0ff] p-3 text-[11px] font-bold text-[#4c1d95]">
              🔥 سلسلة الدخول الحالية: {profile.loginStreak || 1} يوم • {profile.streakInfo?.claimedToday ? 'استلمت مكافأة اليوم' : `مكافأة اليوم: +${profile.streakInfo?.coins ?? 50} عملة و+${profile.streakInfo?.xp ?? 80} XP`}
            </div>

            <div className="surface p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-[#2b1b4f]">سجل آخر المباريات</h4>
              {!profile.matchHistory || profile.matchHistory.length === 0 ? (
                <p className="text-xs font-bold text-[#857b98] text-center py-4">لم تُكمل أي مباراة بعد. ابدأ مباراة لتظهر نتيجتها هنا.</p>
              ) : (
                <div className="space-y-1.5">
                  {profile.matchHistory.slice(0, 8).map((m) => (
                    <div key={m.id} className="rounded-xl bg-[#faf7ff] border border-[#eee5f8] px-3 py-2 flex items-center justify-between gap-2 text-xs font-extrabold">
                      <span className={`chip ${m.won ? 'bg-[#dcfce7] text-[#166534] border border-[#bbf7d0]' : 'bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]'}`}>
                        {m.won ? 'فوز' : 'خسارة'}
                      </span>
                      <span className="text-[#2b1b4f]">{m.playerScore} - {m.opponentScore}</span>
                      <span className="text-[#857b98] text-[11px]">
                        {m.mode === 'tutorial' ? 'تدريب' : m.mode === 'blitz' ? 'خاطفة' : m.mode === 'expert' ? 'خبراء' : m.mode === 'multiplayer' ? 'أونلاين' : 'بوت'}
                      </span>
                      <span className="text-[#857b98] text-[10px]" dir="ltr">
                        {new Date(m.date).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'class' && (
          <div className="space-y-3">
            {classError && <Alert type="error">{classError}</Alert>}
            {classToast && <Alert type="success">{classToast}</Alert>}
            {profile.classId ? (
              <div className="surface p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#0b6b6b]"><Users size={18} /> أنت عضو في فصل: {profile.className || 'فصل دراسي'}</div>
                <p className="text-xs font-semibold text-[#6e6483] leading-relaxed">كلمات المعلم المخصصة تُضاف تلقائياً إلى بطاقات الكلمات في مبارياتك.</p>
                <button type="button" className="btn btn-soft btn-sm" onClick={handleLeaveClass} disabled={classBusy}>مغادرة الفصل</button>
              </div>
            ) : (
              <form onSubmit={handleJoinClass} className="surface p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#2b1b4f]"><KeyRound size={18} className="text-[#0ea5a5]" /> الانضمام إلى فصل المعلم</div>
                <p className="text-xs font-semibold text-[#6e6483] leading-relaxed">أدخل رمز الفصل المكوّن من 6 أحرف (صالح 7 أيام). اطلب الرمز من معلمك.</p>
                <div className="flex gap-2">
                  <input
                    className="input flex-1 text-center font-black tracking-[0.25em] uppercase"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                    placeholder="ABC234"
                    dir="ltr"
                    aria-label="رمز الفصل"
                  />
                  <button type="submit" className="btn btn-teal shrink-0" disabled={classBusy}>{classBusy ? <Spinner className="w-4 h-4 !text-white" /> : 'انضمام'}</button>
                </div>
              </form>
            )}
            {!profile.classId && <p className="text-[10px] font-bold text-[#857b98] text-center">لا تُعرض بيانات زملائك في الفصل؛ تظهر كلمات الفصل فقط داخل المباريات.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
};
