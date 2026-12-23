/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { MatchMistake } from '../game/types';

interface LearnFromMistakesModalProps {
  isOpen: boolean;
  onClose: () => void;
  mistakes: MatchMistake[];
}

export const LearnFromMistakesModal: React.FC<LearnFromMistakesModalProps> = ({
  isOpen,
  onClose,
  mistakes,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-xl bg-slate-900 border-2 border-indigo-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-800 via-blue-800 to-indigo-900 p-5 text-white flex items-center justify-between border-b border-indigo-500/30">
          <div className="flex items-center gap-3">
            <span className="text-3xl">📖</span>
            <div>
              <h3 className="text-xl font-black">تعلم من أخطائك النحوية</h3>
              <p className="text-xs text-indigo-200">مراجعة البطاقات مع التفسير العلمي المبسط</p>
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
        <div className="p-5 overflow-y-auto no-scrollbar space-y-4 flex-1">
          {mistakes.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <span className="text-6xl">🌟</span>
              <h4 className="text-lg font-black text-white">ما شاء الله! لا توجد أخطاء في هذه المباراة!</h4>
              <p className="text-sm text-slate-400">
                لقد طابقت جميع الكروت بدقة نحوية فائقة، استمر على هذا المستوى المميز!
              </p>
            </div>
          ) : (
            <>
              <div className="bg-amber-950/40 border border-amber-600/40 rounded-2xl p-3 text-xs text-amber-200 flex items-center gap-2">
                <span>💡</span>
                <span>
                  تم تسجيل {mistakes.length} محاولات تحتاج إلى تثبيت القاعدة. راجع الشرح التالي لتحسين أدائك:
                </span>
              </div>

              {mistakes.map((m, idx) => (
                <div
                  key={`${m.word.id}_${idx}`}
                  className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
                    <span className="text-base font-black text-white">{m.word.text}</span>
                    <span className="text-xs bg-red-950/60 text-red-400 border border-red-800 px-2.5 py-0.5 rounded-full font-bold">
                      محاولة غير صحيحة
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
                      <span className="text-slate-400 block mb-0.5">الشكل الذي اخترته:</span>
                      <span className="font-bold text-red-400">{m.attemptedShape.label}</span>
                    </div>
                    <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
                      <span className="text-slate-400 block mb-0.5">الشكل الصحيح المطلوب:</span>
                      <span className="font-bold text-emerald-400">{m.correctShapeName}</span>
                    </div>
                  </div>

                  <div className="bg-indigo-950/50 border border-indigo-500/30 rounded-xl p-3 text-xs text-indigo-100">
                    <div className="font-black text-indigo-300 mb-1 flex items-center gap-1.5">
                      <span>🔍</span>
                      <span>القاعدة النحوية:</span>
                    </div>
                    <p className="leading-relaxed">{m.explanation || m.word.explanation}</p>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/80">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
          >
            فهمت القاعدة وسأطبقها الآن ✓
          </button>
        </div>
      </motion.div>
    </div>
  );
};
