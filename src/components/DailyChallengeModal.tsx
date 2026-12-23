/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { DailyChallenge } from '../game/types';
import { soundManager } from '../utils/sound';

interface DailyChallengeModalProps {
  isOpen: boolean;
  onClose: () => void;
  challenge: DailyChallenge;
  onClaimReward: () => void;
}

export const DailyChallengeModal: React.FC<DailyChallengeModalProps> = ({
  isOpen,
  onClose,
  challenge,
  onClaimReward,
}) => {
  if (!isOpen) return null;

  const progressPercent = Math.min(100, Math.round((challenge.currentCount / challenge.targetCount) * 100));
  const isReadyToClaim = challenge.currentCount >= challenge.targetCount && !challenge.completed;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-md bg-slate-900 border-2 border-amber-500/50 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 p-5 text-white flex items-center justify-between border-b border-amber-400/30">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🎯</span>
            <div>
              <h3 className="text-xl font-black">التحدي النحوي اليومي</h3>
              <p className="text-xs text-amber-100">يتجدد يومياً في منتصف الليل</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          <div className="bg-slate-800/80 p-5 rounded-2xl border border-slate-700 text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-3xl shadow-inner">
              ⚡
            </div>
            <h4 className="text-lg font-black text-white">{challenge.title}</h4>
            <p className="text-sm text-slate-300">{challenge.description}</p>

            {/* Dynamic Animated Progress Bar */}
            <div className="space-y-2 pt-2">
              <div className="flex justify-between items-center text-xs font-bold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping inline-block" />
                  <span>التقدم المحرز اليوم:</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-amber-400 text-sm font-black">{challenge.currentCount} / {challenge.targetCount}</span>
                  <span className="text-[11px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded-md font-bold">
                    {progressPercent}%
                  </span>
                </div>
              </div>
              <div className="relative w-full h-4 bg-slate-950 rounded-full overflow-hidden p-0.5 border-2 border-slate-700 shadow-inner">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                  className={`h-full rounded-full transition-all duration-500 relative ${
                    progressPercent >= 100
                      ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300 shadow-lg shadow-emerald-500/50'
                      : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 shadow-lg shadow-amber-500/40'
                  }`}
                >
                  <div className="absolute inset-0 bg-white/20 animate-pulse rounded-full" />
                </motion.div>
              </div>
              {challenge.currentCount < challenge.targetCount ? (
                <div className="text-[11px] text-slate-400 text-right flex items-center justify-between pt-0.5">
                  <span>متبقي: <strong className="text-amber-300">{challenge.targetCount - challenge.currentCount}</strong> مطابقة صحيحة</span>
                  <span className="text-purple-300 font-medium">⚡ يتحدث فورياً داخل المباراة</span>
                </div>
              ) : (
                <div className="text-[11px] text-emerald-400 font-bold text-center pt-0.5 animate-bounce">
                  🎉 اكتمل التحدي! يمكنك الآن استلام مكافأتك
                </div>
              )}
            </div>
          </div>

          {/* Rewards Card */}
          <div className="bg-gradient-to-r from-purple-950/60 to-slate-800/80 p-4 rounded-2xl border border-purple-500/30">
            <h5 className="text-xs font-black text-purple-300 mb-2.5 flex items-center gap-1.5">
              <span>🎁</span>
              <span>المكافآت عند الإكمال:</span>
            </h5>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-700">
                <span className="text-xl">✨</span>
                <div className="text-sm font-black text-amber-400">+{challenge.xpReward} XP</div>
                <div className="text-[10px] text-slate-400">نقاط خبرة إضافية</div>
              </div>
              {challenge.frameReward && (
                <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-700">
                  <span className="text-xl">🖼️</span>
                  <div className="text-xs font-bold text-purple-300 line-clamp-1">{challenge.frameReward}</div>
                  <div className="text-[10px] text-slate-400">إطار أفاتار فريد</div>
                </div>
              )}
            </div>
          </div>

          {/* Action Button */}
          {challenge.completed ? (
            <div className="bg-emerald-950/60 border border-emerald-500 text-emerald-300 text-center py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2">
              <span>✓</span>
              <span>تم إكمال تحدي اليوم واستلام المكافأة! أحسنت!</span>
            </div>
          ) : isReadyToClaim ? (
            <button
              type="button"
              onClick={() => {
                onClaimReward();
                soundManager.playMatchSuccess();
              }}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-600 hover:to-yellow-500 text-slate-950 font-black text-base shadow-xl shadow-amber-500/30 transition-all cursor-pointer animate-pulse"
            >
              استلم المكافأة الآن (+{challenge.xpReward} XP) 🎁
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
            >
              إلى اللوحة لمطابقة الكروت 🚀
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
