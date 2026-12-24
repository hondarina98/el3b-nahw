/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BookOpen } from 'lucide-react';
import { MatchMistake } from '../game/types';
import { Modal, EmptyState, Alert } from './ui/Primitives';
import { ShapeGlyph } from './CardViews';
import { shapeForCategory } from '../game/helpers';

interface LearnFromMistakesModalProps {
  isOpen: boolean;
  onClose: () => void;
  mistakes: MatchMistake[];
}

export const LearnFromMistakesModal: React.FC<LearnFromMistakesModalProps> = ({ isOpen, onClose, mistakes }) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title="تعلّم من أخطائك"
    subtitle="لكل خطأ سبب نحوي واضح؛ راجعه لتثبيت القاعدة."
    icon={<BookOpen size={22} />}
    size="lg"
    zIndex={85}
  >
    {mistakes.length === 0 ? (
      <EmptyState icon="🌟" title="لا توجد أخطاء في هذه المباراة" description="لقد طابقت جميع البطاقات بدقة نحوية عالية. استمر!" />
    ) : (
      <div className="space-y-3">
        <Alert type="info">سجّلنا {mistakes.length} محاولة تحتاج إلى مراجعة. اقرأ سبب التصنيف الصحيح لكل كلمة.</Alert>
        {mistakes.map((m, idx) => (
          <div key={`${m.word.id}_${idx}`} className="rounded-3xl border-2 border-[#eee5f8] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#f1eaf9] pb-2.5">
              <span className="text-base font-black text-[#2b1b4f]">{m.word.text}</span>
              <span className="chip bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]">محاولة غير صحيحة</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded-2xl bg-[#fef2f2] border border-[#fecaca] p-3">
                <div className="text-[10px] font-bold text-[#857b98] mb-1">الشكل الذي اخترته</div>
                <div className="flex items-center gap-2 font-extrabold text-[#b91c1c]">
                  <ShapeGlyph shape={m.attemptedShape.shape} className="w-6 h-6 shrink-0" />
                  {m.attemptedShape.label}
                </div>
              </div>
              <div className="rounded-2xl bg-[#f0fdf4] border border-[#bbf7d0] p-3">
                <div className="text-[10px] font-bold text-[#857b98] mb-1">الشكل الصحيح</div>
                <div className="flex items-center gap-2 font-extrabold text-[#166534]">
                  <ShapeGlyph shape={shapeForCategory(m.correctCategory)} className="w-6 h-6 shrink-0" />
                  {m.correctShapeName}
                </div>
              </div>
            </div>
            <div className="rounded-2xl bg-[#f5f0ff] border border-[#e2d7f0] p-3 text-xs leading-relaxed text-[#3b2a63] font-semibold">
              <div className="font-extrabold text-[#5b21b6] mb-1">القاعدة النحوية</div>
              {m.explanation || m.word.explanation}
            </div>
          </div>
        ))}
      </div>
    )}
  </Modal>
);
