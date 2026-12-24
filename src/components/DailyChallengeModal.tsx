/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Target, Gift, CheckCircle2 } from 'lucide-react';
import { DailyChallenge } from '../game/types';
import { Modal, Alert, ProgressBar, Spinner } from './ui/Primitives';
import { soundManager } from '../utils/sound';

interface DailyChallengeModalProps {
  isOpen: boolean;
  onClose: () => void;
  challenge: DailyChallenge;
  onClaimReward: () => Promise<{ success: boolean; error?: string }>;
}

export const DailyChallengeModal: React.FC<DailyChallengeModalProps> = ({ isOpen, onClose, challenge, onClaimReward }) => {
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

  const progressPercent = Math.min(100, Math.round((challenge.currentCount / Math.max(1, challenge.targetCount)) * 100));
  const claimed = !!challenge.completed;
  const ready = !claimed && (challenge.readyToClaim || challenge.currentCount >= challenge.targetCount);

  const handleClaim = async () => {
    if (loading || !ready) return;
    setLoading(true);
    setError(null);
    const res = await onClaimReward();
    setLoading(false);
    if (res.success) {
      setJustClaimed(true);
      soundManager.playVictoryFanfare();
    } else {
      setError(res.error || 'تعذر استلام المكافأة.');
      soundManager.playMatchError();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="التحدي النحوي اليومي"
      subtitle="يتجدد كل يوم بتوقيت القاهرة، ويتقدم تلقائياً أثناء مبارياتك."
      icon={<Target size={22} className="text-[#d97706]" />}
      size="md"
    >
      <div className="space-y-4">
        {error && <Alert type="error">{error}</Alert>}
        {justClaimed && !error && <Alert type="success">تم استلام مكافأة التحدي وإضافتها إلى حسابك!</Alert>}

        <div className="rounded-3xl bg-gradient-to-b from-[#f5f0ff] to-white border-2 border-[#e2d7f0] p-5 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white border-2 border-[#ddd6fe] flex items-center justify-center text-[#6d28d9]">
            <Target size={26} />
          </div>
          <h3 className="font-display text-lg font-extrabold text-[#2b1b4f]">{challenge.title}</h3>
          <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed">{challenge.description}</p>
          <div className="space-y-1.5 pt-1 text-right">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-[#6e6483]">التقدم اليوم</span>
              <span className="text-[#6d28d9]">{challenge.currentCount} / {challenge.targetCount}</span>
            </div>
            <ProgressBar value={progressPercent} color={progressPercent >= 100 ? 'linear-gradient(90deg,#16a34a,#0ea5a5)' : undefined} />
            <div className="text-[11px] font-bold text-[#857b98]">
              {claimed ? 'اكتمل التحدي واستُلمت مكافأته.' : ready ? '🎉 أكملت المطلوب! مكافأتك جاهزة للاستلام.' : `متبقٍ ${Math.max(0, challenge.targetCount - challenge.currentCount)} مطابقة صحيحة.`}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border-2 border-[#fde68a] bg-[#fffbeb] p-4">
          <div className="text-xs font-extrabold text-[#92400e] flex items-center gap-1.5 mb-2">
            <Gift size={15} /> مكافأة الإكمال
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-white/80 border border-[#fde68a] p-2.5">
              <div className="text-sm font-black text-[#b45309]">+{challenge.xpReward} XP</div>
              <div className="text-[10px] font-bold text-[#857b98]">نقاط خبرة</div>
            </div>
            <div className="rounded-xl bg-white/80 border border-[#fde68a] p-2.5">
              <div className="text-xs font-extrabold text-[#6d28d9] leading-snug">{challenge.frameReward || '—'}</div>
              <div className="text-[10px] font-bold text-[#857b98]">إطار أفاتار</div>
            </div>
          </div>
        </div>

        {claimed ? (
          <div className="rounded-2xl bg-[#f0fdf4] border-2 border-[#bbf7d0] py-3 px-4 text-center text-xs sm:text-sm font-extrabold text-[#166534] flex items-center justify-center gap-2">
            <CheckCircle2 size={17} /> تم إكمال تحدي اليوم واستلام مكافأته.
          </div>
        ) : ready ? (
          <button type="button" className="btn btn-gold btn-lg w-full" onClick={handleClaim} disabled={loading}>
            {loading ? <Spinner className="w-5 h-5" /> : `استلم المكافأة الآن (+${challenge.xpReward} XP)`}
          </button>
        ) : (
          <>
            <div className="text-center text-[11px] font-bold text-[#857b98]">يمكنك متابعة التقدم من أي مباراة (ضد البوت أو أونلاين).</div>
            <button type="button" className="btn btn-primary w-full" onClick={onClose}>
              العب الآن لمتابعة التحدي
            </button>
          </>
        )}
      </div>
    </Modal>
  );
};
