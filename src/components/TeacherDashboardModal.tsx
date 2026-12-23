/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { UserProfile } from '../game/types';
import { soundManager } from '../utils/sound';

interface TeacherDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onOpenShop: () => void;
}

export const TeacherDashboardModal: React.FC<TeacherDashboardModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  onOpenShop,
}) => {
  const [activeTab, setActiveTab] = useState<'classes' | 'stats' | 'homework' | 'custom_words'>('classes');
  const [customWordText, setCustomWordText] = useState('');
  const [customWordCategory, setCustomWordCategory] = useState<'noun' | 'verb' | 'particle' | 'nominal_sentence' | 'verbal_sentence'>('noun');
  const [customWordsList, setCustomWordsList] = useState<{ id: string; text: string; category: string }[]>([
    { id: '1', text: 'المُعَلِّمُ مُخْلِصٌ فِي رِسَالَتِهِ', category: 'جملة اسمية' },
    { id: '2', text: 'يَشْرَحُ الأُسْتَاذُ دَرْسَ النَّحْوِ', category: 'جملة فعلية' },
    { id: '3', text: 'البَلَاغَةُ', category: 'اسم' },
  ]);

  if (!isOpen) return null;

  const isLocked = !userProfile.isPremium && !userProfile.isAdmin;

  const handleAddCustomWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customWordText.trim()) return;

    const catLabels: Record<string, string> = {
      noun: 'اسم',
      verb: 'فعل',
      particle: 'حرف',
      nominal_sentence: 'جملة اسمية',
      verbal_sentence: 'جملة فعلية',
    };

    setCustomWordsList((prev) => [
      ...prev,
      {
        id: `cw_${Date.now()}`,
        text: customWordText.trim(),
        category: catLabels[customWordCategory] || 'اسم',
      },
    ]);
    setCustomWordText('');
    soundManager.playMatchSuccess();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-3xl bg-slate-900 border-2 border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-purple-900 p-4 sm:p-5 text-white flex items-center justify-between border-b border-purple-500/30 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🧑‍🏫</span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg sm:text-xl font-black">لوحة تحكم المعلمين (Teacher Dashboard)</h3>
                {userProfile.isPremium ? (
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] px-2 py-0.5 rounded-full font-bold">
                    مفعّل VIP ✓
                  </span>
                ) : (
                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] px-2 py-0.5 rounded-full font-bold">
                    مغلق 🔒
                  </span>
                )}
              </div>
              <p className="text-xs text-purple-200">إدارة فصول الطلاب، إحصائيات الإتقان، وتصميم التحديات المخصصة</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-all"
          >
            ✕
          </button>
        </div>

        {/* LOCKED STATE (REQUIREMENT: LOCKED UNLESS isPremium: true) */}
        {isLocked ? (
          <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
            <div className="w-20 h-20 rounded-3xl bg-purple-900/40 border-2 border-purple-400 text-amber-300 flex items-center justify-center text-4xl shadow-2xl">
              🔒
            </div>

            <div className="max-w-md space-y-2">
              <h4 className="text-xl font-black text-white">لوحة تحكم المعلمين مغلقة</h4>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                هذه الميزة مخصصة للمعلمين وأصحاب اشتراك <strong>VIP Pro</strong> لتمكينهم من إنشاء فصول دراسية، متابعة تقارير إتقان الطلاب، وإعداد اختبارات نحوية خاصة.
              </p>
            </div>

            <div className="bg-slate-950/70 border border-purple-500/30 p-4 rounded-2xl max-w-sm w-full text-right text-xs text-slate-300 space-y-2">
              <span className="font-bold text-amber-300 block">مميزات اشتراك المعلم:</span>
              <div className="space-y-1">
                <div>✓ إنشاء غرف وفصول خاصة غير محدودة وبدون قيود المستوى.</div>
                <div>✓ رسوم بيانية لإتقان الطلاب للأسماء والأفعال والحروف والجمل.</div>
                <div>✓ إضافة بنك كلمات مخصص خاص بطلابك للمنافسة عليه.</div>
                <div>✓ فتح مسار الموسم الممتاز (Season Pass Premium) مجاناً.</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShop();
              }}
              className="py-3.5 px-8 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-sm shadow-xl shadow-amber-500/30 cursor-pointer transition-all flex items-center gap-2"
            >
              <span>💳</span>
              <span>تفعيل اشتراك المعلم في المتجر عبر Paymob</span>
            </button>
          </div>
        ) : (
          /* UNLOCKED STATE */
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Tabs */}
            <div className="flex border-b border-slate-800 bg-slate-950/60 p-2 gap-2 overflow-x-auto no-scrollbar shrink-0">
              {[
                { id: 'classes' as const, label: 'فصولي والطلاب', icon: '🏫' },
                { id: 'stats' as const, label: 'إحصائيات الإتقان', icon: '📊' },
                { id: 'custom_words' as const, label: 'بنك الكلمات المخصص', icon: '📝' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-purple-600 text-white shadow'
                      : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Content */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {activeTab === 'classes' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-white">الفصول الدراسية المسجلة:</h4>
                    <span className="text-xs text-purple-300 font-bold">2 فصول نشطة • 48 طالباً</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-white text-sm">فصل فرسان الضاد (الصف الخامس)</span>
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-bold">26 طالباً</span>
                      </div>
                      <p className="text-xs text-slate-400">متوسط دقة الإعراب: 89% • آخر نشاط: اليوم</p>
                      <div className="flex items-center gap-2 pt-1">
                        <button type="button" className="flex-1 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold cursor-pointer">
                          عرض تقرير الطلاب
                        </button>
                        <button type="button" className="px-3 py-1.5 rounded-xl bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">
                          بدء غرفة تحدٍ
                        </button>
                      </div>
                    </div>

                    <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-white text-sm">نوابغ سيبويه (الصف السادس)</span>
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-bold">22 طالباً</span>
                      </div>
                      <p className="text-xs text-slate-400">متوسط دقة الإعراب: 94% • آخر نشاط: أمس</p>
                      <div className="flex items-center gap-2 pt-1">
                        <button type="button" className="flex-1 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold cursor-pointer">
                          عرض تقرير الطلاب
                        </button>
                        <button type="button" className="px-3 py-1.5 rounded-xl bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">
                          بدء غرفة تحدٍ
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'stats' && (
                <div className="space-y-4">
                  <h4 className="text-sm font-black text-white">نسبة إتقان وتفوق الطلاب بحسب القاعدة النحوية:</h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { cat: 'مطابقة الأسماء (مثلث أحمر صغير)', rate: 93, color: 'from-red-500 to-rose-400' },
                      { cat: 'مطابقة الأفعال (دائرة صفراء صغيرة)', rate: 86, color: 'from-amber-500 to-yellow-400' },
                      { cat: 'مطابقة الحروف والجر (مربع أزرق)', rate: 79, color: 'from-blue-500 to-cyan-400' },
                      { cat: 'الجملة الاسمية (مثلث أحمر كبير)', rate: 88, color: 'from-red-600 to-amber-500' },
                      { cat: 'الجملة الفعلية (دائرة صفراء كبيرة)', rate: 84, color: 'from-amber-600 to-orange-400' },
                    ].map((item, idx) => (
                      <div key={idx} className="bg-slate-800/80 p-3.5 rounded-2xl border border-slate-700 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-white">{item.cat}</span>
                          <span className="text-amber-400 font-mono font-black">{item.rate}%</span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-700">
                          <div className={`h-full rounded-full bg-gradient-to-r ${item.color}`} style={{ width: `${item.rate}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'custom_words' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddCustomWord} className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 space-y-3">
                    <h5 className="text-xs font-black text-white">إضافة جملة أو كلمة مخصصة لتحديات طلابك:</h5>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={customWordText}
                        onChange={(e) => setCustomWordText(e.target.value)}
                        placeholder="اكتب الجملة أو الكلمة هنا (مثال: القراءة تغذي العقل)"
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                      />
                      <select
                        value={customWordCategory}
                        onChange={(e) => setCustomWordCategory(e.target.value as any)}
                        className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-purple-200 font-bold focus:outline-none focus:border-purple-400"
                      >
                        <option value="noun">اسم (مثلث صغير)</option>
                        <option value="verb">فعل (دائرة صغيرة)</option>
                        <option value="particle">حرف (مربع)</option>
                        <option value="nominal_sentence">جملة اسمية (مثلث كبير)</option>
                        <option value="verbal_sentence">جملة فعلية (دائرة كبيرة)</option>
                      </select>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs cursor-pointer shadow transition-all shrink-0"
                      >
                        إضافة للتحدي +
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    <span className="text-xs text-slate-400 block font-bold">الجمل المخصصة الحالية ({customWordsList.length}):</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {customWordsList.map((w) => (
                        <div key={w.id} className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60 flex items-center justify-between">
                          <span className="font-bold text-xs text-white">{w.text}</span>
                          <span className="text-[10px] bg-purple-900/60 text-purple-300 px-2 py-0.5 rounded-full border border-purple-500/30">
                            {w.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
