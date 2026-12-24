/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Flame, Check } from 'lucide-react';
import { UserProfile } from '../game/types';
import { streakReward } from '../game/rules';
import { Modal, Alert, Spinner } from './ui/Primitives';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';

interface DailyStreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onClaim: () => Promise<{ success: boolean; error?: string }>;
}

export const DailyStreakModal: React.FC<DailyStreakModalProps> = ({ isOpen, onClose, profile, onClaim }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justClaimed, setJustClaimed] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setJustClaimed(false);
      setLoading(false);
    }
  }, [isOpen]);

  const info = profile.streakInfo;
  const streak = info?.currentStreak ?? (profile.loginStreak || 1);
  const claimedToday = info?.claimedToday ?? (profile.lastRewardClaimedKey === profile.dailyChallenge?.dateKey);
  const nextStreak = info?.nextStreak ?? streak;
  const todayNumber = claimedToday ? streak : nextStreak;
  const cycleStart = Math.floor((Math.max(1, todayNumber) - 1) / 7) * 7 + 1;
  const cycleDays = Array.from({ length: 7 }, (_, i) => {
    const dayNumber = cycleStart + i;
    return { dayNumber, dayInCycle: i + 1, ...streakReward(dayNumber) };
  });
  const todayReward = streakReward(nextStreak);

  const handleClaim = async () => {
    if (loading || claimedToday) return;
    setLoading(true);
    setError(null);
    const res = await onClaim();
    setLoading(false);
    if (res.success) {
      setJustClaimed(true);
      soundManager.playVictoryFanfare();
      triggerHaptic('success');
    } else {
      setError(res.error || 'تعذر استلام المكافأة.');
      soundManager.playMatchError();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="سلسلة الدخول اليومية"
      subtitle="مكافأة واحدة كل يوم (بتوقيت القاهرة) وتحسب على الخادم — لا تتوقف السلسلة عند اليوم السابع."
      icon={<Flame size={22} className="text-[#f97316]" />}
      size="lg"
    >
      <div className="space-y-4">
        {error && <Alert type="error">{error}</Alert>}
        {justClaimed && !error && <Alert type="success">تمت إضافة المكافأة إلى حسابك بنجاح!</Alert>}

        <div className="rounded-3xl bg-gradient-to-l from-[#fff7ed] via-[#fffbeb] to-white border-2 border-[#fed7aa] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-3xl bg-white border-2 border-[#fdba74] flex items-center justify-center text-3xl shadow-sm">🔥</div>
            <div>
              <div className="text-xs font-extrabold text-[#9a3412]">سلسلتك الحالية</div>
              <div className="font-display text-3xl font-extrabold text-[#2b1b4f] leading-tight">
                {streak} <span className="text-base font-bold text-[#6e6483]">{streak === 1 ? 'يوم' : 'أيام'}</span>
              </div>
              <div className="text-[11px] font-bold text-[#6e6483] mt-0.5">
                {claimedToday ? 'استلمت مكافأة اليوم — عُد غداً لمواصلة السلسلة.' : `مكافأة اليوم ${nextStreak}: +${todayReward.coins} عملة و+${todayReward.xp} XP`}
              </div>
            </div>
          </div>
          <div className="rounded-2xl bg-white/80 border border-[#fde68a] p-3 text-[11px] font-bold text-[#854d0e] leading-relaxed sm:max-w-[230px]">
            <div className="font-extrabold text-[#78350f] mb-1">المعادلة المعتمدة</div>
            العملات = السلسلة × 50 + (400 إن كانت من مضاعفات 7)
            <br />
            الخبرة = السلسلة × 30 + 50
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {cycleDays.map((d) => {
            const isToday = d.dayNumber === todayNumber;
            const isDone = d.dayNumber < todayNumber || (isToday && claimedToday);
            return (
              <div
                key={d.dayNumber}
                className={`rounded-2xl border-2 p-2.5 text-center flex flex-col items-center gap-1 transition-all ${
                  isToday && !claimedToday
                    ? 'border-[#f97316] bg-[#fff7ed] shadow-sm -translate-y-0.5'
                    : isDone
                    ? 'border-[#bbf7d0] bg-[#f0fdf4]'
                    : 'border-[#eee5f8] bg-[#faf7ff] opacity-80'
                }`}
              >
                <span className="text-[10px] font-extrabold text-[#857b98]">اليوم {d.dayInCycle}</span>
                <span className="text-xl">{d.dayInCycle === 7 ? '👑' : isDone ? '✅' : '🪙'}</span>
                <span className="text-[11px] font-black text-[#b45309]">+{d.coins}</span>
                <span className="text-[9px] font-bold text-[#6d28d9]">+{d.xp} XP</span>
                {isDone && (
                  <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#15803d]">
                    <Check size={10} /> تم
                  </span>
                )}
                {isToday && !claimedToday && (
                  <span className="rounded-full bg-[#f97316] text-white text-[9px] font-extrabold px-1.5 py-0.5">اليوم</span>
                )}
              </div>
            );
          })}
        </div>

        {claimedToday ? (
          <div className="rounded-2xl bg-[#f0fdf4] border-2 border-[#bbf7d0] px-4 py-3 text-center text-xs sm:text-sm font-extrabold text-[#166534]">
            ✓ تم استلام مكافأة اليوم. غداً تُحسب المكافأة على السلسلة {streak + 1}: +{streakReward(streak + 1).coins} عملة و+{streakReward(streak + 1).xp} XP.
          </div>
        ) : (
          <button type="button" className="btn btn-gold btn-lg w-full" onClick={handleClaim} disabled={loading}>
            {loading ? <Spinner className="w-5 h-5" /> : `استلم مكافأة اليوم (+${todayReward.coins} عملة و+${todayReward.xp} XP)`}
          </button>
        )}
      </div>
    </Modal>
  );
};
