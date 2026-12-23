/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { motion } from 'motion/react';
import { UserProfile } from '../game/types';
import { CARTOON_AVATARS } from '../game/data';
import { calculateLevelAndXP } from '../game/rules';
import { soundManager } from '../utils/sound';
import { saveAccount, getActiveAccount, setActiveAccountId } from '../utils/auth';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onUpdateProfile: (updated: Partial<UserProfile>) => void;
  onOpenAuth?: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  onUpdateProfile,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'achievements' | 'stats'>('profile');
  const [editingName, setEditingName] = useState(false);
  const [tempName, setTempName] = useState(profile.name || profile.username);
  const [tempUsername, setTempUsername] = useState(profile.username);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleSaveNames = () => {
    if (tempUsername.trim()) {
      const updated: Partial<UserProfile> = {
        name: tempName.trim(),
        username: tempUsername.trim().replace(/^@/, ''),
      };
      onUpdateProfile(updated);

      // Also persist to account store
      const active = getActiveAccount();
      if (active) {
        active.name = tempName.trim();
        active.username = tempUsername.trim().replace(/^@/, '');
        active.profile = { ...active.profile, ...updated };
        saveAccount(active);
      }

      setEditingName(false);
      soundManager.playCardSelect();
    }
  };

  const handleAvatarSelect = (emoji: string) => {
    onUpdateProfile({ avatar: emoji, customAvatarUrl: undefined });
    const active = getActiveAccount();
    if (active) {
      active.profile.avatar = emoji;
      active.profile.customAvatarUrl = undefined;
      saveAccount(active);
    }
    soundManager.playCardSelect();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          onUpdateProfile({ customAvatarUrl: result });
          const active = getActiveAccount();
          if (active) {
            active.profile.customAvatarUrl = result;
            saveAccount(active);
          }
          soundManager.playMatchSuccess();
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleLogout = () => {
    setActiveAccountId(null);
    onClose();
    if (onOpenAuth) {
      onOpenAuth();
    }
  };

  const winRate =
    profile.stats.gamesPlayed > 0
      ? Math.round((profile.stats.gamesWon / profile.stats.gamesPlayed) * 100)
      : 0;

  const unlockedAchievementsCount = profile.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-2xl bg-slate-900 border-2 border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-purple-900 px-6 py-4 flex items-center justify-between border-b border-purple-500/30">
          <div className="flex items-center gap-3">
            <span className="text-3xl">👤</span>
            <div>
              <h2 className="text-xl font-black text-white">الملف الشخصي والإنجازات</h2>
              <p className="text-xs text-purple-200">
                مستوى {profile.level} • {profile.xp} XP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-lg font-bold transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-900/60 p-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            الهوية والصورة
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('achievements')}
            className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'achievements'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <span>الإنجازات</span>
            <span className="text-xs bg-amber-400 text-slate-950 font-black px-1.5 rounded-full">
              {unlockedAchievementsCount}/{profile.achievements.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'stats'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            إحصائيات الأداء
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-4 sm:p-6 overflow-y-auto no-scrollbar flex-1 space-y-6">
          {activeTab === 'profile' && (
            <div className="space-y-6">
              {/* Profile Card Hero */}
              <div className="bg-gradient-to-br from-slate-800 to-slate-900 p-5 rounded-2xl border border-slate-700/60 flex flex-col sm:flex-row items-center gap-5">
                {/* Avatar Display */}
                <div className="relative">
                  <div
                    className="w-24 h-24 rounded-full flex items-center justify-center overflow-hidden text-5xl shadow-xl border-4"
                    style={{ borderColor: '#8B5CF6', backgroundColor: '#1E1B4B' }}
                  >
                    {profile.customAvatarUrl ? (
                      <img
                        src={profile.customAvatarUrl}
                        alt="صورتي الشخصية"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{profile.avatar}</span>
                    )}
                  </div>
                  <div className="absolute -bottom-2 inset-x-0 text-center">
                    <span className="bg-amber-400 text-slate-950 text-[11px] font-black px-2.5 py-0.5 rounded-full shadow border border-amber-300">
                      مستوى {profile.level}
                    </span>
                  </div>
                </div>

                {/* User info and XP */}
                <div className="flex-1 w-full text-center sm:text-right">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {editingName ? (
                      <div className="space-y-2 w-full">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={tempName}
                            onChange={(e) => setTempName(e.target.value)}
                            placeholder="الاسم الشخصي"
                            className="bg-slate-800 border border-purple-500 rounded-lg px-3 py-1 text-white font-bold text-sm flex-1"
                          />
                          <input
                            type="text"
                            value={tempUsername}
                            onChange={(e) => setTempUsername(e.target.value)}
                            placeholder="اسم المستخدم"
                            className="bg-slate-800 border border-purple-500 rounded-lg px-3 py-1 text-white font-bold text-sm flex-1"
                          />
                        </div>
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={handleSaveNames}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-4 py-1.5 rounded-lg font-bold cursor-pointer"
                          >
                            حفظ التعديلات ✓
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingName(false)}
                            className="bg-slate-700 text-slate-300 text-xs px-3 py-1.5 rounded-lg font-bold cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-2">
                        <div>
                          <div className="flex items-center justify-center sm:justify-start gap-2">
                            <h3 className="text-xl font-black text-white">
                              {profile.name || profile.username}
                            </h3>
                            <button
                              type="button"
                              onClick={() => setEditingName(true)}
                              className="text-xs text-purple-400 hover:text-purple-300 underline cursor-pointer"
                            >
                              ✏️ تعديل
                            </button>
                          </div>
                          <p className="text-xs text-purple-300 font-bold mt-0.5">@{profile.username}</p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap justify-center sm:justify-end">
                          {profile.isAdmin && (
                            <span className="text-[10px] bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black px-2.5 py-0.5 rounded-full shadow border border-yellow-300 flex items-center gap-1">
                              👑 حساب المشرف (Admin VIP)
                            </span>
                          )}
                          {profile.email && (
                            <span className="text-[11px] text-slate-400 bg-slate-800/80 px-2.5 py-1 rounded-full border border-slate-700">
                              {profile.email}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* XP Progress Bar */}
                  {(() => {
                    const levelData = calculateLevelAndXP(profile.xp);
                    return (
                      <div className="mt-4 space-y-1.5">
                        <div className="flex justify-between text-xs font-bold text-slate-300">
                          <span>نقاط الخبرة (XP) - مستوى {levelData.level}</span>
                          <span className="text-amber-300 font-mono">
                            {levelData.currentLevelXP} / {levelData.xpForNextLevel} XP
                          </span>
                        </div>
                        <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-700">
                          <div
                            className="h-full bg-gradient-to-r from-purple-500 to-amber-400 rounded-full transition-all duration-500"
                            style={{
                              width: `${levelData.progressPercent}%`,
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-400">
                          المتبقي للمستوى القادم:{' '}
                          <span className="text-purple-300 font-bold">
                            {Math.max(0, levelData.xpForNextLevel - levelData.currentLevelXP)} XP
                          </span>
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* 3 Cartoon Avatars & Custom Photo Upload */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-black text-white flex items-center gap-2">
                    <span>🎨</span>
                    <span>اختر شخصيتك أو ارفع صورتك الشخصية:</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow transition-all"
                  >
                    <span>📷</span>
                    <span>رفع صورة خاصة</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {CARTOON_AVATARS.map((av) => {
                    const isSelected = !profile.customAvatarUrl && profile.avatar === av.emoji;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => handleAvatarSelect(av.emoji)}
                        className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-purple-600/30 border-purple-400 shadow-xl scale-105 ring-2 ring-purple-400/40'
                            : 'bg-slate-800/80 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        <span className="text-5xl">{av.emoji}</span>
                        <span className="text-xs font-black text-slate-200">{av.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Account actions: switch or log out */}
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-2 cursor-pointer transition-all"
                >
                  <span>🔄</span>
                  <span>تبديل الحساب / تسجيل خروج</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'achievements' && (
            <div className="space-y-3">
              {profile.achievements.map((ach) => (
                <div
                  key={ach.id}
                  className={`p-4 rounded-2xl border flex items-center gap-4 transition-all ${
                    ach.unlocked
                      ? 'bg-gradient-to-r from-slate-800 to-purple-950/40 border-purple-500/50 shadow-md'
                      : 'bg-slate-800/40 border-slate-800 opacity-70'
                  }`}
                >
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-inner border-2 ${
                      ach.unlocked
                        ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                        : 'bg-slate-800 border-slate-700 text-slate-500'
                    }`}
                  >
                    {ach.icon}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="font-black text-sm text-white flex items-center gap-2">
                        <span>{ach.title}</span>
                        {ach.unlocked && (
                          <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-full">
                            مُكتمل ✓
                          </span>
                        )}
                      </h4>
                      <span className="text-xs font-black text-amber-400">+{ach.xpReward} XP</span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">{ach.description}</p>
                    {/* Progress Bar */}
                    <div className="mt-2.5 flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-700">
                        <div
                          className="h-full bg-gradient-to-r from-purple-500 to-amber-400 rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.round((ach.currentProgress / ach.target) * 100))}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-slate-400">
                        {ach.currentProgress}/{ach.target}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'stats' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 text-center">
                <span className="text-2xl">🎮</span>
                <div className="text-2xl font-black text-white mt-1">{profile.stats.gamesPlayed}</div>
                <div className="text-xs text-slate-400 font-bold">المباريات الملعوبة</div>
              </div>
              <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 text-center">
                <span className="text-2xl">🏆</span>
                <div className="text-2xl font-black text-emerald-400 mt-1">{profile.stats.gamesWon}</div>
                <div className="text-xs text-slate-400 font-bold">الانتصارات</div>
              </div>
              <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 text-center">
                <span className="text-2xl">📈</span>
                <div className="text-2xl font-black text-purple-400 mt-1">{winRate}%</div>
                <div className="text-xs text-slate-400 font-bold">نسبة الفوز</div>
              </div>
              <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 text-center">
                <span className="text-2xl">🔥</span>
                <div className="text-2xl font-black text-orange-400 mt-1">{profile.stats.currentStreak}</div>
                <div className="text-xs text-slate-400 font-bold">سلسلة الانتصارات الحالية</div>
              </div>
              <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 text-center">
                <span className="text-2xl">⭐</span>
                <div className="text-2xl font-black text-amber-400 mt-1">{profile.stats.totalScore}</div>
                <div className="text-xs text-slate-400 font-bold">مجموع النقاط المحققة</div>
              </div>
              <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 text-center">
                <span className="text-2xl">👑</span>
                <div className="text-2xl font-black text-yellow-400 mt-1">{profile.stats.kingsPlayed}</div>
                <div className="text-xs text-slate-400 font-bold">كروت الملك المستخدمة</div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
