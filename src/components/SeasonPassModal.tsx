/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Trophy, Crown, Check, Lock as LockIcon, RefreshCw } from 'lucide-react';
import { UserProfile } from '../game/types';
import { SEASON_TIERS, SeasonTier } from '../game/data';
import { calculateLevelAndXP } from '../game/rules';
import { apiRequest, ApiError } from '../api/client';
import { Modal, Alert, Spinner, ProgressBar } from './ui/Primitives';
import { soundManager } from '../utils/sound';

interface SeasonPassModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onOpenShop: () => void;
}

export const SeasonPassModal: React.FC<SeasonPassModalProps> = ({ isOpen, onClose, userProfile, onUserUpdated, onOpenShop }) => {
  const [tiers, setTiers] = useState<SeasonTier[]>(SEASON_TIERS);
  const [claims, setClaims] = useState<{ free: number[]; premium: number[] }>({
    free: userProfile.seasonClaims?.free || [],
    premium: userProfile.seasonClaims?.premium || [],
  });
  const [premiumUnlocked, setPremiumUnlocked] = useState(!!(userProfile.seasonPassPremium || userProfile.isPremium || userProfile.isAdmin));
  const [level, setLevel] = useState(userProfile.level);
  const [xp, setXp] = useState(userProfile.xp);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; tiers: SeasonTier[]; claims: { free: number[]; premium: number[] }; premiumUnlocked: boolean; level: number; xp: number }>('/api/season');
      setTiers(res.tiers || SEASON_TIERS);
      setClaims({ free: res.claims?.free || [], premium: res.claims?.premium || [] });
      setPremiumUnlocked(!!res.premiumUnlocked);
      setLevel(res.level || 1);
      setXp(res.xp || 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل بيانات مسار الموسم.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setToast(null);
      setClaims({ free: userProfile.seasonClaims?.free || [], premium: userProfile.seasonClaims?.premium || [] });
      setPremiumUnlocked(!!(userProfile.seasonPassPremium || userProfile.isPremium || userProfile.isAdmin));
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleClaim = async (tier: SeasonTier, track: 'free' | 'premium') => {
    setError(null);
    setBusyKey(`${tier.tier}:${track}`);
    try {
      const res = await apiRequest<{ success: boolean; user: UserProfile; message: string }>('/api/season/claim', {
        method: 'POST',
        body: JSON.stringify({ tier: tier.tier, track }),
      });
      onUserUpdated(res.user);
      setClaims({ free: res.user.seasonClaims?.free || [], premium: res.user.seasonClaims?.premium || [] });
      setLevel(res.user.level);
      setXp(res.user.xp);
      soundManager.playVictoryFanfare();
      setToast(res.message || 'تم استلام المكافأة.');
    } catch (err) {
      soundManager.playMatchError();
      setError(err instanceof ApiError ? err.message : 'تعذر استلام المكافأة.');
    } finally {
      setBusyKey(null);
    }
  };

  const levelData = calculateLevelAndXP(xp || 0);
  const nextTier = tiers.find((t) => (xp || 0) < t.xpRequired);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="مسار الموسم — فرسان النحو"
      subtitle="مكافآت لكل مرحلة: مسار مجاني ومسار ممتاز. كل مكافأة تُستلم مرة واحدة على الخادم."
      icon={<Trophy size={22} className="text-[#d9970f]" />}
      size="xl"
    >
      <div className="space-y-4">
        {error && <Alert type="error">{error}</Alert>}
        {toast && <Alert type="success">{toast}</Alert>}

        <div className="rounded-3xl border-2 border-[#ddd6fe] bg-gradient-to-l from-[#f5f0ff] to-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-white border-2 border-[#c4b5fd] flex items-center justify-center text-2xl shrink-0">🏆</div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#2b1b4f]">المستوى {levelData.level} • {xp} XP</div>
              <div className="text-[11px] font-bold text-[#6e6483]">
                {nextTier ? `المرحلة التالية: ${nextTier.tier} عند ${nextTier.xpRequired} XP` : 'وصلت إلى أعلى مرحلة في هذا الموسم!'}
              </div>
              <div className="mt-1.5 max-w-[260px]">
                <ProgressBar value={levelData.progressPercent} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {premiumUnlocked ? (
              <span className="chip bg-[#fef3c7] text-[#92400e] border border-[#fde68a]"><Crown size={13} /> المسار الممتاز مفعّل</span>
            ) : (
              <button type="button" className="btn btn-gold btn-sm" onClick={() => { onClose(); onOpenShop(); }}>
                <Crown size={15} /> فتح المسار الممتاز
              </button>
            )}
            <button type="button" className="icon-btn !w-9 !h-9" onClick={load} aria-label="تحديث" title="تحديث">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {loading && tiers.length === 0 ? (
          <div className="py-8 flex justify-center"><Spinner className="w-7 h-7" /></div>
        ) : (
          <div className="space-y-2.5">
            {tiers.map((tier) => {
              const unlocked = level >= tier.tier || (xp || 0) >= tier.xpRequired;
              const freeClaimed = (claims.free || []).includes(tier.tier);
              const premiumClaimed = (claims.premium || []).includes(tier.tier);
              return (
                <div key={tier.tier} className={`rounded-3xl border-2 p-3 sm:p-4 ${unlocked ? 'border-[#e2d7f0] bg-white' : 'border-[#f1eaf9] bg-[#faf7ff] opacity-80'}`}>
                  <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                    <div className="flex items-center gap-3 lg:w-[190px] shrink-0">
                      <div className={`w-11 h-11 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0 ${unlocked ? 'bg-[#f5f0ff] border-[#c4b5fd] text-[#5b21b6]' : 'bg-[#f3f0f7] border-[#e9e2f2] text-[#857b98]'}`}>
                        <span className="text-[8px] font-bold leading-none">مرحلة</span>
                        <span className="text-base font-black leading-none">{tier.tier}</span>
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-[#2b1b4f]">المرحلة {tier.tier}</div>
                        <div className="text-[11px] font-bold text-[#857b98]">تتطلب {tier.xpRequired} XP أو المستوى {tier.tier}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                      {/* Free */}
                      <div className="rounded-2xl border border-[#eee5f8] bg-[#faf7ff] p-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xl shrink-0">{tier.freeReward.icon}</span>
                          <div className="min-w-0">
                            <div className="text-[9px] font-extrabold text-[#857b98]">المسار المجاني</div>
                            <div className="text-xs font-extrabold text-[#2b1b4f] leading-snug">{tier.freeReward.title}</div>
                          </div>
                        </div>
                        {freeClaimed ? (
                          <span className="chip bg-[#dcfce7] text-[#166534] border border-[#bbf7d0] shrink-0"><Check size={11} /> تم</span>
                        ) : unlocked ? (
                          <button type="button" className="btn btn-teal btn-sm shrink-0" disabled={busyKey === `${tier.tier}:free`} onClick={() => handleClaim(tier, 'free')}>
                            {busyKey === `${tier.tier}:free` ? <Spinner className="w-4 h-4 !text-white" /> : 'استلام'}
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-[#857b98] shrink-0 inline-flex items-center gap-1"><LockIcon size={11} /> مغلق</span>
                        )}
                      </div>

                      {/* Premium */}
                      <div className={`rounded-2xl border p-2.5 flex items-center justify-between gap-2 ${premiumUnlocked ? 'border-[#fde68a] bg-[#fffbeb]' : 'border-dashed border-[#fde68a] bg-[#fffdf7]'}`}>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xl shrink-0">{tier.premiumReward.icon}</span>
                          <div className="min-w-0">
                            <div className="text-[9px] font-extrabold text-[#b45309]">المسار الممتاز 👑</div>
                            <div className="text-xs font-extrabold text-[#78350f] leading-snug">{tier.premiumReward.title}</div>
                          </div>
                        </div>
                        {premiumClaimed ? (
                          <span className="chip bg-[#dcfce7] text-[#166534] border border-[#bbf7d0] shrink-0"><Check size={11} /> تم</span>
                        ) : !premiumUnlocked ? (
                          <span className="text-[10px] font-bold text-[#b45309] shrink-0">VIP</span>
                        ) : unlocked ? (
                          <button type="button" className="btn btn-gold btn-sm !shadow-none shrink-0" disabled={busyKey === `${tier.tier}:premium`} onClick={() => handleClaim(tier, 'premium')}>
                            {busyKey === `${tier.tier}:premium` ? <Spinner className="w-4 h-4" /> : 'استلام'}
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-[#b45309] shrink-0 inline-flex items-center gap-1"><LockIcon size={11} /> مغلق</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
};
