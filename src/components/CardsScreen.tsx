import React, { useMemo, useState } from 'react';
import { Layers, Sparkles, Crown } from 'lucide-react';
import { CATEGORY_META, SHAPE_CARDS_DEFINITIONS, WORD_BANK_MASTER } from '../game/data';
import { GrammarCategory, ShapeCard, WordCard } from '../game/types';
import { WordCardView, ShapeCardView, CardBackView, ShapeGlyph } from './CardViews';
import { Tabs } from './ui/Primitives';

export const CardsScreen: React.FC = () => {
  const [tab, setTab] = useState<'words' | 'shapes' | 'special'>('shapes');
  const [filter, setFilter] = useState<'all' | GrammarCategory>('all');

  const words = useMemo<WordCard[]>(
    () =>
      WORD_BANK_MASTER.filter((w) => filter === 'all' || w.category === filter).map((w, i) => ({
        ...w,
        id: `bank_word_${i}_${w.category}`,
      })),
    [filter]
  );

  const shapeCards = useMemo<ShapeCard[]>(
    () =>
      SHAPE_CARDS_DEFINITIONS.map((d) => ({
        id: `bank_shape_${d.shape}`,
        shape: d.shape,
        label: d.label,
        color: d.color,
        bonusPoints: d.bonusPoints,
        usesLeft: d.shape === 'king' ? 2 : d.usesLeft,
      })),
    []
  );

  return (
    <div className="play-bg min-h-[100dvh] pb-24">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-4">
        <div className="surface p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#ede9fe] border border-[#ddd6fe] text-[#6d28d9] flex items-center justify-center shrink-0">
              <Layers size={24} />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#2b1b4f]">بنك البطاقات</h1>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed">
                تعرّف على بطاقات الأشكال والكلمات كما تظهر في اللعبة الورقية: الإطار المزدوج، شعار اللعبة في الزاوية، والظهر الرسمي.
              </p>
            </div>
          </div>
        </div>

        <Tabs
          tabs={[
            { id: 'shapes', label: 'بطاقات الأشكال', icon: <Sparkles size={14} /> },
            { id: 'special', label: 'الملك والوزير', icon: <Crown size={14} /> },
            { id: 'words', label: `الكلمات (${WORD_BANK_MASTER.length})`, icon: <Layers size={14} /> },
          ]}
          active={tab}
          onChange={(id) => setTab(id as any)}
        />

        {tab === 'shapes' && (
          <div className="space-y-4">
            <div className="surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-extrabold text-[#2b1b4f] mb-1">الأشكال الخمسة الأساسية</h2>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] mb-4">كل شكل يطابق نوعاً نحوياً واحداً فقط. الشكل الكبير يمثّل الجملة، والصغير يمثّل المفردة.</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {shapeCards.filter((c) => c.shape !== 'king' && c.shape !== 'wazir').map((c) => {
                  const meta = CATEGORY_META.find((m) => m.shape === c.shape);
                  return (
                    <div key={c.id} className="flex flex-col items-center gap-2">
                      <div className="w-full max-w-[140px]">
                        <ShapeCardView card={c} size="auto" disabled />
                      </div>
                      <p className="text-[11px] sm:text-xs font-bold text-[#6e6483] text-center leading-relaxed">{meta?.rule}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="surface p-4 sm:p-5">
              <h2 className="font-display text-lg font-extrabold text-[#2b1b4f] mb-3">وجه البطاقة الخلفي</h2>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="w-[150px] shrink-0">
                  <CardBackView size="auto" />
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed">
                  الموجات الملونة (السماوي، البنفسجي، البرتقالي، الأخضر الليموني) مع شعار «العب نحو» في المنتصف — تُستخدم في بنكي الكلمات والأشكال، وفي بطاقات الضباب، وفي عرض ظهر المجموعة.
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === 'special' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                card: shapeCards.find((c) => c.shape === 'king')!,
                title: 'الجوكر الذهبي (الملك)',
                tone: 'border-[#fde68a] bg-[#fffbeb]',
                points: [
                  'بطاقة واحدة فقط في بنك الأشكال لكل مباراة.',
                  'يقوم مقام أي شكل مرة واحدة، ثم يُحتفظ به ضمن كروت الكلمات.',
                  'يُحتسب في نهاية المباراة بكلمتين (+2).',
                  'لا يُسحب من البنك وهو في اليد لأنه يطابق أي كارت.',
                  'في «وضع الخبراء» تُستبعد البطاقات الخاصة من البنك.',
                ],
              },
              {
                card: shapeCards.find((c) => c.shape === 'wazir')!,
                title: 'الجوكران الفضيان (الوزير)',
                tone: 'border-[#ddd6fe] bg-[#f5f3ff]',
                points: [
                  'بطاقتان في بنك الأشكال لكل مباراة.',
                  'كل جوكر فضي يطابق أي شكل مرة واحدة، ثم يُحتفظ به ضمن كروت الكلمات.',
                  'يُحتسب كل منهما في نهاية المباراة بكلمة واحدة (+1).',
                  'تُحسب النقاط على الخادم ولا تتكرر بإعادة إرسال الحركة.',
                ],
              },
            ].map((item) => (
              <div key={item.title} className={`rounded-3xl border-2 p-4 sm:p-5 ${item.tone}`}>
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                  <div className="w-[150px] shrink-0">
                    <ShapeCardView card={item.card} size="auto" disabled />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="font-display text-lg font-extrabold text-[#2b1b4f]">{item.title}</h2>
                    <ul className="mt-2 space-y-1.5 text-xs sm:text-sm font-semibold text-[#4b3f68] leading-relaxed list-disc pr-4">
                      {item.points.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'words' && (
          <div className="space-y-3">
            <div className="surface p-3 sm:p-4 flex flex-wrap gap-1.5 items-center">
              <span className="text-xs font-extrabold text-[#6e6483] ml-1">التصنيف:</span>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-full px-3 py-1.5 text-xs font-extrabold border-2 ${filter === 'all' ? 'border-[#6d28d9] bg-[#f5f0ff] text-[#4c1d95]' : 'border-[#e9dff5] bg-white text-[#6e6483]'}`}
              >
                الكل ({WORD_BANK_MASTER.length})
              </button>
              {CATEGORY_META.map((m) => {
                const count = WORD_BANK_MASTER.filter((w) => w.category === m.id).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFilter(m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold border-2 ${
                      filter === m.id ? 'border-[#6d28d9] bg-[#f5f0ff] text-[#4c1d95]' : 'border-[#e9dff5] bg-white text-[#6e6483]'
                    }`}
                  >
                    <ShapeGlyph shape={m.shape} className="w-4 h-4" /> {m.label} ({count})
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5 sm:gap-3">
              {words.map((word) => (
                <WordCardView key={word.id} card={word} size="auto" disabled />
              ))}
            </div>
            <p className="text-[11px] font-bold text-[#857b98] text-center leading-relaxed">
              عند التدريب على نوع معيّن تظهر تلميحات فرعية مثل صيغة الكلمة؛ أما في المباريات فلا يظهر أي تلميح يكشف التصنيف.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
