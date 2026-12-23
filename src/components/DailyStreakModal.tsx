/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';

interface DailyStreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  streakDays: number;
  lastLoginDate?: string;
  onClaimDailyReward: (day: number, coins: number, xp: number) => void;
}

const STREAK_DAYS_CONFIG = [
  { day: 1, coins: 50, xp: 50, label: 'اليوم الأول', icon: '🪙' },
  { day: 2, coins: 100, xp: 80, label: 'اليوم الثاني', icon: '🪙' },
  { day: 3, coins: 150, xp: 120, label: 'اليوم الثالث', icon: '⚡' },
  { day: 4, coins: 200, xp: 160, label: 'اليوم الرابع', icon: '🪙' },
  { day: 5, coins: 300, xp: 200, label: 'اليوم الخامس', icon: '💎' },
  { day: 6, coins: 450, xp: 250, label: 'اليوم السادس', icon: '🔥' },
  { day: 7, coins: 750, xp: 500, label: 'اليوم السابع (الكنز الأكبر)', icon: '👑' },
];

export const DailyStreakModal: React.FC<DailyStreakModalProps> = ({
  isOpen,
  onClose,
  streakDays,
  lastLoginDate,
  onClaimDailyReward,
}) => {
  const todayKey = new Date().toISOString().split('T')[0];
  const isClaimedToday = lastLoginDate === todayKey;

  // The active day in the 7-day cycle (1 to 7) and current cycle counter
  const currentCycleDay = Math.max(1, ((streakDays - 1) % 7) + 1);
  const currentCycleNumber = Math.floor((Math.max(1, streakDays) - 1) / 7) + 1;

  const handleClaim = () => {
    if (isClaimedToday) return;

    const reward = STREAK_DAYS_CONFIG[currentCycleDay - 1];
    soundManager.playVictoryFanfare();
    triggerHaptic('success');

    confetti({
      particleCount: 70,
      spread: 60,
      origin: { y: 0.6 },
      colors: ['#F97316', '#FBBF24', '#EF4444', '#10B981'],
    });

    onClaimDailyReward(currentCycleDay, reward.coins, reward.xp);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 backdrop-blur-md">
        <motion.div
          initial={{ scale: 0.85, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.85, opacity: 0, y: 20 }}
          className="w-full max-w-lg bg-slate-900 border-2 border-orange-500/50 rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-4 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <motion.div
                animate={{ scale: [1, 1.2, 1], rotate: [0, -6, 6, 0] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-600 via-amber-500 to-red-500 flex items-center justify-center text-2xl shadow-lg shadow-orange-500/30"
              >
                🔥
              </motion.div>
              <div>
                <h3 className="font-black text-lg text-white">سلسلة الدخول اليومية (Daily Streak)</h3>
                <p className="text-xs text-orange-400 font-bold">
                  سلسلتك: <span className="font-mono text-white text-sm">{streakDays}</span> {streakDays === 1 ? 'يوم' : 'أيام متتالية'} • <span className="text-amber-300">الدورة {currentCycleNumber} (اليوم {currentCycleDay}/7)</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center text-sm cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Explanation Banner */}
          <div className="p-3 rounded-2xl bg-gradient-to-r from-orange-950/60 to-amber-950/60 border border-orange-500/30 text-right text-xs text-slate-300 leading-relaxed font-bold">
            💡 العب يومياً للحفاظ على شعلة الحماس مشتعلة! كلما زادت أيام السلسلة، تضاعفت العملات الذهبية ونقاط الخبرة حتى تصل إلى كنز اليوم السابع الأسطوري 👑.
          </div>

          {/* 7-Days Calendar Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 pt-1">
            {STREAK_DAYS_CONFIG.map((item) => {
              const isPast = item.day < currentCycleDay || (item.day === currentCycleDay && isClaimedToday);
              const isCurrent = item.day === currentCycleDay && !isClaimedToday;
              const isUpcoming = item.day > currentCycleDay;

              return (
                <div
                  key={item.day}
                  className={`relative p-2.5 rounded-2xl border flex flex-col items-center justify-between text-center transition-all ${
                    isCurrent
                      ? 'bg-gradient-to-b from-orange-500/30 to-amber-500/20 border-orange-400 shadow-lg shadow-orange-500/20 scale-105'
                      : isPast
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 opacity-60'
                  }`}
                >
                  <span className="text-[10px] font-bold text-slate-400">اليوم {item.day}</span>
                  <div className="text-2xl my-1">{item.icon}</div>
                  <div className="text-[11px] font-mono font-black text-amber-300">+{item.coins}</div>
                  <div className="text-[9px] font-mono text-purple-300">+{item.xp} XP</div>

                  {isPast && (
                    <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                      ✓
                    </div>
                  )}

                  {isCurrent && (
                    <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full bg-orange-500 text-white text-[8px] font-black uppercase tracking-wider">
                      اليوم
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Claim Action */}
          <div className="pt-2">
            {!isClaimedToday ? (
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleClaim}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-500 hover:from-orange-400 text-slate-950 font-black text-sm shadow-xl shadow-orange-500/30 cursor-pointer transition-all flex items-center justify-center gap-2"
              >
                <span>🔥</span>
                <span>استلام مكافأة اليوم {currentCycleDay} الآن (+{STREAK_DAYS_CONFIG[currentCycleDay - 1].coins} 🪙)</span>
              </motion.button>
            ) : (
              <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-black flex items-center justify-center gap-2 text-center">
                <span>✓</span>
                <span>
                  {currentCycleDay === 7
                    ? `تهانينا! أكملت دورة الـ 7 أيام كاملة! غداً تبدأ الدورة ${currentCycleNumber + 1} بمكافآت جديدة متجددة 👑`
                    : 'تم استلام مكافأة اليوم بنجاح! عُد غداً لليوم التالي لمواصلة السلسلة.'}
                </span>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
