/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import { Star, Users } from 'lucide-react';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';
import { Modal } from './ui/Primitives';

interface LevelUpModalProps {
  isOpen: boolean;
  newLevel: number;
  onClose: () => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({ isOpen, newLevel, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    soundManager.playVictoryFanfare();
    triggerHaptic('success');
    confetti({ particleCount: 80, spread: 85, origin: { y: 0.5 }, colors: ['#f5b324', '#6d28d9', '#0ea5a5', '#d9368f'] });
    const t = setTimeout(() => confetti({ particleCount: 45, angle: 60, spread: 55, origin: { x: 0, y: 0.7 } }), 250);
    return () => clearTimeout(t);
  }, [isOpen]);

  const onlineUnlocked = newLevel >= 7;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" closable>
      <div className="text-center space-y-4 py-1">
        <motion.div
          initial={{ scale: 0, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', damping: 12 }}
          className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-tr from-[#f5b324] to-[#fde68a] border-2 border-[#d9970f] flex items-center justify-center shadow-lg"
        >
          <Star size={36} className="text-[#78350f]" fill="#78350f" />
        </motion.div>
        <div>
          <span className="chip bg-[#fef3c7] text-[#92400e] border border-[#fde68a]">🎉 ترقية جديدة</span>
          <h2 className="font-display text-3xl font-extrabold text-[#2b1b4f] mt-2">
            المستوى <span className="text-[#6d28d9]">{newLevel}</span>
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed mt-1">
            استمر في المطابقة الدقيقة؛ كل مستوى يقرّبك من إتقان النحو.
          </p>
        </div>
        {onlineUnlocked ? (
          <div className="rounded-2xl border-2 border-[#bbf7d0] bg-[#f0fdf4] p-3 text-right">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#166534]"><Users size={16} /> فتحت اللعب أونلاين!</div>
            <p className="text-[11px] font-bold text-[#166534]/80 mt-1 leading-relaxed">يمكنك الآن إنشاء غرف خاصة والبحث عن خصم حقيقي من «العب الآن».</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#ddd6fe] bg-[#f5f0ff] p-3 text-xs font-bold text-[#5b21b6]">
            متبقٍ {Math.max(0, 7 - newLevel)} مستويات لفتح اللعب أونلاين مع لاعبين حقيقيين.
          </div>
        )}
        <button type="button" className="btn btn-primary w-full" onClick={onClose}>
          متابعة اللعب
        </button>
      </div>
    </Modal>
  );
};
