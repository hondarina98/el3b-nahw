/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { soundManager } from '../utils/sound';

interface ExplanationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabType = 'basics' | 'bomb' | 'fog' | 'duel' | 'sirdab' | 'bluff';

export const ExplanationModal: React.FC<ExplanationModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<TabType>('basics');

  if (!isOpen) return null;

  const tabs: { id: TabType; title: string; icon: string }[] = [
    { id: 'basics', title: 'القواعد الأساسية', icon: '📜' },
    { id: 'bomb', title: 'القنبلة الموقوتة', icon: '💣' },
    { id: 'fog', title: 'ضباب الذاكرة', icon: '🌫️' },
    { id: 'duel', title: 'المبارزة الخاطفة', icon: '⚡' },
    { id: 'sirdab', title: 'سرداب النحو', icon: '🏰' },
    { id: 'bluff', title: 'الخدعة واعتراض', icon: '🛡️' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-2xl bg-slate-900 border-2 border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-purple-900 p-4 sm:p-5 text-white flex items-center justify-between border-b border-purple-500/30">
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl">📖</span>
            <div>
              <h3 className="text-lg sm:text-xl font-black">دليل وشرح لعبة "العب نحو"</h3>
              <p className="text-xs text-purple-200">تعرف على القواعد الرسمية والميزات الاستثنائية</p>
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

        {/* Video Banner */}
        <div className="bg-slate-950/60 p-3 sm:p-4 border-b border-purple-500/20 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-300">
            <span className="text-red-500 text-lg sm:text-xl">▶️</span>
            <span>هل تفضل المشاهدة السريعة؟ شاهد الفيديو التوضيحي الرسمي:</span>
          </div>
          <a
            href="https://youtu.be/EJiwinoFO2M"
            target="_blank"
            rel="noreferrer"
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition-all cursor-pointer shrink-0"
          >
            <span>شاهد الشرح على يوتيوب</span>
            <span>↗</span>
          </a>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-2 bg-slate-900/90 border-b border-purple-500/20 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundManager.playCardSelect();
                setActiveTab(tab.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                  : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
              }`}
            >
              <span>{tab.icon}</span>
              <span>{tab.title}</span>
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-slate-200 text-sm leading-relaxed">
          <AnimatePresence mode="wait">
            {activeTab === 'basics' && (
              <motion.div
                key="basics"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-4"
              >
                <div className="bg-purple-950/40 border border-purple-500/30 rounded-2xl p-4">
                  <h4 className="font-black text-amber-300 text-base mb-2 flex items-center gap-2">
                    <span>🔺</span>
                    <span>قواعد المطابقة الهندسية والنحوية:</span>
                  </h4>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-red-500/30 border border-red-500 text-red-400 flex items-center justify-center text-[10px] font-black">▲</span>
                      <span><strong>المثلث الصغير (أحمر):</strong> يطابق كروت الأسماء (مثل: الكتاب، الشجرة).</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-red-600/30 border border-red-600 text-red-400 flex items-center justify-center text-xs font-black">▲</span>
                      <span><strong>المثلث الكبير (أحمر):</strong> يطابق كروت الجملة الاسمية (مثل: العلم نور، مهند لاعب أسطوري).</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-amber-500/30 border border-amber-500 text-amber-400 flex items-center justify-center text-xs font-black">●</span>
                      <span><strong>الدائرة الصغيرة (صفراء):</strong> تطابق كروت الأفعال (مثل: قرأ، يركض، استمع).</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-amber-600/30 border border-amber-600 text-amber-400 flex items-center justify-center text-sm font-black">●</span>
                      <span><strong>الدائرة الكبيرة (صفراء):</strong> تطابق كروت الجملة الفعلية (مثل: تقرأ مريم القرآن).</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-blue-500/30 border border-blue-500 text-blue-400 flex items-center justify-center text-xs font-black">■</span>
                      <span><strong>المربع (أزرق):</strong> يطابق كروت الحروف وحروف الجر (في، إلى، عن، حتى).</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-base">👑</span>
                      <span><strong>المَلِك (جوكر +2 نقطة):</strong> يطابق أي كلمة على الأرض فوراً.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-base">📜</span>
                      <span><strong>الوَزِير (جوكر +1 نقطة):</strong> يطابق أي كلمة على الأرض.</span>
                    </li>
                  </ul>
                </div>

                <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4">
                  <h4 className="font-black text-cyan-300 text-base mb-2">قانون إفراغ الأرض ونهاية الجولة:</h4>
                  <p className="text-xs sm:text-sm text-slate-300">
                    كروت الأرض الثمانية <strong>لا تُستبدل كارت بكارت</strong> فور مطابقتها! بل تبقى خانة الكارت المطابق فارغة حتى تُفرغ جميع كروت الأرض أو لا يتبقى تطابق صالح، وحينها فقط تنزل دفعة جديدة مكونة من 8 كروت من بنك الكلمات دفعة واحدة.
                  </p>
                  <p className="text-xs sm:text-sm text-amber-300 font-bold mt-2">
                    تنتهي الجولة فور نفاد "بنك الأشكال" وقيام أحد اللاعبين بإنهاء كروته، ويُحسب الفائز بناءً على النقاط الكلية والكروت المجمعة.
                  </p>
                </div>
              </motion.div>
            )}

            {activeTab === 'bomb' && (
              <motion.div
                key="bomb"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-red-950/30 border border-red-500/40 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl sm:text-4xl">💣</span>
                  <div>
                    <h4 className="font-black text-red-400 text-lg">القنبلة النحوية الموقوتة</h4>
                    <span className="text-xs text-red-200">السرعة القصوى أو الانفجار!</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300">
                  تظهر القنبلة النحوية كبطاقة مشتعلة بفتيل تنازلي مدته <strong>10 ثوانٍ</strong> فقط!
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-3">
                    <span className="text-emerald-300 font-black block mb-1">🎯 المطابقة السريعة:</span>
                    <span>إذا طابقتها بنجاح قبل انتهاء الوقت، تفوز بـ <strong>3 أضعاف النقاط (+3)</strong>!</span>
                  </div>
                  <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl p-3">
                    <span className="text-amber-300 font-black block mb-1">🔄 التمرير للخصم:</span>
                    <span>يمكنك تمرير القنبلة للخصم بضغطة زر، لكن الوقت ينخفض ليصبح <strong>5 ثوانٍ فقط</strong> في وجهه!</span>
                  </div>
                </div>
                <div className="bg-red-900/40 border border-red-600/50 rounded-xl p-3 text-red-200 text-xs">
                  ⚠️ <strong>عقوبة الانفجار:</strong> إذا انتهى الوقت والقنبلة في يد أي لاعب دون حل، تنفجر مسببة خصم <strong>نقطتين (-2)</strong> من رصيده!
                </div>
              </motion.div>
            )}

            {activeTab === 'fog' && (
              <motion.div
                key="fog"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-indigo-950/30 border border-indigo-500/40 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl sm:text-4xl">🌫️</span>
                  <div>
                    <h4 className="font-black text-indigo-300 text-lg">ضباب الذاكرة المخفي</h4>
                    <span className="text-xs text-indigo-200">اختبار الذاكرة النحوية الفولاذية</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300">
                  في هذا الطور، يتم توزيع كروت الأرض وتظل مكشوفة للجميع لمدة <strong>5 ثوانٍ</strong> فقط لحفظ مواقع الأسماء والأفعال والحروف.
                </p>
                <p className="text-xs sm:text-sm text-slate-300">
                  بعدها تنقلب جميع الكروت على وجهها وتصبح مخفية بالكامل. يجب عليك استدعاء الذاكرة لاختيار موقع الكلمة التي تطابق كارتك!
                </p>
                <div className="bg-purple-900/40 border border-purple-500/40 rounded-xl p-3 text-purple-200 text-xs">
                  👁️ <strong>عقوبة الخطأ:</strong> عند النقر على كارت غير متطابق، ينكشف الكارت لمدة <strong>ثانيتين</strong> فقط ليراه الخصم، وتخسر دورك فوراً!
                </div>
              </motion.div>
            )}

            {activeTab === 'duel' && (
              <motion.div
                key="duel"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-amber-950/30 border border-amber-500/40 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl sm:text-4xl">⚡</span>
                  <div>
                    <h4 className="font-black text-amber-300 text-lg">المبارزة الخاطفة (Sudden Death Duel)</h4>
                    <span className="text-xs text-amber-200">السرعة والحسم في أجزاء من الثانية</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300">
                  تظهر فجأة بطاقة تحدٍّ عملاقة في منتصف الميدان! وتدق طبول المبارزة الخاطفة بين اللاعبين.
                </p>
                <p className="text-xs sm:text-sm text-slate-300">
                  كلا اللاعبين يتسابقان لمطابقة نوع الكلمة أو الجملة بأسرع ما يمكن.
                </p>
                <div className="bg-yellow-950/50 border border-yellow-500/50 rounded-xl p-3 text-yellow-200 text-xs">
                  🏆 <strong>مكافأة الفوز بالمبارزة:</strong> اللاعب الأسرع في المطابقة الصحيحة <strong>يسرق كارتين كاملين</strong> من يد الخصم أو رصيده!
                </div>
              </motion.div>
            )}

            {activeTab === 'sirdab' && (
              <motion.div
                key="sirdab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl sm:text-4xl">🏰</span>
                  <div>
                    <h4 className="font-black text-emerald-300 text-lg">سرداب النحو</h4>
                    <span className="text-xs text-emerald-200">رحلة الأبطال نحو القمة</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300">
                  سرداب النحو هو المسار التنافسي الذي يختبر مدى إتقانك لكافة القواعد والأنماط المعقدة. في هذا الطور، تواجه تحديات متتالية متصاعدة الصعوبة.
                </p>
                <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-300">
                  <li>مستويات متدرجة من سهل إلى أسطوري.</li>
                  <li>مكافآت نقاط خبرة (XP) مضاعفة وأوسمة خاصة بملفك الشخصي.</li>
                  <li>فتح إطارات أسطورية نادرة لرمزك التعبيري.</li>
                </ul>
              </motion.div>
            )}

            {activeTab === 'bluff' && (
              <motion.div
                key="bluff"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-blue-950/30 border border-blue-500/40 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl sm:text-4xl">🛡️</span>
                  <div>
                    <h4 className="font-black text-blue-300 text-lg">نظام الخدعة والاعتراض</h4>
                    <span className="text-xs text-blue-200">التعلم من الهفوات والتحقق الإعرابي</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300">
                  في النسخة الرسمية، يمكنك الاعتراض على حركة الخصم إذا ارتكب خطأً نحويّاً. وفي نسختنا الرقمية المتطورة، يقوم الحكم الذكي بفحص كل خطأ وتسجيله في <strong>سجل التعلم من الأخطاء</strong>.
                </p>
                <p className="text-xs sm:text-sm text-slate-300">
                  بعد نهاية كل جولة، يمكنك الضغط على زر <strong>"راجع أخطاءك النحوية"</strong> لترى الإعراب التفصيلي لكل كلمة وسبب الخطأ حتى لا تقع فيه مجدداً!
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950/80 border-t border-purple-500/20 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs transition-all cursor-pointer shadow-lg shadow-purple-600/30"
          >
            فهمت القواعد! هيا لنلعب 🎮
          </button>
        </div>
      </motion.div>
    </div>
  );
};
