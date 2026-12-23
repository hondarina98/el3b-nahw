/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';

export type RewardType = 'double_xp' | 'energy' | 'coins';

interface RewardedAdModalProps {
  isOpen: boolean;
  onClose: () => void;
  rewardType: RewardType;
  onRewardGranted: (rewardType: RewardType) => void;
  customAdUnitId?: string;
}

/**
 * DEFAULT ADMOB TEST AD UNIT ID (Android Rewarded Video)
 * Developers can replace this via .env: VITE_ADMOB_REWARDED_AD_UNIT_ID
 *
 * In React Native with react-native-google-mobile-ads:
 * ```ts
 * import { RewardedAd, RewardedAdEventType, TestIds } from 'react-native-google-mobile-ads';
 * const adUnitId = process.env.ADMOB_REWARDED_AD_UNIT_ID || TestIds.REWARDED;
 * const rewarded = RewardedAd.createForAdRequest(adUnitId, { requestNonPersonalizedAdsOnly: true });
 * rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, reward => {
 *   onRewardGranted(rewardType);
 * });
 * rewarded.load();
 * ```
 */
const DEFAULT_TEST_AD_UNIT_ID = 'ca-app-pub-3940256099942544/5224354917';

export const RewardedAdModal: React.FC<RewardedAdModalProps> = ({
  isOpen,
  onClose,
  rewardType,
  onRewardGranted,
  customAdUnitId,
}) => {
  const [secondsRemaining, setSecondsRemaining] = useState<number>(5);
  const [rewardGranted, setRewardGranted] = useState<boolean>(false);

  const adUnitId =
    customAdUnitId ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_ADMOB_REWARDED_AD_UNIT_ID) ||
    DEFAULT_TEST_AD_UNIT_ID;

  useEffect(() => {
    if (!isOpen) {
      setSecondsRemaining(5);
      setRewardGranted(false);
      return;
    }

    setSecondsRemaining(5);
    setRewardGranted(false);

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setRewardGranted(true);
          soundManager.playVictoryFanfare();
          triggerHaptic('success');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const rewardTitles: Record<RewardType, { title: string; icon: string; value: string }> = {
    double_xp: { title: 'مضاعفة نقاط الخبرة (XP x2)', icon: '⭐', value: 'مضاعفة نقاط آخر مباراة' },
    energy: { title: 'شحن تذكرة طاقة إضافية', icon: '⚡', value: '+1 طاقة مباريات' },
    coins: { title: 'مكافأة العملات الذهبية', icon: '🪙', value: '+100 عملة ذهبية' },
  };

  const handleClaim = () => {
    triggerHaptic('success');
    onRewardGranted(rewardType);
    onClose();
  };

  const currentReward = rewardTitles[rewardType];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/95 backdrop-blur-lg">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="w-full max-w-md bg-slate-900 border-2 border-amber-500/50 rounded-3xl p-6 text-center shadow-2xl space-y-4 overflow-hidden"
      >
        {/* Google AdMob Badge & Configured Ad Unit */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
              Ad
            </span>
            <span className="text-xs text-slate-300 font-bold">Google AdMob Rewarded</span>
          </div>

          <div className="bg-slate-800 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold text-amber-300">
            {secondsRemaining > 0 ? `تخطي خلال: ${secondsRemaining} ث` : 'المكافأة جاهزة ✓'}
          </div>
        </div>

        {/* Ad Video Visual Canvas */}
        <div className="relative w-full h-44 bg-gradient-to-tr from-purple-950 via-slate-900 to-indigo-950 rounded-2xl border-2 border-purple-500/40 flex flex-col items-center justify-center p-4 overflow-hidden shadow-inner">
          <motion.div
            animate={{ scale: [1, 1.1, 1], rotate: [0, -4, 4, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="w-14 h-14 rounded-2xl bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-3xl shadow-xl mb-1.5"
          >
            {currentReward.icon}
          </motion.div>

          <span className="text-sm font-black text-white">{currentReward.title}</span>
          <span className="text-xs text-amber-300 font-bold mt-0.5">{currentReward.value}</span>

          {/* Progress bar countdown */}
          <div className="absolute bottom-0 inset-x-0 h-1.5 bg-slate-800">
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: rewardGranted ? '100%' : `${((5 - secondsRemaining) / 5) * 100}%` }}
              className="h-full bg-gradient-to-r from-amber-500 to-emerald-400"
            />
          </div>
        </div>

        {/* Ad Unit Details */}
        <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-[10px] text-slate-400 font-mono flex items-center justify-between">
          <span className="text-slate-500 font-sans font-bold">معرّف الإعلان:</span>
          <span className="truncate max-w-[200px]" title={adUnitId}>{adUnitId}</span>
        </div>

        {/* Claim / Skip Action */}
        <div className="pt-1">
          {rewardGranted ? (
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={handleClaim}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black text-sm shadow-xl shadow-emerald-500/30 cursor-pointer animate-pulse transition-all"
            >
              استلام المكافأة الآن 🎉
            </motion.button>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                disabled
                className="w-full py-3 rounded-2xl bg-slate-800 text-slate-500 font-black text-xs cursor-not-allowed border border-slate-700"
              >
                شاهد الفيديو لاكتمال المكافأة ({secondsRemaining} ث)...
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onClose();
                }}
                className="text-xs text-slate-500 hover:text-slate-400 underline cursor-pointer"
              >
                إغلاق والتراجع عن المكافأة
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
