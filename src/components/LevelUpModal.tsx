/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';

interface LevelUpModalProps {
  isOpen: boolean;
  newLevel: number;
  bonusCoins?: number;
  onClose: () => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  isOpen,
  newLevel,
  bonusCoins = 150,
  onClose,
}) => {
  useEffect(() => {
    if (isOpen) {
      soundManager.playVictoryFanfare();
      triggerHaptic('success');

      // Double confetti cannon blast
      confetti({
        particleCount: 100,
        spread: 90,
        origin: { y: 0.5 },
        colors: ['#F59E0B', '#10B981', '#6366F1', '#EC4899', '#3B82F6'],
      });

      const timer1 = setTimeout(() => {
        confetti({
          particleCount: 60,
          angle: 60,
          spread: 60,
          origin: { x: 0, y: 0.6 },
        });
      }, 250);

      const timer2 = setTimeout(() => {
        confetti({
          particleCount: 60,
          angle: 120,
          spread: 60,
          origin: { x: 1, y: 0.6 },
        });
      }, 450);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isLevel7Unlocked = newLevel >= 7;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
        <motion.div
          initial={{ scale: 0.5, opacity: 0, y: 40 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.7, opacity: 0, y: 40 }}
          transition={{ type: 'spring', damping: 18, stiffness: 220 }}
          className="relative w-full max-w-md bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-950 border-2 border-amber-400 rounded-3xl p-6 sm:p-8 text-center shadow-2xl shadow-amber-500/20 overflow-hidden"
        >
          {/* Animated decorative glow */}
          <div className="absolute -top-24 -left-24 w-48 h-48 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

          {/* Celebratory Badge */}
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 12, delay: 0.1 }}
            className="w-24 h-24 mx-auto rounded-3xl bg-gradient-to-tr from-amber-500 via-yellow-400 to-amber-300 p-1 shadow-2xl shadow-amber-500/50 flex items-center justify-center mb-4"
          >
            <div className="w-full h-full rounded-2xl bg-slate-950 flex flex-col items-center justify-center">
              <span className="text-3xl">⭐</span>
              <span className="text-[11px] font-black text-amber-300 uppercase tracking-wider">LEVEL UP</span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="space-y-2"
          >
            <span className="inline-block px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-black">
              🎉 ترقية استثنائية!
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-white">
              المستوى <span className="text-amber-400 font-mono">{newLevel}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-bold leading-relaxed">
              تهانينا يا بطل النحو! لقد أثبت براعتك في تمييز الكلمات والجمل والإعراب.
            </p>
          </motion.div>

          {/* Rewards showcase */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 }}
            className="my-5 p-4 rounded-2xl bg-slate-900/80 border border-slate-700/80 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400">مكافأة الارتقاء:</span>
              <span className="text-sm font-black text-amber-300 flex items-center gap-1.5 font-mono">
                <span>+{bonusCoins}</span>
                <span>🪙 عملة ذهبية</span>
              </span>
            </div>

            {isLevel7Unlocked ? (
              <div className="p-3 rounded-xl bg-gradient-to-r from-emerald-950/80 to-teal-950/80 border border-emerald-500/50 text-right">
                <div className="flex items-center gap-2 text-emerald-400 font-black text-xs">
                  <span>🔓</span>
                  <span>تم فتح طور المنافسة المباشرة أونلاين!</span>
                </div>
                <p className="text-[11px] text-emerald-200/90 mt-1 font-bold">
                  أصبحت الآن مؤهلاً للعب 1v1 ضد لاعبين حقيقيين وإنشاء غرف خاصة بعد وصولك للمستوى 7.
                </p>
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700 text-xs text-slate-400 text-right">
                🎯 تبقّى لك <span className="text-amber-300 font-black font-mono">{Math.max(1, 7 - newLevel)}</span> مستويات لفتح طور اللعب ضد لاعبين حقيقيين (مستوى 7).
              </div>
            )}
          </motion.div>

          {/* Dismiss button */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 hover:from-amber-300 text-slate-950 font-black text-sm shadow-xl shadow-amber-500/30 cursor-pointer transition-all"
          >
            متابعة اللعب والتألق 🚀
          </motion.button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
