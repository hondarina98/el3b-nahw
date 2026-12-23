/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { UserProfile } from '../game/types';
import { soundManager } from '../utils/sound';

interface SeasonPassModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onUpdateProfile: (updated: Partial<UserProfile>) => void;
  onOpenShop: () => void;
}

interface SeasonTier {
  tier: number;
  xpRequired: number;
  freeReward: { title: string; icon: string; amount?: number; type: 'coins' | 'energy' | 'frame' };
  premiumReward: { title: string; icon: string; amount?: number; type: 'coins' | 'energy' | 'frame' | 'skin' };
}

const SEASON_TIERS: SeasonTier[] = [
  {
    tier: 1,
    xpRequired: 150,
    freeReward: { title: '100 عملة', icon: '🪙', amount: 100, type: 'coins' },
    premiumReward: { title: '300 عملة + إطار ذهبي', icon: '👑', amount: 300, type: 'coins' },
  },
  {
    tier: 2,
    xpRequired: 350,
    freeReward: { title: '+1 طاقة مباريات', icon: '⚡', amount: 1, type: 'energy' },
    premiumReward: { title: '+3 طاقة كاملة', icon: '⚡', amount: 3, type: 'energy' },
  },
  {
    tier: 3,
    xpRequired: 600,
    freeReward: { title: '150 عملة', icon: '🪙', amount: 150, type: 'coins' },
    premiumReward: { title: 'خلفية كروت المجرة', icon: '🌌', type: 'skin' },
  },
  {
    tier: 4,
    xpRequired: 900,
    freeReward: { title: 'إطار المتفوق', icon: '🎓', type: 'frame' },
    premiumReward: { title: '500 عملة ذهبية', icon: '💰', amount: 500, type: 'coins' },
  },
  {
    tier: 5,
    xpRequired: 1300,
    freeReward: { title: '200 عملة', icon: '🪙', amount: 200, type: 'coins' },
    premiumReward: { title: 'إطار سيبويه الأسطوري', icon: '🌟', type: 'frame' },
  },
  {
    tier: 6,
    xpRequired: 1800,
    freeReward: { title: '+2 طاقة مباريات', icon: '⚡', amount: 2, type: 'energy' },
    premiumReward: { title: 'خلفية الفينيق الناري', icon: '🔥', type: 'skin' },
  },
  {
    tier: 7,
    xpRequired: 2400,
    freeReward: { title: '300 عملة ذهبية', icon: '🪙', amount: 300, type: 'coins' },
    premiumReward: { title: '1,000 عملة + لقب ملك النحو', icon: '👑', amount: 1000, type: 'coins' },
  },
];

export const SeasonPassModal: React.FC<SeasonPassModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  onUpdateProfile,
  onOpenShop,
}) => {
  if (!isOpen) return null;

  const currentTier = userProfile.seasonPassTier || 1;
  const isPremiumUnlocked = userProfile.seasonPassPremium || userProfile.isPremium || !!userProfile.isAdmin;

  const handleClaimFree = (tierItem: SeasonTier) => {
    soundManager.playVictoryFanfare();
    if (tierItem.freeReward.type === 'coins' && tierItem.freeReward.amount) {
      onUpdateProfile({
        coins: (userProfile.coins || 0) + tierItem.freeReward.amount,
        seasonPassTier: Math.max(currentTier, tierItem.tier + 1),
      });
    } else if (tierItem.freeReward.type === 'energy' && tierItem.freeReward.amount) {
      onUpdateProfile({
        energy: {
          ...userProfile.energy,
          current: Math.min(5, (userProfile.energy?.current || 0) + tierItem.freeReward.amount),
        },
        seasonPassTier: Math.max(currentTier, tierItem.tier + 1),
      });
    } else {
      onUpdateProfile({ seasonPassTier: Math.max(currentTier, tierItem.tier + 1) });
    }
  };

  const handleClaimPremium = (tierItem: SeasonTier) => {
    if (!isPremiumUnlocked) {
      soundManager.playMatchError();
      onOpenShop();
      return;
    }
    soundManager.playVictoryFanfare();
    if (tierItem.premiumReward.type === 'coins' && tierItem.premiumReward.amount) {
      onUpdateProfile({
        coins: (userProfile.coins || 0) + tierItem.premiumReward.amount,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-3xl bg-slate-900 border-2 border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Banner */}
        <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-amber-900 p-5 text-white flex flex-col sm:flex-row items-center justify-between border-b border-purple-500/30 gap-4 shrink-0">
          <div className="flex items-center gap-3.5 text-center sm:text-right">
            <div className="w-14 h-14 rounded-2xl bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center text-3xl shadow">
              🏆
            </div>
            <div>
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h3 className="text-xl font-black">مسار الموسم: فرسان النحو (Season Pass)</h3>
                <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full">
                  الموسم 1
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-0.5">
                تقدم في المستويات واكسب العملات وتصميمات الكروت الحصرية
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isPremiumUnlocked && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShop();
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-500 hover:to-yellow-400 text-slate-950 font-black text-xs shadow-lg cursor-pointer transition-all animate-pulse"
              >
                فتح المسار الممتاز 👑
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold text-sm cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Tiers List */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-3 flex-1">
          {SEASON_TIERS.map((tierItem) => {
            const isUnlocked = userProfile.level >= tierItem.tier || (userProfile.xp || 0) >= tierItem.xpRequired;

            return (
              <div
                key={tierItem.tier}
                className={`p-3.5 rounded-2xl border-2 flex flex-col sm:flex-row items-center justify-between gap-3 transition-all ${
                  isUnlocked
                    ? 'bg-slate-800/90 border-purple-500/50 shadow-md'
                    : 'bg-slate-900/50 border-slate-800 opacity-70'
                }`}
              >
                {/* Level / Tier badge */}
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="w-10 h-10 rounded-xl bg-purple-950 border border-purple-400/50 flex flex-col items-center justify-center text-center shrink-0">
                    <span className="text-[9px] text-purple-300 font-bold leading-none">مستوى</span>
                    <span className="text-sm font-black text-white leading-none mt-0.5">{tierItem.tier}</span>
                  </div>
                  <div>
                    <span className="text-xs font-black text-white block">المرحلة {tierItem.tier}</span>
                    <span className="text-[10px] text-slate-400 font-mono">يتطلب {tierItem.xpRequired} XP</span>
                  </div>
                </div>

                {/* Free vs Premium Reward cards */}
                <div className="grid grid-cols-2 gap-2 flex-1 w-full max-w-md">
                  {/* Free Track Card */}
                  <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-700/80 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{tierItem.freeReward.icon}</span>
                      <div className="text-right">
                        <span className="text-[9px] text-slate-400 block font-bold">المسار المجاني</span>
                        <span className="text-xs font-black text-white">{tierItem.freeReward.title}</span>
                      </div>
                    </div>
                    {isUnlocked && (
                      <button
                        type="button"
                        onClick={() => handleClaimFree(tierItem)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer"
                      >
                        استلام
                      </button>
                    )}
                  </div>

                  {/* Premium Track Card */}
                  <div
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                      isPremiumUnlocked
                        ? 'bg-amber-950/40 border-amber-500/50'
                        : 'bg-slate-950/40 border-dashed border-amber-500/30'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{tierItem.premiumReward.icon}</span>
                      <div className="text-right">
                        <span className="text-[9px] text-amber-300 block font-bold">المسار الممتاز 👑</span>
                        <span className="text-xs font-black text-amber-200">{tierItem.premiumReward.title}</span>
                      </div>
                    </div>

                    {isPremiumUnlocked ? (
                      isUnlocked && (
                        <button
                          type="button"
                          onClick={() => handleClaimPremium(tierItem)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] cursor-pointer"
                        >
                          استلام
                        </button>
                      )
                    ) : (
                      <span className="text-[10px] text-amber-400 font-bold">🔒 VIP</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
};
