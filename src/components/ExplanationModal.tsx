/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { BookOpen, GraduationCap, Crown, Bomb, CloudFog, Zap, Trophy, PlayCircle, Users } from 'lucide-react';
import { Modal } from './ui/Primitives';
import { CATEGORY_META, LEARNING_MODULES } from '../game/data';
import { GrammarCategory, ShapeCard, WordCard } from '../game/types';
import { ShapeGlyph, WordCardView, ShapeCardView } from './CardViews';

interface ExplanationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartPractice?: (category: GrammarCategory | null) => void;
  initialTab?: 'types' | 'game' | 'special' | 'features' | 'modes';
  inline?: boolean;
}

const SAMPLE_WORDS: Record<GrammarCategory, WordCard> = {
  noun: { id: 's_noun', category: 'noun', text: 'المَدْرَسَةُ', subText: '(مدرسة)', explanation: '' },
  verb: { id: 's_verb', category: 'verb', text: 'يَكْتُبُ', subText: '(كتب)', explanation: '' },
  particle: { id: 's_particle', category: 'particle', text: 'مِنْ', subText: '(حرف جر)', explanation: '' },
  nominal_sentence: { id: 's_nominal', category: 'nominal_sentence', text: 'العِلْمُ نُورٌ', subText: '(مبتدأ وخبر)', explanation: '' },
  verbal_sentence: { id: 's_verbal', category: 'verbal_sentence', text: 'تَقْرَأُ مَرْيَمُ القُرْآنَ', subText: '(فعل وفاعل ومفعول)', explanation: '' },
};

const SAMPLE_SHAPES: Record<GrammarCategory, ShapeCard> = {
  noun: { id: 'sh_noun', shape: 'small_triangle', label: 'اسم', color: '#E23D3D' },
  verb: { id: 'sh_verb', shape: 'small_circle', label: 'فعل', color: '#F5A623' },
  particle: { id: 'sh_particle', shape: 'square', label: 'حرف', color: '#4F7DE0' },
  nominal_sentence: { id: 'sh_nominal', shape: 'big_triangle', label: 'جملة اسمية', color: '#C92A2A' },
  verbal_sentence: { id: 'sh_verbal', shape: 'big_circle', label: 'جملة فعلية', color: '#D97706' },
};

export const ExplanationModal: React.FC<ExplanationModalProps> = ({ isOpen, onClose, onStartPractice, initialTab = 'game', inline = false }) => {
  const [tab, setTab] = useState<'game' | 'types' | 'special' | 'features' | 'modes'>(initialTab);

  const tabs: Array<{ id: typeof tab; title: string; icon: React.ReactNode }> = [
    { id: 'game', title: 'قواعد اللعب', icon: <BookOpen size={14} /> },
    { id: 'types', title: 'الأنواع الخمسة', icon: <GraduationCap size={14} /> },
    { id: 'special', title: 'الملك والوزير', icon: <Crown size={14} /> },
    { id: 'features', title: 'الميزات الخاصة', icon: <Zap size={14} /> },
    { id: 'modes', title: 'الأوضاع والمكافآت', icon: <Trophy size={14} /> },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="دليل اللعب ومسار التعلّم"
      subtitle="كل ما تحتاجه للعب بثقة: القواعد، الأنواع النحوية، البطاقات الخاصة، والأوضاع."
      icon={<BookOpen size={22} />}
      size="lg"
      inline={inline}
      closable={!inline}
      closeOnBackdrop={!inline}
    >
      <div className="space-y-4">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-[#f5f0fb] rounded-2xl" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition-all ${
                tab === t.id ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#6e6483] hover:text-[#2b1b4f]'
              }`}
            >
              {t.icon} {t.title}
            </button>
          ))}
        </div>

        {tab === 'game' && (
          <div className="space-y-3">
            <div className="rounded-3xl border-2 border-[#ddd6fe] bg-[#faf7ff] p-4 space-y-2.5">
              <h3 className="font-display text-lg font-extrabold text-[#2b1b4f]">كيف تلعب؟</h3>
              <ol className="space-y-2 text-xs sm:text-sm font-semibold text-[#4b3f68] leading-relaxed list-decimal pr-5">
                <li>تظهر <strong>8 بطاقات كلمات وجمل</strong> على الأرض، و4 بطاقات أشكال في يدك.</li>
                <li>اختر بطاقة شكل من يدك ثم انقر الكلمة التي يطابق شكلها نوعها النحوي.</li>
                <li>المطابقة الصحيحة تضيف الكارت إلى كروت الكلمات المحصودة، وتُحسب النقاط في نهاية المباراة (كلمة = نقطة).</li>
                <li>إذا أفرغت الأرض كلها تنزل دفعة جديدة من 8 بطاقات كلمات؛ الكلمات والجمل <strong>تتدفق بلا توقف</strong> ولا تتكرر حتى تُستهلك كل البطاقات المتاحة.</li>
                <li>إذا لم يكن في يدك أي شكل مطابق على الأرض تسحب بطاقة واحدة من بنك الأشكال؛ إن طابقت الأرض تلعبها، وإلا ينتقل الدور. (الجوكر يطابق أي كارت، فلا تسحب وهو في يدك).</li>
                <li>عند إفراغ يدك تسحب 4 بطاقات جديدة. تنتهي المباراة عند نفاد بنك الأشكال وتعذّر اللعب، وتُحسب النقاط: الجوكر الذهبي بكلمتين (+2) وكل جوكر فضي بكلمة (+1). عند تعادل النقاط يفوز صاحب أشكال اليد الأقل، وإن تساوى العدد فالنتيجة تعادل.</li>
              </ol>
            </div>
            <div className="flex flex-wrap gap-2">
              {onStartPractice && (
                <button type="button" className="btn btn-primary" onClick={() => onStartPractice(null)}>
                  <PlayCircle size={18} /> ابدأ التدريب الموجّه (بلا طاقة)
                </button>
              )}
            </div>
          </div>
        )}

        {tab === 'types' && (
          <div className="space-y-3">
            {LEARNING_MODULES.map((m) => (
              <div key={m.id} className="rounded-3xl border-2 border-[#eee5f8] bg-white p-3.5 sm:p-4">
                <div className="flex flex-col sm:flex-row gap-3.5 sm:items-center">
                  <div className="flex items-center gap-2.5 sm:w-[220px] shrink-0">
                    <div className="w-[62px] shrink-0">
                      <ShapeCardView card={SAMPLE_SHAPES[m.id]} size="auto" disabled />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base font-extrabold text-[#2b1b4f]">{m.label}</div>
                      <div className="text-[11px] font-bold text-[#857b98]">{m.shapeLabel}</div>
                    </div>
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-xs sm:text-[13px] font-semibold text-[#4b3f68] leading-relaxed">{m.rule}</p>
                    <div className="flex items-start gap-2.5">
                      <div className="w-[78px] shrink-0">
                        <WordCardView card={SAMPLE_WORDS[m.id]} size="auto" disabled />
                      </div>
                      <div className="text-[11px] font-bold text-[#6e6483] leading-relaxed space-y-1">
                        <div><span className="text-[#6d28d9]">أمثلة:</span> {m.examples.join(' • ')}</div>
                        <div className="rounded-xl bg-[#f5f0ff] border border-[#e2d7f0] px-2.5 py-1.5 text-[#4c1d95]">💡 {m.tip}</div>
                      </div>
                    </div>
                    {onStartPractice && (
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => onStartPractice(m.id)}>
                        <PlayCircle size={15} /> تدرّب على {m.label}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'special' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-3xl border-2 border-[#fde68a] bg-[#fffbeb] p-4 space-y-3">
              <div className="flex items-center gap-2 font-display text-lg font-extrabold text-[#78350f]"><Crown size={20} /> الجوكر الذهبي (الملك)</div>
              <ul className="text-xs sm:text-sm font-semibold text-[#78350f] leading-relaxed space-y-1.5 list-disc pr-4">
                <li>بطاقة واحدة فقط في بنك الأشكال لكل مباراة.</li>
                <li>يقوم مقام أي شكل مرة واحدة، ثم يُحتفظ به ضمن كروت الكلمات.</li>
                <li>يُحتسب في نهاية المباراة <strong>بكلمتين (+2)</strong>.</li>
                <li>حامل الجوكر لديه بطاقة مطابقة دائماً، فلا يسحب من البنك وهو في يده.</li>
              </ul>
            </div>
            <div className="rounded-3xl border-2 border-[#ddd6fe] bg-[#f5f3ff] p-4 space-y-3">
              <div className="flex items-center gap-2 font-display text-lg font-extrabold text-[#4c1d95]"><span className="text-xl">🪙</span> الجوكران الفضيان (الوزير)</div>
              <ul className="text-xs sm:text-sm font-semibold text-[#4c1d95] leading-relaxed space-y-1.5 list-disc pr-4">
                <li>بطاقتان في بنك الأشكال لكل مباراة.</li>
                <li>كل جوكر فضي يطابق أي شكل مرة واحدة، ثم يُحتفظ به ضمن كروت الكلمات.</li>
                <li>يُحتسب كل منهما في نهاية المباراة <strong>بكلمة واحدة (+1)</strong>.</li>
                <li>عند تعادل النقاط يفوز اللاعب الذي بقي في يده عدد أقل من بطاقات الأشكال؛ وإن تساوى العدد فالنتيجة تعادل.</li>
              </ul>
            </div>
            <div className="sm:col-span-2 rounded-2xl border border-[#eee5f8] bg-[#faf7ff] p-3 text-[11px] font-bold text-[#6e6483] leading-relaxed">
              ملاحظة: في «وضع الخبراء» تُستبعد البطاقات الخاصة (الجوكر الذهبي والفضيان) من البنك، وتُطابق الأنواع الخمسة فقط. النقاط كلها تُحسب على الخادم ولا تتكرر بإعادة إرسال الحركة.
            </div>
          </div>
        )}

        {tab === 'features' && (
          <div className="space-y-3">
            {[
              { icon: <Bomb size={20} className="text-[#dc2626]" />, title: 'القنبلة الموقوتة', color: 'border-[#fecaca] bg-[#fef2f2]', desc: 'بعد كل 3 مطابقات في الجولة تظهر قنبلة مدتها 10 ثوانٍ بيد الخصم. صاحب القنبلة يستطيع تمريرها للخصم (5 ثوانٍ فقط). إذا انفجرت يخسر حاملها نقطتين (-2).' },
              { icon: <CloudFog size={20} className="text-[#6d28d9]" />, title: 'ضباب الذاكرة', color: 'border-[#ddd6fe] bg-[#f5f3ff]', desc: 'في بداية الجولة تنكشف الكروت 5 ثوانٍ لحفظ مواقعها ثم تنقلب على ظهرها. اختر الشكل ثم انقر مكان الكلمة من الذاكرة؛ الخطأ يكشف الكارت لثانيتين ويفقدك الدور.' },
              { icon: <Zap size={20} className="text-[#d97706]" />, title: 'المبارزة الخاطفة', color: 'border-[#fde68a] bg-[#fffbeb]', desc: 'بعد مطابقتين في الجولة تبدأ مبارزة: حدّد نوع الكلمة المعروضة. الإجابة الصحيحة +2 نقطة لك و-2 للخصم، والخطأ بالعكس. البوت يجيب وفق مستوى صعوبته دون غش.' },
            ].map((f) => (
              <div key={f.title} className={`rounded-3xl border-2 p-4 ${f.color}`}>
                <div className="flex items-center gap-2 font-extrabold text-[#2b1b4f] text-sm sm:text-base">{f.icon} {f.title}</div>
                <p className="text-xs sm:text-sm font-semibold text-[#4b3f68] leading-relaxed mt-2">{f.desc}</p>
              </div>
            ))}
            <p className="text-[11px] font-bold text-[#857b98] text-center">عند اختيار أكثر من ميزة، تتناوب الميزات جولةً بعد جولة.</p>
          </div>
        )}

        {tab === 'modes' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { t: 'تدريب موجّه', d: 'بلا طاقة ولا مهلة، مع تلميحات، ويمكن التركيز على نوع نحوي واحد.' },
                { t: 'ضد البوت', d: 'أربعة مستويات: سهل، متوسط، صعب، أسطوري. اختر حجم البطاقات والميزات الخاصة.' },
                { t: 'مباراة خاطفة', d: '15 ثانية للدور و20 بطاقة كلمة — سرعة وتركيز.' },
                { t: 'وضع الخبراء', d: 'بدون الجوكر الذهبي والفضيين؛ تحدي مطابقة الأنواع الخالص.' },
                { t: 'أونلاين', d: 'ضد لاعب حقيقي: غرف خاصة برمز أو بحث تلقائي. يُفتح عند المستوى 7 ويتحقق الخادم من ذلك.' },
              ].map((m) => (
                <div key={m.t} className="rounded-2xl border-2 border-[#eee5f8] bg-white p-3.5">
                  <div className="text-sm font-extrabold text-[#2b1b4f]">{m.t}</div>
                  <div className="text-[11px] font-bold text-[#6e6483] leading-relaxed mt-1">{m.d}</div>
                </div>
              ))}
            </div>
            <div className="rounded-3xl border-2 border-[#bbf7d0] bg-[#f0fdf4] p-4 text-xs sm:text-sm font-semibold text-[#166534] leading-relaxed space-y-1.5">
              <div className="font-extrabold flex items-center gap-1.5"><Trophy size={16} /> المستويات والمكافآت</div>
              <p>• كل مطابقة صحيحة تمنح XP، ومكافأة نهاية المباراة تعتمد على النتيجة والفوز (200 XP للفوز، 80 للخسارة، +15 لكل نقطة، +15 لكل مطابقة).</p>
              <p>• سلسلة الدخول اليومية: العملات = السلسلة × 50 + 400 إن كانت من مضاعفات 7، والخبرة = السلسلة × 30 + 50.</p>
              <p>• الطاقة: 5 نقاط، كل مباراة (غير التدريب) تستهلك نقطة، وتتجدد نقطة كل 15 دقيقة.</p>
              <p>• التحدي اليومي يمنح XP وإطار أفاتار، ومسار الموسم يمنح مكافآت لكل مرحلة تُستلم مرة واحدة.</p>
            </div>
            <div className="rounded-2xl border border-[#ddd6fe] bg-[#f5f0ff] p-3 text-[11px] font-bold text-[#4c1d95] leading-relaxed flex items-start gap-2">
              <Users size={15} className="shrink-0 mt-0.5" /> لا توجد دردشة حرة أو مشاركة موقع. تظهر أسماء العرض فقط في لوحة الصدارة، ولا يُعرض بريد أي لاعب للآخرين.
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
